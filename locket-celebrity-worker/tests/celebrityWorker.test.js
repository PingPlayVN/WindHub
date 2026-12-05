// locket-celebrity-worker/tests/celebrityWorker.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import { clearAppCheckCache } from '../src/appcheck.js';
import { bytesToBase64Url } from '../src/crypto.js';
import { fromFirestoreFields } from '../src/firestore.js';
import { createCelebrityWorkerHandler } from '../src/index.js';
import { clearCelebrityCatalogCache } from '../src/locketFriends.js';
import { createCelebrityHttpServer } from '../src/server.js';

function makeMockFirebaseJwt({
  sub = 'wh_admin_1',
  email = 'trinhgiaphong2k9@gmail.com',
  exp = Math.floor(Date.now() / 1000) + 3600,
} = {}) {
  const enc = new TextEncoder();
  const header = bytesToBase64Url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const payload = bytesToBase64Url(
    enc.encode(
      JSON.stringify({
        iss: 'mock_firebase_auth',
        sub,
        email,
        name: 'WindHub Admin',
        exp,
      }),
    ),
  );
  return `${header}.${payload}.mock_sig`;
}

test('AppCheck Exchange: exchanges LOCKET_APP_CHECK_DEVICE_TOKEN -> X-Firebase-AppCheck & caches 55m', async () => {
  clearAppCheckCache();
  let exchangeCalls = 0;
  let capturedFollowHeaders = null;
  let capturedFollowBody = null;
  let capturedFriendBody = null;
  let followTriggered = false;
  let friendTriggered = false;

  const freshAppCheckJwt = makeMockFirebaseJwt({
    sub: '1:641029076083:ios:cc8eb46290d69b234fa606',
    exp: Math.floor(Date.now() / 1000) + 3600,
  });

  const env = {
    ALLOW_MOCK_AUTH: 'true',
    FIREBASE_APPCHECK_API_BASE: 'https://firebaseappcheck.googleapis.com',
    LOCKET_APP_CHECK_DEVICE_ID: '1:641029076083:ios:cc8eb46290d69b234fa606',
    LOCKET_APP_CHECK_DEVICE_TOKEN: 'base64_apple_devicecheck_token_xyz',
    APPCHECK_COLLAB_KEY: 'my-collab-secret',
  };

  const mockFetch = async (url, options = {}) => {
    const u = String(url);

    if (u.includes('securetoken.googleapis.com/v1/token')) {
      return new Response(
        JSON.stringify({
          id_token: 'locket_user_id_token',
          refresh_token: 'locket_rt_token',
          user_id: 'my_locket_uid_001',
        }),
        { status: 200 },
      );
    }

    if (u.includes(':exchangeDeviceCheckToken')) {
      exchangeCalls += 1;
      const body = JSON.parse(options.body);
      assert.equal(body.limitedUse, false);
      assert.ok(body.deviceToken.length > 5);
      return new Response(
        JSON.stringify({
          token: freshAppCheckJwt,
          ttl: '3600s',
        }),
        { status: 200 },
      );
    }

    if (u.endsWith('/fetchUserV2')) {
      const target = JSON.parse(options.body)?.data?.user_uid;
      if (target === 'celeb_uid_001') {
        return new Response(
          JSON.stringify({
            result: {
              status: 200,
              data: {
                uid: 'celeb_uid_001',
                username: 'low.ggg',
                first_name: 'Low',
                last_name: 'G',
                celebrity: true,
                friendship_status: followTriggered ? 'outgoing-follow-request' : 'none',
                celebrity_data: { friend_count: 4200, max_friends: 5000 },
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
              username: 'ban_thuong_99',
              first_name: 'Người',
              last_name: 'Thường',
              celebrity: false,
              friendship_status: friendTriggered ? 'outgoing-request' : 'none',
            },
          },
        }),
        { status: 200 },
      );
    }

    if (u.endsWith('/sendFollowRequest')) {
      capturedFollowHeaders = options.headers;
      capturedFollowBody = JSON.parse(options.body);
      followTriggered = true;
      return new Response(JSON.stringify({ result: { status: 200, data: {} } }), {
        status: 200,
      });
    }

    if (u.endsWith('/sendFriendRequest')) {
      capturedFriendBody = JSON.parse(options.body);
      friendTriggered = true;
      return new Response(JSON.stringify({ result: { status: 200, data: {} } }), {
        status: 200,
      });
    }

    return new Response('Unhandled URL: ' + u, { status: 500 });
  };

  const handler = createCelebrityWorkerHandler(mockFetch);
  const adminJwt = makeMockFirebaseJwt();
  const normalUserJwt = makeMockFirebaseJwt({ sub: 'user_2', email: 'guest@gmail.com' });

  // 0. Non-admin users are strictly blocked with 403
  const blockedRes = await handler(
    new Request('https://celeb.worker/api/locket/friends/send-request', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${normalUserJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ locketRefreshToken: 'locket_rt_token', targetUid: 'celeb_uid_001' }),
    }),
    env,
  );
  assert.equal(blockedRes.status, 403);

  // 1. Add Celebrity -> uses /sendFollowRequest with celebrity_uid + exchanged X-Firebase-AppCheck
  const celebRes = await handler(
    new Request('https://celeb.worker/api/locket/friends/send-request', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        locketRefreshToken: 'locket_rt_token',
        targetUid: 'celeb_uid_001',
        username: 'low.ggg',
        isCelebrity: true,
      }),
    }),
    env,
  );
  assert.equal(celebRes.status, 200);
  const celebJson = await celebRes.json();
  assert.equal(celebJson.requestSent, true);
  assert.equal(celebJson.mode, 'celebrity-follow');
  assert.equal(celebJson.appCheckUsed, true);
  assert.equal(celebJson.friendshipStatus, 'outgoing-follow-request');
  assert.equal(capturedFollowHeaders['X-Firebase-AppCheck'], freshAppCheckJwt);
  assert.equal(capturedFollowBody.data.celebrity_uid, 'celeb_uid_001');
  assert.equal(capturedFollowBody.data.intent, 'add-friend');
  assert.equal(exchangeCalls, 1);

  // 2. Add Normal Friend -> uses /sendFriendRequest + cached X-Firebase-AppCheck (0 extra exchange calls!)
  const friendRes = await handler(
    new Request('https://celeb.worker/api/locket/friends/send-request', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        locketRefreshToken: 'locket_rt_token',
        targetUid: 'normal_user_002',
        username: 'ban_thuong_99',
        isCelebrity: false,
      }),
    }),
    env,
  );
  assert.equal(friendRes.status, 200);
  const friendJson = await friendRes.json();
  assert.equal(friendJson.requestSent, true);
  assert.equal(friendJson.mode, 'friend-request');
  assert.equal(friendJson.friendshipStatus, 'outgoing-request');
  assert.equal(capturedFriendBody.data.user_uid, 'normal_user_002');
  assert.equal(capturedFriendBody.data.source, 'inviteCardPopup');
  assert.equal(exchangeCalls, 1, 'Cached AppCheck token must be reused within 55m');

  // 3. Dynamic DeviceToken Registration protected by X-Collab-Key
  const forbiddenReg = await handler(
    new Request('https://celeb.worker/api/appcheck/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Collab-Key': 'wrong-key' },
      body: JSON.stringify({ deviceToken: 'new_device_token_abc' }),
    }),
    env,
  );
  assert.equal(forbiddenReg.status, 403);

  const validReg = await handler(
    new Request('https://celeb.worker/api/appcheck/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Collab-Key': 'my-collab-secret' },
      body: JSON.stringify({ deviceToken: 'new_device_token_abc' }),
    }),
    env,
  );
  assert.equal(validReg.status, 200);
  const regJson = await validReg.json();
  assert.equal(regJson.registered, true);
  assert.equal(regJson.verified, true);
  assert.equal(exchangeCalls, 2);
});

