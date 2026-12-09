// locket-streak-worker/src/googleDrive.js
// Đọc danh sách ảnh theo thứ tự từ thư mục Google Drive công khai ("Anyone with the link")
// và nén vuông 960x960 WebP siêu nhẹ cho Render Free (512 MB RAM, sharp.cache(false)).

import { getServiceAccountAccessToken } from './firebaseAuth.js';
import { renderDriveWatermarkBannerPng } from './streakCardRenderer.js';

const DRIVE_READONLY_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
const IMAGE_EXTENSIONS_RE = /\.(jpe?g|png|webp|heic|heif|avif|gif|bmp)$/i;
const MAX_DOWNLOAD_BYTES = 15 * 1024 * 1024; // Giới hạn an toàn 15MB/ảnh trên Render Free 512MB RAM
const MAX_FOLDER_IMAGES = 500;

const naturalCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

/**
 * Trích xuất Google Drive Folder ID từ URL chia sẻ hoặc chuỗi ID trực tiếp.
 */
export function extractDriveFolderId(rawInput) {
  if (typeof rawInput !== 'string') return '';
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  // Nếu người dùng dán thẳng Folder ID (thường dài 19–60 ký tự chữ/số/_/-)
  if (/^[A-Za-z0-9_-]{15,80}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const folderMatch = /\/folders\/([A-Za-z0-9_-]{15,80})/.exec(parsed.pathname);
    if (folderMatch) return folderMatch[1];

    const idParam = parsed.searchParams.get('id');
    if (idParam && /^[A-Za-z0-9_-]{15,80}$/.test(idParam.trim())) {
      return idParam.trim();
    }
  } catch {
    // Fallback regex khi URL thiếu scheme
    const looseMatch = /folders\/([A-Za-z0-9_-]{15,80})/.exec(trimmed);
    if (looseMatch) return looseMatch[1];
  }

  return '';
}

export function buildCanonicalDriveFolderUrl(folderId) {
  if (!folderId) return '';
  return `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}`;
}

