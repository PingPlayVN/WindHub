// src/services/firebaseWallet.js
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  addDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  runTransaction
} from 'firebase/firestore';
import { db } from './firebase.js';

export const DAILY_REWARD_AMOUNTS = [5000, 10000, 15000, 25000, 40000, 60000, 100000];
const DAILY_STORAGE_KEY_PREFIX = 'windhub_daily_reward_';
const REDEEMED_CODES_KEY_PREFIX = 'windhub_redeemed_giftcodes_';
const OWNED_SKINS_LEGACY_GLOBAL_KEY = 'windtank_owned_skins_v1';
const OWNED_SKINS_USER_PREFIX = 'windtank_owned_skins_';
const OWNED_SKINS_ACCOUNT_PREFIX = 'windtank_owned_skins_acct_';
const LAST_GOOGLE_ACCOUNT_KEY = 'windtank_last_google_account';
const LAST_GOOGLE_LABEL_KEY = 'windtank_last_google_label';

export function resolveGoogleAccountStorageKey(identity) {
  if (!identity) return null;
  if (typeof identity === 'string') {
    const trimmed = identity.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('google_') || trimmed.startsWith('sub_') || trimmed.startsWith('uid_')) {
      return trimmed;
    }
    if (trimmed.includes('@')) return `google_${trimmed.toLowerCase()}`;
    return `uid_${trimmed}`;
  }
  const email = typeof identity.email === 'string' ? identity.email.trim().toLowerCase() : '';
  if (email && email.includes('@')) return `google_${email}`;
  const acct = typeof identity.accountKey === 'string' ? identity.accountKey.trim() : '';
  if (acct) return acct;
  const sub =
    identity.googleSub ||
    identity.providerData?.[0]?.uid ||
    '';
  if (typeof sub === 'string' && sub.trim()) return `sub_${sub.trim()}`;
  const uid = identity.uid || identity.userId || '';
  if (typeof uid === 'string' && uid.trim()) return `uid_${uid.trim()}`;
  return null;
}

export function getStoredOwnedTankSkins(identity) {
  const merged = new Set(['classic']);
  try {
    const acctKey = resolveGoogleAccountStorageKey(identity);
    const uid =
      typeof identity === 'string'
        ? identity
        : identity?.uid || identity?.userId || null;

    if (acctKey) {
      const rawAcct = localStorage.getItem(`${OWNED_SKINS_ACCOUNT_PREFIX}${acctKey}`);
      if (rawAcct !== null) {
        const parsedA = JSON.parse(rawAcct);
        if (Array.isArray(parsedA)) parsedA.forEach((id) => typeof id === 'string' && merged.add(id));
      } else {
        // Migrate legacy global key only once for the first signed-in Google account
        const rawLegacy = localStorage.getItem(OWNED_SKINS_LEGACY_GLOBAL_KEY);
        if (rawLegacy) {
          const parsedL = JSON.parse(rawLegacy);
          if (Array.isArray(parsedL)) parsedL.forEach((id) => typeof id === 'string' && merged.add(id));
          localStorage.removeItem(OWNED_SKINS_LEGACY_GLOBAL_KEY);
        }
      }
    }

    if (uid) {
      const rawUser = localStorage.getItem(`${OWNED_SKINS_USER_PREFIX}${uid}`);
      if (rawUser) {
        const parsedU = JSON.parse(rawUser);
        if (Array.isArray(parsedU)) parsedU.forEach((id) => typeof id === 'string' && merged.add(id));
      }
    }
  } catch {}
  return Array.from(merged);
}

export function saveStoredOwnedTankSkins(identity, skins) {
  const merged = new Set(['classic', ...(Array.isArray(skins) ? skins.filter((s) => typeof s === 'string') : [])]);
  const arr = Array.from(merged);
  try {
    const acctKey = resolveGoogleAccountStorageKey(identity);
    const uid =
      typeof identity === 'string'
        ? identity
        : identity?.uid || identity?.userId || null;
    const label =
      typeof identity === 'object' && identity
        ? identity.email || identity.displayName || ''
        : '';

    if (acctKey) {
      localStorage.setItem(`${OWNED_SKINS_ACCOUNT_PREFIX}${acctKey}`, JSON.stringify(arr));
      localStorage.setItem(LAST_GOOGLE_ACCOUNT_KEY, acctKey);
      if (label) {
        localStorage.setItem(LAST_GOOGLE_LABEL_KEY, label);
      }
    }
    if (uid) {
      localStorage.setItem(`${OWNED_SKINS_USER_PREFIX}${uid}`, JSON.stringify(arr));
    }
  } catch {}
  return arr;
}

