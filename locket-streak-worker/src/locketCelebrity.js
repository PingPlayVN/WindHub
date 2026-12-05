// locket-streak-worker/src/locketCelebrity.js
// Quét tài khoản Celebrity của tài khoản Locket, đồng bộ danh bạ Celebrity lên Firestore WindHub (100% tự chủ), tra cứu & gửi kết bạn trực tiếp tới Locket chính chủ.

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

/**
 * Đồng bộ chủ động danh sách gốc (112 Celebrity) lên collection `locket_celebrities` của Firestore,
 * giữ nguyên các bản ghi tùy chỉnh hoặc Celebrity mới phát hiện đã có trên Firestore.
 */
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

/**
 * Đọc danh sách Celebrity trực tiếp từ Firestore của WindHub (`locket_celebrities`) mà không cần đăng nhập Locket.
 */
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

/**
 * Tự động lưu các tài khoản Celebrity mới phát hiện (khi quét bạn bè hoặc tra cứu) lên Firestore `locket_celebrities`.
 */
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

    if (
      !existing ||
      (!existing.username && nextUsername) ||
      (!existing.token && nextToken)
    ) {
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

const LOCKET_APP_CHECK_TOKEN =
  'eyJraWQiOiJrMnhhbUEiLCJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxOjY0MTAyOTA3NjA4Mzppb3M6Y2M4ZWI0NjI5MGQ2OWIyMzRmYTYwNiIsImF1ZCI6WyJwcm9qZWN0cy82NDEwMjkwNzYwODMiLCJwcm9qZWN0cy9sb2NrZXQtNDI1MmEiXSwicHJvdmlkZXIiOiJkZXZpY2VfY2hlY2tfZGV2aWNlX2lkZW50aWZpY2F0aW9uIiwiaXNzIjoiaHR0cHM6Ly9maXJlYmFzZWFwcGNoZWNrLmdvb2dsZWFwaXMuY29tLzY0MTAyOTA3NjA4MyIsImV4cCI6MTc3OTE2MTE0MSwiaWF0IjoxNzc5MTU3NTQxLCJqdGkiOiJpMXU5N0xfTk9YQ3pDQlctQjlzN1pfaXpscXVVa2tETWwyWjVDNUZVdjc0In0.R5q0nFXsxYSC1oJqjzOVYmzExqejhV3MqrKBnsl2FekfCwtXWJJzy99W359D82pfUpzdOi7JqGuG8_yoXt0GBsCxmmtMyJMKEzDAjmzxO3j27p0AfvAcphVOFnKYLRwSFrmSgDvPBPlKJKCXl6ba2wcSFgI4cd8R9sCqI6lbTERwPeS9olsiEeAbbrtz2hi4HLr5hr0LiR-QhXkZuULFm0IKPbu-EheLMArL41kLx3luJJDBgM8LUTGOBhn0kuhGignkr1QzOjPLAPcJTafCPhehJ3kstruN4UnhBPDE1dliBPmyR8ZG_wIInQGV3hi-GDl_3uKaFJ8Cl2ibSG38qydngYdchzvlVnQzKQn9Fcj5683NQbftkZ_KnzT4heew25nz2zT9sBNcxwzYuvVuEcBO2Uek4Xkyev5SZnDdkdDuaC7EGnAirjfwBhNc7Ac9SOuk064orHDJQwhj3RYLSSHjOKuxLSX2-yMHYEtSR9VgdqvDzcV26C46zU8lUk83';

const LOCKET_API_HEADERS = {
  'Content-Type': 'application/json',
  Accept: 'application/json',
  'User-Agent': 'com.locket.Locket/2.54.0 iPhone/15.8.7 hw/iPhone9_4',
  'X-Client-Version': 'iOS/FirebaseSDK/12.9.0/FirebaseCore-iOS',
  'X-Ios-Bundle-Identifier': 'com.locket.Locket',
  'X-Firebase-GMPID': '1:641029076083:ios:cc8eb46290d69b234fa606',
  'X-Firebase-AppCheck': LOCKET_APP_CHECK_TOKEN,
};

function decodeJwtUserId(token) {
  if (typeof token !== 'string') return '';
  const parts = token.split('.');
  if (parts.length !== 3) return '';
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const json = JSON.parse(atob(padded));
    return json.user_id || json.sub || '';
  } catch {
    return '';
  }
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
    friendshipStatus: raw.friendship_status || extra.friendshipStatus || 'none',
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

/**
 * Xác thực phiên Locket linh hoạt:
 * 1) Dùng session trực tiếp trong body (`locketRefreshToken` hoặc `email` + `password`)
 * 2) Hoặc đọc tài khoản Locket đã mã hóa gắn với tài khoản WindHub (`Authorization: Bearer ...`)
 */
export async function resolveLocketSession({ body = {}, windhubIdToken = '', env = {} }, fetchFn = fetch) {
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

export async function fetchLocketUserByUid({ idToken, targetUid, locketApiBase }, fetchFn = fetch) {
  if (!targetUid) return null;
  const base = (locketApiBase || 'https://api.locketcamera.com').replace(/\/+$/, '');
  try {
    const res = await fetchFn(`${base}/fetchUserV2`, {
      method: 'POST',
      headers: {
        ...LOCKET_API_HEADERS,
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        data: {
          user_uid: targetUid,
          analytics: {
            platform: 'ios',
            ios_version: '2.54.0.1',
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
          {
            idToken,
            targetUid: entry.uid,
            locketApiBase: env.LOCKET_API_BASE,
          },
          fetchFn,
        );
        return normalizeCelebrityUser(raw, entry);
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
    const uid = f.user?.stringValue || f.to?.stringValue || f.uid?.stringValue || docId;
    if (!uid) continue;
    parsed.push({
      uid,
      isCelebrityFlag: Boolean(f.celebrity?.booleanValue),
      hidden: Boolean(f.hidden?.booleanValue),
      addedAt: doc.createTime || '',
    });
  }
  return parsed;
}

/**
 * Quét toàn bộ tài khoản Celebrity mà tài khoản Locket đang kết bạn hoặc đang xếp hàng
 * (100% trực tiếp tới Firestore locket-4252a & api.locketcamera.com).
 */
export async function scanAccountCelebrities(
  { idToken, localId, windhubIdToken = '', env = {} },
  fetchFn = fetch,
) {
  const [ownerProfile, friendDocs, outgoingDocs] = await Promise.all([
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
      celebrityCount: celebrities.filter((c) => c.friendshipStatus === 'friends').length,
      pendingCelebrityCount: celebrities.filter((c) => c.friendshipStatus !== 'friends').length,
    },
    autoSavedToFirestore: autoSavedCount,
    celebrities,
  };
}

/**
 * Đọc danh bạ Celebrity từ Firestore `locket_celebrities` (tự động seed 112 bản ghi gốc nếu rỗng,
 * kèm RAM cache 30 phút & fallback an toàn sang `celebrityCatalog.js`) và kiểm tra slot thời gian thực trên Locket.
 */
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
        'User-Agent':
          'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
      },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const linkMatch = html.match(/locket\.page\.link\/\?link=([^"'\s&]+)/i);
    if (!linkMatch) return null;
    const decoded = decodeURIComponent(linkMatch[1]);
    const tokenMatch = decoded.match(/invites\/([A-Za-z0-9_-]{28,64})/);
    if (!tokenMatch) return null;
    const inviteToken = tokenMatch[1];
    const uid = inviteToken.slice(0, 28);
    return { uid, inviteToken };
  } catch {
    return null;
  }
}

/**
 * Tra cứu trực tiếp người dùng / Celebrity trên Locket chính chủ qua @username, link locket.cam, hoặc UID.
 */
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

  if (/^[A-Za-z0-9]{28}$/.test(cleanQuery) && !cleanQuery.includes('.')) {
    const byUid = await fetchLocketUserByUid(
      { idToken, targetUid: cleanQuery, locketApiBase: base },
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
      headers: {
        ...LOCKET_API_HEADERS,
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        data: {
          username: cleanQuery,
          analytics: {
            ios_version: '2.54.0.1',
            platform: 'ios',
          },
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
    // Fallback sang bóc tách trực tiếp từ locket.cam chính chủ
  }

  const scraped = await scrapeLocketInviteFromWeb(cleanQuery, fetchFn);
  if (scraped?.uid) {
    const byUid = await fetchLocketUserByUid(
      { idToken, targetUid: scraped.uid, locketApiBase: base },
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

/**
 * Gửi lời mời kết bạn / xếp hàng trực tiếp tới máy chủ Locket chính thức (`api.locketcamera.com`),
 * tuyệt đối không chuyển tiếp token qua bất kỳ proxy bên thứ 3 nào.
 */
export async function sendLocketFriendOrCelebrityRequest(
  { idToken, targetUid, username = '', inviteToken = '', env = {} },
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

  const base = (env.LOCKET_API_BASE || 'https://api.locketcamera.com').replace(/\/+$/, '');
  const nowMs = String(Date.now());
  let apiAccepted = false;

  const requestBody = JSON.stringify({
    data: {
      user_uid: uid,
      ...(resolvedToken ? { invite_token: resolvedToken } : {}),
      source: 'UsernameLink',
      analytics: {
        platform: 'ios',
        ios_version: '2.54.0.1',
        amplitude: {
          device_id: 'B71F3184-49D7-4AD9-BCCD-CF9AF216BCE5',
          session_id: {
            '@type': 'type.googleapis.com/google.protobuf.Int64Value',
            value: nowMs,
          },
        },
      },
    },
  });

  for (const endpoint of ['sendFriendRequestV2', 'sendFriendRequest']) {
    try {
      const res = await fetchFn(`${base}/${endpoint}`, {
        method: 'POST',
        headers: {
          ...LOCKET_API_HEADERS,
          Authorization: `Bearer ${idToken}`,
        },
        body: requestBody,
      });
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        const innerStatus = Number(json?.result?.status ?? 200);
        if (!json?.result?.errors && !json?.error && innerStatus < 400) {
          apiAccepted = true;
          break;
        }
      }
    } catch {
      // Thử endpoint kế tiếp hoặc fallback sang link mời chính thức của Locket
    }
  }

  const refreshedRaw = await fetchLocketUserByUid(
    { idToken, targetUid: uid, locketApiBase: base },
    fetchFn,
  );
  const user = normalizeCelebrityUser(refreshedRaw || { uid, username }, {
    uid,
    username,
    note: catalogMatch?.note || '',
    inviteToken: resolvedToken,
  });

  const confirmedByStatus =
    user?.friendshipStatus === 'friends' ||
    user?.friendshipStatus === 'follower-waitlist' ||
    user?.friendshipStatus === 'outgoing-follow-request';

  return {
    requestSent: Boolean(apiAccepted || confirmedByStatus),
    friendshipStatus: user?.friendshipStatus || 'none',
    user,
    inviteUrl:
      user?.inviteUrl ||
      (username ? `https://locket.cam/${username}` : `https://locket.camera/links/${uid}`),
  };
}
