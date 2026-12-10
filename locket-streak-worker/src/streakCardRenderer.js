// locket-streak-worker/src/streakCardRenderer.js
// Dựng ảnh thẻ xác nhận giữ chuỗi WindHub 1080x1080 WebP (SVG -> Resvg + BeVietnamPro -> Sharp WebP).

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function getVietnameseWeekdayLabel(date = new Date(), timeZone = 'Asia/Ho_Chi_Minh') {
  const wd = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(date);
  const map = {
    Mon: 'THỨ 2',
    Tue: 'THỨ 3',
    Wed: 'THỨ 4',
    Thu: 'THỨ 5',
    Fri: 'THỨ 6',
    Sat: 'THỨ 7',
    Sun: 'CHỦ NHẬT',
  };
  return map[wd] || 'HÔM NAY';
}

function buildQrSvgPath(targetUrl, x, y, size) {
  const qr = QRCode.create(targetUrl, { errorCorrectionLevel: 'M' });
  const modules = qr.modules;
  const count = modules.size;
  const cell = size / count;
  let d = '';
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (modules.get(r, c)) {
        const rx = (x + c * cell).toFixed(2);
        const ry = (y + r * cell).toFixed(2);
        const rw = (cell + 0.15).toFixed(2);
        d += `M${rx},${ry}h${rw}v${rw}h-${rw}z`;
      }
    }
  }
  return d;
}

export function resolveLocketDisplayName(
  displayName = '',
  username = '',
  fallback = 'Người dùng Locket',
) {
  const cleanDisplay = String(displayName || '').replace(/^@+/, '').trim();
  if (cleanDisplay) return cleanDisplay;
  const cleanUsername = String(username || '').replace(/^@+/, '').trim();
  return cleanUsername || fallback;
}

