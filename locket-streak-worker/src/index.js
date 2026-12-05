// locket-streak-worker/src/index.js
import { encryptJsonPayload, maskEmail } from './crypto.js';
import { verifyWindHubFirebaseToken } from './firebaseAuth.js';
import {
  deleteLocketAccountDoc,
  getLocketAccountDoc,
  upsertLocketAccountDoc,
} from './firestore.js';
import { fetchLocketUserProfile, loginLocketWithEmail } from './locketAuth.js';
import {
  fetchPublicCelebrityDirectory,
  getFirestoreCelebrityCatalogSnapshot,
  lookupLocketCelebrityOrUser,
  resolveLocketSession,
  scanAccountCelebrities,
  sendLocketFriendOrCelebrityRequest,
  syncSeedCelebritiesToFirestore,
} from './locketCelebrity.js';
import { executeBlackStreakPostForDoc, runDueStreakPosts } from './locketStreak.js';
import { checkCardRendererHealth } from './streakCardRenderer.js';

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
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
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

function toSafeAccountSummary(doc) {
  if (!doc) return null;
  return {
    locketUid: doc.locketUid || '',
    locketEmailMasked: doc.locketEmailMasked || '',
    username: doc.username || '',
    displayName: doc.displayName || '',
    avatarUrl: doc.avatarUrl || '',
    scheduleTime: doc.scheduleTime || '20:00',
    timezone: doc.timezone || 'Asia/Ho_Chi_Minh',
    streakEnabled: Boolean(doc.streakEnabled),
    isPrivate: doc.isPrivate !== false,
    autoDelete: Boolean(doc.autoDelete),
    siteUrl: doc.siteUrl || '',
    lastStreakDateVN: doc.lastStreakDateVN || '',
    lastStreakCount: Number(doc.lastStreakCount || 0),
    lastPostAt: doc.lastPostAt || '',
    lastPostStatus: doc.lastPostStatus || '',
    lastPostError: doc.lastPostError || '',
    lastMomentId: doc.lastMomentId || '',
    hasEncryptedCredentials: Boolean(doc.encryptedCredentials),
    hasStoredPassword: Boolean(doc.hasStoredPassword),
    encryptionAlgorithm: doc.encryptionAlgorithm || 'AES-256-GCM',
    updatedAt: doc.updatedAt || '',
  };
}

function extractBearerToken(request) {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice(7).trim();
}

function validateScheduleTime(rawTime) {
  if (typeof rawTime !== 'string') return '20:00';
  const trimmed = rawTime.trim();
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed) ? trimmed : '20:00';
}

function sanitizeSiteUrl(rawUrl, fallback = '') {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return fallback;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {}
  return fallback;
}