export async function syncOwnedTankSkinsToFirestore(uid, skins) {
  if (!uid || !Array.isArray(skins)) return;
  const normalized = Array.from(new Set(['classic', ...skins.filter((s) => typeof s === 'string')]));
  try {
    const playerRef = doc(db, 'players', uid);
    await setDoc(
      playerRef,
      {
        ownedTankSkins: normalized,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
  } catch (err) {
    if (err?.code === 'permission-denied') {
      notifyRulesWarningOnce();
    }
  }
}

let hasLoggedRulesWarning = false;
function notifyRulesWarningOnce() {
  if (hasLoggedRulesWarning) return;
  hasLoggedRulesWarning = true;
  console.info(
    '%c[FirebaseWallet] Lưu ý: Firestore Rules chưa cấp quyền collection "players" trên Firebase Cloud.\n' +
    '👉 Hệ thống đang tự động kích hoạt bộ nhớ bền vững LocalStorage để bảo toàn 100% số dư.\n' +
    '👉 Để lưu trực tiếp lên Cloud Firestore, bạn chỉ cần mở: https://console.firebase.google.com/project/windhub1407/firestore/rules và thêm:\n' +
    '   match /players/{userId} { allow read, write: if true; }',
    'color: #f59e0b; font-weight: 500;'
  );
}

export function getStoredDailyReward(identity) {
  if (!identity) return null;
  try {
    const acctKey = resolveGoogleAccountStorageKey(identity);
    const uid = typeof identity === 'string' ? identity : identity?.uid || identity?.userId || null;
    if (acctKey) {
      const rawAcct = localStorage.getItem(`${DAILY_STORAGE_KEY_PREFIX}${acctKey}`);
      if (rawAcct) return JSON.parse(rawAcct);
    }
    if (uid) {
      const rawUid = localStorage.getItem(`${DAILY_STORAGE_KEY_PREFIX}${uid}`);
      if (rawUid) return JSON.parse(rawUid);
    }
  } catch {}
  return null;
}

export function saveStoredDailyReward(identity, dailyData) {
  if (!identity || !dailyData) return;
  try {
    const acctKey = resolveGoogleAccountStorageKey(identity);
    const uid = typeof identity === 'string' ? identity : identity?.uid || identity?.userId || null;
    const serialized = JSON.stringify(dailyData);
    if (acctKey) {
      localStorage.setItem(`${DAILY_STORAGE_KEY_PREFIX}${acctKey}`, serialized);
    }
    if (uid) {
      localStorage.setItem(`${DAILY_STORAGE_KEY_PREFIX}${uid}`, serialized);
    }
  } catch {}
}

export function getStoredRedeemedGiftcodes(identity) {
  const merged = new Set();
  if (!identity) return [];
  try {
    const acctKey = resolveGoogleAccountStorageKey(identity);
    const uid = typeof identity === 'string' ? identity : identity?.uid || identity?.userId || null;
    if (acctKey) {
      const rawA = localStorage.getItem(`${REDEEMED_CODES_KEY_PREFIX}${acctKey}`);
      if (rawA) {
        const parsedA = JSON.parse(rawA);
        if (Array.isArray(parsedA)) parsedA.forEach((c) => typeof c === 'string' && merged.add(c.trim().toUpperCase()));
      }
    }
    if (uid) {
      const rawU = localStorage.getItem(`${REDEEMED_CODES_KEY_PREFIX}${uid}`);
      if (rawU) {
        const parsedU = JSON.parse(rawU);
        if (Array.isArray(parsedU)) parsedU.forEach((c) => typeof c === 'string' && merged.add(c.trim().toUpperCase()));
      }
    }
  } catch {}
  return Array.from(merged);
}

export function saveStoredRedeemedGiftcodes(identity, codes = []) {
  const merged = new Set([
    ...getStoredRedeemedGiftcodes(identity),
    ...(Array.isArray(codes) ? codes.filter((c) => typeof c === 'string' && c.trim()).map((c) => c.trim().toUpperCase()) : [])
  ]);
  const arr = Array.from(merged);
  if (!identity) return arr;
  try {
    const acctKey = resolveGoogleAccountStorageKey(identity);
    const uid = typeof identity === 'string' ? identity : identity?.uid || identity?.userId || null;
    const serialized = JSON.stringify(arr);
    if (acctKey) {
      localStorage.setItem(`${REDEEMED_CODES_KEY_PREFIX}${acctKey}`, serialized);
    }
    if (uid) {
      localStorage.setItem(`${REDEEMED_CODES_KEY_PREFIX}${uid}`, serialized);
    }
  } catch {}
  return arr;
}

// Lấy ngày hiện tại theo múi giờ Việt Nam (Asia/Ho_Chi_Minh: YYYY-MM-DD)
export function getVietnamDateString(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  return formatter.format(date);
}

// Tính ngày hôm qua theo múi giờ Việt Nam
export function getYesterdayVietnamDateString() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getVietnamDateString(d);
}

/**
 * Chuẩn hóa trạng thái Daily Reward theo thời gian thực chuẩn múi giờ Việt Nam
 */
export function formatDailyRewardState(daily = {}) {
  const today = getVietnamDateString();
  const yesterday = getYesterdayVietnamDateString();
  const lastClaimed = daily.lastClaimedDate || '';
  const claimedToday = lastClaimed === today;
  const canClaimToday = !claimedToday;

  let currentStreak = daily.currentStreak || 0;
  let nextStreakDay = 1;

  if (lastClaimed === today) {
    nextStreakDay = (currentStreak % 7) + 1;
  } else if (lastClaimed === yesterday) {
    nextStreakDay = (currentStreak % 7) + 1;
  } else {
    // Nếu chưa điểm danh hôm nay và ngày cuối không phải hôm qua -> streak bị reset về ngày 1
    nextStreakDay = 1;
  }

  const rewardAmount = DAILY_REWARD_AMOUNTS[nextStreakDay - 1] || 5000;

  return {
    ...daily,
    currentStreak: claimedToday ? currentStreak : (lastClaimed === yesterday ? currentStreak : 0),
    claimedToday,
    canClaimToday,
    canClaim: canClaimToday,
    nextStreakDay,
    streakDay: nextStreakDay,
    nextRewardAmount: rewardAmount,
    rewardAmount,
    amount: rewardAmount
  };
}

/**
 * Khởi tạo hoặc lấy thông tin hồ sơ và ví của người chơi trên Firestore
 */
export async function getOrCreatePlayerWallet(user) {
  if (!user || !user.uid) return null;

  try {
    const playerRef = doc(db, 'players', user.uid);
    const snap = await getDoc(playerRef);

    if (snap.exists()) {
      const data = snap.data();
      // Cập nhật thông tin profile mới nhất nếu có thay đổi
      const updates = {};
      if (user.displayName && data.displayName !== user.displayName) updates.displayName = user.displayName;
      if (user.photoURL && data.avatarUrl !== user.photoURL) updates.avatarUrl = user.photoURL;
      if (user.email && data.email !== user.email) updates.email = user.email;
      updates.lastLoginAt = Date.now();

      let currentBal = typeof data.balance === 'number' ? data.balance : 0;
      let shouldSyncToFirestore = false;
      try {
        const stored = localStorage.getItem(`windhub_wallet_balance_${user.uid}`) || localStorage.getItem('windhub_dev_balance');
        if (stored && !isNaN(Number(stored))) {
          const sNum = Number(stored);
          if (sNum > currentBal) {
            currentBal = sNum;
            updates.balance = currentBal;
            shouldSyncToFirestore = true;
          }
        }
      } catch {}

      // Nếu trong Firestore chưa có trường balance, bổ sung ngay lập tức
      if (typeof data.balance !== 'number') {
        updates.balance = currentBal || 10000;
        currentBal = updates.balance;
        shouldSyncToFirestore = true;
      }

      if (Object.keys(updates).length > 0 || shouldSyncToFirestore) {
        updates.updatedAt = Date.now();
        await setDoc(playerRef, updates, { merge: true }).catch((err) => {
          if (err?.code === 'permission-denied') {
            notifyRulesWarningOnce();
          }
        });
      }
      if (data.dailyReward) {
        saveStoredDailyReward(user.uid, data.dailyReward);
      }
      try {
        localStorage.setItem(`windhub_wallet_balance_${user.uid}`, String(currentBal));
        localStorage.setItem('windhub_dev_balance', String(currentBal));
      } catch {}
      const identity = {
        uid: user.uid,
        email: user.email || data.email || '',
        googleSub: user.providerData?.[0]?.uid || data.googleSub || '',
        displayName: user.displayName || data.displayName || ''
      };
      const mergedSkins = saveStoredOwnedTankSkins(identity, [
        ...getStoredOwnedTankSkins(identity),
        ...(Array.isArray(data.ownedTankSkins) ? data.ownedTankSkins : []),
      ]);
      return { ...data, ...updates, balance: currentBal, ownedTankSkins: mergedSkins };
    }

    // Tài khoản mới: Tặng ngay 10,000 xu tân thủ khởi nghiệp
    const initialBalance = 10000;
    const now = Date.now();
    const newPlayerData = {
      userId: user.uid,
      googleSub: user.providerData?.[0]?.uid || user.uid,
      email: user.email || '',
      displayName: user.displayName || 'Người Chơi',
      avatarUrl: user.photoURL || '',
      balance: initialBalance,
      dailyReward: {
        currentStreak: 0,
        lastClaimedDate: '',
        updatedAt: now
      },
      stats: {
        totalBets: 0,
        totalBetAmount: 0,
        totalWon: 0,
        winCount: 0
      },
      createdAt: now,
      lastLoginAt: now
    };

    await setDoc(playerRef, newPlayerData);
    saveStoredDailyReward(user.uid, newPlayerData.dailyReward);
    try {
      localStorage.setItem(`windhub_wallet_balance_${user.uid}`, String(initialBalance));
      localStorage.setItem('windhub_dev_balance', String(initialBalance));
    } catch {}

    // Ghi nhật ký giao dịch đầu tiên
    try {
      const txCol = collection(db, 'players', user.uid, 'transactions');
      await addDoc(txCol, {
        id: `tx_init_${user.uid}_${now}`,
        type: 'INITIAL',
        amount: initialBalance,
        balanceAfter: initialBalance,
        description: 'Tặng vốn khởi nghiệp tân thủ 10,000 xu',
        createdAt: now
      });
    } catch {}

    return newPlayerData;
  } catch (err) {
    if (err?.code === 'permission-denied') {
      notifyRulesWarningOnce();
    } else {
      console.warn('[FirebaseWallet] Error accessing wallet in Firestore:', err?.message || err);
    }
    // Fallback ví cục bộ để người chơi không bị gián đoạn trải nghiệm
    let localBalance = 10000;
    try {
      const stored = localStorage.getItem(`windhub_wallet_balance_${user.uid}`) || localStorage.getItem('windhub_dev_balance');
      if (stored && !isNaN(Number(stored))) localBalance = Number(stored);
    } catch {}

    const storedDaily = getStoredDailyReward(user.uid) || {
      currentStreak: 0,
      lastClaimedDate: '',
      updatedAt: Date.now()
    };

    return {
      userId: user.uid,
      displayName: user.displayName || 'Người Chơi',
      email: user.email || '',
      avatarUrl: user.photoURL || '',
      balance: localBalance,
      dailyReward: storedDaily,
      stats: {
        totalBets: 0,
        totalBetAmount: 0,
        totalWon: 0,
        winCount: 0
      },
      isOfflineFallback: true
    };
  }
}

/**
 * Lắng nghe cập nhật số dư và ví theo thời gian thực (Real-time Firestore)
 */
export function subscribeToPlayerWallet(uid, callback) {
  if (!uid) return () => {};
  const playerRef = doc(db, 'players', uid);
  return onSnapshot(playerRef, (docSnap) => {
    if (docSnap.exists()) {
      const data = docSnap.data();
      callback({
        ...data,
        dailyReward: formatDailyRewardState(data.dailyReward)
      });
    }
  }, (err) => {
    if (err?.code === 'permission-denied') {
      notifyRulesWarningOnce();
    } else {
      console.warn('[FirebaseWallet] subscribe error:', err);
    }
  });
}

/**
 * Cộng xu vào ví người chơi (Atomic & Idempotent Firestore Transaction)
 */
export async function creditPlayerWallet(
  uid,
  amount,
  { type = 'PAYOUT', description = '', txId = null, baseBalance = null } = {}
) {
  if (!uid) throw new Error('Missing uid');
  const creditAmount = Math.max(0, parseInt(amount, 10) || 0);
  if (creditAmount === 0) return { success: true, balance: 0 };

  const playerRef = doc(db, 'players', uid);
  const finalTxId = txId || `tx_${type.toLowerCase()}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const txRef = doc(db, 'players', uid, 'transactions', finalTxId);

  try {
    return await runTransaction(db, async (transaction) => {
      const playerDoc = await transaction.get(playerRef);
      if (txId) {
        const existingTx = await transaction.get(txRef);
        if (existingTx.exists()) {
          const existingBalance = playerDoc.exists()
            ? Number(playerDoc.data().balance) || 0
            : Number(existingTx.data().balanceAfter) || creditAmount;
          return {
            success: true,
            balance: existingBalance,
            txId: finalTxId,
            idempotent: true
          };
        }
      }

      const now = Date.now();
      let newBalance;

      if (!playerDoc.exists()) {
        const initialBase = typeof baseBalance === 'number' ? Math.max(0, baseBalance) : 0;
        newBalance = initialBase + creditAmount;
        transaction.set(
          playerRef,
          {
            userId: uid,
            balance: newBalance,
            createdAt: now,
            updatedAt: now
          },
          { merge: true }
        );
      } else {
        const currentBalance = Number(playerDoc.data().balance) || 0;
        newBalance = currentBalance + creditAmount;
        transaction.update(playerRef, {
          balance: newBalance,
          updatedAt: now
        });
      }

      transaction.set(txRef, {
        id: finalTxId,
        type,
        amount: creditAmount,
        balanceAfter: newBalance,
        description: description || 'Cộng điểm ví',
        createdAt: now
      });

      try {
        localStorage.setItem(`windhub_wallet_balance_${uid}`, String(newBalance));
        localStorage.setItem('windhub_dev_balance', String(newBalance));
      } catch {
        // Ignore storage quota errors
      }

      return {
        success: true,
        balance: newBalance,
        txId: finalTxId
      };
    });
  } catch (err) {
    if (err?.code === 'permission-denied') {
      console.warn('[FirebaseWallet] Firestore permission-denied. Fallback sang local storage.');
      const fallbackBase =
        typeof baseBalance === 'number'
          ? Math.max(0, baseBalance)
          : Number(localStorage.getItem(`windhub_wallet_balance_${uid}`)) ||
            Number(localStorage.getItem('windhub_dev_balance')) ||
            0;
      const newBalance = fallbackBase + creditAmount;
      try {
        localStorage.setItem(`windhub_wallet_balance_${uid}`, String(newBalance));
        localStorage.setItem('windhub_dev_balance', String(newBalance));
      } catch {
        // Ignore storage quota errors
      }
      return { success: true, balance: newBalance };
    }
    throw err;
  }
}

/**
 * Trừ xu trong ví khi đặt cược (Atomic Firestore Transaction)
 */
export async function debitPlayerWallet(uid, amount, { type = 'BET', description = '', txId = null } = {}) {
  if (!uid) throw new Error('Missing uid');
  const debitAmount = Math.max(0, parseInt(amount, 10) || 0);
  if (debitAmount === 0) return { success: true, balance: 0 };

  const playerRef = doc(db, 'players', uid);

  try {
    return await runTransaction(db, async (transaction) => {
      const playerDoc = await transaction.get(playerRef);
      if (!playerDoc.exists()) {
        return { success: false, code: 'NOT_FOUND', message: 'Không tìm thấy ví người chơi.' };
      }

      const currentBalance = Number(playerDoc.data().balance) || 0;
      if (currentBalance < debitAmount) {
        return {
          success: false,
          code: 'INSUFFICIENT_BALANCE',
          balance: currentBalance,
          message: 'Số dư xu không đủ để thực hiện giao dịch.'
        };
      }

      const newBalance = currentBalance - debitAmount;
      const now = Date.now();

      transaction.update(playerRef, {
        balance: newBalance,
        updatedAt: now
      });

      const finalTxId = txId || `tx_bet_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const txRef = doc(db, 'players', uid, 'transactions', finalTxId);
      transaction.set(txRef, {
        id: finalTxId,
        type,
        amount: -debitAmount,
        balanceAfter: newBalance,
        description: description || 'Đặt cược',
        createdAt: now
      });

      try {
        localStorage.setItem(`windhub_wallet_balance_${uid}`, String(newBalance));
        localStorage.setItem('windhub_dev_balance', String(newBalance));
      } catch {}

      return {
        success: true,
        balance: newBalance,
        txId: finalTxId
      };
    });
  } catch (err) {
    if (err?.code === 'permission-denied') {
      console.warn('[FirebaseWallet] Firestore permission-denied trong debit. Fallback sang local storage.');
      const current = Number(localStorage.getItem(`windhub_wallet_balance_${uid}`)) || Number(localStorage.getItem('windhub_dev_balance')) || 0;
      if (current < debitAmount) {
        return {
          success: false,
          code: 'INSUFFICIENT_BALANCE',
          balance: current,
          message: 'Số dư xu không đủ.'
        };
      }
      const newBalance = current - debitAmount;
      try {
        localStorage.setItem(`windhub_wallet_balance_${uid}`, String(newBalance));
        localStorage.setItem('windhub_dev_balance', String(newBalance));
      } catch {}
      return { success: true, balance: newBalance };
    }
    throw err;
  }
}

