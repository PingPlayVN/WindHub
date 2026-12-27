// locket-streak-worker/tests/worker.test.js
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import crypto from 'node:crypto';
import test from 'node:test';
import { bytesToBase64Url, decryptJsonPayload, encryptJsonPayload, maskEmail } from '../src/crypto.js';
import { fromFirestoreFields, toFirestoreFields } from '../src/firestore.js';
import {
  extractDriveFolderId,
  parseEmbeddedFolderViewHtml,
  sortDriveImageEntries,
} from '../src/googleDrive.js';
import { createWorkerHandler } from '../src/index.js';
import { fetchLocketUserProfile } from '../src/locketAuth.js';
import {
  buildLocketOverlays,
  deleteLocketMoment,
  getBlackSquareWebpBytes,
  md5Hex,
  postBlackStreakMomentToLocket,
  runDueStreakPosts,
} from '../src/locketStreak.js';
import { createNodeHttpServer } from '../src/server.js';
import {
  buildDriveWatermarkBannerSvg,
  buildStreakTicketSvg,
  renderDriveWatermarkBannerPng,
  renderWindHubStreakTicketWebp,
} from '../src/streakCardRenderer.js';
import {
  formatLocketStreakTelegramMessage,
  sanitizeTelegramChatId,
} from '../src/telegram.js';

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

