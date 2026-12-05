// locket-celebrity-worker/src/locketFriends.js
// Hệ thống Celebrity & Kết bạn Locket độc lập (tổng hợp chuẩn iOS từ locketlam + locket-dio appcheck).

import { resolveOptionalAppCheck } from './appcheck.js';
import { CELEBRITY_CATALOG } from './celebrityCatalog.js';
import { decryptJsonPayload } from './crypto.js';
import { verifyWindHubFirebaseToken } from './firebaseAuth.js';
import {
  CELEBRITY_COLLECTION,
  ensureCelebrityCatalogSeeded,
  getLocketAccountDoc,
  listCelebrityCatalogDocs,
  resolveFirestoreProjectId,
  upsertCelebrityCatalogDocs,
} from './firestore.js';
import {
  fetchLocketUserProfile,
  loginLocketWithEmail,
  refreshLocketIdToken,
} from './locketAuth.js';

const CATALOG_CACHE_TTL_MS = 30 * 60 * 1000;

let catalogMemCache = {
  items: null,
  fromFirestore: false,
  seeded: false,
  fetchedAt: 0,
};

export function clearCelebrityCatalogCache() {
  catalogMemCache = {
    items: null,
    fromFirestore: false,
    seeded: false,
    fetchedAt: 0,
  };
}

function getKnownCatalogList() {
  return Array.isArray(catalogMemCache.items) && catalogMemCache.items.length > 0
    ? catalogMemCache.items
    : CELEBRITY_CATALOG;
}

const createIntValue = (v) => ({
  '@type': 'type.googleapis.com/google.protobuf.Int64Value',
  value: String(v),
});

export function createLocketAnalytics() {
  return {
    experiments: {
      flag_4: createIntValue(43),
      flag_7: createIntValue(800),
      flag_10: createIntValue(505),
      flag_14: createIntValue(500),
      flag_15: createIntValue(501),
      flag_16: createIntValue(303),
      flag_18: createIntValue(1203),
      flag_19: createIntValue(52),
      flag_22: createIntValue(1203),
      flag_23: createIntValue(400),
      flag_25: createIntValue(23),
    },
    amplitude: {
      device_id: crypto.randomUUID().toUpperCase(),
      session_id: createIntValue(Date.now()),
    },
    google_analytics: {
      app_instance_id: '5BDC04DA16FF4B0C9CA14FFB9C502900',
    },
    ios_version: '2.68.0.2523',
    platform: 'ios',
  };
}

export function buildLocketHeaders({ idToken = '', appCheckToken = '', env = {} } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'Accept-Language': 'en-US',
    'User-Agent': 'com.locket.Locket/2.68.0 iPhone/18.0.1 hw/iPhone15_3',
    'X-Ios-Bundle-Identifier': 'com.locket.Locket',
    'X-Client-Version': 'iOS/FirebaseSDK/10.23.1/FirebaseCore-iOS',
    'X-Firebase-GMPID':
      env.LOCKET_APP_CHECK_DEVICE_ID || '1:641029076083:ios:cc8eb46290d69b234fa606',
    'X-Firebase-Client':
      'H4sIAAAAAAAAAKtWykhNLCpJSk0sKVayio7VUSpLLSrOzM9TslIyUqoFAFyivEQfAAAA',
  };
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }
  // Chỉ gắn X-Firebase-AppCheck khi thực sự có token tươi hợp lệ (tránh bị 401 do token cũ hết hạn)
  if (appCheckToken) {
    headers['X-Firebase-AppCheck'] = appCheckToken;
  }
  return headers;
}

function decodeJwtUserId(token) {
  if (typeof token !== 'string') return '';
  const parts = token.split('.');
  if (parts.length !== 3) return '';
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const json = JSON.parse(atob(padded));
    return json.user_id || json.uid || json.sub || '';
  } catch {
    return '';
  }
}

export function normalizeRelationshipValue(value) {
  const status = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-');
  return status === 'friend' ? 'friends' : status || 'none';
}

export function normalizeLocketAvatarUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  return rawUrl.replace(
    /^https:\/\/firebasestorage\.googleapis\.com(:443)?\/v0\/b\/locket-img\/o\//i,
    'https://cdn.locketcamera.com/v0/b/locket-img/o/',
  );
}

export function normalizeCelebrityUser(raw, extra = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const uid = raw.uid || raw.id || extra.uid || '';
  if (!uid) return null;

  const firstName = raw.first_name ?? extra.firstName ?? '';
  const lastName = raw.last_name ?? extra.lastName ?? '';
  const username = raw.username ?? extra.username ?? '';
  const fullName = `${firstName} ${lastName}`.trim();
  const celebData = raw.celebrity_data || extra.celebrityData || null;
  const friendCount = Number(celebData?.friend_count ?? extra.friendCount ?? 0);
  const maxFriends = Number(celebData?.max_friends ?? extra.maxFriends ?? 0);
  const isCelebrity = Boolean(
    raw.celebrity || extra.isCelebrity || (celebData && maxFriends > 0),
  );
  const inviteToken = extra.inviteToken || extra.token || '';
  const inviteUrl = inviteToken
    ? `https://locket.camera/invites/${inviteToken}?type=UsernameLink`
    : username
      ? `https://locket.cam/${username}`
      : `https://locket.camera/links/${uid}`;

  return {
    uid,
    username,
    firstName,
    lastName,
    displayName: fullName || extra.note || username || uid.slice(0, 8),
    note: extra.note || '',
    avatarUrl: normalizeLocketAvatarUrl(raw.profile_picture_url || raw.thumbnail_url || ''),
    badge: raw.badge || null,
    isCelebrity,
    friendshipStatus: normalizeRelationshipValue(
      raw.friendship_status || extra.friendshipStatus || 'none',
    ),
    friendCount,
    maxFriends,
    hasSlot: maxFriends > 0 ? friendCount < maxFriends : true,
    slotPercent:
      maxFriends > 0 ? Math.min(100, Math.round((friendCount / maxFriends) * 100)) : 0,
    inviteToken,
    inviteUrl,
    profileUrl: username ? `https://locket.cam/${username}` : `https://locket.camera/links/${uid}`,
    addedAt: extra.addedAt || '',
    hidden: Boolean(extra.hidden),
  };
}

