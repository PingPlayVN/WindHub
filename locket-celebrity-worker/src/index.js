// locket-celebrity-worker/src/index.js
// Router HTTP cho dịch vụ Locket Celebrity & Friend System (chạy trên Render Free Tier tách biệt với Giữ Chuỗi).

import {
  getAppCheckDiagnostics,
  registerAndVerifyDeviceToken,
} from './appcheck.js';
import { verifyWindHubFirebaseToken } from './firebaseAuth.js';
import {
  acceptIncomingFriendRequest,
  deleteFriendRequestsBatch,
  fetchPublicCelebrityDirectory,
  getFirestoreCelebrityCatalogSnapshot,
  listLocketFriendRequests,
  lookupLocketCelebrityOrUser,
  removeLocketFriend,
  resolveLocketSession,
  scanAccountCelebrities,
  sendLocketFriendOrCelebrityRequest,
  syncSeedCelebritiesToFirestore,
} from './locketFriends.js';

function buildCorsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '*';
  const allowed = (env.ALLOWED_ORIGIN || '*').trim();
  const allowOrigin =
    allowed === '*'
      ? origin === 'null'
        ? '*'
        : origin
      : allowed
            .split(',')
            .map((s) => s.trim())
            .includes(origin)
        ? origin
        : allowed.split(',')[0].trim();

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Collab-Key',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(data, status, corsHeaders) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
    },
  });
}

const DEFAULT_ADMIN_EMAIL = 'trinhgiaphong2k9@gmail.com';

function extractBearerToken(request) {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice(7).trim();
}