export function createWorkerHandler(fetchFn = fetch) {
  return async function handleRequest(request, env = {}) {
    const corsHeaders = buildCorsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    try {
      if ((request.method === 'GET' || request.method === 'HEAD') && (path === '/' || path === '/health')) {
        if (request.method === 'HEAD') {
          return new Response(null, {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              ...corsHeaders,
            },
          });
        }
        const renderer = await checkCardRendererHealth();
        return jsonResponse(
          {
            ok: true,
            service: 'locket-streak-worker',
            configured: {
              encryptionSecret: Boolean(env.ENCRYPTION_SECRET),
              locketApiKey: true,
              serviceAccount: Boolean(env.FIREBASE_SERVICE_ACCOUNT_JSON),
              cronSecret: Boolean(env.CRON_SECRET),
              schedulerActive: Boolean(env.FIREBASE_SERVICE_ACCOUNT_JSON),
              rendererReady: renderer.ready,
              rendererError: renderer.error,
            },
          },
          200,
          corsHeaders,
        );
      }

      if ((request.method === 'GET' || request.method === 'POST') && path === '/api/locket/streak/cron') {
        const expectedCron = (env.CRON_SECRET || '').trim();
        const queryKey = (url.searchParams.get('key') || '').trim();
        const providedCron =
          queryKey || request.headers.get('x-cron-key')?.trim() || extractBearerToken(request);
        if (!expectedCron || providedCron !== expectedCron) {
          return jsonResponse({ ok: false, error: 'Cron key không hợp lệ.' }, 401, corsHeaders);
        }
        const summary = await runDueStreakPosts(env, fetchFn);
        return jsonResponse({ ok: true, ...summary }, 200, corsHeaders);
      }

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

      if (request.method === 'POST' && path.startsWith('/api/locket/celebrities/')) {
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

        if (path === '/api/locket/celebrities/add-friend') {
          const added = await sendLocketFriendOrCelebrityRequest(
            {
              idToken: session.idToken,
              targetUid: body?.targetUid,
              username: body?.username,
              inviteToken: body?.inviteToken,
              env,
            },
            fetchFn,
          );
          return jsonResponse({ ok: true, ...added, ...sessionTokenField }, 200, corsHeaders);
        }

        return jsonResponse({ ok: false, error: 'Endpoint không tồn tại.' }, 404, corsHeaders);
      }

      if (
        path !== '/api/locket/login' &&
        path !== '/api/locket/status' &&
        path !== '/api/locket/logout' &&
        path !== '/api/locket/streak/config' &&
        path !== '/api/locket/streak/post-now'
      ) {
        return jsonResponse({ ok: false, error: 'Endpoint không tồn tại.' }, 404, corsHeaders);
      }

      const windhubIdToken = extractBearerToken(request);
      let windhubUser;
      try {
        windhubUser = await verifyWindHubFirebaseToken(windhubIdToken, env, fetchFn);
      } catch (authErr) {
        return jsonResponse(
          { ok: false, error: authErr.message || 'Xác thực WindHub thất bại.' },
          401,
          corsHeaders,
        );
      }

      if (request.method === 'GET' && path === '/api/locket/status') {
        const doc = await getLocketAccountDoc(windhubUser.uid, windhubIdToken, env, fetchFn);
        return jsonResponse(
          {
            ok: true,
            connected: Boolean(doc && doc.encryptedCredentials),
            account: toSafeAccountSummary(doc),
          },
          200,
          corsHeaders,
        );
      }

      if (request.method === 'POST' && path === '/api/locket/logout') {
        await deleteLocketAccountDoc(windhubUser.uid, windhubIdToken, env, fetchFn);
        return jsonResponse({ ok: true, disconnected: true }, 200, corsHeaders);
      }

      if (request.method === 'POST' && path === '/api/locket/streak/config') {
        const existing = await getLocketAccountDoc(windhubUser.uid, windhubIdToken, env, fetchFn);
        if (!existing || !existing.encryptedCredentials) {
          return jsonResponse(
            { ok: false, error: 'Bạn chưa liên kết tài khoản Locket.' },
            404,
            corsHeaders,
          );
        }
        const body = await request.json().catch(() => ({}));
        const nextDoc = {
          ...existing,
          streakEnabled:
            typeof body?.streakEnabled === 'boolean'
              ? body.streakEnabled
              : Boolean(existing.streakEnabled),
          scheduleTime:
            typeof body?.scheduleTime === 'string'
              ? validateScheduleTime(body.scheduleTime)
              : existing.scheduleTime || '20:00',
          isPrivate:
            typeof body?.isPrivate === 'boolean'
              ? body.isPrivate
              : existing.isPrivate !== false,
          autoDelete:
            typeof body?.autoDelete === 'boolean'
              ? body.autoDelete
              : Boolean(existing.autoDelete),
          siteUrl: sanitizeSiteUrl(body?.siteUrl, existing.siteUrl || ''),
          updatedAt: new Date().toISOString(),
        };
        const saved = await upsertLocketAccountDoc(
          windhubUser.uid,
          nextDoc,
          windhubIdToken,
          env,
          fetchFn,
        );
        return jsonResponse({ ok: true, account: toSafeAccountSummary(saved) }, 200, corsHeaders);
      }

      if (request.method === 'POST' && path === '/api/locket/streak/post-now') {
        const existing = await getLocketAccountDoc(windhubUser.uid, windhubIdToken, env, fetchFn);
        if (!existing || !existing.encryptedCredentials) {
          return jsonResponse(
            { ok: false, error: 'Bạn chưa liên kết tài khoản Locket.' },
            404,
            corsHeaders,
          );
        }
        const body = await request.json().catch(() => ({}));
        const docWithSite = {
          ...existing,
          siteUrl: sanitizeSiteUrl(body?.siteUrl, existing.siteUrl || ''),
        };
        const posted = await executeBlackStreakPostForDoc(
          {
            uid: windhubUser.uid,
            doc: docWithSite,
            windhubIdToken,
            env,
          },
          fetchFn,
        );
        return jsonResponse(
          {
            ok: true,
            momentId: posted.momentId,
            yyyymmdd: posted.yyyymmdd,
            deletedAfterPost: posted.deletedAfterPost,
            usedFallbackBlackImage: posted.usedFallbackBlackImage,
            renderError: posted.renderError,
            account: toSafeAccountSummary(posted.saved),
          },
          200,
          corsHeaders,
        );
      }

      if (request.method === 'POST' && path === '/api/locket/login') {
        const body = await request.json().catch(() => null);
        const email = typeof body?.email === 'string' ? body.email.trim() : '';
        const password = typeof body?.password === 'string' ? body.password : '';
        const savePassword = Boolean(body?.savePassword);
        const scheduleTime = validateScheduleTime(body?.scheduleTime);
        const timezone =
          typeof body?.timezone === 'string' && body.timezone.trim()
            ? body.timezone.trim()
            : 'Asia/Ho_Chi_Minh';

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return jsonResponse({ ok: false, error: 'Email Locket không hợp lệ.' }, 400, corsHeaders);
        }
        if (!password || password.length < 4) {
          return jsonResponse(
            { ok: false, error: 'Vui lòng nhập mật khẩu Locket hợp lệ.' },
            400,
            corsHeaders,
          );
        }

        const authRes = await loginLocketWithEmail(
          {
            email,
            password,
            locketApiKey: env.LOCKET_FIREBASE_API_KEY,
            authApiBase: env.LOCKET_AUTH_API_BASE,
          },
          fetchFn,
        );

        const profile = await fetchLocketUserProfile(
          {
            localId: authRes.localId,
            idToken: authRes.idToken,
            firestoreBase: env.LOCKET_FIRESTORE_BASE,
          },
          fetchFn,
        );

        const secretPayload = {
          email: authRes.email,
          localId: authRes.localId,
          refreshToken: authRes.refreshToken,
          ...(savePassword ? { password } : {}),
          savedAt: new Date().toISOString(),
        };

        const encryptedCredentials = await encryptJsonPayload(secretPayload, env.ENCRYPTION_SECRET);
        const nowIso = new Date().toISOString();

        const firestoreDoc = {
          windhubUid: windhubUser.uid,
          windhubEmail: windhubUser.email || '',
          locketUid: authRes.localId,
          locketEmailMasked: maskEmail(authRes.email),
          username: profile?.username || '',
          displayName: profile?.displayName || authRes.displayName || authRes.email.split('@')[0],
          avatarUrl: profile?.avatarUrl || '',
          encryptedCredentials,
          encryptionAlgorithm: 'AES-256-GCM',
          hasStoredPassword: savePassword,
          scheduleTime,
          timezone,
          streakEnabled: true,
          isPrivate: body?.isPrivate !== false,
          autoDelete: Boolean(body?.autoDelete),
          siteUrl: sanitizeSiteUrl(body?.siteUrl, ''),
          updatedAt: nowIso,
        };

        const saved = await upsertLocketAccountDoc(
          windhubUser.uid,
          firestoreDoc,
          windhubIdToken,
          env,
          fetchFn,
        );

        return jsonResponse(
          {
            ok: true,
            connected: true,
            account: toSafeAccountSummary(saved),
          },
          200,
          corsHeaders,
        );
      }

      return jsonResponse({ ok: false, error: 'Method không được hỗ trợ.' }, 405, corsHeaders);
    } catch (err) {
      const status = typeof err?.status === 'number' ? err.status : 500;
      if (status >= 500) {
        console.error('[locket-streak-worker] Unhandled error:', err);
      }
      return jsonResponse(
        { ok: false, error: err?.message || 'Lỗi máy chủ nội bộ.' },
        status,
        corsHeaders,
      );
    }
  };
}

export default {
  fetch: createWorkerHandler(fetch),
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runDueStreakPosts(env, fetch));
  },
};