/**
 * Điểm danh nhận thưởng 7 ngày chuẩn múi giờ Việt Nam (Atomic Firestore Transaction)
 */
export async function claimFirebaseDailyReward(uid) {
  if (!uid) throw new Error('Missing uid');
  const today = getVietnamDateString();
  const yesterday = getYesterdayVietnamDateString();

  // 1. Kiểm tra cache localStorage: Đã nhận hôm nay thì chặn ngay lập tức, chống lặp vô hạn khi reload web
  const cachedDaily = getStoredDailyReward(uid);
  if (cachedDaily && cachedDaily.lastClaimedDate === today) {
    return {
      success: false,
      code: 'ALREADY_CLAIMED',
      message: 'Hôm nay bạn đã điểm danh nhận quà rồi! Hãy quay lại vào ngày mai nhé.'
    };
  }

  const playerRef = doc(db, 'players', uid);

  try {
    const res = await runTransaction(db, async (transaction) => {
      const playerDoc = await transaction.get(playerRef);
      if (!playerDoc.exists()) {
        throw new Error('Player not found');
      }

      const data = playerDoc.data();
      const daily = data.dailyReward || {};
      const lastClaimed = daily.lastClaimedDate || cachedDaily?.lastClaimedDate || '';

      if (lastClaimed === today) {
        return {
          success: false,
          code: 'ALREADY_CLAIMED',
          message: 'Hôm nay bạn đã điểm danh nhận quà rồi! Hãy quay lại vào ngày mai nhé.'
        };
      }

      let nextStreak = 1;
      if (lastClaimed === yesterday) {
        nextStreak = ((daily.currentStreak || cachedDaily?.currentStreak || 0) % 7) + 1;
      } else {
        nextStreak = 1; // Bỏ lỡ một ngày -> reset streak về ngày 1
      }

      const rewardAmount = DAILY_REWARD_AMOUNTS[nextStreak - 1] || 5000;
      const currentBalance = Number(data.balance) || 0;
      const newBalance = currentBalance + rewardAmount;
      const now = Date.now();

      const updatedDailyReward = {
        currentStreak: nextStreak,
        lastClaimedDate: today,
        canClaimToday: false,
        claimedToday: true,
        rewardAmount,
        updatedAt: now
      };

      transaction.update(playerRef, {
        balance: newBalance,
        dailyReward: updatedDailyReward,
        updatedAt: now
      });

      const txId = `tx_daily_${uid}_${today}`;
      const txRef = doc(db, 'players', uid, 'transactions', txId);
      transaction.set(txRef, {
        id: txId,
        type: 'DAILY_REWARD',
        amount: rewardAmount,
        balanceAfter: newBalance,
        description: `Điểm danh Ngày ${nextStreak} (+${rewardAmount.toLocaleString()} xu)`,
        createdAt: now
      });

      return {
        success: true,
        amount: rewardAmount,
        streakDay: nextStreak,
        newBalance,
        dailyReward: formatDailyRewardState(updatedDailyReward)
      };
    });

    if (res && res.success) {
      saveStoredDailyReward(uid, {
        currentStreak: res.streakDay,
        lastClaimedDate: today,
        updatedAt: Date.now()
      });
      try {
        localStorage.setItem('windhub_dev_balance', String(res.newBalance));
      } catch {}
    }
    return res;
  } catch (err) {
    if (err?.code === 'permission-denied' || err?.message?.includes('permissions')) {
      console.warn('[FirebaseWallet] Firestore permission-denied. Fallback sang local storage.');
      const prevStreak = cachedDaily?.lastClaimedDate === yesterday ? (cachedDaily.currentStreak || 0) : 0;
      const nextStreak = (prevStreak % 7) + 1;
      const rewardAmount = DAILY_REWARD_AMOUNTS[nextStreak - 1] || 5000;

      const current = Number(localStorage.getItem('windhub_dev_balance')) || 10000;
      const newBalance = current + rewardAmount;
      try {
        localStorage.setItem('windhub_dev_balance', String(newBalance));
      } catch {}

      const localDaily = {
        currentStreak: nextStreak,
        lastClaimedDate: today,
        updatedAt: Date.now()
      };
      saveStoredDailyReward(uid, localDaily);

      return {
        success: true,
        amount: rewardAmount,
        streakDay: nextStreak,
        newBalance,
        dailyReward: formatDailyRewardState(localDaily)
      };
    }
    throw err;
  }
}

