// locket-streak-worker/src/locketCelebrity.js
// Quét tài khoản Celebrity của tài khoản Locket, danh bạ Celebrity công khai, tra cứu & gửi kết bạn.

import { decryptJsonPayload } from './crypto.js';
import { verifyWindHubFirebaseToken } from './firebaseAuth.js';
import { getLocketAccountDoc } from './firestore.js';
import {
  fetchLocketUserProfile,
  loginLocketWithEmail,
  refreshLocketIdToken,
} from './locketAuth.js';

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

const LOCKETDIO_PUBLIC_HEADERS = {
  Accept: 'application/json',
  'x-api-key': 'LKD-LOCKETDIO-AB02F55KYM55DD02MM03YY25-LKD',
  'x-app-author': 'dio',
  'x-app-name': 'locketdio',
  'x-app-client': 'Beta2.5.5.2.4',
  'x-app-api': 'v2.2.1',
  'x-app-env': 'production',
};

const FALLBACK_PUBLIC_CELEBRITIES = [
  {
    uid: 'anKKVJEp64ZscP2dXFuHH8xAxPi1',
    username: 'nsnguyenvanchung',
    note: 'Nguyễn Văn Chung',
    token: 'anKKVJEp64ZscP2dXFuHH8xAxPi1b63b0dab82123cfa',
  },
  {
    uid: 'Tjg998DBzUgz1JKAiuPWhE22zr23',
    username: 'riohaydoi',
    note: 'Rio',
    token: 'Tjg998DBzUgz1JKAiuPWhE22zr2332bbe86edcb3c1ac',
  },
  {
    uid: 's65dba3GLoS7syJZZrznXbruATf2',
    username: 'vucattuongofficial',
    note: 'Vũ Cát Tường',
    token: 's65dba3GLoS7syJZZrznXbruATf2651ef992fa460732',
  },
  {
    uid: 'iHEdDkeXZnfWVxCB5SzfFCYJloS2',
    username: 'danmy.btd',
    note: 'Đan Mỹ',
    token: 'iHEdDkeXZnfWVxCB5SzfFCYJloS286d77fd63b908067',
  },
  {
    uid: 'PhcUCkmYPxNObR0DfMvFK16NuUL2',
    username: 'low.ggg',
    note: 'Low G',
    token: 'PhcUCkmYPxNObR0DfMvFK16NuUL2958095c4682b4df2',
  },
];

let directoryCache = {
  items: null,
  fetchedAt: 0,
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
 * 1) Dùng session trực tiếp trong body (`refreshToken` hoặc `email` + `password`)
 * 2) Hoặc đọc tài khoản Locket đã mã hóa gắn với tài khoản WindHub (`Authorization: Bearer ...`)
 */