export function buildStreakTicketSvg({
  username = '',
  displayName = '',
  streakCount = 1,
  showStreakOnImage = true,
  siteUrl = 'https://windhub.vercel.app/extensions',
  date = new Date(),
  timeZone = 'Asia/Ho_Chi_Minh',
} = {}) {
  const rawName = resolveLocketDisplayName(displayName, username, 'Người dùng Locket');
  const safeName = rawName.length > 20 ? `${rawName.slice(0, 19)}…` : rawName;
  const weekdayLabel = getVietnameseWeekdayLabel(date, timeZone);
  const safeStreak = Math.max(1, Math.floor(Number(streakCount) || 1));
  const shouldShowStreak = showStreakOnImage !== false;
  const streakValueText = `${safeStreak} ngày`;
  const streakFlameX = Math.max(604, 910 - Math.round(streakValueText.length * 14.2) - 24);

  let cleanSiteUrl = String(siteUrl || 'https://windhub.vercel.app/extensions').trim();
  if (!/^https?:\/\//i.test(cleanSiteUrl)) {
    cleanSiteUrl = `https://${cleanSiteUrl}`;
  }
  let displayHost = 'windhub.vercel.app';
  try {
    displayHost = new URL(cleanSiteUrl).host || displayHost;
  } catch {
    displayHost = 'windhub.vercel.app';
  }
  if (displayHost.includes('127.0.0.1') || displayHost.includes('localhost')) {
    displayHost = 'windhub.vercel.app';
    cleanSiteUrl = 'https://windhub.vercel.app/extensions';
  }

  // Tính chiều rộng pill Tên hiển thị động theo độ dài ký tự tiếng Việt
  const handlePillW = Math.max(124, Math.min(340, Math.round(safeName.length * 14.8 + 38)));
  const handlePillX = 248;
  const afterHandleX = handlePillX + handlePillW + 14;

  const qrPath = buildQrSvgPath(cleanSiteUrl, 766, 756, 134);
  const cardX = 86;
  const cardY = 86;
  const cardW = 908;
  const cardH = 908;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FBECE1"/>
      <stop offset="55%" stop-color="#F6DFCF"/>
      <stop offset="100%" stop-color="#F2D1BE"/>
    </linearGradient>
    <linearGradient id="headerBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#2D1912"/>
      <stop offset="100%" stop-color="#21110C"/>
    </linearGradient>
    <pattern id="headerStripes" width="28" height="28" patternTransform="rotate(35)" patternUnits="userSpaceOnUse">
      <rect width="14" height="28" fill="#FFFFFF" fill-opacity="0.035"/>
    </pattern>
    <linearGradient id="goldBadge" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFD24C"/>
      <stop offset="100%" stop-color="#F0A51A"/>
    </linearGradient>
    <filter id="cardShadow" x="-10%" y="-10%" width="120%" height="125%">
      <feDropShadow dx="0" dy="18" stdDeviation="24" flood-color="#8C5336" flood-opacity="0.16"/>
    </filter>
    <filter id="qrShadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="6" stdDeviation="10" flood-color="#000000" flood-opacity="0.06"/>
    </filter>
    <clipPath id="cardClip">
      <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="42"/>
    </clipPath>
  </defs>

  <!-- Background -->
  <rect width="1080" height="1080" fill="url(#bgGrad)"/>

  <!-- Decorative corner line-art -->
  <g stroke="#E9C2AC" stroke-width="2" fill="none" opacity="0.7">
    <circle cx="88" cy="96" r="110"/>
    <circle cx="1010" cy="60" r="46"/>
    <line x1="948" y1="60" x2="956" y2="60"/>
    <line x1="1064" y1="60" x2="1072" y2="60"/>
    <line x1="1010" y1="2" x2="1010" y2="10"/>
    <circle cx="72" cy="990" r="78" stroke-dasharray="8 8"/>
  </g>

  <!-- Main Ticket Card -->
  <g filter="url(#cardShadow)">
    <g clip-path="url(#cardClip)">
      <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" fill="#FFFFFF"/>

      <!-- Decorative sun behind body -->
      <g stroke="#F3DDD0" stroke-width="2" fill="none">
        <circle cx="835" cy="400" r="56"/>
        <circle cx="835" cy="400" r="38"/>
        <line x1="742" y1="400" x2="764" y2="400"/>
        <line x1="906" y1="400" x2="928" y2="400"/>
        <line x1="835" y1="306" x2="835" y2="328"/>
        <line x1="835" y1="472" x2="835" y2="494"/>
        <line x1="720" y1="468" x2="950" y2="468"/>
        <circle cx="640" cy="988" r="70"/>
        <circle cx="640" cy="988" r="50"/>
      </g>

      <!-- Dark Striped Header -->
      <rect x="${cardX}" y="${cardY}" width="${cardW}" height="154" fill="url(#headerBg)"/>
      <rect x="${cardX}" y="${cardY}" width="${cardW}" height="154" fill="url(#headerStripes)"/>

      <!-- Golden Flame Logo -->
      <rect x="134" y="130" width="66" height="66" rx="18" fill="url(#goldBadge)"/>
      <path d="M167 143c2.5 8.5 11.5 13 11.5 23.5 0 7.2-5.4 12.8-11.5 12.8-6.4 0-11.5-5.3-11.5-12.3 0-4.8 2.2-9 5.5-12.5 0 3.5 2.2 5.2 4.3 5.2 1.8 0 2.8-1.4 2.4-4.2-.3-2.5-1.1-7.2-.7-12.5z" fill="#2A1710"/>

      <!-- Header Titles -->
      <text x="220" y="160" font-family="Be Vietnam Pro" font-weight="700" font-size="31" fill="#FFFFFF">Locket Streak</text>
      <text x="220" y="191" font-family="Be Vietnam Pro" font-weight="400" font-size="19" fill="#D5BFB3">Tự động duy trì chuỗi Locket cùng WindHub</text>

      <!-- Weekday Badge -->
      <rect x="812" y="137" width="136" height="48" rx="24" fill="#F28554"/>
      <text x="880" y="168" text-anchor="middle" font-family="Be Vietnam Pro" font-weight="700" font-size="18" fill="#FFFFFF" letter-spacing="1">${escapeXml(weekdayLabel)}</text>

      <!-- Section Title Row -->
      <rect x="136" y="276" width="5" height="28" rx="2.5" fill="#F07B45"/>
      <text x="155" y="298" font-family="Be Vietnam Pro" font-weight="700" font-size="22" fill="#231B18" letter-spacing="0.5">XÁC NHẬN GIỮ CHUỖI</text>

      <!-- Check-in Badge -->
      <rect x="762" y="271" width="184" height="38" rx="19" fill="#FFF7F2" stroke="#E59872" stroke-width="1.8"/>
      <text x="854" y="296" text-anchor="middle" font-family="Be Vietnam Pro" font-weight="700" font-size="16" fill="#D96B38" letter-spacing="0.6">AUTO CHECK-IN</text>

      <line x1="136" y1="334" x2="946" y2="334" stroke="#F4E6DC" stroke-width="1.5"/>

      <!-- Confirmation Prose -->
      <text x="136" y="405" font-family="Be Vietnam Pro" font-weight="400" font-size="25" fill="#4B403B">Tài khoản</text>
      <rect x="${handlePillX}" y="374" width="${handlePillW}" height="42" rx="11" fill="#FCECE2"/>
      <text x="${handlePillX + handlePillW / 2}" y="403" text-anchor="middle" font-family="Be Vietnam Pro" font-weight="700" font-size="23" fill="#DE6B37">${escapeXml(safeName)}</text>
      <text x="${afterHandleX}" y="405" font-family="Be Vietnam Pro" font-weight="400" font-size="25" fill="#4B403B">đã được duy trì</text>

      <text x="136" y="466" font-family="Be Vietnam Pro" font-weight="400" font-size="25" fill="#4B403B">chuỗi Locket cùng</text>
      <rect x="358" y="435" width="136" height="42" rx="11" fill="#FCECE2"/>
      <text x="426" y="464" text-anchor="middle" font-family="Be Vietnam Pro" font-weight="700" font-size="23" fill="#DE6B37">WindHub</text>

      <!-- Display Name & Current Streak Info Box (Replaces scheduled time; controlled by showStreakOnImage toggle) -->
      <rect x="136" y="546" width="810" height="106" rx="22" fill="#FCF7F4" stroke="#F1E4DC" stroke-width="1.5"/>
      <text x="172" y="584" font-family="Be Vietnam Pro" font-weight="700" font-size="15" fill="#8C7E76" letter-spacing="1">TÊN HIỂN THỊ</text>
      <text x="172" y="622" font-family="Be Vietnam Pro" font-weight="700" font-size="23" fill="#2A201D">${escapeXml(safeName)}</text>

      ${
        shouldShowStreak
          ? `<line x1="556" y1="566" x2="556" y2="632" stroke="#EFE0D6" stroke-width="1.5"/>
      <text x="910" y="584" text-anchor="end" font-family="Be Vietnam Pro" font-weight="700" font-size="15" fill="#8C7E76" letter-spacing="1">SỐ CHUỖI HIỆN TẠI</text>
      <path d="M${streakFlameX} 601c1.6 5.4 7.3 8.2 7.3 14.9 0 4.6-3.4 8.1-7.3 8.1-4.1 0-7.3-3.4-7.3-7.8 0-3 1.4-5.7 3.5-7.9 0 2.2 1.4 3.3 2.7 3.3 1.1 0 1.8-.9 1.5-2.7-.2-1.6-.7-4.6-.4-7.9z" fill="#F07832"/>
      <text x="910" y="622" text-anchor="end" font-family="Be Vietnam Pro" font-weight="700" font-size="24" fill="#DE6B37">${escapeXml(streakValueText)}</text>`
          : `<rect x="708" y="580" width="204" height="38" rx="19" fill="#FCECE2"/>
      <text x="810" y="605" text-anchor="middle" font-family="Be Vietnam Pro" font-weight="700" font-size="15" fill="#DE6B37" letter-spacing="0.8">WINDHUB VERIFIED</text>`
      }

      <!-- Dashed Perforation -->
      <line x1="120" y1="704" x2="960" y2="704" stroke="#E4CFC3" stroke-width="3" stroke-dasharray="8 8"/>

      <!-- Bottom Left Stub -->
      <text x="136" y="772" font-family="Be Vietnam Pro" font-weight="700" font-size="17" fill="#DA6A38" letter-spacing="1">TỰ ĐỘNG GIỮ CHUỖI MIỄN PHÍ</text>
      <text x="136" y="818" font-family="Be Vietnam Pro" font-weight="700" font-size="34" fill="#1F1815">${escapeXml(displayHost)}</text>
      <text x="136" y="864" font-family="Be Vietnam Pro" font-weight="400" font-size="20" fill="#5D514B">Quét mã QR hoặc mở link trên trình duyệt để</text>
      <text x="136" y="894" font-family="Be Vietnam Pro" font-weight="400" font-size="20" fill="#5D514B">cài đặt giữ chuỗi cho tài khoản của bạn.</text>

      <!-- Bottom Right QR Box -->
      <g filter="url(#qrShadow)">
        <rect x="744" y="734" width="178" height="178" rx="22" fill="#FFFFFF" stroke="#F0E3DB" stroke-width="1.5"/>
      </g>
      <path d="${qrPath}" fill="#141110"/>
      <text x="833" y="942" text-anchor="middle" font-family="Be Vietnam Pro" font-weight="400" font-size="15" fill="#7E7068">Quét để mở web</text>
    </g>

    <!-- Ticket Side Notches -->
    <circle cx="${cardX}" cy="704" r="18" fill="#F4D7C5"/>
    <circle cx="${cardX + cardW}" cy="704" r="18" fill="#F2D1BE"/>
  </g>
</svg>`;
}

/**
 * Render SVG thẻ giữ chuỗi WindHub ra bytes ảnh WebP 1080x1080.
 */
export async function renderWindHubStreakTicketWebp(opts = {}) {
  const svg = buildStreakTicketSvg(opts);
  const [{ Resvg }, sharpModule] = await Promise.all([
    import('@resvg/resvg-js'),
    import('sharp'),
  ]);
  const sharp = sharpModule.default || sharpModule;

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const fontsDir = path.resolve(__dirname, '..', 'assets', 'fonts');
  const regularFont = path.join(fontsDir, 'BeVietnamPro-Regular.ttf');
  const boldFont = path.join(fontsDir, 'BeVietnamPro-Bold.ttf');

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1080 },
    font: {
      fontFiles: [regularFont, boldFont],
      loadSystemFonts: false,
      defaultFontFamily: 'Be Vietnam Pro',
    },
  });
  const pngBuffer = resvg.render().asPng();
  const webpBuffer = await sharp(pngBuffer).webp({ quality: 90 }).toBuffer();
  return new Uint8Array(webpBuffer);
}

/**
 * Tạo SVG banner nhỏ ở góc dưới bên phải (960x960) dành riêng cho ảnh lấy từ Google Drive:
 * Dòng 1: "[Tên hiển thị Locket] đã dùng tính năng giữ chuỗi tự động"
 * Dòng 2: Link trang web (ví dụ: https://windhub.vercel.app)
 */
export function buildDriveWatermarkBannerSvg({
  displayName = '',
  username = '',
  siteUrl = 'https://windhub.vercel.app',
  streakCount = 0,
  showStreakOnImage = false,
  canvasSize = 960,
} = {}) {
  const rawName = resolveLocketDisplayName(displayName, username, 'Người dùng Locket');
  const safeName = rawName.length > 22 ? `${rawName.slice(0, 21)}…` : rawName;

  let cleanSiteUrl = String(siteUrl || 'https://windhub.vercel.app').trim();
  if (!/^https?:\/\//i.test(cleanSiteUrl)) {
    cleanSiteUrl = `https://${cleanSiteUrl}`;
  }
  let displayOrigin = 'https://windhub.vercel.app';
  try {
    const parsed = new URL(cleanSiteUrl);
    if (parsed.host && !parsed.host.includes('127.0.0.1') && !parsed.host.includes('localhost')) {
      displayOrigin = `${parsed.protocol}//${parsed.host}`;
    }
  } catch {
    displayOrigin = 'https://windhub.vercel.app';
  }

  const numericStreak = Math.max(0, Math.floor(Number(streakCount) || 0));
  const line2Text =
    showStreakOnImage && numericStreak > 0
      ? `${displayOrigin} · Chuỗi ${numericStreak} ngày`
      : displayOrigin;

  const suffixText = ' đã dùng tính năng giữ chuỗi tự động';
  const fullLine1Len = safeName.length + suffixText.length;
  const estTextW = Math.max(Math.round(fullLine1Len * 9.5), Math.round(line2Text.length * 9.8));
  const bannerW = Math.max(380, Math.min(canvasSize - 80, estTextW + 84));
  const bannerH = 72;
  const margin = 40; // Chừa khoảng an toàn khỏi góc bo tròn của widget Locket trên iOS/Android
  const bannerX = canvasSize - margin - bannerW;
  const bannerY = canvasSize - margin - bannerH;
  const textX = bannerX + 60;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasSize}" height="${canvasSize}" viewBox="0 0 ${canvasSize} ${canvasSize}">
  <defs>
    <linearGradient id="whDriveGold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFD25F"/>
      <stop offset="100%" stop-color="#EAA900"/>
    </linearGradient>
    <filter id="whBannerShadow" x="-10%" y="-15%" width="120%" height="135%">
      <feDropShadow dx="0" dy="6" stdDeviation="10" flood-color="#000000" flood-opacity="0.42"/>
    </filter>
  </defs>

  <g filter="url(#whBannerShadow)">
    <rect
      x="${bannerX}"
      y="${bannerY}"
      width="${bannerW}"
      height="${bannerH}"
      rx="18"
      fill="#120F0D"
      fill-opacity="0.80"
      stroke="#FFD25F"
      stroke-opacity="0.48"
      stroke-width="1.5"
    />

    <!-- Biểu tượng lửa vàng nhỏ bên trái banner -->
    <rect x="${bannerX + 13}" y="${bannerY + 17}" width="38" height="38" rx="11" fill="url(#whDriveGold)"/>
    <path
      d="M${bannerX + 32} ${bannerY + 24}c1.6 5.3 7.1 8.1 7.1 14.6 0 4.5-3.3 8-7.1 8-4 0-7.1-3.3-7.1-7.6 0-3 1.3-5.6 3.4-7.8 0 2.2 1.3 3.2 2.6 3.2 1.1 0 1.7-.8 1.5-2.6-.2-1.6-.7-4.5-.4-7.8z"
      fill="#1F1400"
    />

    <!-- Dòng 1: [Tên hiển thị Locket] đã dùng tính năng giữ chuỗi tự động -->
    <text x="${textX}" y="${bannerY + 31}" font-family="Be Vietnam Pro" font-size="18">
      <tspan font-weight="700" fill="#FFD25F">${escapeXml(safeName)}</tspan><tspan font-weight="400" fill="#FAF5EB">${escapeXml(suffixText)}</tspan>
    </text>

    <!-- Dòng 2: Link trang web (+ Số chuỗi hiện tại nếu bật toggle) -->
    <text x="${textX}" y="${bannerY + 55}" font-family="Be Vietnam Pro" font-weight="700" font-size="16" fill="#FFFFFF" fill-opacity="0.92" letter-spacing="0.2">
      ${escapeXml(line2Text)}
    </text>
  </g>