test('WindHub Streak Ticket SVG & 1080x1080 WebP renderer replaces scheduled time with current streak count & supports showStreakOnImage toggle', async () => {
  const svgWithStreak = buildStreakTicketSvg({
    username: 'pingplay',
    displayName: 'Ping Play',
    streakCount: 28,
    showStreakOnImage: true,
    siteUrl: 'https://windhub.vercel.app/extensions',
  });
  assert.ok(svgWithStreak.includes('Ping Play'));
  assert.equal(svgWithStreak.includes('@pingplay'), false, 'Ticket must render Locket displayName instead of @username');
  assert.ok(svgWithStreak.includes('TÊN HIỂN THỊ'));
  assert.ok(svgWithStreak.includes('SỐ CHUỖI HIỆN TẠI'));
  assert.ok(svgWithStreak.includes('28 ngày'));
  assert.ok(svgWithStreak.includes('AUTO CHECK-IN'));
  assert.ok(svgWithStreak.includes('WindHub'));
  assert.equal(svgWithStreak.includes('KHUNG GIỜ HẸN'), false, 'Ticket must never display scheduled time box');
  assert.equal(svgWithStreak.includes('20:30'), false, 'Ticket must never display scheduled time value');
  assert.ok(svgWithStreak.includes('windhub.vercel.app'));

  const svgHiddenStreak = buildStreakTicketSvg({
    username: 'pingplay',
    displayName: 'Ping Play',
    streakCount: 28,
    showStreakOnImage: false,
    siteUrl: 'https://windhub.vercel.app/extensions',
  });
  assert.equal(svgHiddenStreak.includes('SỐ CHUỖI HIỆN TẠI'), false, 'Toggle off must hide streak label');
  assert.equal(svgHiddenStreak.includes('28 ngày'), false, 'Toggle off must hide streak day count');
  assert.ok(svgHiddenStreak.includes('WINDHUB VERIFIED'));

  const webp = await renderWindHubStreakTicketWebp({
    username: 'pingplay',
    displayName: 'Ping Play',
    streakCount: 28,
    showStreakOnImage: true,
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
    if (href.includes('oauth2.googleapis.com/token')) {
      return new Response(
        JSON.stringify({ access_token: 'mock_sa_access_token', expires_in: 3600 }),
        { status: 200 },
      );
    }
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

  // 1. Update streak config (enable autoDelete + change time + toggle showStreakOnImage)
  const cfgRes = await handler(
    new Request('https://worker.test/api/locket/streak/config', {
      method: 'POST',
      headers: { Authorization: `Bearer ${windhubJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        streakEnabled: true,
        scheduleTime: '22:15',
        isPrivate: true,
        autoDelete: true,
        showStreakOnImage: false,
      }),
    }),
    env,
  );
  assert.equal(cfgRes.status, 200);
  const cfgJson = await cfgRes.json();
  assert.equal(cfgJson.account.scheduleTime, '22:15');
  assert.equal(cfgJson.account.autoDelete, true);
  assert.equal(cfgJson.account.showStreakOnImage, false);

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

test('Google Drive folder parser, natural sort & sequential daily photo queue with safe fallback', async () => {
  // 1. Folder ID extraction across common Google Drive URL formats
  assert.equal(
    extractDriveFolderId('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz12345?usp=sharing'),
    '1AbCdEfGhIjKlMnOpQrStUvWxYz12345',
  );
  assert.equal(
    extractDriveFolderId('https://drive.google.com/drive/u/2/folders/1Folder_ID-9876543210'),
    '1Folder_ID-9876543210',
  );
  assert.equal(
    extractDriveFolderId('https://drive.google.com/open?id=1OpenIdFolder_123456789'),
    '1OpenIdFolder_123456789',
  );
  assert.equal(extractDriveFolderId('not a valid url!'), '');

  // 2. Natural sorting: 1.jpg, 2.jpg, 10.jpg (instead of 1, 10, 2)
  const sorted = sortDriveImageEntries([
    { id: 'c', name: '10.jpg' },
    { id: 'a', name: '1.jpg' },
    { id: 'b', name: '2.jpg' },
  ]);
  assert.deepEqual(
    sorted.map((x) => x.name),
    ['1.jpg', '2.jpg', '10.jpg'],
  );

  // 3. Parse public embeddedfolderview HTML (zero-API-key fallback)
  const sampleHtml = `
    <div class="flip-entry" id="entry-file_img_10">
      <div class="flip-entry-icon"><img src="icon_1_image.png"/></div>
      <div class="flip-entry-title">day_10.jpg</div>
    </div>
    <div class="flip-entry" id="entry-sub_folder_99">
      <div class="flip-entry-icon"><img src="icon_1_folder.png"/></div>
      <div class="flip-entry-title">Subfolder</div>
    </div>
    <div class="flip-entry" id="entry-file_img_02">
      <div class="flip-entry-icon"><img src="icon_1_image.png"/></div>
      <div class="flip-entry-title">day_2.png</div>
    </div>
    <div class="flip-entry" id="entry-file_img_01">
      <div class="flip-entry-icon"><img src="icon_1_image.png"/></div>
      <div class="flip-entry-title">day_1.webp</div>
    </div>
  `;
  const parsedEntries = await parseEmbeddedFolderViewHtml(sampleHtml);
  assert.deepEqual(
    parsedEntries.map((x) => ({ id: x.id, name: x.name })),
    [
      { id: 'file_img_01', name: 'day_1.webp' },
      { id: 'file_img_02', name: 'day_2.png' },
      { id: 'file_img_10', name: 'day_10.jpg' },
    ],
  );

  // 4. Locket native gold streak & custom caption overlay builders
  const streakOverlays = buildLocketOverlays({ overlayMode: 'streak', streakCount: 15 });
  assert.equal(streakOverlays.length, 1);
  assert.equal(streakOverlays[0].overlay_id, 'caption:streak');
  assert.equal(streakOverlays[0].data.text, '15');

  const captionOverlays = buildLocketOverlays({
    overlayMode: 'caption',
    streakCount: 15,
    captionText: 'Kỷ niệm ngày #{streak}',
  });
  assert.equal(captionOverlays[0].overlay_id, 'caption:standard');
  assert.equal(captionOverlays[0].data.text, 'Kỷ niệm ngày #15');

  // 5. End-to-end sequential Drive posting (#1 -> #2 -> wrap to #1)
  const env = {
    ALLOW_MOCK_AUTH: 'true',
    ENCRYPTION_SECRET: 'drive-queue-secret-2026',
    LOCKET_FIREBASE_API_KEY: 'AIzaFake',
    WINDHUB_FIREBASE_PROJECT_ID: 'windhub1407',
  };
  const windhubJwt = makeMockFirebaseJwt({ sub: 'drive_user_1' });
  const encryptedCredentials = await encryptJsonPayload(
    {
      email: 'drive@locket.app',
      localId: 'locket_drive_uid',
      refreshToken: 'refresh_drive_tok',
    },
    env.ENCRYPTION_SECRET,
  );

  const firestoreDocs = new Map();
  firestoreDocs.set('drive_user_1', {
    fields: toFirestoreFields({
      windhubUid: 'drive_user_1',
      locketUid: 'locket_drive_uid',
      locketEmailMasked: 'dr***e@locket.app',
      username: 'driveuser',
      displayName: 'Drive User',
      encryptedCredentials,
      scheduleTime: '20:00',
      timezone: 'Asia/Ho_Chi_Minh',
      streakEnabled: true,
      isPrivate: true,
      autoDelete: false,
    }),
  });

  const sampleWebpBytes = await renderWindHubStreakTicketWebp({
    username: 'driveuser',
    streakCount: 1,
    scheduleTime: '20:00',
    siteUrl: 'https://windhub.vercel.app/extensions',
  });
  const postedPayloads = [];

  const mockFetch = async (url, options = {}) => {
    const href = String(url);
    if (href.includes('drive.google.com/embeddedfolderview')) {
      return new Response(
        `
        <div class="flip-entry" id="entry-drive_pic_B"><div class="flip-entry-title">02_beach.jpg</div></div>
        <div class="flip-entry" id="entry-drive_pic_A"><div class="flip-entry-title">01_sunrise.jpg</div></div>
        `,
        { status: 200, headers: { 'Content-Type': 'text/html' } },
      );
    }
    if (href.includes('drive.google.com/thumbnail')) {
      return new Response(sampleWebpBytes, {
        status: 200,
        headers: { 'Content-Type': 'image/webp' },
      });
    }
    if (href.includes('securetoken.googleapis.com')) {
      return new Response(
        JSON.stringify({ id_token: 'fresh_tok', refresh_token: 'refresh_drive_tok', user_id: 'locket_drive_uid' }),
        { status: 200 },
      );
    }
    if (href.includes('getLatestMomentV2')) {
      return new Response(
        JSON.stringify({ result: { streak: { count: 9, last_updated_yyyymmdd: '20200101' } } }),
        { status: 200 },
      );
    }
    if (href.includes('firebasestorage.googleapis.com') && options.method === 'POST') {
      return new Response('{}', {
        status: 200,
        headers: { 'X-Goog-Upload-URL': 'https://storage.mock/upload_session_drive' },
      });
    }
    if (href === 'https://storage.mock/upload_session_drive' && options.method === 'PUT') {
      return new Response(JSON.stringify({ downloadTokens: 'dl_drive_token' }), { status: 200 });
    }
    if (href.includes('postMomentV2')) {
      postedPayloads.push(JSON.parse(options.body));
      return new Response(
        JSON.stringify({ result: { status: 200, data: { canonical_uid: `m_${postedPayloads.length}` } } }),
        { status: 200 },
      );
    }
    if (href.includes('documents/locket_streak_accounts/')) {
      const key = href.split('/').pop();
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
    return new Response(`Unhandled URL: ${href}`, { status: 500 });
  };

  const handler = createWorkerHandler(mockFetch);
  const folderLink = 'https://drive.google.com/drive/folders/1ValidPublicFolderId12345?usp=sharing';

  // Inspect endpoint returns ordered files AND auto-saves Drive link straight to Firestore
  const bannerSvg = buildDriveWatermarkBannerSvg({
    displayName: 'Drive User',
    siteUrl: 'https://windhub.vercel.app/extensions',
  });
  assert.ok(bannerSvg.includes('Drive User'));
  assert.ok(bannerSvg.includes('đã dùng tính năng giữ chuỗi tự động'));
  assert.ok(bannerSvg.includes('windhub.vercel.app'));
  assert.ok(bannerSvg.includes('Locket Streak'));
  assert.ok(bannerSvg.includes('AUTO CHECK-IN'));

  const bannerSvgWithStreak = buildDriveWatermarkBannerSvg({
    displayName: 'Drive User',
    siteUrl: 'https://windhub.vercel.app/extensions',
    streakCount: 14,
    showStreakOnImage: true,
  });
  assert.ok(bannerSvgWithStreak.includes('CHUỖI 14 NGÀY'));

  const bannerPng = await renderDriveWatermarkBannerPng({
    displayName: 'Drive User',
    siteUrl: 'https://windhub.vercel.app/extensions',
  });
  assert.ok(bannerPng.byteLength > 1000, 'Watermark banner PNG must render cleanly');

  const inspectRes = await handler(
    new Request('https://worker.test/api/locket/drive/inspect', {
      method: 'POST',
      headers: { Authorization: `Bearer ${windhubJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ driveFolderUrl: folderLink, autoSave: true }),
    }),
    env,
  );
  assert.equal(inspectRes.status, 200);
  const inspectJson = await inspectRes.json();
  assert.equal(inspectJson.ok, true);
  assert.equal(inspectJson.savedToFirestore, true);
  assert.equal(inspectJson.account.photoSource, 'drive');
  assert.equal(inspectJson.account.driveFolderId, '1ValidPublicFolderId12345');
  assert.equal(inspectJson.totalImages, 2);
  assert.equal(inspectJson.files[0].name, '01_sunrise.jpg');
  assert.ok(inspectJson.files[0].thumbUrl.includes('sz=w160'));
  assert.equal(inspectJson.files[1].name, '02_beach.jpg');

  // Save config with Google Drive queue enabled (any caption fields sent are locked out)
  const saveRes = await handler(
    new Request('https://worker.test/api/locket/streak/config', {
      method: 'POST',
      headers: { Authorization: `Bearer ${windhubJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        photoSource: 'drive',
        driveFolderUrl: folderLink,
        driveWhenFinished: 'loop',
        driveOverlayMode: 'caption',
        driveCaptionText: 'should_be_ignored',
      }),
    }),
    env,
  );
  assert.equal(saveRes.status, 200);

  // Day 1 post -> posts 01_sunrise.jpg (index 0) with burned-in corner banner and NO Locket overlays
  const post1 = await (
    await handler(
      new Request('https://worker.test/api/locket/streak/post-now', {
        method: 'POST',
        headers: { Authorization: `Bearer ${windhubJwt}` },
      }),
      env,
    )
  ).json();
  assert.equal(post1.postedSource, 'drive');
  assert.equal(post1.postedDriveFile.name, '01_sunrise.jpg');
  assert.equal(post1.account.driveNextIndex, 1);
  assert.equal(
    postedPayloads[0].data.overlays,
    undefined,
    'Google Drive posts must burn banner into image instead of attaching Locket caption overlays',
  );

  // Day 2 post -> posts 02_beach.jpg (index 1) and loops driveNextIndex back to 0!
  const post2 = await (
    await handler(
      new Request('https://worker.test/api/locket/streak/post-now', {
        method: 'POST',
        headers: { Authorization: `Bearer ${windhubJwt}` },
      }),
      env,
    )
  ).json();
  assert.equal(post2.postedSource, 'drive');
  assert.equal(post2.postedDriveFile.name, '02_beach.jpg');
  assert.equal(post2.account.driveNextIndex, 0);
});

test('postBlackStreakMomentToLocket & deleteLocketMoment handle diverse Locket ID shapes, HTTP 200 error bodies & retries', async () => {
  // 1. Response with result.moment_uid (no nested data.canonical_uid)
  const postRes = await postBlackStreakMomentToLocket(
    {
      idToken: 'tok_1',
      imageUrl: 'https://firebasestorage.googleapis.com/img.webp',
      md5: '0'.repeat(32),
      yyyymmdd: '20261226',
      isPrivate: true,
    },
    async () =>
      new Response(JSON.stringify({ result: { status: 200, moment_uid: 'm_direct_777' } }), {
        status: 200,
      }),
  );
  assert.equal(postRes.momentId, 'm_direct_777');
  assert.deepEqual(postRes.candidateMomentIds, ['m_direct_777']);

  // 2. deleteMomentV2 returns HTTP 200 with result.status: 404 on first try, then 200 with owner_uid on second try
  const deleteCalls = [];
  const delOk = await deleteLocketMoment(
    {
      idToken: 'tok_1',
      momentId: 'm_direct_777',
      ownerUid: 'locket_uid_999',
      delayMs: 0,
    },
    async (_url, opts) => {
      const payload = JSON.parse(opts.body);
      deleteCalls.push(payload.data);
      if (deleteCalls.length === 1) {
        return new Response(JSON.stringify({ result: { status: 404, errors: ['MOMENT_NOT_FOUND'] } }), {
          status: 200,
        });
      }
      return new Response(JSON.stringify({ result: { status: 200 } }), { status: 200 });
    },
  );
  assert.equal(delOk.ok, true);
  assert.equal(deleteCalls.length, 2);
  assert.equal(deleteCalls[1].owner_uid, 'locket_uid_999');

  // 3. Permanent HTTP 200 with result.status: 403 returns ok: false with clear error (never silent true!)
  const delFail = await deleteLocketMoment(
    {
      idToken: 'tok_1',
      momentId: 'm_direct_777',
      delayMs: 0,
    },
    async () =>
      new Response(JSON.stringify({ result: { status: 403, errors: ['FORBIDDEN_DELETE'] } }), {
        status: 200,
      }),
  );
  assert.equal(delFail.ok, false);
  assert.equal(delFail.error, 'FORBIDDEN_DELETE');
});

test('Scheduled cron skips accounts that already achieved today streak on Locket, while manual post-now still posts', async () => {
  const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const env = {
    ALLOW_MOCK_AUTH: 'true',
    ENCRYPTION_SECRET: 'cron-skip-secret-2026',
    WINDHUB_FIREBASE_PROJECT_ID: 'windhub1407',
    FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
      client_email: 'worker-test@windhub1407.iam.gserviceaccount.com',
      private_key: privateKey,
    }),
  };
  const windhubJwt = makeMockFirebaseJwt({ sub: 'wh_cron_user' });
  const encryptedCredentials = await encryptJsonPayload(
    {
      email: 'cron@locket.app',
      localId: 'locket_cron_1',
      refreshToken: 'locket_rt_cron',
    },
    env.ENCRYPTION_SECRET,
  );

  const firestoreDocs = new Map([
    [
      'wh_cron_user',
      {
        fields: toFirestoreFields({
          windhubUid: 'wh_cron_user',
          locketUid: 'locket_cron_1',
          username: 'cronuser',
          displayName: 'Cron User',
          encryptedCredentials,
          scheduleTime: '08:00',
          timezone: 'Asia/Ho_Chi_Minh',
          streakEnabled: true,
          isPrivate: true,
          autoDelete: false,
          lastStreakDateVN: '20261225',
          lastStreakCount: 14,
          driveNextIndex: 2,
        }),
      },
    ],
  ]);

  let postMomentCallCount = 0;
  const mockNow = new Date('2026-12-26T15:00:00.000Z'); // 22:00 GMT+7 on 20261226

  const mockFetch = async (url, options = {}) => {
    const href = String(url);
    if (href.includes('oauth2.googleapis.com/token')) {
      return new Response(
        JSON.stringify({ access_token: 'mock_sa_access_token', expires_in: 3600 }),
        { status: 200 },
      );
    }
    if (href.includes('securetoken.googleapis.com/v1/token')) {
      return new Response(
        JSON.stringify({ id_token: 'fresh_tok', refresh_token: 'locket_rt_cron', user_id: 'locket_cron_1' }),
        { status: 200 },
      );
    }
    if (href.endsWith('/getLatestMomentV2')) {
      return new Response(
        JSON.stringify({
          result: {
            streak: {
              count: 15,
              last_updated_yyyymmdd: '20261226',
            },
          },
        }),
        { status: 200 },
      );
    }
    if (href.includes('firebasestorage.googleapis.com/v0/b/locket-img/o/')) {
      return new Response(null, {
        status: 200,
        headers: { 'X-Goog-Upload-URL': 'https://upload.example.test/put-webp' },
      });
    }
    if (href === 'https://upload.example.test/put-webp') {
      return new Response(JSON.stringify({ downloadTokens: 'dl_tok_cron' }), { status: 200 });
    }
    if (href.endsWith('/postMomentV2')) {
      postMomentCallCount++;
      return new Response(
        JSON.stringify({ result: { status: 200, data: { canonical_uid: 'manual_post_001' } } }),
        { status: 200 },
      );
    }
    if (href.includes('/documents/locket_streak_accounts') && !href.includes('/documents/locket_streak_accounts/')) {
      return new Response(
        JSON.stringify({
          documents: [...firestoreDocs.entries()].map(([id, doc]) => ({
            name: `projects/windhub1407/databases/(default)/documents/locket_streak_accounts/${id}`,
            fields: doc.fields,
          })),
        }),
        { status: 200 },
      );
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
    return new Response('Unhandled URL: ' + href, { status: 500 });
  };

  // 1. Scheduled cron sees last_updated_yyyymmdd === '20261226' -> skips posting!
  const cronSummary = await runDueStreakPosts(env, mockFetch, mockNow);
  assert.equal(cronSummary.checked, 1);
  assert.equal(cronSummary.posted, 0);
  assert.equal(cronSummary.skipped, 1);
  assert.equal(cronSummary.results[0].status, 'skipped_already_streaked');
  assert.equal(postMomentCallCount, 0, 'Cron must NOT call postMomentV2 when already streaked today');

  const storedAfterCron = fromFirestoreFields(firestoreDocs.get('wh_cron_user').fields);
  assert.equal(storedAfterCron.lastStreakDateVN, '20261226');
  assert.equal(storedAfterCron.lastStreakCount, 15);
  assert.equal(storedAfterCron.driveNextIndex, 2, 'Drive queue index must not advance when skipped');

  // 2. Manual "Đăng giữ chuỗi ngay" (/api/locket/streak/post-now) MUST still post for testing!
  const handler = createWorkerHandler(mockFetch);
  const manualRes = await handler(
    new Request('https://worker.test/api/locket/streak/post-now', {
      method: 'POST',
      headers: { Authorization: `Bearer ${windhubJwt}` },
    }),
    env,
  );
  assert.equal(manualRes.status, 200);
  const manualJson = await manualRes.json();
  assert.equal(manualJson.ok, true);
  assert.equal(manualJson.momentId, 'manual_post_001');
  assert.equal(postMomentCallCount, 1, 'Manual post-now must still post even when already streaked today');
});

test('Telegram notifications: Chat ID validation, config encryption, test endpoint & cron/post status messages', async () => {
  assert.equal(sanitizeTelegramChatId('123456789'), '123456789');
  assert.equal(sanitizeTelegramChatId('-1009876543210'), '-1009876543210');
  assert.equal(sanitizeTelegramChatId('@windhub_group'), '@windhub_group');
  assert.equal(sanitizeTelegramChatId('invalid chat id!'), '');

  const skippedMsg = formatLocketStreakTelegramMessage({
    status: 'skipped_already_streaked',
    displayName: 'PVC Boss',
    username: 'pvcboss',
    streakCount: 21,
    triggerMode: 'cron',
  });
  assert.ok(skippedMsg.includes('Bỏ qua đăng'));
  assert.ok(skippedMsg.includes('21 ngày'));

  const env = {
    ALLOW_MOCK_AUTH: 'true',
    ENCRYPTION_SECRET: 'telegram-test-secret-2026',
    WINDHUB_FIREBASE_PROJECT_ID: 'windhub1407',
  };
  const windhubJwt = makeMockFirebaseJwt({ sub: 'wh_tg_user' });
  const encryptedCredentials = await encryptJsonPayload(
    {
      email: 'tg@locket.app',
      localId: 'locket_tg_1',
      refreshToken: 'locket_rt_tg',
    },
    env.ENCRYPTION_SECRET,
  );

  const firestoreDocs = new Map([
    [
      'wh_tg_user',
      {
        fields: toFirestoreFields({
          windhubUid: 'wh_tg_user',
          locketUid: 'locket_tg_1',
          username: 'tguser',
          displayName: 'TG Tester',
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

  const telegramRequests = [];
  const mockFetch = async (url, options = {}) => {
    const href = String(url);
    if (href.startsWith('https://api.telegram.org/bot')) {
      telegramRequests.push({
        url: href,
        body: JSON.parse(options.body),
      });
      return new Response(JSON.stringify({ ok: true, result: { message_id: 901 } }), { status: 200 });
    }
    if (href.includes('securetoken.googleapis.com/v1/token')) {
      return new Response(
        JSON.stringify({ id_token: 'fresh_tg_tok', refresh_token: 'locket_rt_tg', user_id: 'locket_tg_1' }),
        { status: 200 },
      );
    }
    if (href.endsWith('/getLatestMomentV2')) {
      return new Response(
        JSON.stringify({ result: { streak: { count: 9, last_updated_yyyymmdd: '20261225' } } }),
        { status: 200 },
      );
    }
    if (href.includes('firebasestorage.googleapis.com/v0/b/locket-img/o/')) {
      return new Response(null, {
        status: 200,
        headers: { 'X-Goog-Upload-URL': 'https://upload.example.test/put-tg-webp' },
      });
    }
    if (href === 'https://upload.example.test/put-tg-webp') {
      return new Response(JSON.stringify({ downloadTokens: 'dl_tg' }), { status: 200 });
    }
    if (href.endsWith('/postMomentV2')) {
      return new Response(
        JSON.stringify({ result: { status: 200, data: { canonical_uid: 'tg_moment_1' } } }),
        { status: 200 },
      );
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
    return new Response('Unhandled URL: ' + href, { status: 500 });
  };

  const handler = createWorkerHandler(mockFetch);

  // 1. Test /api/locket/telegram/test WITHOUT personal bot token must be rejected (no shared bot fallback)
  const missingBotRes = await handler(
    new Request('https://worker.test/api/locket/telegram/test', {
      method: 'POST',
      headers: { Authorization: `Bearer ${windhubJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        telegramChatId: '-1001234567890',
      }),
    }),
    env,
  );
  assert.equal(missingBotRes.status, 400);

  // 2. Test /api/locket/telegram/test with group ID and personal bot token
  const testRes = await handler(
    new Request('https://worker.test/api/locket/telegram/test', {
      method: 'POST',
      headers: { Authorization: `Bearer ${windhubJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        telegramChatId: '-1001234567890',
        telegramBotToken: 'custom_user_bot_tok',
      }),
    }),
    env,
  );
  assert.equal(testRes.status, 200);
  assert.equal(telegramRequests.length, 1);
  assert.ok(telegramRequests[0].url.includes('/botcustom_user_bot_tok/sendMessage'));
  assert.equal(telegramRequests[0].body.chat_id, '-1001234567890');

  // 2. Save Telegram config (using shared Render bot token) & verify encrypted custom token cleared/not leaked
  const cfgRes = await handler(
    new Request('https://worker.test/api/locket/streak/config', {
      method: 'POST',
      headers: { Authorization: `Bearer ${windhubJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        telegramEnabled: true,
        telegramChatId: '987654321',
        telegramBotToken: 'user_secret_bot_999',
      }),
    }),
    env,
  );
  assert.equal(cfgRes.status, 200);
  const cfgJson = await cfgRes.json();
  assert.equal(cfgJson.account.telegramEnabled, true);
  assert.equal(cfgJson.account.telegramChatId, '987654321');
  assert.equal(cfgJson.account.hasCustomTelegramBotToken, true);
  assert.equal(cfgJson.account.encryptedTelegramBotToken, undefined);

  // 3. Post now -> automatically pushes status message to Telegram
  const postRes = await handler(
    new Request('https://worker.test/api/locket/streak/post-now', {
      method: 'POST',
      headers: { Authorization: `Bearer ${windhubJwt}` },
    }),
    env,
  );
  assert.equal(postRes.status, 200);
  assert.equal(telegramRequests.length, 2);
  assert.ok(telegramRequests[1].url.includes('/botuser_secret_bot_999/sendMessage'));
  assert.equal(telegramRequests[1].body.chat_id, '987654321');
  assert.ok(telegramRequests[1].body.text.includes('Đăng giữ chuỗi thành công'));
  assert.ok(telegramRequests[1].body.text.includes('10 ngày'));
});

test('Web Push VAPID: public key, RFC 8291 payload encryption, subscribe & Admin-only broadcast', async () => {
  const { generateVapidKeyPair } = await import('../src/webPush.js');
  const vapid = await generateVapidKeyPair();

  // Generate real browser-like ECDH P-256 subscription keys
  const subKeys = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits'],
  );
  const rawPub = new Uint8Array(await crypto.subtle.exportKey('raw', subKeys.publicKey));
  const { bytesToBase64Url } = await import('../src/crypto.js');
  const p256dh = bytesToBase64Url(rawPub);
  const auth = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16)));

  const fsStore = new Map();
  const pushDeliveries = [];

  const mockFetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.startsWith('https://oauth2.googleapis.com/token')) {
      return new Response(JSON.stringify({ access_token: 'mock-sa-token', expires_in: 3600 }), {
        status: 200,
      });
    }
    if (u.includes('/documents/windhub_push_subscriptions')) {
      const clean = u.split('?')[0];
      const parts = clean.split('/documents/windhub_push_subscriptions');
      const docId = (parts[1] || '').replace(/^\//, '');
      if (!docId && (!opts.method || opts.method === 'GET')) {
        const documents = Array.from(fsStore.entries()).map(([id, fields]) => ({
          name: `projects/windhub1407/databases/(default)/documents/windhub_push_subscriptions/${id}`,
          fields,
        }));
        return new Response(JSON.stringify({ documents }), { status: 200 });
      }
      if (opts.method === 'PATCH') {
        const body = JSON.parse(opts.body);
        fsStore.set(docId, body.fields);
        return new Response(JSON.stringify({ fields: body.fields }), { status: 200 });
      }
      if (opts.method === 'DELETE') {
        fsStore.delete(docId);
        return new Response('{}', { status: 200 });
      }
    }
    if (u.startsWith('https://fcm.googleapis.com/fcm/send/')) {
      pushDeliveries.push({
        url: u,
        auth: opts.headers?.Authorization,
        encoding: opts.headers?.['Content-Encoding'],
        bodyLen: opts.body?.byteLength || 0,
      });
      return new Response('', { status: 201 });
    }
    return new Response('Not Found', { status: 404 });
  };

  // Sign minimal SA key with RS256 for mock service account
  const rsaPair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', rsaPair.privateKey));
  const b64 = Buffer.from(pkcs8).toString('base64').match(/.{1,64}/g).join('\n');
  const saJson = JSON.stringify({
    project_id: 'windhub1407',
    client_email: 'mock@windhub1407.iam.gserviceaccount.com',
    private_key: `-----BEGIN PRIVATE KEY-----\n${b64}\n-----END PRIVATE KEY-----`,
  });

  const env = {
    ALLOW_MOCK_AUTH: 'true',
    ENCRYPTION_SECRET: 'test-push-secret-key-0123456789abcdef',
    FIREBASE_SERVICE_ACCOUNT_JSON: saJson,
    VAPID_PUBLIC_KEY: vapid.publicKey,
    VAPID_PRIVATE_JWK: JSON.stringify(vapid.privateJwk),
  };

  const handler = createWorkerHandler(mockFetch);

  // 1. Public VAPID key
  const keyRes = await handler(new Request('https://worker.test/api/push/vapid-public-key'), env);
  assert.equal(keyRes.status, 200);
  const keyJson = await keyRes.json();
  assert.equal(keyJson.publicKey, vapid.publicKey);

  // 2. Subscribe device
  const subRes = await handler(
    new Request('https://worker.test/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: {
          endpoint: 'https://fcm.googleapis.com/fcm/send/mock-device-1',
          keys: { p256dh, auth },
        },
      }),
    }),
    env,
  );
  assert.equal(subRes.status, 200);
  assert.equal(fsStore.size, 1);

  // 3. Non-admin user gets 403 on broadcast
  const nonAdminJwt = makeMockFirebaseJwt({ sub: 'u1', email: 'user@example.com' });
  const denyRes = await handler(
    new Request('https://worker.test/api/push/broadcast', {
      method: 'POST',
      headers: { Authorization: `Bearer ${nonAdminJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Hi', body: 'Test' }),
    }),
    env,
  );
  assert.equal(denyRes.status, 403);

  // 4. Admin user broadcasts -> encrypted aes128gcm payload delivered
  const adminJwt = makeMockFirebaseJwt({ sub: 'admin1', email: 'trinhgiaphong2k9@gmail.com' });
  const sendRes = await handler(
    new Request('https://worker.test/api/push/broadcast', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'WindHub Update 2.0',
        body: 'WindTank 4P Online đã ra mắt!',
        url: '/entertainment/windtank',
      }),
    }),
    env,
  );
  assert.equal(sendRes.status, 200);
  const sendJson = await sendRes.json();
  assert.equal(sendJson.sent, 1);
  assert.equal(pushDeliveries.length, 1);
  assert.equal(pushDeliveries[0].encoding, 'aes128gcm');
  assert.ok(pushDeliveries[0].auth.startsWith('vapid t='));
  assert.ok(pushDeliveries[0].bodyLen > 90);
});

test('GET /api/admin/locket-accounts requires admin and returns sanitized account summaries', async () => {
  const rsaPair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', rsaPair.privateKey));
  const b64 = Buffer.from(pkcs8).toString('base64').match(/.{1,64}/g).join('\n');
  const saJson = JSON.stringify({
    project_id: 'windhub-test',
    client_email: 'mock@windhub-test.iam.gserviceaccount.com',
    private_key: `-----BEGIN PRIVATE KEY-----\n${b64}\n-----END PRIVATE KEY-----`,
  });
  const docsPayload = {
    documents: [
      {
        name: 'projects/windhub-test/databases/(default)/documents/locket_streak_accounts/u_123',
        fields: toFirestoreFields({
          windhubUid: 'u_123',
          windhubEmail: 'user1@example.com',
          locketEmail: 'locket1@example.com',
          displayName: 'Nguyễn Văn A',
          username: 'nguyenvana',
          avatarUrl: 'https://cdn.locket.test/avatar.jpg',
          connected: true,
          streakEnabled: true,
          lastStreakCount: 15,
          scheduleTime: '12:00',
          encryptedRefreshToken: 'secret_should_not_leak',
        }),
      },
    ],
  };

  const mockFetch = async (url) => {
    const href = String(url);
    if (href.includes('oauth2.googleapis.com/token')) {
      return new Response(JSON.stringify({ access_token: 'mock_sa_token', expires_in: 3600 }), { status: 200 });
    }
    if (href.includes('/documents/locket_streak_accounts')) {
      return new Response(JSON.stringify(docsPayload), { status: 200 });
    }
    return new Response(`Unhandled URL: ${href}`, { status: 500 });
  };

  const env = {
    ALLOW_MOCK_AUTH: 'true',
    ENCRYPTION_SECRET: 'test-secret',
    FIREBASE_SERVICE_ACCOUNT_JSON: saJson,
    FIREBASE_PROJECT_ID: 'windhub-test',
  };
  const handler = createWorkerHandler(mockFetch);

  const nonAdminJwt = makeMockFirebaseJwt({ sub: 'u_123', email: 'user1@example.com' });
  const denyRes = await handler(
    new Request('https://worker.test/api/admin/locket-accounts', {
      headers: { Authorization: `Bearer ${nonAdminJwt}` },
    }),
    env,
  );
  assert.equal(denyRes.status, 403);

  const adminJwt = makeMockFirebaseJwt({ sub: 'admin1', email: 'trinhgiaphong2k9@gmail.com' });
  const okRes = await handler(
    new Request('https://worker.test/api/admin/locket-accounts', {
      headers: { Authorization: `Bearer ${adminJwt}` },
    }),
    env,
  );
  assert.equal(okRes.status, 200);
  const okJson = await okRes.json();
  assert.equal(okJson.ok, true);
  assert.equal(okJson.count, 1);
  assert.equal(okJson.accounts[0].uid, 'u_123');
  assert.equal(okJson.accounts[0].displayName, 'Nguyễn Văn A');
  assert.equal(okJson.accounts[0].avatarUrl, 'https://cdn.locket.test/avatar.jpg');
  assert.equal(okJson.accounts[0].streakCount, 15);
  assert.equal(okJson.accounts[0].lastStreakCount, 15);
  assert.equal(okJson.accounts[0].scheduleTime, '12:00');
  assert.equal(okJson.accounts[0].encryptedRefreshToken, undefined);
});

test('fetchLocketUserProfile fetches fetchUserV2 when avatarUrl is missing in Firestore', async () => {
  const mockFetch = async (url) => {
    const href = String(url);
    if (href.includes('firestore.googleapis.com')) {
      return new Response(
        JSON.stringify({
          fields: {
            first_name: { stringValue: 'Gia' },
            last_name: { stringValue: 'Phong' },
            username: { stringValue: 'pingplay' },
          },
        }),
        { status: 200 },
      );
    }
    if (href.includes('fetchUserV2')) {
      return new Response(
        JSON.stringify({
          result: {
            data: {
              first_name: 'Gia',
              last_name: 'Phong',
              username: 'pingplay',
              profile_picture_url: 'https://cdn.locket.test/v2-avatar.webp',
            },
          },
        }),
        { status: 200 },
      );
    }
    return new Response(`Unhandled URL: ${href}`, { status: 500 });
  };

  const profile = await fetchLocketUserProfile(
    { idToken: 'mock_id_tok', localId: 'locket_u1' },
    mockFetch,
  );
  assert.equal(profile.displayName, 'Gia Phong');
  assert.equal(profile.username, 'pingplay');
  assert.equal(profile.avatarUrl, 'https://cdn.locket.test/v2-avatar.webp');
});