/**
 * Đặt số dư cụ thể (cho DevTools)
 */
export async function setPlayerBalanceInFirestore(uid, targetBalance) {
  if (!uid) return;
  const val = Math.max(0, parseInt(targetBalance, 10) || 0);
  const now = Date.now();
  try {
    localStorage.setItem(`windhub_wallet_balance_${uid}`, String(val));
    localStorage.setItem('windhub_dev_balance', String(val));
  } catch {}
  try {
    const playerRef = doc(db, 'players', uid);
    await setDoc(playerRef, {
      balance: val,
      updatedAt: now
    }, { merge: true });
    console.info(`[FirebaseWallet] Đã đồng bộ số dư ${val.toLocaleString()} xu lên Firestore thành công.`);
  } catch (err) {
    if (err?.code === 'permission-denied') {
      notifyRulesWarningOnce();
    } else {
      console.warn('[FirebaseWallet] setPlayerBalanceInFirestore error:', err?.message || err);
    }
  }
  return val;
}

/**
 * Lấy lịch sử giao dịch ví của người chơi từ Firestore
 */
export async function fetchPlayerTransactionsFromFirestore(uid, limitCount = 50) {
  if (!uid) return [];
  try {
    const txCol = collection(db, 'players', uid, 'transactions');
    const q = query(txCol, orderBy('createdAt', 'desc'), limit(limitCount));
    const querySnapshot = await getDocs(q);
    const list = [];
    querySnapshot.forEach((doc) => {
      list.push(doc.data());
    });
    return list;
  } catch (err) {
    console.warn('[FirebaseWallet] fetchTransactions error:', err);
    return [];
  }
}

