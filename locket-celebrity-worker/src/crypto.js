// locket-streak-worker/src/crypto.js
// Mã hóa AES-256-GCM chạy thuần Web Crypto API (Cloudflare Workers & Node 20+).

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToBytes(str) {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(secret, usage) {
  if (!secret || typeof secret !== 'string' || secret.trim().length < 8) {
    throw new Error('ENCRYPTION_SECRET chưa được cấu hình hợp lệ (tối thiểu 8 ký tự).');
  }
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(secret.trim()));
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM', length: 256 }, false, usage);
}

/**
 * Mã hóa object JSON bằng AES-256-GCM với IV ngẫu nhiên 12 bytes.
 * @returns {Promise<string>} Chuỗi định dạng `v1.<ivBase64Url>.<cipherBase64Url>`
 */
export async function encryptJsonPayload(payload, secret) {
  const key = await deriveAesKey(secret, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = textEncoder.encode(JSON.stringify(payload));
  const cipherBuffer = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
  return `v1.${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(cipherBuffer))}`;
}

/**
 * Giải mã chuỗi `v1.<ivBase64Url>.<cipherBase64Url>` về object JSON.
 */
export async function decryptJsonPayload(encodedBox, secret) {
  if (!encodedBox || typeof encodedBox !== 'string') {
    throw new Error('Dữ liệu mã hóa không hợp lệ.');
  }
  const parts = encodedBox.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') {
    throw new Error('Định dạng bản mã không được hỗ trợ.');
  }
  const key = await deriveAesKey(secret, ['decrypt']);
  const iv = base64UrlToBytes(parts[1]);
  const cipherBytes = base64UrlToBytes(parts[2]);
  const plainBuffer = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherBytes);
  return JSON.parse(textDecoder.decode(plainBuffer));
}

export function maskEmail(email) {
  if (!email || typeof email !== 'string' || !email.includes('@')) return '';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0] || '*'}*@${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}