export async function resolveLocketSession({ body = {}, windhubIdToken = '', env = {} }, fetchFn = fetch) {
  const directRefresh = typeof body?.locketRefreshToken === 'string' ? body.locketRefreshToken.trim() : '';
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
    const err = new Error('Tài khoản WindHub chưa liên kết Locket. Hãy nhập Email & Mật khẩu Locket bên dưới.');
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
      localId: creds.localId || doc.locketUid || refreshed.localId || decodeJwtUserId(refreshed.idToken),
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

async function batchFetchUsersByUid(entries, idToken, env, fetchFn = fetch, batchSize = 22) {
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
 * Quét toàn bộ tài khoản Celebrity mà tài khoản Locket đang kết bạn hoặc đang xếp hàng.
 */
export async function scanAccountCelebrities({ idToken, localId, env = {} }, fetchFn = fetch) {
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

  const flaggedMap = new Map();
  const unflaggedFriends = [];

  for (const f of friendDocs) {
    const entry = {
      uid: f.uid,
      isCelebrity: f.isCelebrityFlag,
      hidden: f.hidden,
      addedAt: f.addedAt,
      friendshipStatus: 'friends',
    };
    if (f.isCelebrityFlag) {
      flaggedMap.set(f.uid, entry);
    } else {
      unflaggedFriends.push(entry);
    }
  }

  for (const req of outgoingDocs) {
    if (!flaggedMap.has(req.uid)) {
      const entry = {
        uid: req.uid,
        isCelebrity: req.isCelebrityFlag,
        addedAt: req.addedAt,
        friendshipStatus: 'outgoing-follow-request',
      };
      if (req.isCelebrityFlag) {
        flaggedMap.set(req.uid, entry);
      } else {
        unflaggedFriends.push(entry);
      }
    }
  }

  // Luôn quét tất cả các doc gắn cờ celebrity + tối đa 180 bạn bè thường để không sót celeb đời cũ
  const inspectQueue = [...flaggedMap.values(), ...unflaggedFriends.slice(0, 180)];
  const detailed = await batchFetchUsersByUid(inspectQueue, idToken, env, fetchFn, 25);

  const celebrities = detailed
    .filter((u) => u.isCelebrity || u.badge === 'locket_gold')
    .sort((a, b) => {
      if (a.friendshipStatus === 'friends' && b.friendshipStatus !== 'friends') return -1;
      if (a.friendshipStatus !== 'friends' && b.friendshipStatus === 'friends') return 1;
      return b.friendCount - a.friendCount;
    });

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
    celebrities,
  };
}

/**
 * Tải danh bạ Celebrity công khai (từ LocketDio Public Data API kèm cache 30 phút & dữ liệu dự phòng)
 * và làm giàu thông tin slot + trạng thái bạn bè thời gian thực của tài khoản hiện tại.
 */
export async function fetchPublicCelebrityDirectory(
  { idToken, limit = 60, forceRefresh = false, env = {} },
  fetchFn = fetch,
) {
  const now = Date.now();
  let seedList = directoryCache.items;

  if (!seedList || forceRefresh || now - directoryCache.fetchedAt > 30 * 60 * 1000) {
    const dataUrl = (
      env.LOCKETDIO_CELEBRATE_URL || 'https://data.locket-dio.com/v1/public/getAllCelebrate'
    ).trim();
    try {
      const res = await fetchFn(dataUrl, {
        method: 'GET',
        headers: LOCKETDIO_PUBLIC_HEADERS,
      });
      if (res.ok) {
        const json = await res.json().catch(() => []);
        if (Array.isArray(json) && json.length > 0) {
          seedList = json
            .filter((item) => item && item.uid && item.active !== false)
            .map((item) => ({
              uid: item.uid,
              username: item.username || '',
              note: item.note || '',
              token: item.token || '',
              isCelebrity: true,
            }));
          directoryCache = { items: seedList, fetchedAt: now };
        }
      }
    } catch {
      // Fallback sang danh sách dự phòng nếu dịch vụ ngoài gián đoạn
    }
  }

  if (!seedList || seedList.length === 0) {
    seedList = FALLBACK_PUBLIC_CELEBRITIES.map((item) => ({ ...item, isCelebrity: true }));
  }

  const capped = seedList.slice(0, Math.min(Math.max(Number(limit) || 60, 1), 120));
  const detailed = await batchFetchUsersByUid(capped, idToken, env, fetchFn, 25);

  return {
    totalCatalog: seedList.length,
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
 * Tra cứu bất kỳ người dùng / Celebrity nào trên Locket qua @username, link locket.cam, hoặc UID.
 */
export async function lookupLocketCelebrityOrUser({ idToken, query, env = {} }, fetchFn = fetch) {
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

  // Nếu là UID 28 ký tự chuẩn Firebase
  if (/^[A-Za-z0-9]{28}$/.test(cleanQuery) && !cleanQuery.includes('.')) {
    const byUid = await fetchLocketUserByUid(
      { idToken, targetUid: cleanQuery, locketApiBase: base },
      fetchFn,
    );
    if (byUid) {
      return normalizeCelebrityUser(byUid, { inviteToken: extractedInviteToken });
    }
  }

  // Gọi getUserByUsername chính thức của Locket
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
        const scraped = await scrapeLocketInviteFromWeb(userData.username || cleanQuery, fetchFn);
        return normalizeCelebrityUser(userData, {
          inviteToken: scraped?.inviteToken || extractedInviteToken,
        });
      }
    }
  } catch {
    // Chuyển sang bước cào locket.cam dự phòng
  }

  const scraped = await scrapeLocketInviteFromWeb(cleanQuery, fetchFn);
  if (scraped?.uid) {
    const byUid = await fetchLocketUserByUid(
      { idToken, targetUid: scraped.uid, locketApiBase: base },
      fetchFn,
    );
    if (byUid) {
      return normalizeCelebrityUser(byUid, { inviteToken: scraped.inviteToken });
    }
  }

  const err = new Error(`Không tìm thấy tài khoản Locket "${cleanQuery}".`);
  err.status = 404;
  throw err;
}

/**
 * Gửi lời mời kết bạn / xếp hàng theo dõi Celebrity trên Locket.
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

  let resolvedToken = String(inviteToken || '').trim();
  if (!resolvedToken && username) {
    const scraped = await scrapeLocketInviteFromWeb(username, fetchFn);
    if (scraped?.inviteToken) resolvedToken = scraped.inviteToken;
  }

  const base = (env.LOCKET_API_BASE || 'https://api.locketcamera.com').replace(/\/+$/, '');
  const nowMs = String(Date.now());
  let apiAccepted = false;

  // 1. Gọi trực tiếp sendFriendRequest lên Locket API
  try {
    const res = await fetchFn(`${base}/sendFriendRequest`, {
      method: 'POST',
      headers: {
        ...LOCKET_API_HEADERS,
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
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
      }),
    });
    if (res.ok) {
      const json = await res.json().catch(() => ({}));
      if (!json?.result?.errors && !json?.error) {
        apiAccepted = true;
      }
    }
  } catch {
    // Thử tiếp cổng dự phòng LocketDio Beta nếu có
  }

  // 2. Fallback qua cổng sendCelebrityRequestV2 của LocketDio nếu Locket chặn AppCheck trực tiếp
  if (!apiAccepted) {
    const betaBase = (env.LOCKETDIO_BETA_BASE || 'https://api-beta.locket-dio.com').replace(
      /\/+$/,
      '',
    );
    for (const endpoint of [
      { path: '/locket/sendCelebrityRequestV2', body: { friendUid: uid } },
      { path: '/locket/sendFriendRequestV2', body: { data: { friendUid: uid } } },
    ]) {
      try {
        const res = await fetchFn(`${betaBase}${endpoint.path}`, {
          method: 'POST',
          headers: {
            ...LOCKETDIO_PUBLIC_HEADERS,
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
            Origin: 'https://locket-dio.com',
            Referer: 'https://locket-dio.com/',
          },
          body: JSON.stringify(endpoint.body),
        });
        if (res.ok) {
          const json = await res.json().catch(() => ({}));
          if (json?.success === true || json?.result?.status === 200) {
            apiAccepted = true;
            break;
          }
        }
      } catch {
        // Bỏ qua lỗi mạng từ proxy phụ
      }
    }
  }

  // 3. Đối chiếu lại trạng thái thực tế qua fetchUserV2
  const refreshedRaw = await fetchLocketUserByUid(
    { idToken, targetUid: uid, locketApiBase: base },
    fetchFn,
  );
  const user = normalizeCelebrityUser(refreshedRaw || { uid, username }, {
    uid,
    username,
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
