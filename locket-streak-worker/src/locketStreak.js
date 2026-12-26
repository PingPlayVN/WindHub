// locket-streak-worker/src/locketStreak.js
// Đăng bài ảnh nền đen 720x720 WebP cố định để giữ chuỗi Locket (tối ưu chạy thuần fetch trên Render & Workers).

import { decryptJsonPayload, encryptJsonPayload } from './crypto.js';
import { listLocketAccountDocs, upsertLocketAccountDoc } from './firestore.js';
import { downloadAndProcessDriveImageWebp, listDriveFolderImages } from './googleDrive.js';
import {
  fetchLocketUserProfile,
  loginLocketWithEmail,
  refreshLocketIdToken,
} from './locketAuth.js';
import {
  renderWindHubStreakTicketWebp,
  resolveLocketDisplayName,
} from './streakCardRenderer.js';
import { notifyLocketStreakTelegram } from './telegram.js';

const MAX_CONCURRENT_STREAK_POSTS = 2; // Giới hạn tối đa 2 ảnh xử lý song song để bảo vệ 512MB RAM Render Free

// Ảnh WebP 720x720 màu đen tuyệt đối (#000000) đã nén lossless (62 bytes)
const BLACK_SQUARE_WEBP_B64 =
  'UklGRjYAAABXRUJQVlA4TCkAAAAvz8KzAAcQEf0PACjS//8U0f/U//73v//973//+9///ve///3vf/+3BAA=';

const LOCKET_APP_CHECK_TOKEN =
  'eyJraWQiOiJrMnhhbUEiLCJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxOjY0MTAyOTA3NjA4Mzppb3M6Y2M4ZWI0NjI5MGQ2OWIyMzRmYTYwNiIsImF1ZCI6WyJwcm9qZWN0cy82NDEwMjkwNzYwODMiLCJwcm9qZWN0cy9sb2NrZXQtNDI1MmEiXSwicHJvdmlkZXIiOiJkZXZpY2VfY2hlY2tfZGV2aWNlX2lkZW50aWZpY2F0aW9uIiwiaXNzIjoiaHR0cHM6Ly9maXJlYmFzZWFwcGNoZWNrLmdvb2dsZWFwaXMuY29tLzY0MTAyOTA3NjA4MyIsImV4cCI6MTc3OTE2MTE0MSwiaWF0IjoxNzc5MTU3NTQxLCJqdGkiOiJpMXU5N0xfTk9YQ3pDQlctQjlzN1pfaXpscXVVa2tETWwyWjVDNUZVdjc0In0.R5q0nFXsxYSC1oJqjzOVYmzExqejhV3MqrKBnsl2FekfCwtXWJJzy99W359D82pfUpzdOi7JqGuG8_yoXt0GBsCxmmtMyJMKEzDAjmzxO3j27p0AfvAcphVOFnKYLRwSFrmSgDvPBPlKJKCXl6ba2wcSFgI4cd8R9sCqI6lbTERwPeS9olsiEeAbbrtz2hi4HLr5hr0LiR-QhXkZuULFm0IKPbu-EheLMArL41kLx3luJJDBgM8LUTGOBhn0kuhGignkr1QzOjPLAPcJTafCPhehJ3kstruN4UnhBPDE1dliBPmyR8ZG_wIInQGV3hi-GDl_3uKaFJ8Cl2ibSG38qydngYdchzvlVnQzKQn9Fcj5683NQbftkZ_KnzT4heew25nz2zT9sBNcxwzYuvVuEcBO2Uek4Xkyev5SZnDdkdDuaC7EGnAirjfwBhNc7Ac9SOuk064orHDJQwhj3RYLSSHjOKuxLSX2-yMHYEtSR9VgdqvDzcV26C46zU8lUk83';

