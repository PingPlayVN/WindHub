// locket-streak-worker/src/locketAuth.js
// Xác thực tài khoản Locket qua Firebase Identity Toolkit (iOS Client Spoof) và lấy hồ sơ người dùng.

const DEFAULT_LOCKET_FIREBASE_API_KEY = 'AIzaSyCQngaaXQIfJaH0aS2l7REgIjD7nL431So';

const LOCKET_IOS_HEADERS = {
  'Content-Type': 'application/json',
  'User-Agent': 'FirebaseAuth.iOS/12.9.0 com.locket.Locket/2.41.1 iPhone/15.8.7 hw/iPhone9_4',
  'X-Ios-Bundle-Identifier': 'com.locket.Locket',
  'X-Client-Version': 'iOS/FirebaseSDK/12.9.0/FirebaseCore-iOS',
};

const AUTH_ERROR_MESSAGES = {
  EMAIL_NOT_FOUND: 'Email chưa được đăng ký tài khoản Locket.',
  INVALID_PASSWORD: 'Mật khẩu Locket không chính xác.',
  INVALID_LOGIN_CREDENTIALS: 'Email hoặc mật khẩu Locket không chính xác.',
  USER_DISABLED: 'Tài khoản Locket này đã bị vô hiệu hóa.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Thử đăng nhập quá nhiều lần. Vui lòng chờ vài phút rồi thử lại.',
  INVALID_EMAIL: 'Định dạng email không hợp lệ.',
};

function mapFirebaseAuthError(rawMessage) {
  if (!rawMessage) return 'Đăng nhập Locket thất bại.';
  const code = String(rawMessage).split(':')[0].trim();
  return AUTH_ERROR_MESSAGES[code] || `Đăng nhập Locket thất bại (${code}).`;
}

/**
 * Đăng nhập Locket bằng email & mật khẩu qua Firebase Identity Toolkit.
 */
export async function loginLocketWithEmail({ email, password, locketApiKey, authApiBase }, fetchFn = fetch) {
  const effectiveKey = (locketApiKey || DEFAULT_LOCKET_FIREBASE_API_KEY).trim();

  const base = (authApiBase || 'https://www.googleapis.com/identitytoolkit/v3/relyingparty').replace(/\/+$/, '');
  const url = `${base}/verifyPassword?key=${encodeURIComponent(effectiveKey)}`;

  const res = await fetchFn(url, {
    method: 'POST',
    headers: LOCKET_IOS_HEADERS,
    body: JSON.stringify({
      email,
      password,
      returnSecureToken: true,
      clientType: 'CLIENT_TYPE_IOS',
    }),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = body?.error?.message || `HTTP_${res.status}`;
    const err = new Error(mapFirebaseAuthError(errMsg));
    err.status = res.status >= 400 && res.status < 500 ? 401 : 502;
    throw err;
  }

  if (!body?.localId || !body?.idToken || !body?.refreshToken) {
    throw new Error('Phản hồi đăng nhập Locket thiếu thông tin token.');
  }

  return {
    localId: body.localId,
    email: body.email || email,
    displayName: body.displayName || '',
    idToken: body.idToken,
    refreshToken: body.refreshToken,
    expiresIn: Number(body.expiresIn) || 3600,
  };
}

/**
 * Đổi Locket refreshToken lấy idToken mới qua Google SecureToken.
 */
export async function refreshLocketIdToken({ refreshToken, locketApiKey, secureTokenBase }, fetchFn = fetch) {
  if (!refreshToken) {
    throw new Error('Thiếu Locket refreshToken.');
  }
  const effectiveKey = (locketApiKey || DEFAULT_LOCKET_FIREBASE_API_KEY).trim();
  const base = (secureTokenBase || 'https://securetoken.googleapis.com').replace(/\/+$/, '');
  const url = `${base}/v1/token?key=${encodeURIComponent(effectiveKey)}`;

  const res = await fetchFn(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': LOCKET_IOS_HEADERS['User-Agent'],
      'X-Ios-Bundle-Identifier': LOCKET_IOS_HEADERS['X-Ios-Bundle-Identifier'],
      'X-Client-Version': LOCKET_IOS_HEADERS['X-Client-Version'],
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }).toString(),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body?.id_token) {
    const msg = body?.error?.message || `HTTP_${res.status}`;
    const err = new Error(`Không làm mới được phiên Locket (${msg}).`);
    err.status = 401;
    throw err;
  }

  return {
    idToken: body.id_token,
    refreshToken: body.refresh_token || refreshToken,
    localId: body.user_id || '',
  };
}

/**
 * Lấy thông tin hiển thị (họ tên hiển thị, username, avatar) từ Firestore của Locket (`locket-4252a`)
 * kèm fallback sang `fetchUserV2` nếu Firestore không trả đủ `first_name` / `last_name`.
 */
export async function fetchLocketUserProfile(
  { localId, idToken, firestoreBase, locketApiBase },
  fetchFn = fetch,
) {
  const base = (
    firestoreBase || 'https://firestore.googleapis.com/v1/projects/locket-4252a/databases'
  ).replace(/\/+$/, '');
  const url = `${base}/(default)/documents/users/${encodeURIComponent(localId)}`;

  let username = '';
  let firstName = '';
  let lastName = '';
  let avatarUrl = '';
  let gotAnyProfile = false;

  try {
    const res = await fetchFn(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'User-Agent': LOCKET_IOS_HEADERS['User-Agent'],
        Accept: 'application/json',
      },
    });
    if (res.ok) {
      const doc = await res.json();
      const f = doc?.fields || {};
      username = f.username?.stringValue || '';
      firstName = f.first_name?.stringValue || '';
      lastName = f.last_name?.stringValue || '';
      avatarUrl = f.profile_picture_url?.stringValue || '';
      gotAnyProfile = Boolean(username || firstName || lastName || avatarUrl);
    }
  } catch {
    // Fallback sang fetchUserV2 bên dưới
  }

  const fullNameFromFs = `${firstName} ${lastName}`.trim();
  if (!fullNameFromFs || !avatarUrl) {
    const apiBase = (locketApiBase || 'https://api.locketcamera.com').replace(/\/+$/, '');
    try {
      const rpcRes = await fetchFn(`${apiBase}/fetchUserV2`, {
        method: 'POST',
        headers: {
          ...LOCKET_IOS_HEADERS,
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          data: {
            user_uid: localId,
            analytics: { platform: 'ios', ios_version: '2.68.0.2523' },
          },
        }),
      });
      if (rpcRes.ok) {
        const rpcBody = await rpcRes.json().catch(() => null);
        const u = rpcBody?.result?.data;
        if (u && typeof u === 'object') {
          firstName = u.first_name || firstName;
          lastName = u.last_name || lastName;
          username = u.username || username;
          avatarUrl = u.profile_picture_url || u.thumbnail_url || avatarUrl;
          gotAnyProfile = true;
        }
      }
    } catch {
      // Bỏ qua nếu môi trường test không mock fetchUserV2
    }
  }

  if (!gotAnyProfile) return null;

  const fullName = `${firstName} ${lastName}`.trim();
  return {
    username,
    firstName,
    lastName,
    displayName: fullName || username || '',
    avatarUrl,
  };
}