export async function loadCelebrityCatalog(
  { env = {}, windhubIdToken = '', forceRefresh = false } = {},
  fetchFn = fetch,
) {
  const now = Date.now();
  if (
    !forceRefresh &&
    catalogMemCache.items &&
    catalogMemCache.fromFirestore &&
    now - catalogMemCache.fetchedAt < CATALOG_CACHE_TTL_MS
  ) {
    return {
      items: catalogMemCache.items,
      fromFirestore: true,
      seeded: false,
      cached: true,
    };
  }

  const loaded = await ensureCelebrityCatalogSeeded(
    CELEBRITY_CATALOG,
    env,
    windhubIdToken,
    fetchFn,
  );

  if (loaded.fromFirestore) {
    catalogMemCache = {
      items: loaded.items,
      fromFirestore: true,
      seeded: Boolean(loaded.seeded),
      fetchedAt: now,
    };
  }

  return {
    items: loaded.items,
    fromFirestore: Boolean(loaded.fromFirestore),
    seeded: Boolean(loaded.seeded),
    cached: false,
  };
}

export async function syncSeedCelebritiesToFirestore(
  { env = {}, windhubIdToken = '', force = false } = {},
  fetchFn = fetch,
) {
  const projectId = resolveFirestoreProjectId(env);
  const existing = await listCelebrityCatalogDocs(env, windhubIdToken, fetchFn);
  if (existing === null) {
    return {
      projectId,
      collection: CELEBRITY_COLLECTION,
      syncedCount: 0,
      totalCatalog: CELEBRITY_CATALOG.length,
      fromFirestore: false,
    };
  }

  const existingMap = new Map(existing.map((item) => [item.uid, item]));
  const missingOrIncomplete = [];
  const nowIso = new Date().toISOString();

  for (const seed of CELEBRITY_CATALOG) {
    const cur = existingMap.get(seed.uid);
    if (!cur || force) {
      const nextItem = {
        uid: seed.uid,
        username: cur?.username || seed.username || '',
        note: cur?.note || seed.note || '',
        token: cur?.token || seed.token || '',
        countryCode: cur?.countryCode || seed.countryCode || 'VN',
        active: cur ? cur.active !== false : true,
        source: cur?.source || 'seed',
        updatedAt: nowIso,
      };
      missingOrIncomplete.push(nextItem);
      existingMap.set(seed.uid, nextItem);
    } else if ((!cur.token && seed.token) || (!cur.note && seed.note)) {
      const merged = {
        ...cur,
        username: cur.username || seed.username || '',
        note: cur.note || seed.note || '',
        token: cur.token || seed.token || '',
        countryCode: cur.countryCode || seed.countryCode || 'VN',
        active: cur.active !== false,
        updatedAt: nowIso,
      };
      missingOrIncomplete.push(merged);
      existingMap.set(seed.uid, merged);
    }
  }

  let syncedCount = 0;
  if (missingOrIncomplete.length > 0) {
    syncedCount = await upsertCelebrityCatalogDocs(
      missingOrIncomplete,
      env,
      windhubIdToken,
      fetchFn,
    );
  }

  const mergedItems = Array.from(existingMap.values());
  catalogMemCache = {
    items: mergedItems,
    fromFirestore: true,
    seeded: existing.length === 0 && syncedCount > 0,
    fetchedAt: Date.now(),
  };

  return {
    projectId,
    collection: CELEBRITY_COLLECTION,
    syncedCount,
    totalCatalog: mergedItems.filter((item) => item.active !== false).length,
    fromFirestore: true,
  };
}

export async function getFirestoreCelebrityCatalogSnapshot(
  { env = {}, windhubIdToken = '', forceRefresh = false } = {},
  fetchFn = fetch,
) {
  const projectId = resolveFirestoreProjectId(env);
  const catalog = await loadCelebrityCatalog({ env, windhubIdToken, forceRefresh }, fetchFn);
  const items = (catalog.items || [])
    .filter((item) => item && item.uid && item.active !== false)
    .map((item) =>
      normalizeCelebrityUser(
        {
          uid: item.uid,
          username: item.username || '',
          celebrity: true,
        },
        {
          ...item,
          isCelebrity: true,
        },
      ),
    )
    .filter(Boolean);

  return {
    projectId,
    collection: CELEBRITY_COLLECTION,
    fromFirestore: catalog.fromFirestore,
    seeded: catalog.seeded,
    cachedCatalog: catalog.cached,
    totalCatalog: items.length,
    items,
  };
}

