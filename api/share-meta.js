const DEFAULT_ORIGIN = 'https://windhub.vercel.app';

const ROUTE_META = [
  {
    prefix: '/entertainment/windtank',
    title: 'WindTank Trouble — Bắn Xe Tăng 2–4 Người Online | WindHub',
    description:
      'Đấu xe tăng mê cung hỗ trợ 2–4 người chơi Online P2P, Bot AI thông minh, 16 kỹ năng và 10 Chiến Xa độc đáo.',
    image: '/games/windtank-cover.jpg',
  },
  {
    prefix: '/entertainment/windbattleground',
    title: 'Đấu Trường Khắc Nghiệt — Gun Mayhem Sinh Tồn | WindHub',
    description:
      'Game hành động bắn súng hất văng đối thủ khỏi sàn đấu với kho vũ khí đa dạng trên WindHub.',
    image: '/games/windbattleground-cover.jpg',
  },
  {
    prefix: '/entertainment/tai-xiu',
    title: 'Tài Xỉu Dân Gian — Sòng Quay Số Realtime | WindHub',
    description:
      'Trải nghiệm Tài Xỉu Dân Gian nặn bát trực tiếp, bảng cầu realtime cùng ví Xu WindHub.',
    image: '/games/tai-xiu-cover.jpg',
  },
  {
    prefix: '/entertainment/lottery',
    title: 'Lắc Bầu Cua Dân Gian — Sòng Hội Làng | WindHub',
    description:
      'Chơi Bầu Cua Tôm Cá dân gian trực tuyến cùng bạn bè với ví Xu WindHub.',
    image: '/games/bau-cua-cover.jpg',
  },
  {
    prefix: '/entertainment/bau-cua',
    title: 'Lắc Bầu Cua Dân Gian — Sòng Hội Làng | WindHub',
    description:
      'Chơi Bầu Cua Tôm Cá dân gian trực tuyến cùng bạn bè với ví Xu WindHub.',
    image: '/games/bau-cua-cover.jpg',
  },
  {
    prefix: '/entertainment',
    title: 'Khu Vực Giải Trí & Arcade | WindHub',
    description:
      'Chơi ngay WindTank Trouble, Đấu Trường Khắc Nghiệt, Tài Xỉu & Bầu Cua miễn phí trên WindHub.',
    image: '/games/windtank-cover.jpg',
  },
  {
    prefix: '/extensions',
    title: 'Tiện Ích Mở Rộng — Locket Auto Streak & OSINT | WindHub',
    description:
      'Tự động giữ chuỗi Locket mỗi ngày, đồng bộ Google Drive và nhận thông báo Telegram realtime.',
    image: '/windhub-512.png',
  },
  {
    prefix: '/tools',
    title: 'Kho Công Cụ WebAssembly & Media | WindHub',
    description:
      'Bộ công cụ xử lý ảnh, văn bản, học từ vựng và ASCII Art Studio chạy siêu nhanh trên trình duyệt.',
    image: '/windhub-512.png',
  },
  {
    prefix: '/p2p',
    title: 'P2P Share — Truyền Tệp Ngang Hàng WebRTC | WindHub',
    description:
      'Gửi nhận tệp trực tiếp giữa các thiết bị với mã hóa DTLS, không qua máy chủ trung gian.',
    image: '/windhub-512.png',
  },
  {
    prefix: '/files',
    title: 'Kho Tệp Đám Mây | WindHub',
    description:
      'Quản lý, chia sẻ và xem tài liệu PDF, ảnh, video trực tuyến ngay trên WindHub.',
    image: '/windhub-512.png',
  },
];

const DEFAULT_META = {
  title: 'WindHub — Không gian lưu trữ, công cụ & giải trí',
  description:
    'Kho lưu trữ đám mây, truyền tệp P2P, tiện ích Locket & khu vực giải trí đa người chơi trên WindHub.',
  image: '/windhub-512.png',
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveShareMeta(rawPath = '/', origin = DEFAULT_ORIGIN) {
  const cleanOrigin = String(origin || DEFAULT_ORIGIN).replace(/\/+$/, '');
  const normalizedPath = `/${String(rawPath || '/').split('?')[0].replace(/^\/+/, '')}`.replace(
    /\/+$/,
    '',
  ) || '/';

  const matched =
    ROUTE_META.find(
      (entry) =>
        normalizedPath === entry.prefix || normalizedPath.startsWith(`${entry.prefix}/`),
    ) || DEFAULT_META;

  const imageUrl = matched.image.startsWith('http')
    ? matched.image
    : `${cleanOrigin}${matched.image}`;
  const canonicalUrl = `${cleanOrigin}${normalizedPath === '/' ? '/' : normalizedPath}`;

  return {
    title: matched.title,
    description: matched.description,
    imageUrl,
    canonicalUrl,
  };
}

export default function handler(req, res) {
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'windhub.vercel.app')
    .split(',')[0]
    .trim();
  const origin = `${proto}://${host}`;
  const rawPath = Array.isArray(req.query?.path) ? req.query.path[0] : req.query?.path || '/';
  const meta = resolveShareMeta(rawPath, origin);

  const html = `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(meta.title)}</title>
    <meta name="description" content="${escapeHtml(meta.description)}" />
    <link rel="canonical" href="${escapeHtml(meta.canonicalUrl)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="WindHub" />
    <meta property="og:title" content="${escapeHtml(meta.title)}" />
    <meta property="og:description" content="${escapeHtml(meta.description)}" />
    <meta property="og:image" content="${escapeHtml(meta.imageUrl)}" />
    <meta property="og:url" content="${escapeHtml(meta.canonicalUrl)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(meta.title)}" />
    <meta name="twitter:description" content="${escapeHtml(meta.description)}" />
    <meta name="twitter:image" content="${escapeHtml(meta.imageUrl)}" />
    <meta http-equiv="refresh" content="0;url=${escapeHtml(meta.canonicalUrl)}" />
  </head>
  <body>
    <p><a href="${escapeHtml(meta.canonicalUrl)}">${escapeHtml(meta.title)}</a></p>
  </body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600');
  res.status(200).send(html);
}
