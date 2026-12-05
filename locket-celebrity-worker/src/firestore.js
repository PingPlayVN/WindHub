// locket-celebrity-worker/src/firestore.js
// Lưu trữ danh bạ Celebrity (`locket_celebrities`), trạng thái AppCheck (`locket_appcheck_state/default`)
// và đọc tài khoản liên kết (`locket_streak_accounts`) trên Firestore WindHub (`windhub1407`).

import { getServiceAccountAccessToken } from './firebaseAuth.js';

const ACCOUNT_COLLECTION = 'locket_streak_accounts';
export const CELEBRITY_COLLECTION = 'locket_celebrities';
export const APPCHECK_COLLECTION = 'locket_appcheck_state';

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

function buildCollectionUrl(env, collectionName) {
  return `${getDocumentsBaseUrl(env)}/${collectionName}`;
}

async function resolveBearer(env, userIdToken, fetchFn) {
  if (env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return getServiceAccountAccessToken(env, fetchFn);
  }
  return userIdToken || '';
}

function buildFirestoreError(actionLabel, status, errText) {
  const err = new Error(`${actionLabel} (${status}): ${errText}`);
  err.status = status === 403 ? 403 : 502;
  return err;
}

export async function getLocketAccountDoc(uid, userIdToken, env = {}, fetchFn = fetch) {
  const bearer = await resolveBearer(env, userIdToken, fetchFn);
  if (!bearer) return null;
  const res = await fetchFn(
    `${buildCollectionUrl(env, ACCOUNT_COLLECTION)}/${encodeURIComponent(uid)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${bearer}`,
        Accept: 'application/json',
      },
    },
  );
  if (res.status === 404) return null;
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw buildFirestoreError('Lỗi đọc tài khoản Locket liên kết', res.status, errText);
  }
  const doc = await res.json();
  return fromFirestoreFields(doc.fields || {});
}

export async function getAppCheckStateDoc(env = {}, fetchFn = fetch) {
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) return null;
  try {
    const bearer = await getServiceAccountAccessToken(env, fetchFn);
    if (!bearer) return null;
    const res = await fetchFn(`${buildCollectionUrl(env, APPCHECK_COLLECTION)}/default`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${bearer}`,
        Accept: 'application/json',
      },
    });
    if (res.status === 404) return null;
    if (!res.ok) return null;
    const doc = await res.json();
    return fromFirestoreFields(doc.fields || {});
  } catch {
    return null;
  }
}

export async function upsertAppCheckStateDoc(data = {}, env = {}, fetchFn = fetch) {
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) return false;
  try {
    const bearer = await getServiceAccountAccessToken(env, fetchFn);
    if (!bearer) return false;
    const res = await fetchFn(`${buildCollectionUrl(env, APPCHECK_COLLECTION)}/default`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${bearer}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ fields: toFirestoreFields(data) }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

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
