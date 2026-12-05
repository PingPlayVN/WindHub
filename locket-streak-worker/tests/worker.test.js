// locket-streak-worker/tests/worker.test.js
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { bytesToBase64Url, decryptJsonPayload, encryptJsonPayload, maskEmail } from '../src/crypto.js';
import { fromFirestoreFields, toFirestoreFields } from '../src/firestore.js';
import { createWorkerHandler } from '../src/index.js';
import { clearCelebrityCatalogCache } from '../src/locketCelebrity.js';
import { getBlackSquareWebpBytes, md5Hex } from '../src/locketStreak.js';
import { createNodeHttpServer } from '../src/server.js';
import { buildStreakTicketSvg, renderWindHubStreakTicketWebp } from '../src/streakCardRenderer.js';

function makeMockFirebaseJwt({ sub = 'windhub_user_1', email = 'user@windhub.app' } = {}) {
  const enc = new TextEncoder();
  const header = bytesToBase64Url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const payload = bytesToBase64Url(
    enc.encode(
      JSON.stringify({
        iss: 'mock_firebase_auth',
        sub,
        email,
        name: 'WindHub Tester',
      }),
    ),
  );
  return `${header}.${payload}.mock_sig`;
}

test('AES-256-GCM encryptJsonPayload / decryptJsonPayload round-trip & tamper detection', async () => {
  const secret = 'super-strong-test-secret-2026';
  const input = {
    email: 'tester@locket.app',
    refreshToken: 'refresh_abc_123',
    localId: 'locket_uid_999',
  };

  const box = await encryptJsonPayload(input, secret);
  assert.ok(box.startsWith('v1.'));
  assert.equal(box.includes('refresh_abc_123'), false, 'Ciphertext must not leak plaintext refreshToken');
  assert.equal(box.includes('tester@locket.app'), false, 'Ciphertext must not leak plaintext email');

  const decrypted = await decryptJsonPayload(box, secret);
  assert.deepEqual(decrypted, input);

  await assert.rejects(() => decryptJsonPayload(box, 'wrong-secret-key'), 'Wrong key must fail decryption');
  assert.equal(maskEmail('abcdef@gmail.com'), 'ab***f@gmail.com');
});

test('Firestore fields serialization round-trip preserves types', () => {
  const raw = {
    locketUid: 'uid_1',
    streakEnabled: true,
    retryCount: 2,
    note: null,
  };
  const fsFields = toFirestoreFields(raw);
  assert.deepEqual(fromFirestoreFields(fsFields), raw);
});