export function getBlackSquareWebpBytes() {
  const bin = atob(BLACK_SQUARE_WEBP_B64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

// Pure-JS MD5 (RFC 1321) để tính hash md5 của bytes ảnh trên mọi runtime (Node & Cloudflare Workers)
export function md5Hex(bytes) {
  const K = new Uint32Array([
    0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
    0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
    0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
    0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed, 0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
    0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
    0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
    0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
    0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391,
  ]);
  const S = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const bitLen = bytes.length * 8;
  const padLen = ((56 - ((bytes.length + 1) % 64)) + 64) % 64;
  const buf = new Uint8Array(bytes.length + 1 + padLen + 8);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(buf.length - 8, bitLen >>> 0, true);
  view.setUint32(buf.length - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let offset = 0; offset < buf.length; offset += 64) {
    const M = new Uint32Array(16);
    for (let j = 0; j < 16; j++) M[j] = view.getUint32(offset + j * 4, true);

    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;

    for (let i = 0; i < 64; i++) {
      let F;
      let g;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      const temp = D;
      D = C;
      C = B;
      const sum = (A + F + K[i] + M[g]) >>> 0;
      const rot = ((sum << S[i]) | (sum >>> (32 - S[i]))) >>> 0;
      B = (B + rot) >>> 0;
      A = temp;
    }

    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, a0, true);
  outView.setUint32(4, b0, true);
  outView.setUint32(8, c0, true);
  outView.setUint32(12, d0, true);
  return Array.from(out, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getTimePartsInTimezone(date = new Date(), timeZone = 'Asia/Ho_Chi_Minh') {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = {};
  for (const p of formatter.formatToParts(date)) {
    parts[p.type] = p.value;
  }
  const hour = parts.hour === '24' ? '00' : parts.hour;
  const minute = parts.minute || '00';
  const yyyymmdd = `${parts.year}${parts.month}${parts.day}`;
  return {
    yyyymmdd,
    hhmm: `${hour}:${minute}`,
    minutesOfDay: Number(hour) * 60 + Number(minute),
  };
}

function randomObjectName(len = 20) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const rnd = crypto.getRandomValues(new Uint8Array(len));
  let s = '';
  for (let i = 0; i < len; i++) s += chars[rnd[i] % chars.length];
  return `${s}.webp`;
}

export async function uploadBlackImageToLocketStorage(
  { idToken, localId, imageBytes: customBytes },
  fetchFn = fetch,
) {
  const imageBytes = customBytes || getBlackSquareWebpBytes();
  const path = `users/${localId}/moments/thumbnails/${randomObjectName(20)}`;
  const encodedPath = encodeURIComponent(path);
  const initUrl = `https://firebasestorage.googleapis.com/v0/b/locket-img/o/${encodedPath}?uploadType=resumable&name=${encodedPath}`;

  const initRes = await fetchFn(initUrl, {
    method: 'POST',
    headers: {
      Authorization: `Firebase ${idToken}`,
      'X-Firebase-AppCheck': LOCKET_APP_CHECK_TOKEN,
      'x-firebase-gmpid': '1:641029076083:ios:cc8eb46290d69b234fa606',
      'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Content-Length': String(imageBytes.byteLength),
      'X-Goog-Upload-Content-Type': 'image/webp',
      'Content-Type': 'application/json; charset=UTF-8',
      'User-Agent': 'com.locket.Locket/2.45.0 iPhone/15.8.7 hw/iPhone9_4 (GTMSUF/1)',
    },
    body: JSON.stringify({
      name: path,
      cacheControl: 'public, max-age=604800',
      metadata: {
        visibility: 'private',
        creator: localId,
      },
      contentType: 'image/webp',
      bucket: '',
    }),
  });

  if (!initRes.ok) {
    const errText = await initRes.text().catch(() => '');
    throw new Error(`Không khởi tạo được upload ảnh Locket (${initRes.status}): ${errText}`);
  }

  const uploadUrl = initRes.headers.get('X-Goog-Upload-URL');
  if (!uploadUrl) {
    throw new Error('Thiếu X-Goog-Upload-URL từ Firebase Storage của Locket.');
  }

  const putRes = await fetchFn(uploadUrl, {
    method: 'PUT',
    headers: {
      'X-Goog-Upload-Command': 'upload, finalize',
      'X-Goog-Upload-Offset': '0',
      'Content-Length': String(imageBytes.byteLength),
      'Content-Type': 'application/octet-stream',
      'User-Agent': 'com.locket.Locket/2.45.0 iPhone/15.8.7 hw/iPhone9_4 (GTMSUF/1)',
    },
    body: imageBytes,
  });

  if (!putRes.ok) {
    const errText = await putRes.text().catch(() => '');
    throw new Error(`Không tải được ảnh đen lên Locket Storage (${putRes.status}): ${errText}`);
  }

  const putJson = await putRes.json();
  const downloadToken = putJson?.downloadTokens;
  if (!downloadToken) {
    throw new Error('Không lấy được downloadTokens từ Locket Storage.');
  }

  return {
    imageUrl: `https://firebasestorage.googleapis.com:443/v0/b/locket-img/o/${encodedPath}?alt=media&token=${encodeURIComponent(downloadToken)}`,
    md5: md5Hex(imageBytes),
  };
}

export function buildLocketOverlays({
  overlayMode = 'none',
  streakCount = 1,
  captionText = '',
} = {}) {
  if (overlayMode === 'streak') {
    const streakLabel = String(Math.max(1, Number(streakCount) || 1));
    return [
      {
        data: {
          background: {
            colors: ['#FFD25F', '#EAA900'],
          },
          icon: {
            type: 'sf_symbol',
            data: 'flame.fill',
            color: '#00000099',
          },
          text_color: '#00000099',
          type: 'streak',
          max_lines: {
            '@type': 'type.googleapis.com/google.protobuf.Int64Value',
            value: '1',
          },
          text: streakLabel,
        },
        overlay_id: 'caption:streak',
        alt_text: streakLabel,
        overlay_type: 'caption',
      },
    ];
  }

  if (overlayMode === 'caption') {
    const resolved = String(captionText || '')
      .replace(/\{streak\}/gi, String(Math.max(1, Number(streakCount) || 1)))
      .trim()
      .slice(0, 140);
    if (!resolved) return [];
    return [
      {
        overlay_id: 'caption:standard',
        alt_text: resolved,
        overlay_type: 'caption',
        data: {
          background: { colors: [] },
          text_color: '#FFFFFF',
          type: 'standard',
          max_lines: {
            '@type': 'type.googleapis.com/google.protobuf.Int64Value',
            value: '4',
          },
          text: resolved,
        },
      },
    ];
  }

  return [];
}

function collectMomentIdCandidates(body) {
  const containers = [body?.result?.data, body?.result, body?.data, body].filter(
    (c) => c && typeof c === 'object',
  );
  const fields = ['canonical_uid', 'moment_uid', 'id', 'uid'];
  const seen = new Set();
  for (const obj of containers) {
    for (const key of fields) {
      const val = obj[key];
      if (typeof val === 'string' && val.trim()) {
        seen.add(val.trim());
      }
    }
  }
  return [...seen];
}

export async function postBlackStreakMomentToLocket(
  { idToken, imageUrl, md5, yyyymmdd, isPrivate = true, overlays = null, locketApiBase },
  fetchFn = fetch,
) {
  const base = (locketApiBase || 'https://api.locketcamera.com').replace(/\/+$/, '');
  const payloadData = {
    thumbnail_url: imageUrl,
    md5,
    recipients: [],
    sent_to_self_only: Boolean(isPrivate),
    sent_to_all: !isPrivate,
    update_streak_for_yyyymmdd: {
      '@type': 'type.googleapis.com/google.protobuf.Int64Value',
      value: String(yyyymmdd),
    },
  };
  if (Array.isArray(overlays) && overlays.length > 0) {
    payloadData.overlays = overlays;
  }

  const res = await fetchFn(`${base}/postMomentV2`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
      'User-Agent': 'com.locket.Locket/2.54.0 iPhone/15.8.7 hw/iPhone9_4',
      'X-Client-Version': 'iOS/FirebaseSDK/12.9.0/FirebaseCore-iOS',
      'X-Ios-Bundle-Identifier': 'com.locket.Locket',
      'X-Firebase-GMPID': '1:641029076083:ios:cc8eb46290d69b234fa606',
      'X-Firebase-AppCheck': LOCKET_APP_CHECK_TOKEN,
    },
    body: JSON.stringify({ data: payloadData }),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.result?.status >= 400) {
    const msg = body?.result?.errors?.[0] || body?.error?.message || `HTTP_${res.status}`;
    throw new Error(`Đăng bài giữ chuỗi Locket thất bại: ${msg}`);
  }

  const candidateMomentIds = collectMomentIdCandidates(body);
  const momentId = candidateMomentIds[0] || '';
  return { momentId, candidateMomentIds, raw: body };
}

function sleepMs(ms) {
  if (!ms || ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function deleteLocketMoment(
  { idToken, momentId, candidateMomentIds = [], ownerUid = '', locketApiBase, delayMs = 0 },
  fetchFn = fetch,
) {
  const candidates = [
    ...new Set([
      ...(typeof momentId === 'string' && momentId.trim() ? [momentId.trim()] : []),
      ...(Array.isArray(candidateMomentIds) ? candidateMomentIds.filter(Boolean) : []),
    ]),
  ];
  if (candidates.length === 0) {
    return { ok: false, error: 'Locket không trả về momentId để xóa.' };
  }

  const base = (locketApiBase || 'https://api.locketcamera.com').replace(/\/+$/, '');
  const sendDelete = async (targetId, includeOwner = false) => {
    const data = {
      moment_uid: targetId,
      delete_globally: true,
      ...(includeOwner && ownerUid ? { owner_uid: ownerUid } : {}),
    };
    const res = await fetchFn(`${base}/deleteMomentV2`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
        'User-Agent': 'com.locket.Locket/2.54.0 iPhone/15.8.7 hw/iPhone9_4',
        'X-Client-Version': 'iOS/FirebaseSDK/12.9.0/FirebaseCore-iOS',
        'X-Ios-Bundle-Identifier': 'com.locket.Locket',
        'X-Firebase-GMPID': '1:641029076083:ios:cc8eb46290d69b234fa606',
        'X-Firebase-AppCheck': LOCKET_APP_CHECK_TOKEN,
      },
      body: JSON.stringify({ data }),
    });
    const body = await res.json().catch(() => ({}));
    const bodyStatus = Number(body?.result?.status);
    const ok = res.ok && !body?.error && !(Number.isFinite(bodyStatus) && bodyStatus >= 400);
    const error = ok
      ? ''
      : body?.result?.errors?.[0] ||
        body?.error?.message ||
        (Number.isFinite(bodyStatus) && bodyStatus >= 400 ? `STATUS_${bodyStatus}` : `HTTP_${res.status}`);
    return { ok, error: String(error || '') };
  };

  if (delayMs > 0) {
    await sleepMs(delayMs);
  }

  let lastError = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0 && delayMs > 0) {
      await sleepMs(delayMs);
    }
    for (const targetId of candidates) {
      const firstTry = await sendDelete(targetId, false);
      if (firstTry.ok) {
        return { ok: true, deletedMomentId: targetId, error: '' };
      }
      lastError = firstTry.error;

      if (ownerUid) {
        const withOwnerTry = await sendDelete(targetId, true);
        if (withOwnerTry.ok) {
          return { ok: true, deletedMomentId: targetId, error: '' };
        }
        lastError = withOwnerTry.error;
      }
    }
  }

  return { ok: false, error: lastError || 'deleteMomentV2 thất bại' };
}

