// locket-streak-worker/src/firestore.js
// Đọc / ghi tài khoản Locket đã mã hóa vào Firestore REST API của WindHub (windhub1407).

import { getServiceAccountAccessToken } from './firebaseAuth.js';

const COLLECTION = 'locket_streak_accounts';
export const CELEBRITY_COLLECTION = 'locket_celebrities';

function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if ('stringValue' in entry) return entry.stringValue;
  if ('booleanValue' in entry) return entry.booleanValue;
  if ('integerValue' in entry) return Number(entry.integerValue);
  if ('doubleValue' in entry) return Number(entry.doubleValue);
  if ('nullValue' in entry) return null;
  return null;
}

export function toFirestoreFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj || {})) {
    fields[k] = toFirestoreValue(v);
  }
  return fields;
}

export function fromFirestoreFields(fields) {
  const out = {};
  for (const [k, v] of Object.entries(fields || {})) {
    out[k] = fromFirestoreValue(v);
  }
  return out;
}

export function resolveFirestoreProjectId(env = {}) {
  if (env.WINDHUB_FIREBASE_PROJECT_ID && String(env.WINDHUB_FIREBASE_PROJECT_ID).trim()) {
    return String(env.WINDHUB_FIREBASE_PROJECT_ID).trim();
  }
  if (env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    try {
      const sa =
        typeof env.FIREBASE_SERVICE_ACCOUNT_JSON === 'string'
          ? JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON)
          : env.FIREBASE_SERVICE_ACCOUNT_JSON;
      if (sa?.project_id) return String(sa.project_id).trim();
    } catch {
      // Fallback sang windhub1407
    }
  }
  return 'windhub1407';
}

function getDocumentsBaseUrl(env = {}) {
  const projectId = resolveFirestoreProjectId(env);
  return (
    env.WINDHUB_FIRESTORE_BASE ||
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`
  ).replace(/\/+$/, '');
}

function buildCollectionUrl(env, collectionName = COLLECTION) {
  return `${getDocumentsBaseUrl(env)}/${collectionName}`;
}

function buildDocUrl(uid, env) {
  return `${buildCollectionUrl(env)}/${encodeURIComponent(uid)}`;
}

async function resolveBearer(env, userIdToken, fetchFn) {
  if (env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return getServiceAccountAccessToken(env, fetchFn);
  }
  return userIdToken;
}

function buildFirestoreError(actionLabel, status, errText) {
  if (status === 403 || String(errText).includes('PERMISSION_DENIED')) {
    const err = new Error(
      `${actionLabel}: Firestore từ chối quyền truy cập (403 PERMISSION_DENIED). Hãy thêm rule cho collection 'locket_streak_accounts/{userId}' hoặc cấu hình FIREBASE_SERVICE_ACCOUNT_JSON trên Render.`,
    );
    err.status = 403;
    return err;
  }
  const err = new Error(`${actionLabel} (${status}): ${errText}`);
  err.status = 502;
  return err;
}

export async function getLocketAccountDoc(uid, userIdToken, env, fetchFn = fetch) {
  const bearer = await resolveBearer(env, userIdToken, fetchFn);
  const res = await fetchFn(buildDocUrl(uid, env), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${bearer}`,
      Accept: 'application/json',
    },
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw buildFirestoreError('Lỗi đọc Firestore', res.status, errText);
  }
  const doc = await res.json();
  return fromFirestoreFields(doc.fields || {});
}

export async function upsertLocketAccountDoc(uid, data, userIdToken, env, fetchFn = fetch) {
  const bearer = await resolveBearer(env, userIdToken, fetchFn);
  const res = await fetchFn(buildDocUrl(uid, env), {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${bearer}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ fields: toFirestoreFields(data) }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw buildFirestoreError('Lỗi lưu Firestore', res.status, errText);
  }
  const doc = await res.json();
  return fromFirestoreFields(doc.fields || {});
}

