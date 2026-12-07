// locket-streak-worker/src/firebaseAuth.js
// Xác thực Firebase Auth ID Token của WindHub & cấp Google OAuth2 Access Token từ Service Account (nếu có).

import { base64UrlToBytes, bytesToBase64Url } from './crypto.js';

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

let firebaseJwksCache = { keys: null, expiresAt: 0 };
const serviceTokenCacheMap = new Map();

function parseJwtParts(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const decoder = new TextDecoder();
    const header = JSON.parse(decoder.decode(base64UrlToBytes(parts[0])));
    const payload = JSON.parse(decoder.decode(base64UrlToBytes(parts[1])));
    return { header, payload, signedContent: `${parts[0]}.${parts[1]}`, signatureStr: parts[2] };
  } catch {
    return null;
  }
}

async function fetchFirebaseJWKS(fetchFn = fetch) {
  const now = Date.now();
  if (firebaseJwksCache.keys && firebaseJwksCache.expiresAt > now) {
    return firebaseJwksCache.keys;
  }

  const res = await fetchFn(FIREBASE_JWKS_URL, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`Không thể tải khóa công khai Firebase (${res.status}).`);
  }
  const data = await res.json();
  if (!Array.isArray(data?.keys)) {
    throw new Error('Phản hồi JWKS của Firebase không hợp lệ.');
  }
  firebaseJwksCache = { keys: data.keys, expiresAt: now + 6 * 3600 * 1000 };
  return data.keys;
}

/**
 * Xác thực Firebase Auth ID Token của người dùng WindHub.
 * Trả về `{ uid, email, name, picture }`.
 */
export async function verifyWindHubFirebaseToken(idToken, env = {}, fetchFn = fetch) {
  if (!idToken) throw new Error('Thiếu mã xác thực WindHub (Authorization Bearer token).');

  const parsed = parseJwtParts(idToken);
  if (!parsed) throw new Error('Định dạng Firebase ID Token không hợp lệ.');

  const { header, payload, signedContent, signatureStr } = parsed;

  if (env.ALLOW_MOCK_AUTH === 'true' && payload.iss === 'mock_firebase_auth') {
    if (!payload.sub) throw new Error('Thiếu sub trong mock token.');
    return {
      uid: payload.sub,
      email: payload.email || 'mock@windhub.app',
      name: payload.name || 'Mock WindHub User',
      picture: payload.picture || '',
    };
  }

  if (header.alg !== 'RS256') {
    throw new Error(`Thuật toán JWT không được hỗ trợ: ${header.alg}`);
  }

  const projectId = (env.WINDHUB_FIREBASE_PROJECT_ID || 'windhub1407').trim();
  if (payload.aud !== projectId) {
    throw new Error(`Token sai project audience (nhận ${payload.aud}, cần ${projectId}).`);
  }

  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  if (payload.iss !== expectedIssuer) {
    throw new Error(`Token sai issuer (${payload.iss}).`);
  }

  if (!payload.sub || typeof payload.sub !== 'string' || !payload.sub.trim()) {
    throw new Error('Thiếu UID (sub) trong Firebase ID Token.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp < nowSec - 60) {
    throw new Error('Phiên đăng nhập WindHub đã hết hạn, vui lòng thử lại.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Thời gian phát hành token không hợp lệ.');
  }

  const keys = await fetchFirebaseJWKS(fetchFn);
  const matchingKey = keys.find((k) => k.kid === header.kid);
  if (!matchingKey) {
    throw new Error(`Không tìm thấy khóa Firebase phù hợp cho kid: ${header.kid}`);
  }

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    matchingKey,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );

  const isValid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    base64UrlToBytes(signatureStr),
    new TextEncoder().encode(signedContent),
  );

  if (!isValid) {
    throw new Error('Chữ ký Firebase ID Token không hợp lệ.');
  }

  return {
    uid: payload.sub,
    email: payload.email || '',
    name: payload.name || '',
    picture: payload.picture || '',
  };
}

function pemToArrayBuffer(pem) {
  const b64 = String(pem || '')
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Tạo Google OAuth2 Access Token từ `env.FIREBASE_SERVICE_ACCOUNT_JSON` (nếu có).
 * Mặc định cấp scope Firestore (`datastore`), có thể truyền scope `drive.readonly` để đọc thư mục Google Drive công khai.
 */
export async function getServiceAccountAccessToken(
  env = {},
  fetchFn = fetch,
  scope = 'https://www.googleapis.com/auth/datastore',
) {
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) return '';

  const sa =
    typeof env.FIREBASE_SERVICE_ACCOUNT_JSON === 'string'
      ? JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON)
      : env.FIREBASE_SERVICE_ACCOUNT_JSON;

  if (!sa?.client_email || !sa?.private_key) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON thiếu client_email hoặc private_key.');
  }

  const cacheKey = `${sa.client_email}::${scope}`;
  const now = Date.now();
  const cached = serviceTokenCacheMap.get(cacheKey);
  if (cached && cached.token && cached.expiresAt > now + 60_000) {
    return cached.token;
  }

  const iat = Math.floor(now / 1000);
  const exp = iat + 3600;
  const encoder = new TextEncoder();

  const headerB64 = bytesToBase64Url(encoder.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claimB64 = bytesToBase64Url(
    encoder.encode(
      JSON.stringify({
        iss: sa.client_email,
        scope,
        aud: 'https://oauth2.googleapis.com/token',
        iat,
        exp,
      }),
    ),
  );
  const signingInput = `${headerB64}.${claimB64}`;

  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, encoder.encode(signingInput));
  const assertion = `${signingInput}.${bytesToBase64Url(new Uint8Array(sig))}`;

  const tokenRes = await fetchFn('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text().catch(() => '');
    throw new Error(`Không thể lấy Google OAuth2 token từ Service Account (${tokenRes.status}): ${errText}`);
  }

  const tokenJson = await tokenRes.json();
  const entry = {
    token: tokenJson.access_token,
    expiresAt: now + (Number(tokenJson.expires_in) || 3600) * 1000,
  };
  serviceTokenCacheMap.set(cacheKey, entry);
  return entry.token;
}