/**
 * Chuẩn hóa mã Gift code (viết hoa, cắt khoảng trắng đầu/cuối)
 */
export function normalizeGiftCode(code) {
  if (!code || typeof code !== 'string') return '';
  return code.trim().toUpperCase();
}

/**
 * Kiểm tra tính hợp lệ và điều kiện nhận thưởng của Gift code
 */
export function validateGiftCodeEligibility(giftData, uid, code, playerRedeemedCodes = []) {
  if (!giftData) {
    return {
      valid: false,
      code: 'NOT_FOUND',
      message: `Mã gift code "${code}" không tồn tại hoặc đã hết hạn.`
    };
  }

  // 1. Kiểm tra trạng thái hoạt động (mặc định là true nếu không khai báo)
  if (giftData.isActive === false || giftData.status === 'inactive' || giftData.enabled === false) {
    return {
      valid: false,
      code: 'INACTIVE',
      message: 'Mã gift code này hiện đang tạm dừng áp dụng.'
    };
  }

  // 2. Kiểm tra thời hạn hết hạn (expiresAt: timestamp hoặc number)
  if (giftData.expiresAt) {
    let expTime = 0;
    if (typeof giftData.expiresAt === 'number') {
      expTime = giftData.expiresAt;
    } else if (typeof giftData.expiresAt.toMillis === 'function') {
      expTime = giftData.expiresAt.toMillis();
    } else if (typeof giftData.expiresAt.toDate === 'function') {
      expTime = giftData.expiresAt.toDate().getTime();
    } else {
      expTime = new Date(giftData.expiresAt).getTime();
    }

    if (expTime > 0 && Date.now() > expTime) {
      return {
        valid: false,
        code: 'EXPIRED',
        message: 'Mã gift code này đã hết hạn sử dụng.'
      };
    }
  }

  // 3. Mỗi user chỉ được nhập duy nhất 1 lần
  const usedBy = Array.isArray(giftData.usedBy)
    ? giftData.usedBy
    : (Array.isArray(giftData.usedUsers) ? giftData.usedUsers : []);

  if (uid && usedBy.includes(uid)) {
    return {
      valid: false,
      code: 'ALREADY_REDEEMED',
      message: 'Bạn đã sử dụng mã gift code này rồi! Mỗi tài khoản chỉ được nhập 1 lần.'
    };
  }

  const redeemedList = Array.isArray(playerRedeemedCodes) ? playerRedeemedCodes : [];
  if (redeemedList.includes(code)) {
    return {
      valid: false,
      code: 'ALREADY_REDEEMED',
      message: 'Bạn đã sử dụng mã gift code này rồi! Mỗi tài khoản chỉ được nhập 1 lần.'
    };
  }

  // 4. Kiểm tra giới hạn số lượt sử dụng toàn hệ thống (nếu có maxUses)
  if (typeof giftData.maxUses === 'number' && giftData.maxUses > 0 && usedBy.length >= giftData.maxUses) {
    return {
      valid: false,
      code: 'MAX_USES_REACHED',
      message: 'Mã gift code này đã hết lượt nhận (đã đạt số lượng giới hạn).'
    };
  }

  // 5. Kiểm tra mức thưởng cấu hình trong Firestore (hỗ trợ reward, amount, points, coins, value)
  const rewardAmount = Math.max(0, parseInt(giftData.reward ?? giftData.amount ?? giftData.points ?? giftData.coins ?? giftData.value ?? 0, 10));
  if (rewardAmount <= 0) {
    return {
      valid: false,
      code: 'INVALID_REWARD',
      message: 'Mã gift code này chưa được cấu hình mức thưởng xu trong hệ thống.'
    };
  }

  return {
    valid: true,
    rewardAmount,
    giftData
  };
}