test('Worker /api/locket/login -> /status -> /logout encrypts & stores credentials in Firestore without leaking secrets', async () => {
  const firestoreMemory = new Map();

  const mockFetch = async (url, options = {}) => {
    const href = String(url);
    // 1. Locket verifyPassword
    if (href.includes('verifyPassword')) {
      const body = JSON.parse(options.body);
      if (body.password !== 'correct-pass') {
        return new Response(JSON.stringify({ error: { message: 'INVALID_PASSWORD' } }), { status: 400 });
      }
      return new Response(
        JSON.stringify({
          localId: 'locket_uid_777',
          email: body.email,
          displayName: 'Dio Locket',
          idToken: 'locket_id_token_xyz',
          refreshToken: 'locket_refresh_secret_999',
          expiresIn: '3600',
        }),
        { status: 200 },
      );
    }

    // 2. Locket user profile lookup
    if (href.includes('projects/locket-4252a/databases/(default)/documents/users/locket_uid_777')) {
      return new Response(
        JSON.stringify({
          fields: {
            username: { stringValue: 'diolocket' },
            first_name: { stringValue: 'Dio' },
            last_name: { stringValue: 'Nguyen' },
            profile_picture_url: { stringValue: 'https://cdn.example.com/avatar.jpg' },
          },
        }),
        { status: 200 },
      );
    }

    // 3. WindHub Firestore documents/locket_streak_accounts/{uid}
    if (href.includes('projects/windhub1407/databases/(default)/documents/locket_streak_accounts/')) {
      const docKey = href.split('/').pop();
      if (options.method === 'PATCH') {
        const parsed = JSON.parse(options.body);
        firestoreMemory.set(docKey, { fields: parsed.fields });
        return new Response(JSON.stringify({ fields: parsed.fields }), { status: 200 });
      }
      if (options.method === 'GET') {
        const stored = firestoreMemory.get(docKey);
        if (!stored) return new Response('Not found', { status: 404 });
        return new Response(JSON.stringify(stored), { status: 200 });
      }
      if (options.method === 'DELETE') {
        firestoreMemory.delete(docKey);
        return new Response('{}', { status: 200 });
      }
    }

    return new Response('Unhandled mock URL', { status: 500 });
  };

  const env = {
    ALLOW_MOCK_AUTH: 'true',
    ENCRYPTION_SECRET: 'worker-encryption-secret-key-2026',
    LOCKET_FIREBASE_API_KEY: 'AIzaSyFakeLocketKey',
    WINDHUB_FIREBASE_PROJECT_ID: 'windhub1407',
  };

  const handler = createWorkerHandler(mockFetch);
  const windhubJwt = makeMockFirebaseJwt();

  // Bad Locket password -> 401
  const badLogin = await handler(
    new Request('https://worker.test/api/locket/login', {
      method: 'POST',
      headers: { Authorization: `Bearer ${windhubJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@locket.app', password: 'wrong' }),
    }),
    env,
  );
  assert.equal(badLogin.status, 401);

  // Valid Locket login -> 200 + encrypted in Firestore
  const okLogin = await handler(
    new Request('https://worker.test/api/locket/login', {
      method: 'POST',
      headers: { Authorization: `Bearer ${windhubJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'test@locket.app',
        password: 'correct-pass',
        scheduleTime: '21:30',
        savePassword: true,
      }),
    }),
    env,
  );
  assert.equal(okLogin.status, 200);
  const loginJson = await okLogin.json();
  assert.equal(loginJson.connected, true);
  assert.equal(loginJson.account.username, 'diolocket');
  assert.equal(loginJson.account.scheduleTime, '21:30');
  assert.equal(loginJson.account.encryptedCredentials, undefined, 'Response must not expose ciphertext');
  assert.equal(loginJson.account.refreshToken, undefined, 'Response must not expose refreshToken');

  const storedRaw = firestoreMemory.get('windhub_user_1');
  assert.ok(storedRaw, 'Document must be stored in WindHub Firestore');
  const encryptedStr = storedRaw.fields.encryptedCredentials.stringValue;
  assert.equal(encryptedStr.includes('correct-pass'), false);
  assert.equal(encryptedStr.includes('locket_refresh_secret_999'), false);

  const decrypted = await decryptJsonPayload(encryptedStr, env.ENCRYPTION_SECRET);
  assert.equal(decrypted.refreshToken, 'locket_refresh_secret_999');
  assert.equal(decrypted.password, 'correct-pass');

  // Status check -> 200
  const statusRes = await handler(
    new Request('https://worker.test/api/locket/status', {
      method: 'GET',
      headers: { Authorization: `Bearer ${windhubJwt}` },
    }),
    env,
  );
  const statusJson = await statusRes.json();
  assert.equal(statusJson.connected, true);
  assert.equal(statusJson.account.displayName, 'Dio Nguyen');

  // Logout -> 200 & removed from Firestore
  const logoutRes = await handler(
    new Request('https://worker.test/api/locket/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${windhubJwt}` },
    }),
    env,
  );
  assert.equal(logoutRes.status, 200);
  assert.equal(firestoreMemory.has('windhub_user_1'), false);
});

