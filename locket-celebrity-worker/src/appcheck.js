// locket-celebrity-worker/src/appcheck.js
// Quy đổi Apple DeviceCheck Token -> Firebase AppCheck Token (`X-Firebase-AppCheck`)
// theo kiến trúc `itskevinz/locket-dio/api/src/modules/appcheck` (tích hợp RAM cache + lưu bền vững trên Firestore thay Redis).

import { getAppCheckStateDoc, upsertAppCheckStateDoc } from './firestore.js';

export const DEFAULT_APPCHECK_API_BASE = 'https://firebaseappcheck.googleapis.com';
export const DEFAULT_LOCKET_PROJECT_ID = 'locket-4252a';
export const DEFAULT_LOCKET_APP_CHECK_DEVICE_ID = '1:641029076083:ios:cc8eb46290d69b234fa606';
const DEFAULT_LOCKET_FIREBASE_API_KEY = 'AIzaSyCQngaaXQIfJaH0aS2l7REgIjD7nL431So';

const APPCHECK_SAFETY_MARGIN_MS = 5 * 60 * 1000; // Làm mới sớm 5 phút (cache ~55 phút cho token 1 giờ)

let appCheckMemState = {
  token: '',
  expiresAt: 0,
  deviceToken: '',
  limitedUse: false,
  lastError: '',
  loadedFromFirestore: false,
};

export function clearAppCheckCache() {
  appCheckMemState = {
    token: '',
    expiresAt: 0,
    deviceToken: '',
    limitedUse: false,
    lastError: '',
    loadedFromFirestore: false,
  };
}

export function decodeJwtExpMs(jwtToken) {
  if (!jwtToken || typeof jwtToken !== 'string') return 0;
  const parts = jwtToken.split('.');
  if (parts.length !== 3) return 0;
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const parsed = JSON.parse(atob(padded));
    return typeof parsed?.exp === 'number' ? parsed.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

export function isAppCheckJwtFresh(jwtToken, marginMs = 45_000) {
  if (!jwtToken || typeof jwtToken !== 'string') return false;
  const expMs = decodeJwtExpMs(jwtToken);
  if (!expMs) return true; // Token mock trong môi trường test không chứa exp
  return expMs > Date.now() + marginMs;
}

export function normalizeDeviceCheckToken(value) {
  if (!value) return null;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;

    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return normalizeDeviceCheckToken(JSON.parse(trimmed));
      } catch {
        // Không phải JSON thì coi là chuỗi Base64 DeviceCheck gốc
      }
    }

    return {
      deviceToken: trimmed,
      limitedUse: false,
    };
  }

  if (typeof value === 'object') {
    const rawToken = String(
      value.deviceToken || value.device_token || value.token || '',
    ).trim();
    if (!rawToken) return null;

    return {
      deviceToken: rawToken,
      limitedUse: Boolean(value.limitedUse ?? value.limited_use ?? false),
    };
  }

  return null;
}

function parseTtlToMs(ttlStr) {
  if (!ttlStr) return 3600 * 1000;
  const match = String(ttlStr).match(/^(\d+(?:\.\d+)?)s$/i);
  if (!match) return 3600 * 1000;
  return Math.round(Number(match[1]) * 1000);
}

/**
 * Gọi Firebase AppCheck REST API:
 * `POST ${FIREBASE_APPCHECK_API_BASE}/v1/projects/locket-4252a/apps/${deviceId}:exchangeDeviceCheckToken`
 */