/**
 * Xử lý nhập Gift code và cộng xu vào tài khoản người chơi (Atomic Firestore Transaction)
 * Đảm bảo mỗi user chỉ được nhận duy nhất 1 lần trên mỗi mã.
 */
export async function redeemFirebaseGiftCode(uid, rawCode) {
  if (!uid) {
    return {
      success: false,
      code: 'AUTH_REQUIRED',
      message: 'Vui lòng đăng nhập tài khoản Google để nhập gift code.'
    };
  }

  const normalizedCode = normalizeGiftCode(rawCode);
  if (!normalizedCode) {
    return {
      success: false,
      code: 'EMPTY_CODE',
      message: 'Vui lòng nhập mã gift code.'
    };
  }

  try {
    // 1. Tìm kiếm Gift code trong Firestore:
    // Thử collection 'giftcodes' với Document ID là mã viết hoa
    let giftRef = doc(db, 'giftcodes', normalizedCode);
    let giftSnap = await getDoc(giftRef);

    // Nếu không thấy, thử tìm với mã gốc (trường hợp admin đặt mã chữ thường)
    if (!giftSnap.exists() && rawCode.trim() !== normalizedCode) {
      giftRef = doc(db, 'giftcodes', rawCode.trim());
      giftSnap = await getDoc(giftRef);
    }

    // Nếu không thấy, thử collection 'gift_codes'
    if (!giftSnap.exists()) {
      giftRef = doc(db, 'gift_codes', normalizedCode);
      giftSnap = await getDoc(giftRef);
    }

    // Nếu vẫn không thấy, thử query trường 'code' trong collection 'giftcodes'
    if (!giftSnap.exists()) {
      try {
        const q = query(collection(db, 'giftcodes'), where('code', '==', normalizedCode), limit(1));
        const querySnap = await getDocs(q);
        if (!querySnap.empty) {
          giftSnap = querySnap.docs[0];
          giftRef = giftSnap.ref;
        }
      } catch {}
    }

    if (!giftSnap.exists()) {
      return {
        success: false,
        code: 'NOT_FOUND',
        message: `Mã gift code "${normalizedCode}" không tồn tại hoặc đã hết hạn.`
      };
    }

    const giftData = giftSnap.data();

    // 2. Đọc thông tin ví của người chơi từ Firestore
    const playerRef = doc(db, 'players', uid);
    const playerSnap = await getDoc(playerRef);
    const playerData = playerSnap.exists() ? playerSnap.data() : {};
    const playerRedeemedCodes = Array.from(
      new Set([
        ...(Array.isArray(playerData.redeemedGiftcodes) ? playerData.redeemedGiftcodes : []),
        ...getStoredRedeemedGiftcodes(uid)
      ])
    );

    // 3. Kiểm tra tính hợp lệ trước khi bắt đầu transaction
    const check = validateGiftCodeEligibility(giftData, uid, normalizedCode, playerRedeemedCodes);
    if (!check.valid) {
      return {
        success: false,
        code: check.code,
        message: check.message
      };
    }

    const rewardAmount = check.rewardAmount;

    // 4. Thực thi Transaction đảm bảo nguyên tử (Atomic Update)
    return await runTransaction(db, async (transaction) => {
      const freshGiftDoc = await transaction.get(giftRef);
      const freshPlayerDoc = await transaction.get(playerRef);

      if (!freshGiftDoc.exists()) {
        return {
          success: false,
          code: 'NOT_FOUND',
          message: 'Mã gift code không tồn tại.'
        };
      }

      const freshGiftData = freshGiftDoc.data();
      const freshPlayerData = freshPlayerDoc.exists() ? freshPlayerDoc.data() : {};

      // Kiểm tra lại lần 2 bên trong Transaction chống Race Condition
      const freshCheck = validateGiftCodeEligibility(
        freshGiftData,
        uid,
        normalizedCode,
        freshPlayerData.redeemedGiftcodes || []
      );

      if (!freshCheck.valid) {
        return {
          success: false,
          code: freshCheck.code,
          message: freshCheck.message
        };
      }

      const currentBalance = Number(freshPlayerData.balance) || 0;
      const newBalance = currentBalance + rewardAmount;
      const now = Date.now();

      const existingUsedBy = Array.isArray(freshGiftData.usedBy) ? freshGiftData.usedBy : [];
      const updatedUsedBy = [...existingUsedBy, uid];

      const existingPlayerRedeemed = Array.isArray(freshPlayerData.redeemedGiftcodes) ? freshPlayerData.redeemedGiftcodes : [];
      const updatedPlayerRedeemed = [...existingPlayerRedeemed, normalizedCode];

      // Ghi nhận mã đã được sử dụng bởi user này
      transaction.update(giftRef, {
        usedBy: updatedUsedBy,
        usedCount: (Number(freshGiftData.usedCount) || 0) + 1,
        lastUsedAt: now
      });

      // Cộng xu vào ví và lưu lịch sử mã đã nhập của user
      transaction.set(playerRef, {
        balance: newBalance,
        redeemedGiftcodes: updatedPlayerRedeemed,
        updatedAt: now
      }, { merge: true });

      // Ghi lịch sử giao dịch vào sổ cái
      const txId = `tx_gift_${uid}_${normalizedCode}_${now}`;
      const txRef = doc(db, 'players', uid, 'transactions', txId);
      transaction.set(txRef, {
        id: txId,
        type: 'GIFT_CODE',
        code: normalizedCode,
        amount: rewardAmount,
        balanceAfter: newBalance,
        description: `Nhập Giftcode: ${normalizedCode} (+${rewardAmount.toLocaleString()} xu)`,
        createdAt: now
      });

      try {
        localStorage.setItem(`windhub_wallet_balance_${uid}`, String(newBalance));
        localStorage.setItem('windhub_dev_balance', String(newBalance));
      } catch {}

      return {
        success: true,
        code: normalizedCode,
        rewardAmount,
        newBalance,
        message: `🎉 Chúc mừng bạn! Nhập mã ${normalizedCode} thành công, nhận ngay +${rewardAmount.toLocaleString()} xu!`
      };
    });
  } catch (err) {
    if (err?.code === 'permission-denied') {
      console.warn(
        '%c[FirebaseWallet] Firestore permission-denied khi nhập giftcode.\n' +
        '👉 Để hoàn tất, mở: https://console.firebase.google.com/project/windhub1407/firestore/rules\n' +
        '   Và thêm rule:\n' +
        '   match /giftcodes/{code} { allow read, write: if true; }',
        'color: #f59e0b; font-weight: bold;'
      );
      return {
        success: false,
        code: 'PERMISSION_DENIED',
        message: 'Lỗi phân quyền Firestore. Vui lòng cấp quyền cho collection "giftcodes" trong Firestore Rules.'
      };
    }
    console.error('[FirebaseWallet] redeemGiftCode error:', err);
    return {
      success: false,
      code: 'ERROR',
      message: err.message || 'Lỗi hệ thống khi nhập gift code. Vui lòng thử lại sau.'
    };
  }
}

