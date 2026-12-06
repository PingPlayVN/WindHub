// tests/provablyFairTaiXiu.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getProvablyFairRound,
  generateRecentHistory,
  evaluateTaiXiuBetPayout
} from '../src/modules/Entertainment/TaiXiu/utils/provablyFair.js';
import { getDiceFromRoundId, getDramaticRound } from '../cloudflare-worker/src/index.js';

test('1. Client getProvablyFairRound khớp 100% kết quả xúc xắc và nhãn BAO với Server trên 500 chu kỳ (bao gồm cả Bẻ Cầu)', async () => {
  const SECRET_SALT = 'windhub_taixiu_secret_salt_2026';

  for (let cycle = 1000; cycle < 1500; cycle++) {
    const clientRound = getProvablyFairRound(cycle, 'tai-xiu-50s');
    const serverDice = await getDiceFromRoundId(cycle, SECRET_SALT);
    const serverRound = await getDramaticRound(cycle, SECRET_SALT);

    assert.deepEqual(clientRound.dice, serverDice, `Cycle ${cycle} dice must match exactly`);
    assert.equal(clientRound.total, serverDice[0] + serverDice[1] + serverDice[2]);

    const isTripleDice = (serverDice[0] === serverDice[1] && serverDice[1] === serverDice[2]);
    const expectedOutcome = isTripleDice
      ? 'BAO'
      : (clientRound.total >= 11 ? 'TAI' : 'XIU');
    assert.equal(clientRound.isTriple, isTripleDice, `Cycle ${cycle} isTriple mismatch`);
    assert.equal(clientRound.outcome, expectedOutcome, `Cycle ${cycle} client outcome must be ${expectedOutcome} for dice ${serverDice.join('-')}`);
    assert.equal(serverRound.outcome, expectedOutcome, `Cycle ${cycle} server outcome must be ${expectedOutcome} for dice ${serverDice.join('-')}`);
  }
});

test('2. generateRecentHistory tạo đúng 50 ván soi cầu đồng nhất', () => {
  const currentCycle = 5000;
  const history = generateRecentHistory(currentCycle, 'tai-xiu-50s', 50);

  assert.equal(history.length, 50);
  assert.equal(history[0].roundId, `TX-50S-${currentCycle - 1}`);
  assert.equal(history[49].roundId, `TX-50S-${currentCycle - 50}`);

  for (const h of history) {
    assert.equal(h.dice.length, 3);
    assert.ok(h.dice.every((d) => d >= 1 && d <= 6));
    assert.equal(h.total, h.dice[0] + h.dice[1] + h.dice[2]);
    assert.ok(['TAI', 'XIU', 'BAO'].includes(h.outcome));
  }
});

test('3. evaluateTaiXiuBetPayout: Nổ Bão vế Xỉu (1-1-1, 2-2-2, 3-3-3) thưởng x30 cho cửa XIU và 0 cho cửa TAI', () => {
  for (const face of [1, 2, 3]) {
    const baoXiuRound = {
      dice: [face, face, face],
      total: face * 3,
      isTriple: true,
      outcome: 'BAO'
    };

    const xiuRes = evaluateTaiXiuBetPayout({ side: 'XIU', amount: 2000 }, baoXiuRound);
    assert.equal(xiuRes.won, true);
    assert.equal(xiuRes.isBaoWin, true);
    assert.equal(xiuRes.multiplier, 30);
    assert.equal(xiuRes.payout, 60000);

    const taiRes = evaluateTaiXiuBetPayout({ side: 'TAI', amount: 2000 }, baoXiuRound);
    assert.equal(taiRes.won, false);
    assert.equal(taiRes.payout, 0);
  }
});

test('4. evaluateTaiXiuBetPayout: Nổ Bão vế Tài (4-4-4, 5-5-5, 6-6-6) thưởng x30 cho cửa TAI và 0 cho cửa XIU', () => {
  for (const face of [4, 5, 6]) {
    const baoTaiRound = {
      dice: [face, face, face],
      total: face * 3,
      isTriple: true,
      outcome: 'BAO'
    };

    const taiRes = evaluateTaiXiuBetPayout({ side: 'TAI', amount: 5000 }, baoTaiRound);
    assert.equal(taiRes.won, true);
    assert.equal(taiRes.isBaoWin, true);
    assert.equal(taiRes.multiplier, 30);
    assert.equal(taiRes.payout, 150000);

    const xiuRes = evaluateTaiXiuBetPayout({ side: 'XIU', amount: 5000 }, baoTaiRound);
    assert.equal(xiuRes.won, false);
    assert.equal(xiuRes.payout, 0);
  }
});

test('5. evaluateTaiXiuBetPayout: Ván thường không Bão trả x2 (1:1) đúng cửa', () => {
  const normalTai = { dice: [6, 4, 1], total: 11, isTriple: false, outcome: 'TAI' };
  const normalXiu = { dice: [5, 4, 1], total: 10, isTriple: false, outcome: 'XIU' };

  const winTai = evaluateTaiXiuBetPayout({ side: 'TAI', amount: 10000 }, normalTai);
  assert.equal(winTai.won, true);
  assert.equal(winTai.isBaoWin, false);
  assert.equal(winTai.multiplier, 2);
  assert.equal(winTai.payout, 20000);

  const loseXiu = evaluateTaiXiuBetPayout({ side: 'XIU', amount: 10000 }, normalTai);
  assert.equal(loseXiu.won, false);
  assert.equal(loseXiu.payout, 0);

  const winXiu = evaluateTaiXiuBetPayout({ side: 'XIU', amount: 3000 }, normalXiu);
  assert.equal(winXiu.won, true);
  assert.equal(winXiu.isBaoWin, false);
  assert.equal(winXiu.multiplier, 2);
  assert.equal(winXiu.payout, 6000);
});