/**
 * Lấy số chuỗi hiện tại của tài khoản từ Locket (`getLatestMomentV2`).
 */
export async function fetchCurrentLocketStreak({ idToken, locketApiBase }, fetchFn = fetch) {
  const base = (locketApiBase || 'https://api.locketcamera.com').replace(/\/+$/, '');
  try {
    const res = await fetchFn(`${base}/getLatestMomentV2`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
        'User-Agent': 'com.locket.Locket/2.54.0 iPhone/15.8.7 hw/iPhone9_4',
      },
      body: JSON.stringify({
        data: {
          excluded_users: [],
          fetch_streak: true,
          should_count_missed_moments: true,
        },
      }),
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => ({}));
    const streak = json?.result?.streak;
    if (!streak || typeof streak.count !== 'number') return null;
    return {
      count: streak.count,
      lastUpdated: String(streak.last_updated_yyyymmdd || ''),
    };
  } catch {
    return null;
  }
}

/**
 * Thực thi 1 lần đăng ảnh thẻ WindHub giữ chuỗi cho tài khoản đã lưu trên Firestore.
 */
export async function executeBlackStreakPostForDoc(
  {
    uid,
    doc,
    windhubIdToken,
    env,
    now = new Date(),
    skipIfAlreadyStreakedToday = false,
    triggerMode = 'manual',
  },
  fetchFn = fetch,
) {
  if (!doc?.encryptedCredentials) {
    throw new Error('Tài khoản chưa liên kết thông tin Locket.');
  }

  const creds = await decryptJsonPayload(doc.encryptedCredentials, env.ENCRYPTION_SECRET);
  let idToken;
  let latestRefreshToken = creds.refreshToken;
  let localId = creds.localId || doc.locketUid;
  let credentialsRotated = false;

  try {
    const refreshed = await refreshLocketIdToken(
      {
        refreshToken: creds.refreshToken,
        locketApiKey: env.LOCKET_FIREBASE_API_KEY,
        secureTokenBase: env.LOCKET_SECURETOKEN_BASE,
      },
      fetchFn,
    );
    idToken = refreshed.idToken;
    if (refreshed.refreshToken && refreshed.refreshToken !== latestRefreshToken) {
      latestRefreshToken = refreshed.refreshToken;
      credentialsRotated = true;
    }
    if (!localId && refreshed.localId) localId = refreshed.localId;
  } catch (refreshErr) {
    if (!creds.password || !creds.email) {
      throw refreshErr;
    }
    const relogin = await loginLocketWithEmail(
      {
        email: creds.email,
        password: creds.password,
        locketApiKey: env.LOCKET_FIREBASE_API_KEY,
        authApiBase: env.LOCKET_AUTH_API_BASE,
      },
      fetchFn,
    );
    idToken = relogin.idToken;
    latestRefreshToken = relogin.refreshToken;
    localId = relogin.localId;
    credentialsRotated = true;
  }

  const tz = doc.timezone || 'Asia/Ho_Chi_Minh';
  const { yyyymmdd } = getTimePartsInTimezone(now, tz);
  const isPrivate = doc.isPrivate !== false;
  const autoDelete = Boolean(doc.autoDelete);
  const showStreakOnImage = doc.showStreakOnImage !== false;

  // Tự động đồng bộ lại Tên hiển thị (first_name + last_name) nếu tài khoản cũ đang lưu trống hoặc trùng username
  let resolvedDisplayName = String(doc.displayName || '').trim();
  let resolvedUsername = String(doc.username || '').trim();
  let resolvedAvatarUrl = String(doc.avatarUrl || '').trim();
  if (
    localId &&
    (!resolvedDisplayName ||
      resolvedDisplayName.startsWith('@') ||
      (resolvedUsername && resolvedDisplayName.toLowerCase() === resolvedUsername.toLowerCase()))
  ) {
    const freshProfile = await fetchLocketUserProfile(
      {
        localId,
        idToken,
        firestoreBase: env.LOCKET_FIRESTORE_BASE,
        locketApiBase: env.LOCKET_API_BASE,
      },
      fetchFn,
    );
    if (freshProfile?.displayName) {
      resolvedDisplayName = freshProfile.displayName;
    }
    if (freshProfile?.username) {
      resolvedUsername = freshProfile.username;
    }
    if (freshProfile?.avatarUrl) {
      resolvedAvatarUrl = freshProfile.avatarUrl;
    }
  }
  const effectiveDisplayName = resolveLocketDisplayName(
    resolvedDisplayName,
    resolvedUsername,
    'Người dùng Locket',
  );

  const liveStreak = await fetchCurrentLocketStreak(
    { idToken, locketApiBase: env.LOCKET_API_BASE },
    fetchFn,
  );
  const alreadyStreakedToday = Boolean(
    liveStreak && liveStreak.count > 0 && liveStreak.lastUpdated === yyyymmdd,
  );
  if (skipIfAlreadyStreakedToday && alreadyStreakedToday) {
    const syncedFields = {
      ...doc,
      username: resolvedUsername || doc.username || '',
      displayName: resolvedDisplayName || doc.displayName || '',
      avatarUrl: resolvedAvatarUrl || doc.avatarUrl || '',
      lastStreakDateVN: yyyymmdd,
      lastStreakCount: liveStreak.count,
      lastPostStatus: 'skipped_already_streaked',
      lastPostError: '',
      updatedAt: now.toISOString(),
    };
    if (credentialsRotated) {
      syncedFields.encryptedCredentials = await encryptJsonPayload(
        {
          ...creds,
          localId,
          refreshToken: latestRefreshToken,
          savedAt: now.toISOString(),
        },
        env.ENCRYPTION_SECRET,
      );
    }
    const saved = await upsertLocketAccountDoc(uid, syncedFields, windhubIdToken, env, fetchFn);
    await notifyLocketStreakTelegram(
      {
        doc: saved,
        env,
        status: 'skipped_already_streaked',
        streakCount: liveStreak.count,
        triggerMode,
        now,
      },
      fetchFn,
    ).catch(() => {});
    return {
      saved,
      skippedAlreadyStreaked: true,
      momentId: '',
      yyyymmdd,
      deletedAfterPost: false,
      deleteError: '',
      usedFallbackBlackImage: false,
      renderError: '',
      postedSource: 'skipped',
      postedDriveFile: null,
      driveWarning: '',
    };
  }

  const prevCount = Number(doc.lastStreakCount || 0);
  const displayStreakCount = liveStreak
    ? liveStreak.lastUpdated === yyyymmdd
      ? Math.max(1, liveStreak.count)
      : Math.max(1, liveStreak.count + 1)
    : doc.lastStreakDateVN === yyyymmdd
      ? Math.max(1, prevCount)
      : Math.max(1, prevCount + 1);

  let cardBytes = null;
  let usedFallbackBlackImage = false;
  let renderError = '';
  let postedSource = 'ticket';
  let postedDriveFile = null;
  let driveWarning = '';
  let nextDriveIndex = Math.max(0, Number(doc.driveNextIndex || 0));
  let driveCachedTotal = Math.max(0, Number(doc.driveCachedTotal || 0));
  let overlays = [];

  const wantsDrive =
    doc.photoSource === 'drive' && Boolean(doc.driveFolderId || doc.driveFolderUrl);

  if (wantsDrive) {
    try {
      const folder = await listDriveFolderImages(
        doc.driveFolderId || doc.driveFolderUrl,
        env,
        fetchFn,
      );
      driveCachedTotal = folder.totalImages;

      if (folder.files.length === 0) {
        throw new Error('Thư mục Google Drive hiện chưa có file ảnh nào.');
      }

      const whenFinished = doc.driveWhenFinished === 'ticket' ? 'ticket' : 'loop';
      let targetIdx = Math.max(0, Number(doc.driveNextIndex || 0));

      if (targetIdx >= folder.files.length) {
        if (whenFinished === 'loop') {
          targetIdx = 0;
        } else {
          driveWarning = `Đã đăng hết ${folder.files.length} ảnh trong thư mục Drive, tự động chuyển sang Thẻ WindHub.`;
          targetIdx = -1;
        }
      }

      if (targetIdx >= 0) {
        const fileItem = folder.files[targetIdx];
        cardBytes = await downloadAndProcessDriveImageWebp(fileItem, env, fetchFn, {
          displayName: effectiveDisplayName,
          username: resolvedUsername,
          siteUrl: doc.siteUrl || env.PUBLIC_SITE_URL || 'https://windhub.vercel.app',
          streakCount: displayStreakCount,
          showStreakOnImage,
        });
        postedSource = 'drive';
        postedDriveFile = {
          id: fileItem.id,
          name: fileItem.name,
          index: targetIdx,
          total: folder.files.length,
        };
        nextDriveIndex =
          whenFinished === 'loop'
            ? (targetIdx + 1) % folder.files.length
            : targetIdx + 1;
        // Không gắn caption/streak overlay của Locket vì banner đã được ép thẳng vào góc dưới phải của ảnh Drive
        overlays = [];
      }
    } catch (driveErr) {
      driveWarning = driveErr?.message || 'Không lấy được ảnh từ Google Drive, đã dùng Thẻ WindHub dự phòng.';
      console.warn('[locket-streak] Google Drive fallback to WindHub Ticket:', driveWarning);
      cardBytes = null;
    }
  }

  if (!cardBytes) {
    postedSource = 'ticket';
    try {
      cardBytes = await renderWindHubStreakTicketWebp({
        username: resolvedUsername,
        displayName: effectiveDisplayName,
        streakCount: displayStreakCount,
        showStreakOnImage,
        siteUrl: doc.siteUrl || env.PUBLIC_SITE_URL || 'https://windhub.vercel.app/extensions',
        date: now,
        timeZone: tz,
      });
    } catch (renderErr) {
      usedFallbackBlackImage = true;
      renderError = renderErr?.message || String(renderErr);
      console.warn('[locket-streak] Fallback to minimal WebP:', renderError);
      cardBytes = getBlackSquareWebpBytes();
    }
  }

  const { imageUrl, md5 } = await uploadBlackImageToLocketStorage(
    { idToken, localId, imageBytes: cardBytes },
    fetchFn,
  );
  const posted = await postBlackStreakMomentToLocket(
    {
      idToken,
      imageUrl,
      md5,
      yyyymmdd,
      isPrivate,
      overlays,
      locketApiBase: env.LOCKET_API_BASE,
    },
    fetchFn,
  );

  let deletedAfterPost = false;
  let deleteError = '';
  if (autoDelete) {
    const rawDelay = env?.LOCKET_DELETE_DELAY_MS;
    const delayMs =
      rawDelay !== undefined && rawDelay !== ''
        ? Math.max(0, Number(rawDelay) || 0)
        : fetchFn === fetch
          ? 1200
          : 0;
    try {
      const delRes = await deleteLocketMoment(
        {
          idToken,
          momentId: posted.momentId,
          candidateMomentIds: posted.candidateMomentIds,
          ownerUid: localId,
          locketApiBase: env.LOCKET_API_BASE,
          delayMs,
        },
        fetchFn,
      );
      deletedAfterPost = Boolean(delRes?.ok);
      deleteError = delRes?.error || '';
    } catch (delErr) {
      deletedAfterPost = false;
      deleteError = delErr?.message || 'Lỗi khi gọi deleteMomentV2';
    }
    if (!deletedAfterPost) {
      console.warn('[locket-streak] autoDelete failed:', deleteError);
    }
  }

  const updatedFields = {
    ...doc,
    username: resolvedUsername || doc.username || '',
    displayName: resolvedDisplayName || doc.displayName || '',
    avatarUrl: resolvedAvatarUrl || doc.avatarUrl || '',
    driveNextIndex: nextDriveIndex,
    driveCachedTotal,
    ...(postedDriveFile
      ? {
          lastDriveFileName: postedDriveFile.name,
          lastDriveFileId: postedDriveFile.id,
        }
      : {}),
    lastPostSource: postedSource,
    lastDriveWarning: driveWarning,
    lastStreakDateVN: yyyymmdd,
    lastStreakCount: displayStreakCount,
    showStreakOnImage,
    lastPostAt: now.toISOString(),
    lastPostStatus: 'success',
    lastPostError: '',
    lastMomentId: posted.momentId || '',
    lastDeletedAfterPost: deletedAfterPost,
    lastDeleteError: deleteError,
    updatedAt: now.toISOString(),
  };

  if (credentialsRotated) {
    updatedFields.encryptedCredentials = await encryptJsonPayload(
      {
        ...creds,
        localId,
        refreshToken: latestRefreshToken,
        savedAt: now.toISOString(),
      },
      env.ENCRYPTION_SECRET,
    );
  }

  const saved = await upsertLocketAccountDoc(uid, updatedFields, windhubIdToken, env, fetchFn);
  await notifyLocketStreakTelegram(
    {
      doc: saved,
      env,
      status: 'posted',
      streakCount: displayStreakCount,
      postedSource,
      driveFile: postedDriveFile,
      isPrivate,
      autoDelete,
      deletedAfterPost,
      deleteError,
      triggerMode,
      now,
    },
    fetchFn,
  ).catch(() => {});
  return {
    saved,
    momentId: posted.momentId,
    yyyymmdd,
    deletedAfterPost,
    deleteError,
    usedFallbackBlackImage,
    renderError,
    postedSource,
    postedDriveFile,
    driveWarning,
  };
}