/**
 * Mở khóa Chiến Xa (Tank Skin) trong WindTank bằng Ví Xu WindHub.
 * Yêu cầu có kết nối mạng khi mua; sau khi mở khóa sẽ đồng bộ lên Firestore + lưu xuống LocalStorage
 * để người chơi có thể sử dụng Chiến Xa hoàn toàn Offline 100%.
 */
export async function purchaseWindTankSkinInFirestore(uid, skinId, skinName, costXu) {
  if (!uid) {
    return {
      success: false,
      code: 'AUTH_REQUIRED',
      message: 'Vui lòng đăng nhập tài khoản trên WindHub để mua Chiến Xa!'
    };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      success: false,
      code: 'OFFLINE',
      message: 'Cần kết nối mạng để xác thực mua Chiến Xa mới. Các xe đã mua vẫn dùng Offline bình thường!'
    };
  }

  const normalizedCost = Math.max(0, Math.round(Number(costXu) || 0));
  const localOwned = getStoredOwnedTankSkins(uid);
  if (skinId === 'classic' || localOwned.includes(skinId)) {
    return {
      success: true,
      alreadyOwned: true,
      ownedSkins: saveStoredOwnedTankSkins(uid, [...localOwned, skinId]),
      message: `Đã sở hữu ${skinName}!`
    };
  }

  const playerRef = doc(db, 'players', uid);

  try {
    return await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(playerRef);
      const data = snap.exists() ? snap.data() : {};
      let currentBalance = typeof data.balance === 'number' ? data.balance : 0;
      try {
        const stored = localStorage.getItem(`windhub_wallet_balance_${uid}`) || localStorage.getItem('windhub_dev_balance');
        if (stored && !isNaN(Number(stored))) {
          currentBalance = Math.max(currentBalance, Number(stored));
        }
      } catch {}

      const cloudSkins = Array.isArray(data.ownedTankSkins) ? data.ownedTankSkins : [];
      const combinedOwned = Array.from(new Set(['classic', ...localOwned, ...cloudSkins]));
      if (combinedOwned.includes(skinId)) {
        const synced = saveStoredOwnedTankSkins(uid, combinedOwned);
        return {
          success: true,
          alreadyOwned: true,
          newBalance: currentBalance,
          ownedSkins: synced,
          message: `Chiến Xa ${skinName} đã có sẵn trong kho của bạn!`
        };
      }

      if (currentBalance < normalizedCost) {
        return {
          success: false,
          code: 'INSUFFICIENT_FUNDS',
          newBalance: currentBalance,
          ownedSkins: combinedOwned,
          message: `Không đủ Xu! Cần ${normalizedCost.toLocaleString()} Xu (hiện có ${currentBalance.toLocaleString()} Xu).`
        };
      }

      const newBalance = currentBalance - normalizedCost;
      const nextOwned = Array.from(new Set([...combinedOwned, skinId]));
      const now = Date.now();

      transaction.set(playerRef, {
        balance: newBalance,
        ownedTankSkins: nextOwned,
        updatedAt: now
      }, { merge: true });

      const txId = `tx_skin_${uid}_${skinId}_${now}`;
      const txRef = doc(db, 'players', uid, 'transactions', txId);
      transaction.set(txRef, {
        id: txId,
        type: 'SKIN_PURCHASE',
        skinId,
        amount: -normalizedCost,
        balanceAfter: newBalance,
        description: `Mở khóa Chiến Xa WindTank: ${skinName} (-${normalizedCost.toLocaleString()} xu)`,
        createdAt: now
      });

      try {
        localStorage.setItem(`windhub_wallet_balance_${uid}`, String(newBalance));
        localStorage.setItem('windhub_dev_balance', String(newBalance));
      } catch {}
      const persistedSkins = saveStoredOwnedTankSkins(uid, nextOwned);

      return {
        success: true,
        skinId,
        costXu: normalizedCost,
        newBalance,
        ownedSkins: persistedSkins,
        message: `🎉 Đã mở khóa ${skinName}! Đã lưu vào kho Offline vĩnh viễn.`
      };
    });
  } catch (err) {
    if (err?.code === 'permission-denied') {
      notifyRulesWarningOnce();
      let currentBalance = 0;
      try {
        const stored = localStorage.getItem(`windhub_wallet_balance_${uid}`) || localStorage.getItem('windhub_dev_balance');
        if (stored && !isNaN(Number(stored))) currentBalance = Number(stored);
      } catch {}
      if (currentBalance < normalizedCost) {
        return {
          success: false,
          code: 'INSUFFICIENT_FUNDS',
          newBalance: currentBalance,
          ownedSkins: localOwned,
          message: `Không đủ Xu! Cần ${normalizedCost.toLocaleString()} Xu (hiện có ${currentBalance.toLocaleString()} Xu).`
        };
      }
      const newBalance = currentBalance - normalizedCost;
      try {
        localStorage.setItem(`windhub_wallet_balance_${uid}`, String(newBalance));
        localStorage.setItem('windhub_dev_balance', String(newBalance));
      } catch {}
      const persistedSkins = saveStoredOwnedTankSkins(uid, [...localOwned, skinId]);
      return {
        success: true,
        skinId,
        costXu: normalizedCost,
        newBalance,
        ownedSkins: persistedSkins,
        message: `🎉 Đã mở khóa ${skinName}! Đã lưu vào kho Offline vĩnh viễn.`
      };
    }

    return {
      success: false,
      code: 'ERROR',
      message: err?.message || 'Lỗi kết nối khi mở khóa Chiến Xa. Vui lòng thử lại!'
    };
  }
}