export async function generateAppCheckTokenFromDeviceCheck(
  rawDeviceToken,
  env = {},
  fetchFn = fetch,
) {
  const normalized = normalizeDeviceCheckToken(rawDeviceToken);
  if (!normalized) {
    const err = new Error('Thiếu Apple DeviceCheck token hợp lệ.');
    err.code = 'DEVICE_CHECK_TOKEN_UNAVAILABLE';
    err.status = 400;
    throw err;
  }

  const apiBase = (env.FIREBASE_APPCHECK_API_BASE || DEFAULT_APPCHECK_API_BASE).replace(
    /\/+$/,
    '',
  );
  const projectId = (env.LOCKET_FIREBASE_PROJECT_ID || DEFAULT_LOCKET_PROJECT_ID).trim();
  const deviceId = (
    env.LOCKET_APP_CHECK_DEVICE_ID ||
    env.APPCHECK_DEVICE_ID ||
    DEFAULT_LOCKET_APP_CHECK_DEVICE_ID
  ).trim();
  const apiKey = (env.LOCKET_FIREBASE_API_KEY || DEFAULT_LOCKET_FIREBASE_API_KEY).trim();

  const url = `${apiBase}/v1/projects/${projectId}/apps/${deviceId}:exchangeDeviceCheckToken`;

  const res = await fetchFn(url, {
    method: 'POST',
    headers: {
      'Accept-Language': 'vi-VN,vi;q=0.9',
      'Content-Type': 'application/json',
      Accept: '*/*',
      'User-Agent': 'Locket/1 CFNetwork/1498.700.2 Darwin/23.6.0',
      'X-Ios-Bundle-Identifier': 'com.locket.Locket',
      'X-Goog-Api-Key': apiKey,
      'X-firebase-client':
        'H4sIAAAAAAAAE13QzWrDMAwA4FcJOsd14tCF5d777ksPriMvpk5sLKU_lL77Elo2MOggf5Il0ANG1IlPqJmg-36A_sGZoQMdo0cRvWYb0tRLF6h4GQ3nXqrmoJp2E-KQsJecFiwGjD7ce0lXZzlO6_vizFp0X2OYsd6XTWFdQqFP3Mta7dao3jJrf2dn6OX1n8cozIjmnPcvPGZkzZQL5WvsMmfiZmLtfa6BMkkmA-L0L4HEBRO5sI1vd21xM2HALT_UnwpKGDTjdmBQlfoQ1V5UDRyfxxLe36BTz19KXvi4jAEAAA',
    },
    body: JSON.stringify({
      deviceToken: normalized.deviceToken,
      limitedUse: normalized.limitedUse,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.token) {
    const apiMessage =
      data?.error?.message || `Firebase AppCheck từ chối đổi token (HTTP ${res.status}).`;
    const err = new Error(apiMessage);
    err.status = res.status || 502;
    err.code =
      res.status === 429
        ? 'APPCHECK_RATE_LIMITED'
        : res.status === 401 || res.status === 403
          ? 'APPCHECK_ATTESTATION_FAILED'
          : 'APPCHECK_GENERATION_FAILED';
    throw err;
  }

  const ttlMs = parseTtlToMs(data.ttl);
  const jwtExpMs = decodeJwtExpMs(data.token);
  const effectiveExpMs = jwtExpMs || Date.now() + ttlMs;
  const cacheUntilMs = Math.max(Date.now() + 60_000, effectiveExpMs - APPCHECK_SAFETY_MARGIN_MS);

  return {
    token: data.token,
    ttl: data.ttl || '3600s',
    expiresAt: cacheUntilMs,
  };
}

async function hydrateFromFirestoreOnce(env, fetchFn) {
  if (appCheckMemState.loadedFromFirestore) return;
  appCheckMemState.loadedFromFirestore = true;

  const doc = await getAppCheckStateDoc(env, fetchFn);
  if (!doc) return;

  if (doc.deviceToken) {
    appCheckMemState.deviceToken = String(doc.deviceToken);
    appCheckMemState.limitedUse = Boolean(doc.limitedUse);
  }
  if (
    doc.cachedAppCheckToken &&
    Number(doc.cachedExpiresAt || 0) > Date.now() &&
    isAppCheckJwtFresh(doc.cachedAppCheckToken)
  ) {
    appCheckMemState.token = String(doc.cachedAppCheckToken);
    appCheckMemState.expiresAt = Number(doc.cachedExpiresAt);
  }
}

/**
 * Lấy hoặc tự động đổi mới `X-Firebase-AppCheck` token:
 * 1) `LOCKET_APP_CHECK_TOKEN` trực tiếp nếu JWT còn hạn
 * 2) Cache RAM / Firestore (`locket_appcheck_state/default`) còn hạn (~55 phút)
 * 3) Đổi từ `deviceToken` đã đăng ký động hoặc biến môi trường `LOCKET_APP_CHECK_DEVICE_TOKEN`
 * 4) Nếu chưa có nguồn DeviceCheck -> trả về `{ token: '', available: false }` (tuyệt đối không gắn JWT hết hạn!)
 */
export async function resolveOptionalAppCheck(env = {}, fetchFn = fetch) {
  const directJwt = String(env.LOCKET_APP_CHECK_TOKEN || '').trim();
  if (directJwt && isAppCheckJwtFresh(directJwt)) {
    return {
      token: directJwt,
      available: true,
      source: 'env-appcheck-token',
      expiresAt: decodeJwtExpMs(directJwt),
    };
  }

  if (
    appCheckMemState.token &&
    appCheckMemState.expiresAt > Date.now() &&
    isAppCheckJwtFresh(appCheckMemState.token)
  ) {
    return {
      token: appCheckMemState.token,
      available: true,
      source: 'memory-cache',
      expiresAt: appCheckMemState.expiresAt,
    };
  }

  await hydrateFromFirestoreOnce(env, fetchFn);

  if (
    appCheckMemState.token &&
    appCheckMemState.expiresAt > Date.now() &&
    isAppCheckJwtFresh(appCheckMemState.token)
  ) {
    return {
      token: appCheckMemState.token,
      available: true,
      source: 'firestore-cache',
      expiresAt: appCheckMemState.expiresAt,
    };
  }

  const candidateDeviceToken =
    normalizeDeviceCheckToken({
      deviceToken: appCheckMemState.deviceToken,
      limitedUse: appCheckMemState.limitedUse,
    }) || normalizeDeviceCheckToken(env.LOCKET_APP_CHECK_DEVICE_TOKEN);

  if (!candidateDeviceToken) {
    return {
      token: '',
      available: false,
      source: 'unavailable',
      expiresAt: 0,
    };
  }

  try {
    const generated = await generateAppCheckTokenFromDeviceCheck(
      candidateDeviceToken,
      env,
      fetchFn,
    );
    appCheckMemState.token = generated.token;
    appCheckMemState.expiresAt = generated.expiresAt;
    appCheckMemState.lastError = '';

    await upsertAppCheckStateDoc(
      {
        deviceToken: candidateDeviceToken.deviceToken,
        limitedUse: candidateDeviceToken.limitedUse,
        cachedAppCheckToken: generated.token,
        cachedExpiresAt: generated.expiresAt,
        updatedAt: new Date().toISOString(),
      },
      env,
      fetchFn,
    );

    return {
      token: generated.token,
      available: true,
      source: 'devicecheck-exchange',
      expiresAt: generated.expiresAt,
    };
  } catch (err) {
    appCheckMemState.lastError = err?.message || 'AppCheck generation failed';
    return {
      token: '',
      available: false,
      source: 'exchange-failed',
      error: appCheckMemState.lastError,
      errorCode: err?.code || 'APPCHECK_GENERATION_FAILED',
    };
  }
}

/**
 * Đăng ký mới `deviceToken` (từ iPhone Shortcut / Admin UI / `x-collab-key`)
 * và đổi thử ngay lập tức sang AppCheck JWT để kiểm tra tính hợp lệ.
 */
export async function registerAndVerifyDeviceToken(
  { deviceToken, verifyExchange = true, env = {} },
  fetchFn = fetch,
) {
  const normalized = normalizeDeviceCheckToken(deviceToken);
  if (!normalized) {
    const err = new Error('Chuỗi LOCKET_APP_CHECK_DEVICE_TOKEN không hợp lệ.');
    err.status = 400;
    throw err;
  }

  let generated = null;
  if (verifyExchange) {
    generated = await generateAppCheckTokenFromDeviceCheck(normalized, env, fetchFn);
    appCheckMemState.token = generated.token;
    appCheckMemState.expiresAt = generated.expiresAt;
  }

  appCheckMemState.deviceToken = normalized.deviceToken;
  appCheckMemState.limitedUse = normalized.limitedUse;
  appCheckMemState.lastError = '';
  appCheckMemState.loadedFromFirestore = true;

  await upsertAppCheckStateDoc(
    {
      deviceToken: normalized.deviceToken,
      limitedUse: normalized.limitedUse,
      cachedAppCheckToken: generated?.token || appCheckMemState.token || '',
      cachedExpiresAt: generated?.expiresAt || appCheckMemState.expiresAt || 0,
      updatedAt: new Date().toISOString(),
    },
    env,
    fetchFn,
  );

  return {
    registered: true,
    verified: Boolean(generated?.token),
    expiresAt: generated?.expiresAt || appCheckMemState.expiresAt || 0,
  };
}

export async function getAppCheckDiagnostics(env = {}, fetchFn = fetch) {
  await hydrateFromFirestoreOnce(env, fetchFn);
  const directJwt = String(env.LOCKET_APP_CHECK_TOKEN || '').trim();
  const hasFreshDirectJwt = Boolean(directJwt && isAppCheckJwtFresh(directJwt));
  const hasEnvDeviceToken = Boolean(normalizeDeviceCheckToken(env.LOCKET_APP_CHECK_DEVICE_TOKEN));
  const hasStoredDeviceToken = Boolean(appCheckMemState.deviceToken);
  const hasFreshCachedJwt = Boolean(
    appCheckMemState.token &&
      appCheckMemState.expiresAt > Date.now() &&
      isAppCheckJwtFresh(appCheckMemState.token),
  );

  return {
    appCheckApiBase: env.FIREBASE_APPCHECK_API_BASE || DEFAULT_APPCHECK_API_BASE,
    deviceId:
      env.LOCKET_APP_CHECK_DEVICE_ID ||
      env.APPCHECK_DEVICE_ID ||
      DEFAULT_LOCKET_APP_CHECK_DEVICE_ID,
    ready: hasFreshDirectJwt || hasFreshCachedJwt || hasEnvDeviceToken || hasStoredDeviceToken,
    hasEnvDeviceToken,
    hasStoredDeviceToken,
    hasFreshCachedJwt: hasFreshDirectJwt || hasFreshCachedJwt,
    cachedExpiresAt: hasFreshCachedJwt ? appCheckMemState.expiresAt : 0,
    lastError: appCheckMemState.lastError || '',
  };
}