test('Friend Requests Manager & Firestore Catalog: incoming/outgoing, accept, delete & batch sync', async () => {
  clearCelebrityCatalogCache();
  const firestoreCelebs = new Map();
  let acceptedUid = '';
  const deletedRecords = [];

  const mockFetch = async (url, options = {}) => {
    const u = String(url);

    if (u.includes('securetoken.googleapis.com/v1/token')) {
      return new Response(
        JSON.stringify({
          id_token: 'locket_tok_2',
          refresh_token: 'locket_rt_2',
          user_id: 'owner_999',
        }),
        { status: 200 },
      );
    }

    if (u.includes('/documents/locket_celebrities?')) {
      const documents = Array.from(firestoreCelebs.entries()).map(([uid, fields]) => ({
        name: `projects/windhub1407/databases/(default)/documents/locket_celebrities/${uid}`,
        fields,
      }));
      return new Response(JSON.stringify({ documents }), { status: 200 });
    }

    if (u.endsWith('/documents:commit')) {
      const parsed = JSON.parse(options.body);
      for (const w of parsed.writes || []) {
        const uid = w.update.name.split('/').pop();
        firestoreCelebs.set(uid, w.update.fields);
      }
      return new Response(JSON.stringify({ writeResults: [] }), { status: 200 });
    }

    if (u.includes('users/owner_999:runQuery')) {
      const col = JSON.parse(options.body).structuredQuery.from[0].collectionId;
      if (col === 'incoming_friend_requests') {
        return new Response(
          JSON.stringify([
            {
              document: {
                name: 'projects/locket-4252a/databases/(default)/documents/users/owner_999/incoming_friend_requests/inc_01',
                fields: { requesting_user: { stringValue: 'inc_01' } },
              },
            },
          ]),
          { status: 200 },
        );
      }
      if (col === 'outgoing_friend_requests') {
        return new Response(
          JSON.stringify([
            {
              document: {
                name: 'projects/locket-4252a/databases/(default)/documents/users/owner_999/outgoing_friend_requests/out_01',
                fields: { requested_user: { stringValue: 'out_01' } },
              },
            },
          ]),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }

    if (u.endsWith('/fetchUserV2')) {
      const uid = JSON.parse(options.body)?.data?.user_uid;
      return new Response(
        JSON.stringify({
          result: {
            status: 200,
            data: {
              uid,
              username: `user_${uid}`,
              first_name: 'Test',
              last_name: uid,
              celebrity: false,
            },
          },
        }),
        { status: 200 },
      );
    }

    if (u.endsWith('/acceptFriendRequest')) {
      acceptedUid = JSON.parse(options.body)?.data?.user_uid;
      return new Response(JSON.stringify({ result: { status: 200, data: { ok: true } } }), {
        status: 200,
      });
    }

    if (u.endsWith('/deleteFriendRequest')) {
      const d = JSON.parse(options.body)?.data;
      deletedRecords.push(d);
      return new Response(JSON.stringify({ result: { status: 200, data: null } }), {
        status: 200,
      });
    }

    return new Response('Unhandled URL: ' + u, { status: 500 });
  };

  const handler = createCelebrityWorkerHandler(mockFetch);
  const jwt = makeMockFirebaseJwt();
  const env = { ALLOW_MOCK_AUTH: 'true' };

  // 1. Seed & fetch WindHub Firestore celebrity catalog
  const catRes = await handler(
    new Request('https://celeb.worker/api/locket/celebrities/catalog', {
      method: 'GET',
      headers: { Authorization: `Bearer ${jwt}` },
    }),
    env,
  );
  const catJson = await catRes.json();
  assert.equal(catJson.totalCatalog, 112);
  assert.equal(firestoreCelebs.size, 112);
  const firstSaved = fromFirestoreFields(firestoreCelebs.values().next().value);
  assert.ok(firstSaved.uid);

  // 2. List incoming & outgoing friend requests
  const listRes = await handler(
    new Request('https://celeb.worker/api/locket/friends/requests', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ locketRefreshToken: 'locket_rt_2' }),
    }),
    env,
  );
  const listJson = await listRes.json();
  assert.equal(listJson.incoming.length, 1);
  assert.equal(listJson.incoming[0].uid, 'inc_01');
  assert.equal(listJson.outgoing.length, 1);
  assert.equal(listJson.outgoing[0].uid, 'out_01');

  // 3. Accept incoming friend request
  const accRes = await handler(
    new Request('https://celeb.worker/api/locket/friends/accept', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ locketRefreshToken: 'locket_rt_2', targetUid: 'inc_01' }),
    }),
    env,
  );
  assert.equal(accRes.status, 200);
  assert.equal(acceptedUid, 'inc_01');

  // 4. Batch cancel outgoing friend requests
  const delRes = await handler(
    new Request('https://celeb.worker/api/locket/friends/delete-requests', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        locketRefreshToken: 'locket_rt_2',
        targetUids: ['out_01'],
        direction: 'outgoing',
      }),
    }),
    env,
  );
  const delJson = await delRes.json();
  assert.equal(delJson.deletedCount, 1);
  assert.deepEqual(deletedRecords, [{ user_uid: 'out_01', direction: 'outgoing' }]);
});

test('Standalone Node HTTP server serves /health cleanly for Render Free Tier #2', async () => {
  const server = createCelebrityHttpServer({
    env: { LOCKET_APP_CHECK_DEVICE_TOKEN: 'sample_token' },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.service, 'locket-celebrity-worker');
    assert.equal(json.configured.appCheckReady, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