export async function syncDiscoveredCelebritiesToFirestore(
  celebrityUsers = [],
  { env = {}, windhubIdToken = '' } = {},
  fetchFn = fetch,
) {
  const candidates = (Array.isArray(celebrityUsers) ? celebrityUsers : []).filter(
    (u) => u && u.uid && u.isCelebrity,
  );
  if (candidates.length === 0) return 0;
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON && !windhubIdToken) return 0;

  const catalog = await loadCelebrityCatalog({ env, windhubIdToken }, fetchFn);
  if (!catalog.fromFirestore) return 0;

  const knownMap = new Map((catalog.items || []).map((item) => [item.uid, item]));
  const toUpsert = [];
  const nowIso = new Date().toISOString();

  for (const u of candidates) {
    const existing = knownMap.get(u.uid);
    const nextToken = u.inviteToken || existing?.token || '';
    const nextUsername = u.username || existing?.username || '';
    const nextNote = existing?.note || u.displayName || u.username || '';

    if (!existing || (!existing.username && nextUsername) || (!existing.token && nextToken)) {
      const record = {
        uid: u.uid,
        username: nextUsername,
        note: nextNote,
        token: nextToken,
        countryCode: existing?.countryCode || 'VN',
        active: existing ? existing.active !== false : true,
        source: existing?.source || 'auto-discovered',
        updatedAt: nowIso,
      };
      toUpsert.push(record);
      knownMap.set(u.uid, record);
    }
  }

  if (toUpsert.length === 0) return 0;

  try {
    const written = await upsertCelebrityCatalogDocs(toUpsert, env, windhubIdToken, fetchFn);
    if (written > 0) {
      catalogMemCache = {
        items: Array.from(knownMap.values()),
        fromFirestore: true,
        seeded: false,
        fetchedAt: Date.now(),
      };
    }
    return written;
  } catch {
    return 0;
  }
}

export async function resolveLocketSession(
  { body = {}, windhubIdToken = '', env = {} },
  fetchFn = fetch,
) {
  const directRefresh =
    typeof body?.locketRefreshToken === 'string' ? body.locketRefreshToken.trim() : '';
  const directEmail = typeof body?.email === 'string' ? body.email.trim() : '';
  const directPassword = typeof body?.password === 'string' ? body.password : '';

  if (directRefresh) {
    const refreshed = await refreshLocketIdToken(
      {
        refreshToken: directRefresh,
        locketApiKey: env.LOCKET_FIREBASE_API_KEY,
        secureTokenBase: env.LOCKET_SECURETOKEN_BASE,
      },
      fetchFn,
    );
    const localId = refreshed.localId || decodeJwtUserId(refreshed.idToken);
    return {
      idToken: refreshed.idToken,
      refreshToken: refreshed.refreshToken,
      localId,
      source: 'direct-token',
    };
  }

  if (directEmail && directPassword) {
    const authRes = await loginLocketWithEmail(
      {
        email: directEmail,
        password: directPassword,
        locketApiKey: env.LOCKET_FIREBASE_API_KEY,
        authApiBase: env.LOCKET_AUTH_API_BASE,
      },
      fetchFn,
    );
    return {
      idToken: authRes.idToken,
      refreshToken: authRes.refreshToken,
      localId: authRes.localId,
      source: 'direct-login',
    };
  }

  if (!windhubIdToken) {
    const err = new Error('Vui lòng đăng nhập tài khoản Locket hoặc liên kết qua WindHub.');
    err.status = 401;
    throw err;
  }

  const windhubUser = await verifyWindHubFirebaseToken(windhubIdToken, env, fetchFn);
  const doc = await getLocketAccountDoc(windhubUser.uid, windhubIdToken, env, fetchFn);
  if (!doc || !doc.encryptedCredentials) {
    const err = new Error(
      'Tài khoản WindHub chưa liên kết Locket. Hãy nhập Email & Mật khẩu Locket bên dưới.',
    );
    err.status = 404;
    throw err;
  }

  if (!env.ENCRYPTION_SECRET) {
    const err = new Error(
      'Máy chủ Celebrity chưa cấu hình ENCRYPTION_SECRET để giải mã WindHub Vault. Hãy nhập Email/Mật khẩu Locket trực tiếp hoặc thêm ENCRYPTION_SECRET trên Render.',
    );
    err.status = 500;
    throw err;
  }

  const creds = await decryptJsonPayload(doc.encryptedCredentials, env.ENCRYPTION_SECRET);
  try {
    const refreshed = await refreshLocketIdToken(
      {
        refreshToken: creds.refreshToken,
        locketApiKey: env.LOCKET_FIREBASE_API_KEY,
        secureTokenBase: env.LOCKET_SECURETOKEN_BASE,
      },
      fetchFn,
    );
    return {
      idToken: refreshed.idToken,
      refreshToken: refreshed.refreshToken,
      localId:
        creds.localId ||
        doc.locketUid ||
        refreshed.localId ||
        decodeJwtUserId(refreshed.idToken),
      source: 'windhub-vault',
    };
  } catch (refreshErr) {
    if (!creds.email || !creds.password) throw refreshErr;
    const relogin = await loginLocketWithEmail(
      {
        email: creds.email,
        password: creds.password,
        locketApiKey: env.LOCKET_FIREBASE_API_KEY,
        authApiBase: env.LOCKET_AUTH_API_BASE,
      },
      fetchFn,
    );
    return {
      idToken: relogin.idToken,
      refreshToken: relogin.refreshToken,
      localId: relogin.localId,
      source: 'windhub-vault',
    };
  }
}