export async function deleteLocketAccountDoc(uid, userIdToken, env, fetchFn = fetch) {
  const bearer = await resolveBearer(env, userIdToken, fetchFn);
  const res = await fetchFn(buildDocUrl(uid, env), {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${bearer}`,
      Accept: 'application/json',
    },
  });

  if (res.status === 404) return true;
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw buildFirestoreError('Lỗi xóa Firestore', res.status, errText);
  }
  return true;
}

/**
 * Liệt kê toàn bộ tài khoản trong `locket_streak_accounts` (dùng cho Cron Job khi có FIREBASE_SERVICE_ACCOUNT_JSON).
 */
export async function listLocketAccountDocs(env, fetchFn = fetch) {
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    throw new Error('Cần cấu hình FIREBASE_SERVICE_ACCOUNT_JSON để Cron Job quét danh sách tài khoản.');
  }
  const bearer = await getServiceAccountAccessToken(env, fetchFn);
  const items = [];
  let pageToken = '';

  do {
    const qs = new URLSearchParams({ pageSize: '100' });
    if (pageToken) qs.set('pageToken', pageToken);
    const res = await fetchFn(`${buildCollectionUrl(env)}?${qs.toString()}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${bearer}`,
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw buildFirestoreError('Lỗi liệt kê Firestore', res.status, errText);
    }
    const json = await res.json();
    for (const doc of json.documents || []) {
      const docId = String(doc.name || '').split('/').pop();
      if (docId) {
        items.push({ uid: docId, data: fromFirestoreFields(doc.fields || {}) });
      }
    }
    pageToken = json.nextPageToken || '';
  } while (pageToken);

  return items;
}

/**
 * Đọc toàn bộ danh bạ Celebrity từ collection `locket_celebrities` trên Firestore.
 * Trả về `null` nếu môi trường hiện tại chưa có Service Account hoặc token xác thực Firestore.
 */
export async function listCelebrityCatalogDocs(env = {}, userIdToken = '', fetchFn = fetch) {
  const bearer = await resolveBearer(env, userIdToken, fetchFn);
  if (!bearer) return null;

  const items = [];
  let pageToken = '';

  do {
    const qs = new URLSearchParams({ pageSize: '300' });
    if (pageToken) qs.set('pageToken', pageToken);
    const res = await fetchFn(`${buildCollectionUrl(env, CELEBRITY_COLLECTION)}?${qs.toString()}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${bearer}`,
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw buildFirestoreError('Lỗi đọc danh bạ Celebrity trên Firestore', res.status, errText);
    }
    const json = await res.json();
    for (const doc of json.documents || []) {
      const docId = String(doc.name || '').split('/').pop();
      if (docId) {
        const parsed = fromFirestoreFields(doc.fields || {});
        items.push({
          ...parsed,
          uid: parsed.uid || docId,
        });
      }
    }
    pageToken = json.nextPageToken || '';
  } while (pageToken);

  return items;
}

/**
 * Ghi hàng loạt (batch commit) danh sách Celebrity vào collection `locket_celebrities/{uid}`
 * chỉ với 1 HTTP request cho tối đa 200 bản ghi/lần.
 */
export async function upsertCelebrityCatalogDocs(
  entries = [],
  env = {},
  userIdToken = '',
  fetchFn = fetch,
) {
  const validEntries = (Array.isArray(entries) ? entries : []).filter((e) => e && e.uid);
  if (validEntries.length === 0) return 0;

  const bearer = await resolveBearer(env, userIdToken, fetchFn);
  if (!bearer) return 0;

  const projectId = resolveFirestoreProjectId(env);
  const commitUrl = `${getDocumentsBaseUrl(env)}:commit`;
  const nowIso = new Date().toISOString();
  let written = 0;

  for (let i = 0; i < validEntries.length; i += 200) {
    const chunk = validEntries.slice(i, i + 200);
    const writes = chunk.map((item) => ({
      update: {
        name: `projects/${projectId}/databases/(default)/documents/${CELEBRITY_COLLECTION}/${item.uid}`,
        fields: toFirestoreFields({
          uid: String(item.uid),
          username: String(item.username || ''),
          note: String(item.note || item.displayName || ''),
          token: String(item.token || item.inviteToken || ''),
          countryCode: String(item.countryCode || 'VN'),
          active: item.active !== false,
          source: String(item.source || 'seed'),
          updatedAt: String(item.updatedAt || nowIso),
        }),
      },
    }));

    const res = await fetchFn(commitUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bearer}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ writes }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw buildFirestoreError('Lỗi đồng bộ danh bạ Celebrity lên Firestore', res.status, errText);
    }
    await res.json().catch(() => ({}));
    written += chunk.length;
  }

  return written;
}

/**
 * Đảm bảo collection `locket_celebrities` trên Firestore đã được khởi tạo từ `seedItems`.
 * Nếu chưa có quyền Firestore (ví dụ chạy local test không có Service Account), tự động fallback về `seedItems`.
 */
export async function ensureCelebrityCatalogSeeded(
  seedItems = [],
  env = {},
  userIdToken = '',
  fetchFn = fetch,
) {
  try {
    const existing = await listCelebrityCatalogDocs(env, userIdToken, fetchFn);
    if (existing === null) {
      return { items: seedItems, seeded: false, fromFirestore: false };
    }
    if (existing.length > 0) {
      return { items: existing, seeded: false, fromFirestore: true };
    }
    if (seedItems.length > 0) {
      await upsertCelebrityCatalogDocs(seedItems, env, userIdToken, fetchFn);
    }
    return { items: seedItems, seeded: true, fromFirestore: true };
  } catch (err) {
    return {
      items: seedItems,
      seeded: false,
      fromFirestore: false,
      fallbackReason: err?.message || 'Firestore unavailable',
    };
  }
}