</svg>`;
}

/**
 * Render lớp phủ PNG trong suốt 960x960 chứa banner góc dưới bên phải để ép thẳng vào ảnh Google Drive.
 */
export async function renderDriveWatermarkBannerPng(opts = {}) {
  const canvasSize = opts.canvasSize || 960;
  const svg = buildDriveWatermarkBannerSvg({ ...opts, canvasSize });
  const { Resvg } = await import('@resvg/resvg-js');

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const fontsDir = path.resolve(__dirname, '..', 'assets', 'fonts');
  const regularFont = path.join(fontsDir, 'BeVietnamPro-Regular.ttf');
  const boldFont = path.join(fontsDir, 'BeVietnamPro-Bold.ttf');

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: canvasSize },
    font: {
      fontFiles: [regularFont, boldFont],
      loadSystemFonts: false,
      defaultFontFamily: 'Be Vietnam Pro',
    },
  });
  return resvg.render().asPng();
}

let cachedRendererHealth = null;

export async function checkCardRendererHealth() {
  if (cachedRendererHealth) return cachedRendererHealth;
  try {
    const sample = await renderWindHubStreakTicketWebp({
      username: 'windhub',
      streakCount: 1,
      scheduleTime: '20:00',
    });
    cachedRendererHealth = {
      ready: sample.byteLength > 1000,
      error: '',
    };
  } catch (err) {
    cachedRendererHealth = {
      ready: false,
      error: err?.message || String(err),
    };
  }
  return cachedRendererHealth;
}