/**
 * Quét toàn bộ tài khoản bật Auto Streak và đăng bài nếu đã tới giờ hẹn hôm nay.
 * Xử lý theo hàng đợi tối đa `MAX_CONCURRENT_STREAK_POSTS = 2` để đảm bảo Render Free 512MB RAM luôn mát và ổn định.
 */
export async function runDueStreakPosts(env, fetchFn = fetch, now = new Date()) {
  const accounts = await listLocketAccountDocs(env, fetchFn);
  const summary = { checked: accounts.length, posted: 0, skipped: 0, failed: 0, results: [] };
  const dueQueue = [];

  for (const { uid, data: doc } of accounts) {
    if (!doc?.streakEnabled || !doc?.encryptedCredentials) {
      summary.skipped++;
      continue;
    }

    const tz = doc.timezone || 'Asia/Ho_Chi_Minh';
    const { yyyymmdd, minutesOfDay } = getTimePartsInTimezone(now, tz);
    if (doc.lastStreakDateVN === yyyymmdd) {
      summary.skipped++;
      continue;
    }

    const [hh, mm] = String(doc.scheduleTime || '20:00')
      .split(':')
      .map((n) => Number(n));
    const targetMinutes = (Number.isFinite(hh) ? hh : 20) * 60 + (Number.isFinite(mm) ? mm : 0);
    if (minutesOfDay < targetMinutes) {
      summary.skipped++;
      continue;
    }

    dueQueue.push({ uid, doc, yyyymmdd });
  }

  let cursor = 0;
  const workerCount = Math.min(MAX_CONCURRENT_STREAK_POSTS, dueQueue.length);

  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < dueQueue.length) {
      const currentIdx = cursor++;
      const item = dueQueue[currentIdx];
      if (!item) break;
      const { uid, doc, yyyymmdd } = item;

      try {
        const res = await executeBlackStreakPostForDoc(
          {
            uid,
            doc,
            windhubIdToken: '',
            env,
            now,
            skipIfAlreadyStreakedToday: true,
            triggerMode: 'cron',
          },
          fetchFn,
        );
        if (res.skippedAlreadyStreaked) {
          summary.skipped++;
          summary.results.push({
            uid,
            status: 'skipped_already_streaked',
            streakCount: res.saved?.lastStreakCount || 0,
            yyyymmdd,
          });
        } else {
          summary.posted++;
          summary.results.push({
            uid,
            status: 'posted',
            source: res.postedSource,
            driveFile: res.postedDriveFile?.name || '',
            momentId: res.momentId,
            yyyymmdd,
          });
        }
      } catch (err) {
        summary.failed++;
        await upsertLocketAccountDoc(
          uid,
          {
            ...doc,
            lastPostAt: now.toISOString(),
            lastPostStatus: 'error',
            lastPostError: err?.message || 'Lỗi không xác định',
            updatedAt: now.toISOString(),
          },
          '',
          env,
          fetchFn,
        ).catch(() => {});
        await notifyLocketStreakTelegram(
          {
            doc,
            env,
            status: 'error',
            errorMessage: err?.message || 'Lỗi không xác định',
            triggerMode: 'cron',
            now,
          },
          fetchFn,
        ).catch(() => {});
        summary.results.push({ uid, status: 'error', error: err?.message || 'Unknown error' });
      }
    }
  });

  await Promise.all(workers);
  return summary;
}