function getAllowedAdminEmails(env = {}) {
  const extra = String(env.WINDHUB_ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set([DEFAULT_ADMIN_EMAIL, ...extra]);
}

async function verifyWindHubAdminRequest(request, env, fetchFn) {
  const collabKey = String(env.APPCHECK_COLLAB_KEY || '').trim();
  const providedKey = String(request.headers.get('x-collab-key') || '').trim();
  if (collabKey && providedKey && providedKey === collabKey) {
    return { ok: true, mode: 'collab-key' };
  }

  const bearer = extractBearerToken(request);
  if (!bearer) {
    return {
      ok: false,
      status: 403,
      error: 'Tiện ích đang tạm khóa, chỉ Quản trị viên WindHub mới được phép truy cập.',
    };
  }

  const user = await verifyWindHubFirebaseToken(bearer, env, fetchFn).catch(() => null);
  if (!user || !user.email) {
    return {
      ok: false,
      status: 403,
      error: 'Phiên Quản trị viên không hợp lệ hoặc đã hết hạn.',
    };
  }

  const allowedEmails = getAllowedAdminEmails(env);
  if (!allowedEmails.has(user.email.trim().toLowerCase())) {
    return {
      ok: false,
      status: 403,
      error: 'Tiện ích đang tạm khóa, chỉ Quản trị viên WindHub mới được phép truy cập.',
    };
  }

  return { ok: true, mode: 'windhub-admin', user };
}

export function createCelebrityWorkerHandler(fetchFn = fetch) {
  return async function handleRequest(request, env = {}) {
    const corsHeaders = buildCorsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    try {
      // 1. Health & AppCheck Diagnostics
      if (
        (request.method === 'GET' || request.method === 'HEAD') &&
        (path === '/' || path === '/health')
      ) {
        if (request.method === 'HEAD') {
          return new Response(null, {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              ...corsHeaders,
            },
          });
        }
        const appCheck = await getAppCheckDiagnostics(env, fetchFn);
        return jsonResponse(
          {
            ok: true,
            service: 'locket-celebrity-worker',
            configured: {
              adminOnlyMode: String(env.ADMIN_ONLY_MODE ?? 'true').toLowerCase() !== 'false',
              serviceAccount: Boolean(env.FIREBASE_SERVICE_ACCOUNT_JSON),
              encryptionSecret: Boolean(env.ENCRYPTION_SECRET),
              appCheckReady: appCheck.ready,
              appCheck,
            },
          },
          200,
          corsHeaders,
        );
      }

      // Chế độ khóa nội bộ mặc định: Bắt buộc xác thực Admin WindHub cho toàn bộ API Celebrity & Kết bạn
      const isAdminOnly = String(env.ADMIN_ONLY_MODE ?? 'true').toLowerCase() !== 'false';
      if (isAdminOnly && path.startsWith('/api/')) {
        const adminCheck = await verifyWindHubAdminRequest(request, env, fetchFn);
        if (!adminCheck.ok) {
          return jsonResponse(
            { ok: false, error: adminCheck.error },
            adminCheck.status || 403,
            corsHeaders,
          );
        }
      }

      // 2. AppCheck Status & Dynamic Apple DeviceCheck Registration
      if (request.method === 'GET' && path === '/api/appcheck/status') {
        const appCheck = await getAppCheckDiagnostics(env, fetchFn);
        return jsonResponse({ ok: true, appCheck }, 200, corsHeaders);
      }

      if (request.method === 'POST' && path === '/api/appcheck/register') {
        const adminCheck = await verifyWindHubAdminRequest(request, env, fetchFn);
        if (!adminCheck.ok) {
          return jsonResponse(
            {
              ok: false,
              error: 'Không có quyền cập nhật DeviceCheck token (cần X-Collab-Key hoặc tài khoản Admin WindHub).',
            },
            403,
            corsHeaders,
          );
        }
        const body = await request.json().catch(() => ({}));
        const result = await registerAndVerifyDeviceToken(
          {
            deviceToken: body?.deviceToken,
            verifyExchange: body?.verifyExchange !== false,
            env,
          },
          fetchFn,
        );
        return jsonResponse({ ok: true, ...result }, 200, corsHeaders);
      }

      // 3. Public WindHub Firestore Celebrity Catalog & Sync
      if (request.method === 'GET' && path === '/api/locket/celebrities/catalog') {
        const windhubIdToken = extractBearerToken(request);
        const forceRefresh = url.searchParams.get('refresh') === '1';
        const snapshot = await getFirestoreCelebrityCatalogSnapshot(
          { env, windhubIdToken, forceRefresh },
          fetchFn,
        );
        return jsonResponse({ ok: true, ...snapshot }, 200, corsHeaders);
      }

      if (request.method === 'POST' && path === '/api/locket/celebrities/sync-firestore') {
        const body = await request.json().catch(() => ({}));
        const windhubIdToken = extractBearerToken(request);
        const synced = await syncSeedCelebritiesToFirestore(
          { env, windhubIdToken, force: Boolean(body?.force) },
          fetchFn,
        );
        return jsonResponse({ ok: true, ...synced }, 200, corsHeaders);
      }

      // 4. Authenticated Locket Celebrity & Friend Endpoints
      if (
        request.method === 'POST' &&
        (path.startsWith('/api/locket/celebrities/') || path.startsWith('/api/locket/friends/'))
      ) {
        const body = await request.json().catch(() => ({}));
        const windhubIdToken = extractBearerToken(request);
        const session = await resolveLocketSession({ body, windhubIdToken, env }, fetchFn);
        const sessionTokenField =
          session.source === 'direct-login' || session.source === 'direct-token'
            ? { locketRefreshToken: session.refreshToken }
            : {};

        if (path === '/api/locket/celebrities/scan') {
          const result = await scanAccountCelebrities(
            { idToken: session.idToken, localId: session.localId, windhubIdToken, env },
            fetchFn,
          );
          return jsonResponse({ ok: true, ...result, ...sessionTokenField }, 200, corsHeaders);
        }

        if (path === '/api/locket/celebrities/directory') {
          const directory = await fetchPublicCelebrityDirectory(
            {
              idToken: session.idToken,
              windhubIdToken,
              limit: body?.limit,
              forceRefresh: Boolean(body?.forceRefresh),
              env,
            },
            fetchFn,
          );
          return jsonResponse({ ok: true, ...directory, ...sessionTokenField }, 200, corsHeaders);
        }

        if (path === '/api/locket/celebrities/lookup') {
          const found = await lookupLocketCelebrityOrUser(
            { idToken: session.idToken, windhubIdToken, query: body?.query, env },
            fetchFn,
          );
          return jsonResponse({ ok: true, user: found, ...sessionTokenField }, 200, corsHeaders);
        }

        if (
          path === '/api/locket/celebrities/add-friend' ||
          path === '/api/locket/friends/send-request'
        ) {
          const added = await sendLocketFriendOrCelebrityRequest(
            {
              idToken: session.idToken,
              targetUid: body?.targetUid,
              username: body?.username,
              inviteToken: body?.inviteToken,
              isCelebrity: body?.isCelebrity,
              env,
            },
            fetchFn,
          );
          return jsonResponse({ ok: true, ...added, ...sessionTokenField }, 200, corsHeaders);
        }

        if (path === '/api/locket/friends/requests') {
          const requests = await listLocketFriendRequests(
            {
              idToken: session.idToken,
              localId: session.localId,
              limit: body?.limit,
              env,
            },
            fetchFn,
          );
          return jsonResponse({ ok: true, ...requests, ...sessionTokenField }, 200, corsHeaders);
        }

        if (path === '/api/locket/friends/accept') {
          const accepted = await acceptIncomingFriendRequest(
            {
              idToken: session.idToken,
              targetUid: body?.targetUid,
              env,
            },
            fetchFn,
          );
          return jsonResponse({ ok: true, ...accepted, ...sessionTokenField }, 200, corsHeaders);
        }

        if (path === '/api/locket/friends/delete-requests') {
          const uids = Array.isArray(body?.targetUids)
            ? body.targetUids
            : body?.targetUid
              ? [body.targetUid]
              : [];
          const deleted = await deleteFriendRequestsBatch(
            {
              idToken: session.idToken,
              targetUids: uids,
              direction: body?.direction,
              env,
            },
            fetchFn,
          );
          return jsonResponse({ ok: true, ...deleted, ...sessionTokenField }, 200, corsHeaders);
        }

        if (path === '/api/locket/friends/remove') {
          const removed = await removeLocketFriend(
            {
              idToken: session.idToken,
              targetUid: body?.targetUid,
              env,
            },
            fetchFn,
          );
          return jsonResponse({ ok: true, ...removed, ...sessionTokenField }, 200, corsHeaders);
        }
      }

      return jsonResponse({ ok: false, error: 'Endpoint không tồn tại.' }, 404, corsHeaders);
    } catch (err) {
      const status = Number(err?.status) || 500;
      return jsonResponse(
        { ok: false, error: err?.message || 'Lỗi máy chủ Celebrity & Friends.' },
        status,
        corsHeaders,
      );
    }
  };
}