export async function fetchLocketUserByUid(
  { idToken, targetUid, env = {} },
  fetchFn = fetch,
) {
  if (!targetUid) return null;
  const base = (env.LOCKET_API_BASE || 'https://api.locketcamera.com').replace(/\/+$/, '');
  try {
    const res = await fetchFn(`${base}/fetchUserV2`, {
      method: 'POST',
      headers: buildLocketHeaders({ idToken, env }),
      body: JSON.stringify({
        data: {
          user_uid: targetUid,
          analytics: {
            platform: 'ios',
            ios_version: '2.68.0.2523',
          },
        },
      }),
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    return json?.result?.data || null;
  } catch {
    return null;
  }
}

async function batchFetchUsersByUid(entries, idToken, env, fetchFn = fetch, batchSize = 25) {
  const results = [];
  for (let i = 0; i < entries.length; i += batchSize) {
    const slice = entries.slice(i, i + batchSize);
    const settled = await Promise.all(
      slice.map(async (entry) => {
        const raw = await fetchLocketUserByUid(
          { idToken, targetUid: entry.uid, env },
          fetchFn,
        );
        return normalizeCelebrityUser(raw || { uid: entry.uid }, entry);
      }),
    );
    for (const item of settled) {
      if (item) results.push(item);
    }
  }
  return results;
}

async function queryLocketUserSubcollection(
  { idToken, localId, collectionId, firestoreBase },
  fetchFn = fetch,
) {
  const base = (
    firestoreBase || 'https://firestore.googleapis.com/v1/projects/locket-4252a/databases'
  ).replace(/\/+$/, '');
  const url = `${base}/(default)/documents/users/${encodeURIComponent(localId)}:runQuery`;

  const res = await fetchFn(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        orderBy: [{ direction: 'ASCENDING', field: { fieldPath: '__name__' } }],
        limit: 5000,
      },
    }),
  });

  if (!res.ok) return [];
  const rows = await res.json().catch(() => []);
  if (!Array.isArray(rows)) return [];

  const parsed = [];
  for (const row of rows) {
    const doc = row?.document;
    if (!doc) continue;
    const f = doc.fields || {};
    const docId = String(doc.name || '').split('/').pop() || '';
    const uid =
      f.user?.stringValue ||
      f.requesting_user?.stringValue ||
      f.requested_user?.stringValue ||
      f.to?.stringValue ||
      f.uid?.stringValue ||
      docId;
    if (!uid) continue;
    parsed.push({
      uid,
      docId,
      isCelebrityFlag: Boolean(f.celebrity?.booleanValue),
      hidden: Boolean(f.hidden?.booleanValue),
      addedAt: f.created_at?.timestampValue || doc.createTime || '',
    });
  }
  return parsed;
}

export async function scanAccountCelebrities(
  { idToken, localId, windhubIdToken = '', env = {} },
  fetchFn = fetch,
) {
  const [ownerProfile, friendDocs, outgoingDocs, incomingDocs] = await Promise.all([
    fetchLocketUserProfile(
      {
        localId,
        idToken,
        firestoreBase: env.LOCKET_FIRESTORE_BASE,
      },
      fetchFn,
    ),
    queryLocketUserSubcollection(
      {
        idToken,
        localId,
        collectionId: 'friends',
        firestoreBase: env.LOCKET_FIRESTORE_BASE,
      },
      fetchFn,
    ),
    queryLocketUserSubcollection(
      {
        idToken,
        localId,
        collectionId: 'outgoing_friend_requests',
        firestoreBase: env.LOCKET_FIRESTORE_BASE,
      },
      fetchFn,
    ),
    queryLocketUserSubcollection(
      {
        idToken,
        localId,
        collectionId: 'incoming_friend_requests',
        firestoreBase: env.LOCKET_FIRESTORE_BASE,
      },
      fetchFn,
    ),
  ]);

  const knownByUid = new Map(getKnownCatalogList().map((item) => [item.uid, item]));
  const flaggedMap = new Map();
  const unflaggedFriends = [];

  for (const f of friendDocs) {
    const known = knownByUid.get(f.uid);
    const isKnownCeleb = f.isCelebrityFlag || Boolean(known);
    const entry = {
      uid: f.uid,
      isCelebrity: isKnownCeleb,
      note: known?.note || '',
      token: known?.token || '',
      hidden: f.hidden,
      addedAt: f.addedAt,
      friendshipStatus: 'friends',
    };
    if (isKnownCeleb) {
      flaggedMap.set(f.uid, entry);
    } else {
      unflaggedFriends.push(entry);
    }
  }

  for (const req of outgoingDocs) {
    if (!flaggedMap.has(req.uid)) {
      const known = knownByUid.get(req.uid);
      const isKnownCeleb = req.isCelebrityFlag || Boolean(known);
      const entry = {
        uid: req.uid,
        isCelebrity: isKnownCeleb,
        note: known?.note || '',
        token: known?.token || '',
        addedAt: req.addedAt,
        friendshipStatus: 'outgoing-follow-request',
      };
      if (isKnownCeleb) {
        flaggedMap.set(req.uid, entry);
      } else {
        unflaggedFriends.push(entry);
      }
    }
  }

  const inspectQueue = [...flaggedMap.values(), ...unflaggedFriends.slice(0, 180)];
  const detailed = await batchFetchUsersByUid(inspectQueue, idToken, env, fetchFn, 25);

  const celebrities = detailed
    .filter((u) => u.isCelebrity || u.badge === 'locket_gold')
    .sort((a, b) => {
      if (a.friendshipStatus === 'friends' && b.friendshipStatus !== 'friends') return -1;
      if (a.friendshipStatus !== 'friends' && b.friendshipStatus === 'friends') return 1;
      return b.friendCount - a.friendCount;
    });

  const autoSavedCount = await syncDiscoveredCelebritiesToFirestore(
    celebrities,
    { env, windhubIdToken },
    fetchFn,
  );

  return {
    owner: {
      uid: localId,
      username: ownerProfile?.username || '',
      displayName: ownerProfile?.displayName || '',
      avatarUrl: normalizeLocketAvatarUrl(ownerProfile?.avatarUrl || ''),
      totalFriends: friendDocs.length,
      totalOutgoingRequests: outgoingDocs.length,
      totalIncomingRequests: incomingDocs.length,
      celebrityCount: celebrities.filter((c) => c.friendshipStatus === 'friends').length,
      pendingCelebrityCount: celebrities.filter((c) => c.friendshipStatus !== 'friends').length,
    },
    autoSavedToFirestore: autoSavedCount,
    celebrities,
  };
}

