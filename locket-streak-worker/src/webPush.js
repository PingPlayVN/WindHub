// locket-streak-worker/src/webPush.js
// Web Push API (RFC 8291 aes128gcm + RFC 8292 VAPID ES256) thuần WebCrypto, không cần npm ngoài.

import {
  base64UrlToBytes,
  bytesToBase64Url,
  decryptJsonPayload,
  encryptJsonPayload,
} from './crypto.js';
import {
  deleteSystemCollectionDoc,
  getSystemCollectionDoc,
  listSystemCollectionDocs,
  upsertSystemCollectionDoc,
} from './firestore.js';

const PUSH_CONFIG_COLLECTION = 'windhub_app_config';
const PUSH_CONFIG_DOC_ID = 'web_push_vapid';
const PUSH_SUB_COLLECTION = 'windhub_push_subscriptions';
const DEFAULT_VAPID_SUBJECT = 'mailto:trinhgiaphong2k9@gmail.com';

let cachedVapidKeys = null;

function concatBytes(...arrays) {
  const total = arrays.reduce((sum, arr) => sum + arr.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

async function hmacSha256(keyBytes, dataBytes) {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, dataBytes);
  return new Uint8Array(sig);
}

async function hkdfExpand(prk, infoBytes, length) {
  const okm = [];
  let prev = new Uint8Array(0);
  let counter = 1;
  while (okm.reduce((acc, chunk) => acc + chunk.length, 0) < length) {
    const input = concatBytes(prev, infoBytes, new Uint8Array([counter]));
    prev = await hmacSha256(prk, input);
    okm.push(prev);
    counter += 1;
  }
  return concatBytes(...okm).slice(0, length);
}

async function hkdfExtractAndExpand(salt, ikm, info, length) {
  const prk = await hmacSha256(salt, ikm);
  return hkdfExpand(prk, info, length);
}

export async function generateVapidKeyPair() {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  );
  const rawPublic = new Uint8Array(await crypto.subtle.exportKey('raw', keyPair.publicKey));
  const jwkPrivate = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
  return {
    publicKey: bytesToBase64Url(rawPublic),
    privateJwk: jwkPrivate,
  };
}

export async function resolveOrInitVapidKeys(env = {}, fetchFn = fetch) {
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_JWK) {
    const parsedJwk =
      typeof env.VAPID_PRIVATE_JWK === 'string'
        ? JSON.parse(env.VAPID_PRIVATE_JWK)
        : env.VAPID_PRIVATE_JWK;
    return {
      publicKey: String(env.VAPID_PUBLIC_KEY).trim(),
      privateJwk: parsedJwk,
    };
  }

  if (cachedVapidKeys) {
    return cachedVapidKeys;
  }

  if (env.FIREBASE_SERVICE_ACCOUNT_JSON && env.ENCRYPTION_SECRET) {
    const existing = await getSystemCollectionDoc(
      PUSH_CONFIG_COLLECTION,
      PUSH_CONFIG_DOC_ID,
      env,
      fetchFn,
    ).catch(() => null);

    if (existing?.encryptedVapid) {
      const decrypted = await decryptJsonPayload(
        existing.encryptedVapid,
        env.ENCRYPTION_SECRET,
      ).catch(() => null);
      if (decrypted?.publicKey && decrypted?.privateJwk) {
        cachedVapidKeys = decrypted;
        return cachedVapidKeys;
      }
    }

    const generated = await generateVapidKeyPair();
    const encryptedVapid = await encryptJsonPayload(generated, env.ENCRYPTION_SECRET);
    await upsertSystemCollectionDoc(
      PUSH_CONFIG_COLLECTION,
      PUSH_CONFIG_DOC_ID,
      {
        publicKey: generated.publicKey,
        encryptedVapid,
        updatedAt: new Date().toISOString(),
      },
      env,
      fetchFn,
    );
    cachedVapidKeys = generated;
    return generated;
  }

  const ephemeral = await generateVapidKeyPair();
  cachedVapidKeys = ephemeral;
  return ephemeral;
}