export function buildDrivePreviewUrl(fileId, width = 640) {
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w${width}`;
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

/**
 * Sắp xếp danh sách ảnh theo thứ tự tự nhiên của tên file (1.jpg, 2.jpg, ..., 10.jpg),
 * nếu trùng tên thì sắp theo id ổn định.
 */
export function sortDriveImageEntries(entries = []) {
  return [...entries].sort((a, b) => {
    const cmp = naturalCollator.compare(String(a.name || ''), String(b.name || ''));
    if (cmp !== 0) return cmp;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

/**
 * Chiến lược 1: Đọc danh sách ảnh bằng Google Drive API v3 (qua GOOGLE_DRIVE_API_KEY hoặc Service Account OAuth2).
 */
async function listViaDriveV3Api(folderId, env = {}, fetchFn = fetch) {
  const apiKey = typeof env.GOOGLE_DRIVE_API_KEY === 'string' ? env.GOOGLE_DRIVE_API_KEY.trim() : '';
  let bearer = '';

  if (!apiKey && env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    bearer = await getServiceAccountAccessToken(env, fetchFn, DRIVE_READONLY_SCOPE);
  }

  if (!apiKey && !bearer) {
    return null;
  }

  const collected = [];
  let pageToken = '';

  do {
    const params = new URLSearchParams({
      q: `'${folderId}' in parents and trashed = false and mimeType contains 'image/'`,
      fields: 'nextPageToken,files(id,name,mimeType,size,createdTime,thumbnailLink)',
      orderBy: 'name_natural',
      pageSize: '200',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    if (apiKey) params.set('key', apiKey);
    if (pageToken) params.set('pageToken', pageToken);

    const headers = { Accept: 'application/json' };
    if (bearer) headers.Authorization = `Bearer ${bearer}`;

    const res = await fetchFn(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
      method: 'GET',
      headers,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const err = new Error(`Drive API v3 (${res.status}): ${errText}`);
      err.status = res.status;
      throw err;
    }

    const json = await res.json();
    for (const f of json.files || []) {
      if (!f?.id) continue;
      collected.push({
        id: String(f.id),
        name: String(f.name || f.id),
        mimeType: String(f.mimeType || 'image/jpeg'),
        size: Number(f.size || 0),
        thumbnailLink: f.thumbnailLink ? String(f.thumbnailLink) : '',
      });
      if (collected.length >= MAX_FOLDER_IMAGES) break;
    }

    pageToken = collected.length < MAX_FOLDER_IMAGES ? json.nextPageToken || '' : '';
  } while (pageToken);

  return sortDriveImageEntries(collected);
}

/**
 * Chiến lược 2 (Không cần bật GCP Drive API hay API Key):
 * Parse trang `embeddedfolderview` chính thức của Google Drive cho thư mục công khai ("Anyone with the link").
 */
export async function parseEmbeddedFolderViewHtml(html) {
  const entries = [];
  const seen = new Set();
  const blockRegex = /<div[^>]+class="[^"]*flip-entry[^"]*"[^>]+id="entry-([A-Za-z0-9_-]{10,80})"[\s\S]*?(?=<div[^>]+class="[^"]*flip-entry[^"]*"[^>]+id="entry-|$)/gi;

  let match;
  while ((match = blockRegex.exec(String(html || ''))) !== null) {
    const fileId = match[1];
    if (!fileId || seen.has(fileId)) continue;
    const block = match[0];

    // Bỏ qua thư mục con (icon folder)
    if (/icon_1_folder|folder_shared|application\/vnd\.google-apps\.folder/i.test(block)) {
      continue;
    }

    const titleMatch = /<div[^>]+class="[^"]*flip-entry-title[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(block);
    const rawName = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, '')).trim() : fileId;

    const looksLikeImage =
      IMAGE_EXTENSIONS_RE.test(rawName) ||
      /icon_1_image|icon_11_image|image\/|drive-viewer/i.test(block);

    if (!looksLikeImage) continue;

    seen.add(fileId);
    entries.push({
      id: fileId,
      name: rawName || `photo_${entries.length + 1}.jpg`,
      mimeType: 'image/jpeg',
      size: 0,
      thumbnailLink: '',
    });

    if (entries.length >= MAX_FOLDER_IMAGES) break;
  }

  return sortDriveImageEntries(entries);
}

async function listViaPublicEmbeddedView(folderId, fetchFn = fetch) {
  const viewUrl = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#list`;
  const res = await fetchFn(viewUrl, {
    method: 'GET',
    headers: {
      Accept: 'text/html,application/xhtml+xml',
      'User-Agent': 'Mozilla/5.0 (compatible; WindHubLocketStreak/1.0)',
    },
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error(
      'Thư mục Google Drive đang để Riêng tư. Vui lòng mở quyền chia sẻ "Bất kỳ ai có đường liên kết -> Người xem".',
    );
  }
  if (res.status === 404) {
    throw new Error('Không tìm thấy thư mục Google Drive. Vui lòng kiểm tra lại đường liên kết.');
  }
  if (!res.ok) {
    throw new Error(`Không đọc được thư mục Google Drive công khai (HTTP ${res.status}).`);
  }

  const html = await res.text();
  if (/accounts\.google\.com\/ServiceLogin/i.test(html) && !/flip-entry/i.test(html)) {
    throw new Error(
      'Thư mục Google Drive chưa mở công khai. Hãy chọn Chia sẻ -> "Bất kỳ ai có đường liên kết đều có thể xem".',
    );
  }

  return parseEmbeddedFolderViewHtml(html);
}

/**
 * Liệt kê danh sách ảnh theo thứ tự tự nhiên từ link hoặc ID thư mục Google Drive.
 */
export async function listDriveFolderImages(rawFolderInput, env = {}, fetchFn = fetch) {
  const folderId = extractDriveFolderId(rawFolderInput);
  if (!folderId) {
    throw new Error('Link thư mục Google Drive không hợp lệ. Hãy dán link dạng https://drive.google.com/drive/folders/...');
  }

  let rawFiles;
  let source = 'drive_api_v3';

  try {
    rawFiles = await listViaDriveV3Api(folderId, env, fetchFn);
  } catch (apiErr) {
    // Tự động chuyển sang đọc chế độ công khai nếu Drive API v3 chưa bật trên GCP hoặc chưa cấp quyền cho SA
    console.warn('[google-drive] Drive API v3 fallback to public folder view:', apiErr?.message || apiErr);
    rawFiles = null;
  }

  if (!rawFiles || rawFiles.length === 0) {
    try {
      const fallbackFiles = await listViaPublicEmbeddedView(folderId, fetchFn);
      if (fallbackFiles.length > 0 || !rawFiles) {
        rawFiles = fallbackFiles;
        source = 'public_folder_view';
      }
    } catch (publicErr) {
      if (!rawFiles) {
        throw publicErr;
      }
    }
  }

  const files = (rawFiles || []).map((item, idx) => ({
    id: item.id,
    name: item.name,
    index: idx,
    mimeType: item.mimeType || 'image/jpeg',
    thumbUrl: buildDrivePreviewUrl(item.id, 160),
    previewUrl: buildDrivePreviewUrl(item.id, 640),
    fullThumbUrl: item.thumbnailLink
      ? item.thumbnailLink.replace(/=s\d+.*$/, '=s1080')
      : buildDrivePreviewUrl(item.id, 1080),
  }));

  return {
    folderId,
    folderUrl: buildCanonicalDriveFolderUrl(folderId),
    source,
    totalImages: files.length,
    files,
  };
}

async function fetchCandidateImageBytes(url, headers = {}, fetchFn = fetch) {
  const res = await fetchFn(url, {
    method: 'GET',
    headers: {
      Accept: 'image/*,*/*;q=0.8',
      'User-Agent': 'Mozilla/5.0 (compatible; WindHubLocketStreak/1.0)',
      ...headers,
    },
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    throw new Error('Google Drive trả về trang HTML thay vì dữ liệu ảnh (kiểm tra quyền chia sẻ file).');
  }

  const contentLength = Number(res.headers.get('content-length') || 0);
  if (contentLength > MAX_DOWNLOAD_BYTES) {
    throw new Error(`Ảnh quá nặng (${Math.round(contentLength / 1024 / 1024)}MB > giới hạn 15MB).`);
  }

  const ab = await res.arrayBuffer();
  if (!ab || ab.byteLength < 64) {
    throw new Error('Dữ liệu ảnh tải về bị rỗng.');
  }
  if (ab.byteLength > MAX_DOWNLOAD_BYTES) {
    throw new Error('Ảnh vượt quá giới hạn an toàn 15MB của Render Free.');
  }

  return new Uint8Array(ab);
}

/**
 * Tải đúng 1 tấm ảnh từ Google Drive vào RAM, cắt vuông 960x960, ép banner thương hiệu nhỏ
 * ở góc dưới bên phải vào thẳng ảnh và xuất WebP qua `sharp` (tắt cache để bảo vệ 512MB RAM).
 */
export async function downloadAndProcessDriveImageWebp(
  fileItem,
  env = {},
  fetchFn = fetch,
  watermarkOpts = null,
) {
  if (!fileItem?.id) {
    throw new Error('Thiếu ID file ảnh Google Drive.');
  }

  const candidates = [];

  // Ưu tiên 1: Ảnh 1080px do máy chủ Google Drive thu nhỏ sẵn (chỉ ~150-350KB, tải cực nhanh & không tốn RAM giải nén ảnh gốc 12MB/HEIC)
  if (fileItem.fullThumbUrl) {
    candidates.push({ url: fileItem.fullThumbUrl, headers: {} });
  }
  candidates.push({ url: buildDrivePreviewUrl(fileItem.id, 1080), headers: {} });

  // Ưu tiên 2: Drive API v3 media download nếu có API key hoặc Service Account
  const apiKey = typeof env.GOOGLE_DRIVE_API_KEY === 'string' ? env.GOOGLE_DRIVE_API_KEY.trim() : '';
  if (apiKey) {
    candidates.push({
      url: `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileItem.id)}?alt=media&supportsAllDrives=true&key=${encodeURIComponent(apiKey)}`,
      headers: {},
    });
  } else if (env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    try {
      const bearer = await getServiceAccountAccessToken(env, fetchFn, DRIVE_READONLY_SCOPE);
      if (bearer) {
        candidates.push({
          url: `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileItem.id)}?alt=media&supportsAllDrives=true`,
          headers: { Authorization: `Bearer ${bearer}` },
        });
      }
    } catch {
      // Bỏ qua nếu không lấy được token Drive scope
    }
  }

  // Ưu tiên 3: Direct public download endpoint
  candidates.push({
    url: `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileItem.id)}&export=download`,
    headers: {},
  });

  let rawBytes = null;
  let lastErr = null;
  for (const candidate of candidates) {
    try {
      rawBytes = await fetchCandidateImageBytes(candidate.url, candidate.headers, fetchFn);
      if (rawBytes) break;
    } catch (err) {
      lastErr = err;
    }
  }

  if (!rawBytes) {
    throw new Error(`Không tải được ảnh "${fileItem.name || fileItem.id}" từ Google Drive: ${lastErr?.message || 'Unknown error'}`);
  }

  // Nếu ảnh tải về đã là RIFF WEBP nhỏ gọn và sharp không khả dụng (ví dụ môi trường edge), có thể dùng trực tiếp
  let sharpMod;
  try {
    sharpMod = await import('sharp');
  } catch {
    sharpMod = null;
  }

  const sharp = sharpMod?.default || sharpMod;
  if (typeof sharp === 'function') {
    sharp.cache(false);
    sharp.concurrency(1);

    let pipeline = sharp(rawBytes, { failOn: 'none', limitInputPixels: 64_000_000 })
      .rotate()
      .resize(960, 960, { fit: 'cover', position: 'centre' });

    if (watermarkOpts) {
      const bannerPng = await renderDriveWatermarkBannerPng({
        displayName: watermarkOpts.displayName || '',
        username: watermarkOpts.username || '',
        siteUrl: watermarkOpts.siteUrl || 'https://windhub.vercel.app',
        streakCount: watermarkOpts.streakCount || 0,
        showStreakOnImage: Boolean(watermarkOpts.showStreakOnImage),
        canvasSize: 960,
      });
      pipeline = pipeline.composite([{ input: bannerPng, top: 0, left: 0 }]);
    }

    const outBuf = await pipeline.webp({ quality: 86, effort: 3 }).toBuffer();
    return new Uint8Array(outBuf.buffer, outBuf.byteOffset, outBuf.byteLength);
  }

  // Fallback cho môi trường test không nạp native sharp nếu đầu vào đã là WebP
  const headerAscii =
    rawBytes.byteLength >= 12
      ? String.fromCharCode(...rawBytes.slice(0, 4)) + String.fromCharCode(...rawBytes.slice(8, 12))
      : '';
  if (headerAscii === 'RIFFWEBP') {
    return rawBytes;
  }

  throw new Error('Máy chủ thiếu thư viện sharp để chuyển đổi ảnh Google Drive sang WebP.');
}