test('Node HTTP server adapter (for Render Free Tier) serves /health over real HTTP', async () => {
  const server = createNodeHttpServer({
    env: { ENCRYPTION_SECRET: 'test-secret-123456' },
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const rootRes = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(rootRes.status, 200);
    const rootJson = await rootRes.json();
    assert.equal(rootJson.ok, true);

    const headRes = await fetch(`http://127.0.0.1:${port}/`, { method: 'HEAD' });
    assert.equal(headRes.status, 200);

    const res = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.service, 'locket-streak-worker');
    assert.equal(json.configured.encryptionSecret, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('WindHub Streak Ticket SVG & 1080x1080 WebP renderer produces valid branded card', async () => {
  const svg = buildStreakTicketSvg({
    username: 'pingplay',
    streakCount: 7,
    scheduleTime: '20:30',
    siteUrl: 'https://windhub.vercel.app/extensions',
  });
  assert.ok(svg.includes('@pingplay'));
  assert.ok(svg.includes('WindHub'));
  assert.ok(svg.includes('CHECK-IN #7'));
  assert.ok(svg.includes('20:30'));
  assert.ok(svg.includes('windhub.vercel.app'));

  const webp = await renderWindHubStreakTicketWebp({
    username: 'pingplay',
    streakCount: 7,
    scheduleTime: '20:30',
    siteUrl: 'https://windhub.vercel.app/extensions',
  });
  assert.equal(Buffer.from(webp.slice(0, 4)).toString('ascii'), 'RIFF');
  assert.equal(Buffer.from(webp.slice(8, 12)).toString('ascii'), 'WEBP');
  assert.ok(webp.byteLength > 5000, `Expected rich ticket WebP > 5KB, got ${webp.byteLength}`);
});

test('Black-image streak poster: valid RIFF WEBP, MD5 parity, config update & post-now flow', async () => {
  const bytes = getBlackSquareWebpBytes();
  assert.equal(Buffer.from(bytes.slice(0, 4)).toString('ascii'), 'RIFF');
  assert.equal(Buffer.from(bytes.slice(8, 12)).toString('ascii'), 'WEBP');
  const nodeMd5 = crypto.createHash('md5').update(bytes).digest('hex');
  assert.equal(md5Hex(bytes), nodeMd5, 'Pure-JS MD5 must match Node crypto MD5');

  const env = {
    ALLOW_MOCK_AUTH: 'true',
    ENCRYPTION_SECRET: 'streak-test-secret-2026',
    WINDHUB_FIREBASE_PROJECT_ID: 'windhub1407',
  };
  const windhubJwt = makeMockFirebaseJwt({ sub: 'wh_streak_user' });
  const encryptedCredentials = await encryptJsonPayload(
    {
      email: 'streak@locket.app',
      localId: 'locket_999',
      refreshToken: 'locket_rt_abc',
    },
    env.ENCRYPTION_SECRET,
  );

  const firestoreDocs = new Map([
    [
      'wh_streak_user',
      {
        fields: toFirestoreFields({
          windhubUid: 'wh_streak_user',
          locketUid: 'locket_999',
          locketEmailMasked: 'st***k@locket.app',
          username: 'blackstreak',
          displayName: 'Black Streak',
          encryptedCredentials,
          scheduleTime: '20:00',
          timezone: 'Asia/Ho_Chi_Minh',
          streakEnabled: true,
          isPrivate: true,
          autoDelete: false,
        }),
      },
    ],
  ]);

  let postedPayload = null;
  let deletedMomentUid = '';

  const mockFetch = async (url, options = {}) => {
    const href = String(url);
    if (href.includes('securetoken.googleapis.com/v1/token')) {
      return new Response(
        JSON.stringify({ id_token: 'fresh_locket_id_token', refresh_token: 'locket_rt_abc', user_id: 'locket_999' }),
        { status: 200 },
      );
    }
    if (href.includes('firebasestorage.googleapis.com/v0/b/locket-img/o/')) {
      return new Response(null, {
        status: 200,
        headers: { 'X-Goog-Upload-URL': 'https://upload.example.test/put-black-webp' },
      });
    }
    if (href === 'https://upload.example.test/put-black-webp') {
      const uploaded = Buffer.from(options.body);
      assert.equal(uploaded.slice(0, 4).toString('ascii'), 'RIFF');
      assert.equal(uploaded.slice(8, 12).toString('ascii'), 'WEBP');
      assert.ok(uploaded.byteLength > 5000, 'Uploaded streak card must be the rendered WindHub ticket WebP');
      return new Response(JSON.stringify({ downloadTokens: 'dl_tok_123' }), { status: 200 });
    }
    if (href.endsWith('/postMomentV2')) {
      postedPayload = JSON.parse(options.body);
      return new Response(
        JSON.stringify({ result: { status: 200, data: { canonical_uid: 'moment_black_001' } } }),
        { status: 200 },
      );
    }
    if (href.endsWith('/deleteMomentV2')) {
      deletedMomentUid = JSON.parse(options.body)?.data?.moment_uid || '';
      return new Response(JSON.stringify({ result: { status: 200 } }), { status: 200 });
    }
    if (href.includes('documents/locket_streak_accounts/')) {
      const key = decodeURIComponent(href.split('/').pop());
      if (options.method === 'GET') {
        const d = firestoreDocs.get(key);
        return d ? new Response(JSON.stringify(d), { status: 200 }) : new Response('Not found', { status: 404 });
      }
      if (options.method === 'PATCH') {
        const parsed = JSON.parse(options.body);
        firestoreDocs.set(key, { fields: parsed.fields });
        return new Response(JSON.stringify({ fields: parsed.fields }), { status: 200 });
      }
    }
    return new Response('Unhandled URL', { status: 500 });
  };

  const handler = createWorkerHandler(mockFetch);

  // 1. Update streak config (enable autoDelete + change time)
  const cfgRes = await handler(
    new Request('https://worker.test/api/locket/streak/config', {
      method: 'POST',
      headers: { Authorization: `Bearer ${windhubJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ streakEnabled: true, scheduleTime: '22:15', isPrivate: true, autoDelete: true }),
    }),
    env,
  );
  assert.equal(cfgRes.status, 200);
  const cfgJson = await cfgRes.json();
  assert.equal(cfgJson.account.scheduleTime, '22:15');
  assert.equal(cfgJson.account.autoDelete, true);

  // 2. Post black image immediately
  const postRes = await handler(
    new Request('https://worker.test/api/locket/streak/post-now', {
      method: 'POST',
      headers: { Authorization: `Bearer ${windhubJwt}` },
    }),
    env,
  );
  assert.equal(postRes.status, 200);
  const postJson = await postRes.json();
  assert.equal(postJson.ok, true);
  assert.equal(postJson.momentId, 'moment_black_001');
  assert.equal(postJson.deletedAfterPost, true);
  assert.equal(postJson.account.lastPostStatus, 'success');
  assert.equal(postedPayload.data.sent_to_self_only, true);
  assert.ok(/^[a-f0-9]{32}$/.test(postedPayload.data.md5));
  assert.equal(deletedMomentUid, 'moment_black_001');

  // 3. UptimeRobot GET cron endpoint with ?key=
  const badCron = await handler(
    new Request('https://worker.test/api/locket/streak/cron?key=wrong', { method: 'GET' }),
    { ...env, CRON_SECRET: 'my-uptime-secret' },
  );
  assert.equal(badCron.status, 401);
});

test('Celebrity endpoints: scan account celebrities, lookup by username & add-friend flow', async () => {
  let sentFriendUid = '';
  const mockFetch = async (url, options = {}) => {
    const u = String(url);
    if (u.includes('verifyPassword')) {
      return new Response(
        JSON.stringify({
          localId: 'owner_uid_123',
          email: 'owner@locket.cam',
          idToken: 'fresh_locket_id_token',
          refreshToken: 'fresh_locket_refresh_token',
        }),
        { status: 200 },
      );
    }
    if (u.endsWith('/documents/users/owner_uid_123')) {
      return new Response(
        JSON.stringify({
          fields: {
            username: { stringValue: 'phongwindhub' },
            first_name: { stringValue: 'Gia' },
            last_name: { stringValue: 'Phong' },
          },
        }),
        { status: 200 },
      );
    }
    if (u.includes('users/owner_uid_123:runQuery')) {
      const parsed = JSON.parse(options.body);
      const col = parsed.structuredQuery.from[0].collectionId;
      if (col === 'friends') {
        return new Response(
          JSON.stringify([
            {
              document: {
                name: 'projects/locket-4252a/databases/(default)/documents/users/owner_uid_123/friends/celeb_uid_01',
                fields: {
                  user: { stringValue: 'celeb_uid_01' },
                  celebrity: { booleanValue: true },
                },
                createTime: '2026-10-01T10:00:00Z',
              },
            },
            {
              document: {
                name: 'projects/locket-4252a/databases/(default)/documents/users/owner_uid_123/friends/normal_uid_02',
                fields: {
                  user: { stringValue: 'normal_uid_02' },
                  celebrity: { booleanValue: false },
                },
                createTime: '2026-10-02T10:00:00Z',
              },
            },
          ]),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (u.endsWith('/fetchUserV2')) {
      const parsed = JSON.parse(options.body);
      const target = parsed.data.user_uid;
      if (target === 'celeb_uid_01') {
        return new Response(
          JSON.stringify({
            result: {
              status: 200,
              data: {
                uid: 'celeb_uid_01',
                username: 'vucattuongofficial',
                first_name: 'Vũ Cát',
                last_name: 'Tường',
                profile_picture_url: 'https://firebasestorage.googleapis.com/v0/b/locket-img/o/avatar.webp',
                celebrity: true,
                badge: 'locket_gold',
                friendship_status: 'friends',
                celebrity_data: { friend_count: 4200, max_friends: 5000 },
              },
            },
          }),
          { status: 200 },
        );
      }
      if (target === 'celeb_uid_99') {
        return new Response(
          JSON.stringify({
            result: {
              status: 200,
              data: {
                uid: 'celeb_uid_99',
                username: 'low.ggg',
                first_name: 'Low',
                last_name: 'G',
                celebrity: true,
                friendship_status: sentFriendUid === 'celeb_uid_99' ? 'follower-waitlist' : 'none',
                celebrity_data: { friend_count: 4990, max_friends: 5000 },
              },
            },
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          result: {
            status: 200,
            data: {
              uid: target,
              username: 'normalfriend',
              first_name: 'Bạn',
              last_name: 'Thường',
              celebrity: false,
            },
          },
        }),
        { status: 200 },
      );
    }
    if (u.endsWith('/getUserByUsername')) {
      return new Response(
        JSON.stringify({
          result: {
            status: 200,
            data: {
              uid: 'celeb_uid_99',
              username: 'low.ggg',
              first_name: 'Low',
              last_name: 'G',
              celebrity: true,
              friendship_status: 'none',
              celebrity_data: { friend_count: 4990, max_friends: 5000 },
            },
          },
        }),
        { status: 200 },
      );
    }
    if (u.includes('locket.cam/low.ggg')) {
      return new Response(
        '<a href="https://locket.page.link/?link=https%3A%2F%2Flocket.camera%2Finvites%2Fceleb_uid_990000000000000000abcdef123456">Open</a>',
        { status: 200 },
      );
    }
    if (u.endsWith('/sendFriendRequestV2') || u.endsWith('/sendFriendRequest')) {
      const parsed = JSON.parse(options.body);
      sentFriendUid = parsed.data.user_uid;
      return new Response(JSON.stringify({ result: { status: 200 } }), { status: 200 });
    }
    return new Response('Unhandled URL: ' + u, { status: 500 });
  };

  const handler = createWorkerHandler(mockFetch);

  // 1. Scan account celebrities using direct email/password
  const scanRes = await handler(
    new Request('https://worker.test/api/locket/celebrities/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'owner@locket.cam', password: 'secret' }),
    }),
    {},
  );
  assert.equal(scanRes.status, 200);
  const scanJson = await scanRes.json();
  assert.equal(scanJson.ok, true);
  assert.equal(scanJson.owner.totalFriends, 2);
  assert.equal(scanJson.owner.celebrityCount, 1);
  assert.equal(scanJson.celebrities.length, 1);
  assert.equal(scanJson.celebrities[0].username, 'vucattuongofficial');
  assert.ok(scanJson.celebrities[0].avatarUrl.startsWith('https://cdn.locketcamera.com/'));
  assert.equal(scanJson.locketRefreshToken, 'fresh_locket_refresh_token');

  // 2. Lookup celebrity by @username
  const lookupRes = await handler(
    new Request('https://worker.test/api/locket/celebrities/lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'owner@locket.cam', password: 'secret', query: '@low.ggg' }),
    }),
    {},
  );
  assert.equal(lookupRes.status, 200);
  const lookupJson = await lookupRes.json();
  assert.equal(lookupJson.user.uid, 'celeb_uid_99');
  assert.equal(lookupJson.user.hasSlot, true);

  // 3. Send friend/follow request to celebrity
  const addRes = await handler(
    new Request('https://worker.test/api/locket/celebrities/add-friend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'owner@locket.cam',
        password: 'secret',
        targetUid: 'celeb_uid_99',
        username: 'low.ggg',
      }),
    }),
    {},
  );
  assert.equal(addRes.status, 200);
  const addJson = await addRes.json();
  assert.equal(addJson.requestSent, true);
  assert.equal(addJson.friendshipStatus, 'follower-waitlist');
});

test('Firestore Celebrity Catalog: batch auto-seed 112 items, RAM cache & auto-save discovered celebrity', async () => {
  clearCelebrityCatalogCache();

  const firestoreCelebDocs = new Map();
  let commitBatchCount = 0;
  let listQueryCount = 0;

  const windhubJwt = makeMockFirebaseJwt({ sub: 'wh_celeb_admin' });
  const env = {
    ALLOW_MOCK_AUTH: 'true',
    WINDHUB_FIREBASE_PROJECT_ID: 'windhub1407',
  };

  const mockFetch = async (url, options = {}) => {
    const u = String(url);

    if (u.includes('securetoken.googleapis.com/v1/token')) {
      return new Response(
        JSON.stringify({
          id_token: 'locket_id_tok_1',
          refresh_token: 'locket_rt_1',
          user_id: 'owner_uid_777',
        }),
        { status: 200 },
      );
    }

    if (u.includes('/documents/locket_celebrities?')) {
      listQueryCount += 1;
      const documents = Array.from(firestoreCelebDocs.entries()).map(([uid, fields]) => ({
        name: `projects/windhub1407/databases/(default)/documents/locket_celebrities/${uid}`,
        fields,
      }));
      return new Response(JSON.stringify({ documents }), { status: 200 });
    }

    if (u.endsWith('/documents:commit')) {
      commitBatchCount += 1;
      const parsed = JSON.parse(options.body);
      for (const w of parsed.writes || []) {
        const docName = w.update.name;
        const uid = docName.split('/').pop();
        firestoreCelebDocs.set(uid, w.update.fields);
      }
      return new Response(JSON.stringify({ writeResults: [] }), { status: 200 });
    }

    if (u.endsWith('/fetchUserV2')) {
      const parsed = JSON.parse(options.body);
      const target = parsed.data.user_uid;
      return new Response(
        JSON.stringify({
          result: {
            status: 200,
            data: {
              uid: target,
              username: `star_${target.slice(0, 5)}`,
              first_name: 'Star',
              last_name: target.slice(0, 4),
              celebrity: true,
              friendship_status: 'none',
              celebrity_data: { friend_count: 1500, max_friends: 5000 },
            },
          },
        }),
        { status: 200 },
      );
    }

    if (u.endsWith('/getUserByUsername')) {
      return new Response(
        JSON.stringify({
          result: {
            status: 200,
            data: {
              uid: 'brand_new_celeb_uid_2026abcd',
              username: 'sontungmtp',
              first_name: 'Sơn Tùng',
              last_name: 'M-TP',
              celebrity: true,
              friendship_status: 'none',
              celebrity_data: { friend_count: 4500, max_friends: 5000 },
            },
          },
        }),
        { status: 200 },
      );
    }

    if (u.includes('locket.cam/sontungmtp')) {
      return new Response(
        '<a href="https://locket.page.link/?link=https%3A%2F%2Flocket.camera%2Finvites%2Fbrand_new_celeb_uid_2026abcd99999999">Invite</a>',
        { status: 200 },
      );
    }

    return new Response('Unhandled URL: ' + u, { status: 500 });
  };

  const handler = createWorkerHandler(mockFetch);

  // 1. First directory fetch on empty Firestore -> auto-seeds all 112 records in 1 batch commit
  const dirRes1 = await handler(
    new Request('https://worker.test/api/locket/celebrities/directory', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${windhubJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ locketRefreshToken: 'locket_rt_1', limit: 5 }),
    }),
    env,
  );
  assert.equal(dirRes1.status, 200);
  const dirJson1 = await dirRes1.json();
  assert.equal(dirJson1.ok, true);
  assert.equal(dirJson1.fromFirestore, true);
  assert.equal(dirJson1.seeded, true);
  assert.equal(dirJson1.totalCatalog, 112);
  assert.equal(dirJson1.items.length, 5);
  assert.equal(firestoreCelebDocs.size, 112);
  assert.equal(commitBatchCount, 1, 'All 112 seed items must commit in 1 single batch request');
  assert.equal(listQueryCount, 1);

  // 2. Second directory fetch -> hits RAM cache (0 extra Firestore reads)
  const dirRes2 = await handler(
    new Request('https://worker.test/api/locket/celebrities/directory', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${windhubJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ locketRefreshToken: 'locket_rt_1', limit: 3 }),
    }),
    env,
  );
  const dirJson2 = await dirRes2.json();
  assert.equal(dirJson2.cachedCatalog, true);
  assert.equal(listQueryCount, 1, 'RAM cache should prevent redundant Firestore reads');

  // 3. Lookup a brand-new Celebrity -> auto-saves to Firestore collection `locket_celebrities`
  const lookupRes = await handler(
    new Request('https://worker.test/api/locket/celebrities/lookup', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${windhubJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ locketRefreshToken: 'locket_rt_1', query: '@sontungmtp' }),
    }),
    env,
  );
  assert.equal(lookupRes.status, 200);
  assert.equal(firestoreCelebDocs.size, 113);
  const savedNewDoc = fromFirestoreFields(firestoreCelebDocs.get('brand_new_celeb_uid_2026abcd'));
  assert.equal(savedNewDoc.username, 'sontungmtp');
  assert.equal(savedNewDoc.source, 'auto-discovered');
  assert.equal(savedNewDoc.token, 'brand_new_celeb_uid_2026abcd99999999');

  // 4. Explicit /sync-firestore endpoint & public GET /catalog without Locket session
  const syncRes = await handler(
    new Request('https://worker.test/api/locket/celebrities/sync-firestore', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${windhubJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    }),
    env,
  );
  assert.equal(syncRes.status, 200);
  const syncJson = await syncRes.json();
  assert.equal(syncJson.fromFirestore, true);
  assert.equal(syncJson.projectId, 'windhub1407');
  assert.equal(syncJson.collection, 'locket_celebrities');
  assert.equal(syncJson.totalCatalog, 113);
  assert.equal(syncJson.syncedCount, 0);

  const catRes = await handler(
    new Request('https://worker.test/api/locket/celebrities/catalog', {
      method: 'GET',
      headers: { Authorization: `Bearer ${windhubJwt}` },
    }),
    env,
  );
  assert.equal(catRes.status, 200);
  const catJson = await catRes.json();
  assert.equal(catJson.fromFirestore, true);
  assert.equal(catJson.totalCatalog, 113);
  assert.equal(catJson.items.length, 113);
});