export async function buildVapidAuthorization(endpoint, vapidKeys, subject = DEFAULT_VAPID_SUBJECT) {
  const audience = new URL(endpoint).origin;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const encoder = new TextEncoder();

  const headerB64 = bytesToBase64Url(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const payloadB64 = bytesToBase64Url(
    encoder.encode(JSON.stringify({ aud: audience, exp, sub: subject })),
  );
  const unsigned = `${headerB64}.${payloadB64}`;

  const signingKey = await crypto.subtle.importKey(
    'jwk',
    vapidKeys.privateJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const rawSig = new Uint8Array(
    await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      signingKey,
      encoder.encode(unsigned),
    ),
  );
  const jwt = `${unsigned}.${bytesToBase64Url(rawSig)}`;
  return `vapid t=${jwt}, k=${vapidKeys.publicKey}`;
}

export async function encryptWebPushPayload(subscription, payloadObj) {
  const p256dh = subscription?.keys?.p256dh;
  const auth = subscription?.keys?.auth;
  if (!p256dh || !auth) {
    throw new Error('Subscription thiếu khóa p256dh hoặc auth.');
  }

  const uaPublicBytes = base64UrlToBytes(p256dh);
  const authSecret = base64UrlToBytes(auth);
  if (uaPublicBytes.length !== 65 || authSecret.length < 16) {
    throw new Error('Định dạng khóa subscription không hợp lệ.');
  }

  const uaPublicKey = await crypto.subtle.importKey(
    'raw',
    uaPublicBytes,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );

  const asKeyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits'],
  );
  const asPublicBytes = new Uint8Array(await crypto.subtle.exportKey('raw', asKeyPair.publicKey));

  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: uaPublicKey },
      asKeyPair.privateKey,
      256,
    ),
  );

  const encoder = new TextEncoder();
  const keyInfo = concatBytes(
    encoder.encode('WebPush: info\x00'),
    uaPublicBytes,
    asPublicBytes,
  );
  const ikm = await hkdfExtractAndExpand(authSecret, sharedSecret, keyInfo, 32);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdfExtractAndExpand(
    salt,
    ikm,
    encoder.encode('Content-Encoding: aes128gcm\x00'),
    16,
  );
  const nonce = await hkdfExtractAndExpand(
    salt,
    ikm,
    encoder.encode('Content-Encoding: nonce\x00'),
    12,
  );

  const plaintextBytes = encoder.encode(
    typeof payloadObj === 'string' ? payloadObj : JSON.stringify(payloadObj),
  );
  const paddedPlaintext = concatBytes(plaintextBytes, new Uint8Array([0x02]));

  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, paddedPlaintext),
  );

  const recordSizeHeader = new Uint8Array(4);
  new DataView(recordSizeHeader.buffer).setUint32(0, 4096, false);

  return concatBytes(
    salt,
    recordSizeHeader,
    new Uint8Array([asPublicBytes.length]),
    asPublicBytes,
    ciphertext,
  );
}

export async function computeSubscriptionDocId(endpoint) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(endpoint || '')));
  return bytesToBase64Url(new Uint8Array(digest)).slice(0, 40);
}

export async function savePushSubscription(subscription, meta, env, fetchFn = fetch) {
  const endpoint = String(subscription?.endpoint || '').trim();
  if (!endpoint || !endpoint.startsWith('https://')) {
    throw new Error('Endpoint Web Push không hợp lệ.');
  }
  const p256dh = String(subscription?.keys?.p256dh || '').trim();
  const auth = String(subscription?.keys?.auth || '').trim();
  if (!p256dh || !auth) {
    throw new Error('Thiếu khóa mã hóa p256dh/auth từ trình duyệt.');
  }

  const docId = await computeSubscriptionDocId(endpoint);
  await upsertSystemCollectionDoc(
    PUSH_SUB_COLLECTION,
    docId,
    {
      endpoint,
      p256dh,
      auth,
      uid: meta?.uid || '',
      email: meta?.email || '',
      userAgent: String(meta?.userAgent || '').slice(0, 180),
      updatedAt: new Date().toISOString(),
    },
    env,
    fetchFn,
  );
  return { id: docId, endpoint };
}

export async function removePushSubscription(endpoint, env, fetchFn = fetch) {
  const clean = String(endpoint || '').trim();
  if (!clean) return false;
  const docId = await computeSubscriptionDocId(clean);
  return deleteSystemCollectionDoc(PUSH_SUB_COLLECTION, docId, env, fetchFn);
}

export async function sendWebPushNotification(subscription, payload, vapidKeys, env = {}, fetchFn = fetch) {
  const authHeader = await buildVapidAuthorization(
    subscription.endpoint,
    vapidKeys,
    env.VAPID_SUBJECT || DEFAULT_VAPID_SUBJECT,
  );
  const body = await encryptWebPushPayload(subscription, payload);

  const res = await fetchFn(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: 'high',
    },
    body,
  });

  return { ok: res.ok, status: res.status };
}

export async function broadcastWebPushUpdate(payload, env, fetchFn = fetch) {
  const vapidKeys = await resolveOrInitVapidKeys(env, fetchFn);
  const docs = await listSystemCollectionDocs(PUSH_SUB_COLLECTION, env, fetchFn);

  let sent = 0;
  let removed = 0;
  let failed = 0;

  await Promise.all(
    docs.map(async ({ id, data }) => {
      if (!data?.endpoint || !data?.p256dh || !data?.auth) return;
      try {
        const result = await sendWebPushNotification(
          {
            endpoint: data.endpoint,
            keys: { p256dh: data.p256dh, auth: data.auth },
          },
          payload,
          vapidKeys,
          env,
          fetchFn,
        );
        if (result.ok) {
          sent += 1;
        } else if (result.status === 404 || result.status === 410) {
          await deleteSystemCollectionDoc(PUSH_SUB_COLLECTION, id, env, fetchFn).catch(() => {});
          removed += 1;
        } else {
          failed += 1;
        }
      } catch {
        failed += 1;
      }
    }),
  );

  return {
    total: docs.length,
    sent,
    removed,
    failed,
  };
}