export async function fetchPublicCelebrityDirectory(
  { idToken, windhubIdToken = '', limit = 112, forceRefresh = false, env = {} },
  fetchFn = fetch,
) {
  const catalog = await loadCelebrityCatalog({ env, windhubIdToken, forceRefresh }, fetchFn);
  const activeList = (catalog.items || [])
    .filter((item) => item && item.uid && item.active !== false)
    .map((item) => ({ ...item, isCelebrity: true }));
  const capped = activeList.slice(0, Math.min(Math.max(Number(limit) || 112, 1), 200));
  const detailed = await batchFetchUsersByUid(capped, idToken, env, fetchFn, 28);

  return {
    totalCatalog: activeList.length,
    fromFirestore: catalog.fromFirestore,
    seeded: catalog.seeded,
    cachedCatalog: catalog.cached,
    items: detailed.sort((a, b) => {
      if (a.friendshipStatus === 'friends' && b.friendshipStatus !== 'friends') return -1;
      if (a.friendshipStatus !== 'friends' && b.friendshipStatus === 'friends') return 1;
      if (a.hasSlot && !b.hasSlot) return -1;
      if (!a.hasSlot && b.hasSlot) return 1;
      return b.friendCount - a.friendCount;
    }),
  };
}

export async function scrapeLocketInviteFromWeb(username, fetchFn = fetch) {
  if (!username) return null;
  const clean = String(username).replace(/^@+/, '').trim();
  if (!clean) return null;
  try {
    const res = await fetchFn(`https://locket.cam/${encodeURIComponent(clean)}`, {
      method: 'GET',
      headers: {
        'User-Agent': 'com.locket.Locket/2.68.0 iPhone/27.0',
      },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const encodedMatch = html.match(/locket\.camera%2Finvites%2F([A-Za-z0-9_-]{28,64})/i);
    const directMatch = html.match(/locket\.camera\/invites\/([A-Za-z0-9_-]{28,64})/i);
    const inviteToken = encodedMatch?.[1] || directMatch?.[1] || '';
    if (!inviteToken) return null;
    return {
      uid: inviteToken.slice(0, 28),
      inviteToken,
    };
  } catch {
    return null;
  }
}

export async function fetchLocketUserByInviteToken(
  { idToken, inviteToken, env = {} },
  fetchFn = fetch,
) {
  if (!inviteToken) return null;
  const base = (env.LOCKET_API_BASE || 'https://api.locketcamera.com').replace(/\/+$/, '');
  try {
    const res = await fetchFn(`${base}/fetchUserForInviteToken`, {
      method: 'POST',
      headers: buildLocketHeaders({ idToken, env }),
      body: JSON.stringify({
        data: {
          invite_token: inviteToken,
          analytics: createLocketAnalytics(),
        },
      }),
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    return json?.result?.data?.user || json?.result?.data || null;
  } catch {
    return null;
  }
}

export async function lookupLocketCelebrityOrUser(
  { idToken, windhubIdToken = '', query, env = {} },
  fetchFn = fetch,
) {
  const rawInput = String(query || '').trim();
  if (!rawInput) {
    const err = new Error('Vui lòng nhập @username, liên kết locket.cam hoặc UID.');
    err.status = 400;
    throw err;
  }

  let cleanQuery = rawInput;
  let extractedInviteToken = '';

  const inviteMatch = rawInput.match(/locket\.camera\/invites\/([A-Za-z0-9_-]{28,64})/i);
  if (inviteMatch) {
    extractedInviteToken = inviteMatch[1];
    cleanQuery = extractedInviteToken.slice(0, 28);
  } else {
    const camMatch = rawInput.match(/locket\.cam\/([A-Za-z0-9._-]+)/i);
    if (camMatch) {
      cleanQuery = camMatch[1];
    }
  }
  cleanQuery = cleanQuery.replace(/^@+/, '').trim();

  const base = (env.LOCKET_API_BASE || 'https://api.locketcamera.com').replace(/\/+$/, '');

  const finalizeFoundUser = async (normalized) => {
    if (normalized?.isCelebrity) {
      await syncDiscoveredCelebritiesToFirestore(
        [normalized],
        { env, windhubIdToken },
        fetchFn,
      );
    }
    return normalized;
  };

  if (extractedInviteToken) {
    const byInvite = await fetchLocketUserByInviteToken(
      { idToken, inviteToken: extractedInviteToken, env },
      fetchFn,
    );
    if (byInvite?.uid) {
      const known = getKnownCatalogList().find((c) => c.uid === byInvite.uid);
      return finalizeFoundUser(
        normalizeCelebrityUser(byInvite, {
          note: known?.note || '',
          inviteToken: extractedInviteToken,
        }),
      );
    }
  }

  if (/^[A-Za-z0-9]{28}$/.test(cleanQuery) && !cleanQuery.includes('.')) {
    const byUid = await fetchLocketUserByUid(
      { idToken, targetUid: cleanQuery, env },
      fetchFn,
    );
    if (byUid) {
      const known = getKnownCatalogList().find((c) => c.uid === cleanQuery);
      return finalizeFoundUser(
        normalizeCelebrityUser(byUid, {
          note: known?.note || '',
          inviteToken: extractedInviteToken || known?.token || '',
        }),
      );
    }
  }

  try {
    const res = await fetchFn(`${base}/getUserByUsername`, {
      method: 'POST',
      headers: buildLocketHeaders({ idToken, env }),
      body: JSON.stringify({
        data: {
          username: cleanQuery,
          analytics: createLocketAnalytics(),
        },
      }),
    });
    if (res.ok) {
      const json = await res.json().catch(() => null);
      const userData = json?.result?.data;
      if (userData?.uid) {
        const known = getKnownCatalogList().find((c) => c.uid === userData.uid);
        const scraped = await scrapeLocketInviteFromWeb(userData.username || cleanQuery, fetchFn);
        return finalizeFoundUser(
          normalizeCelebrityUser(userData, {
            note: known?.note || '',
            inviteToken: scraped?.inviteToken || extractedInviteToken || known?.token || '',
          }),
        );
      }
    }
  } catch {
    // Fallback bóc tách từ locket.cam
  }

  const scraped = await scrapeLocketInviteFromWeb(cleanQuery, fetchFn);
  if (scraped?.uid) {
    const byUid = await fetchLocketUserByUid(
      { idToken, targetUid: scraped.uid, env },
      fetchFn,
    );
    if (byUid) {
      const known = getKnownCatalogList().find((c) => c.uid === scraped.uid);
      return finalizeFoundUser(
        normalizeCelebrityUser(byUid, {
          note: known?.note || '',
          inviteToken: scraped.inviteToken || known?.token || '',
        }),
      );
    }
  }

  const err = new Error(`Không tìm thấy tài khoản Locket "${cleanQuery}".`);
  err.status = 404;
  throw err;
}

const CONFIRMED_CELEB_STATUSES = new Set([
  'friends',
  'outgoing-request',
  'outgoing-follow-request',
  'follower-waitlist',
]);

const CONFIRMED_FRIEND_STATUSES = new Set(['friends', 'outgoing-request']);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Gửi kết bạn chuẩn iOS:
 * - Nếu mục tiêu là Celebrity -> gọi `POST /sendFollowRequest` (`celebrity_uid`, `intent: "add-friend"`)
 * - Nếu mục tiêu là Người thường -> gọi `POST /sendFriendRequest` (`user_uid`, `source: "inviteCardPopup"`, `invite_variant: 1002`)
 * Tự động đổi và đính kèm `X-Firebase-AppCheck` từ `appcheck.js` và kiểm tra xác nhận `friendship_status` trên Locket.
 */
export async function sendLocketFriendOrCelebrityRequest(
  {
    idToken,
    targetUid,
    username = '',
    inviteToken = '',
    isCelebrity: hintCelebrity,
    env = {},
  },
  fetchFn = fetch,
) {
  const uid = String(targetUid || '').trim();
  if (!uid) {
    const err = new Error('Thiếu UID tài khoản mục tiêu.');
    err.status = 400;
    throw err;
  }

  const catalogMatch =
    getKnownCatalogList().find((c) => c.uid === uid) ||
    CELEBRITY_CATALOG.find((c) => c.uid === uid);
  let resolvedToken = String(inviteToken || catalogMatch?.token || '').trim();
  if (!resolvedToken && username) {
    const scraped = await scrapeLocketInviteFromWeb(username, fetchFn);
    if (scraped?.inviteToken) resolvedToken = scraped.inviteToken;
  }

  // 1. Preflight đọc hồ sơ hiện tại để xác định Celebrity vs Bạn thường & kiểm tra nếu đã gửi trước đó
  const preflightRaw = await fetchLocketUserByUid({ idToken, targetUid: uid, env }, fetchFn);
  const preflightUser = normalizeCelebrityUser(preflightRaw || { uid, username }, {
    uid,
    username,
    note: catalogMatch?.note || '',
    inviteToken: resolvedToken,
    isCelebrity: Boolean(hintCelebrity || catalogMatch),
  });

  const targetIsCelebrity = Boolean(preflightUser?.isCelebrity || hintCelebrity || catalogMatch);
  const confirmedSet = targetIsCelebrity ? CONFIRMED_CELEB_STATUSES : CONFIRMED_FRIEND_STATUSES;

  if (
    preflightUser &&
    confirmedSet.has(preflightUser.friendshipStatus) &&
    preflightUser.friendshipStatus !== 'follower-waitlist'
  ) {
    return {
      requestSent: true,
      alreadyConnected: true,
      mode: targetIsCelebrity ? 'celebrity-follow' : 'friend-request',
      friendshipStatus: preflightUser.friendshipStatus,
      appCheckUsed: false,
      user: preflightUser,
      inviteUrl: preflightUser.inviteUrl,
    };
  }

  // 2. Đổi hoặc lấy `X-Firebase-AppCheck` từ Apple DeviceCheck
  const appCheck = await resolveOptionalAppCheck(env, fetchFn);
  const base = (env.LOCKET_API_BASE || 'https://api.locketcamera.com').replace(/\/+$/, '');

  const endpoint = targetIsCelebrity ? 'sendFollowRequest' : 'sendFriendRequest';
  const payload = targetIsCelebrity
    ? {
        data: {
          celebrity_uid: uid,
          intent: 'add-friend',
          analytics: createLocketAnalytics(),
        },
      }
    : {
        data: {
          user_uid: uid,
          ...(resolvedToken ? { invite_token: resolvedToken } : {}),
          source: 'inviteCardPopup',
          platform: 'iOS',
          messenger: 'Messages',
          invite_variant: {
            value: '1002',
            '@type': 'type.googleapis.com/google.protobuf.Int64Value',
          },
          share_history_eligible: true,
          rollcall: false,
          prompted_reengagement: false,
          create_ofr_for_temp_users: false,
          get_reengagement_status: false,
          analytics: createLocketAnalytics(),
        },
      };

  let upstreamHttpStatus = 0;
  let upstreamAccepted = false;

  try {
    const res = await fetchFn(`${base}/${endpoint}`, {
      method: 'POST',
      headers: buildLocketHeaders({
        idToken,
        appCheckToken: appCheck.token,
        env,
      }),
      body: JSON.stringify(payload),
    });
    upstreamHttpStatus = res.status;
    if (res.ok) {
      const json = await res.json().catch(() => ({}));
      const innerStatus = Number(json?.result?.status ?? 200);
      if (!json?.result?.errors && !json?.error && innerStatus < 400) {
        upstreamAccepted = true;
      }
    }
  } catch {
    upstreamHttpStatus = 502;
  }

  // 3. Xác minh lại trạng thái thực sự trên Locket (`fetchUserV2`)
  let verifiedUser = preflightUser;
  const verifyDelays = upstreamAccepted ? [0, 250, 650] : [0];

  for (const delayMs of verifyDelays) {
    if (delayMs > 0) await sleep(delayMs);
    const raw = await fetchLocketUserByUid({ idToken, targetUid: uid, env }, fetchFn);
    if (raw) {
      verifiedUser = normalizeCelebrityUser(raw, {
        uid,
        username: raw.username || username,
        note: catalogMatch?.note || '',
        inviteToken: resolvedToken,
        isCelebrity: targetIsCelebrity,
      });
      if (confirmedSet.has(verifiedUser.friendshipStatus)) {
        break;
      }
    }
  }

  const isConfirmed = Boolean(verifiedUser && confirmedSet.has(verifiedUser.friendshipStatus));
  const appCheckBlocked =
    !isConfirmed &&
    !upstreamAccepted &&
    (upstreamHttpStatus === 401 || upstreamHttpStatus === 403 || !appCheck.available);

  return {
    requestSent: Boolean(isConfirmed || upstreamAccepted),
    mode: targetIsCelebrity ? 'celebrity-follow' : 'friend-request',
    friendshipStatus: verifiedUser?.friendshipStatus || 'none',
    appCheckUsed: Boolean(appCheck.available),
    appCheckSource: appCheck.source,
    appCheckRequired: appCheckBlocked && !appCheck.available,
    appCheckMessage:
      appCheckBlocked && !appCheck.available
        ? appCheck.error ||
          'Cần cấu hình LOCKET_APP_CHECK_DEVICE_TOKEN để gửi kết bạn trực tiếp không cần mở app.'
        : '',
    user: verifiedUser,
    inviteUrl:
      verifiedUser?.inviteUrl ||
      (username ? `https://locket.cam/${username}` : `https://locket.camera/links/${uid}`),
  };
}

/**
 * Liệt kê danh sách lời mời kết bạn đến (`incoming`) và lời mời đã gửi (`outgoing`) kèm chi tiết hồ sơ.
 * Hoạt động 100% chỉ với `idToken` (không yêu cầu AppCheck).
 */
export async function listLocketFriendRequests(
  { idToken, localId, limit = 60, env = {} },
  fetchFn = fetch,
) {
  const [incomingDocs, outgoingDocs] = await Promise.all([
    queryLocketUserSubcollection(
      {
        idToken,
        localId,
        collectionId: 'incoming_friend_requests',
        firestoreBase: env.LOCKET_FIRESTORE_BASE,
      },
      fetchFn,
    ),
    queryLocketUserSubcollection(
      {
        idToken,
        localId,
        collectionId: 'outgoing_friend_requests',
        firestoreBase: env.LOCKET_FIRESTORE_BASE,
      },
      fetchFn,
    ),
  ]);

  const maxItems = Math.min(Math.max(Number(limit) || 60, 1), 150);
  const [incoming, outgoing] = await Promise.all([
    batchFetchUsersByUid(
      incomingDocs.slice(0, maxItems).map((d) => ({
        uid: d.uid,
        addedAt: d.addedAt,
        friendshipStatus: 'incoming-request',
      })),
      idToken,
      env,
      fetchFn,
      25,
    ),
    batchFetchUsersByUid(
      outgoingDocs.slice(0, maxItems).map((d) => ({
        uid: d.uid,
        addedAt: d.addedAt,
        friendshipStatus: 'outgoing-request',
      })),
      idToken,
      env,
      fetchFn,
      25,
    ),
  ]);

  return {
    totalIncoming: incomingDocs.length,
    totalOutgoing: outgoingDocs.length,
    incoming,
    outgoing,
  };
}

/**
 * Chấp nhận lời mời kết bạn đến (`POST /acceptFriendRequest` — không cần AppCheck).
 */
export async function acceptIncomingFriendRequest(
  { idToken, targetUid, env = {} },
  fetchFn = fetch,
) {
  const uid = String(targetUid || '').trim();
  if (!uid) {
    const err = new Error('Thiếu UID người gửi lời mời.');
    err.status = 400;
    throw err;
  }

  const base = (env.LOCKET_API_BASE || 'https://api.locketcamera.com').replace(/\/+$/, '');
  const res = await fetchFn(`${base}/acceptFriendRequest`, {
    method: 'POST',
    headers: buildLocketHeaders({ idToken, env }),
    body: JSON.stringify({
      data: {
        user_uid: uid,
        during_signup: false,
        ios_version: '2.68.0.2523',
        analytics: createLocketAnalytics(),
      },
    }),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.result?.errors || Number(json?.result?.status ?? 200) >= 400) {
    const msg =
      json?.result?.errors?.[0] ||
      json?.result?.message ||
      `Không thể chấp nhận lời mời kết bạn (${res.status}).`;
    const err = new Error(msg);
    err.status = 502;
    throw err;
  }

  return {
    accepted: true,
    uid,
  };
}

/**
 * Từ chối lời mời kết bạn đến hoặc hủy lời mời đã gửi hàng loạt (`POST /deleteFriendRequest` — lô 50 UID).
 */
export async function deleteFriendRequestsBatch(
  { idToken, targetUids = [], direction = 'incoming', env = {} },
  fetchFn = fetch,
) {
  const uids = (Array.isArray(targetUids) ? targetUids : [])
    .map((u) => String(u || '').trim())
    .filter(Boolean);
  if (uids.length === 0) {
    const err = new Error('Danh sách UID cần xóa đang trống.');
    err.status = 400;
    throw err;
  }

  const validDirection = direction === 'outgoing' ? 'outgoing' : 'incoming';
  const base = (env.LOCKET_API_BASE || 'https://api.locketcamera.com').replace(/\/+$/, '');
  let deletedCount = 0;
  let failedCount = 0;

  for (let i = 0; i < uids.length; i += 50) {
    const batch = uids.slice(i, i + 50);
    const settled = await Promise.all(
      batch.map(async (uid) => {
        try {
          const res = await fetchFn(`${base}/deleteFriendRequest`, {
            method: 'POST',
            headers: buildLocketHeaders({ idToken, env }),
            body: JSON.stringify({
              data: {
                user_uid: uid,
                direction: validDirection,
              },
            }),
          });
          if (!res.ok) return false;
          const json = await res.json().catch(() => ({}));
          return !json?.result?.errors && Number(json?.result?.status ?? 200) < 400;
        } catch {
          return false;
        }
      }),
    );

    for (const ok of settled) {
      if (ok) deletedCount += 1;
      else failedCount += 1;
    }
  }

  return {
    deletedCount,
    failedCount,
    direction: validDirection,
  };
}

/**
 * Hủy kết bạn (`POST /removeFriend`).
 */
export async function removeLocketFriend(
  { idToken, targetUid, env = {} },
  fetchFn = fetch,
) {
  const uid = String(targetUid || '').trim();
  if (!uid) {
    const err = new Error('Thiếu UID bạn bè cần xóa.');
    err.status = 400;
    throw err;
  }

  const base = (env.LOCKET_API_BASE || 'https://api.locketcamera.com').replace(/\/+$/, '');
  const res = await fetchFn(`${base}/removeFriend`, {
    method: 'POST',
    headers: buildLocketHeaders({ idToken, env }),
    body: JSON.stringify({
      data: {
        user_uid: uid,
        analytics: createLocketAnalytics(),
      },
    }),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.result?.errors || Number(json?.result?.status ?? 200) >= 400) {
    const err = new Error(
      json?.result?.errors?.[0] || `Không thể hủy kết bạn (${res.status}).`,
    );
    err.status = 502;
    throw err;
  }

  return {
    removed: true,
    uid,
  };
}
