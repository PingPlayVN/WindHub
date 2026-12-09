// src/host/bridge.js
// Typed interoperability & isolation boundary between the Leptos 0.7 Rust/WASM Application Shell
// and browser SDKs (Firebase Auth + Player Wallet, Firestore live file stats, PWA install prompt,
// Canvas/SVG/HTML export, Eruda DevTools, and the lazy React Island hosting Protected Entertainment + heavy SDK views).

import { applyAppearance, useThemeStore } from '@/store/useThemeStore';
import { useAuthStore } from '@/store/useAuthStore';
import { isAdminEmail } from '@/services/auth';
import { getStoredFilesInRoot } from '@/modules/FileManager/utils/fileUtils';

const DEFAULT_LOCKET_STREAK_WORKER =
  import.meta.env.VITE_LOCKET_STREAK_WORKER_URL || 'https://locketwindhub-backend.onrender.com';
const DEFAULT_LOCKET_CELEB_WORKER =
  import.meta.env.VITE_LOCKET_CELEBRITY_WORKER_URL ||
  'https://locketwindhub-sendrequest-backend.onrender.com';
const DEFAULT_FACEBOOK_WORKER = import.meta.env.VITE_FACEBOOK_WORKER_URL || '';

const activeReactRoots = new Map();
let authInitialized = false;
let deferredInstallPrompt = null;
let pwaInstalled = false;

let filesSnapshotState = {
  loading: true,
  error: '',
  total: 0,
  image: 0,
  document: 0,
  video: 0,
  raw: 0,
  recentFiles: [],
};

function emitBridgeEvent(eventName, detail) {
  window.dispatchEvent(new CustomEvent(eventName, { detail }));
}

function checkPwaStandalone() {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)').matches || window.navigator?.standalone === true,
  );
}

export function initWindHubHostBridge() {
  if (authInitialized) return;
  authInitialized = true;

  // 1. Apply persisted appearance immediately
  const initialTheme = useThemeStore.getState();
  applyAppearance({
    theme: initialTheme.theme,
    liquidGlass: initialTheme.liquidGlass,
    motionLevel: initialTheme.motionLevel,
  });

  // 2. Capture PWA install prompt & standalone launch redirect
  pwaInstalled = checkPwaStandalone();
  if (pwaInstalled && window.location.pathname === '/tools' && !window.location.search) {
    window.history.replaceState({}, '', '/');
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    emitBridgeEvent('windhub:pwa-changed', getPwaStateJson());
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    pwaInstalled = true;
    emitBridgeEvent('windhub:pwa-changed', getPwaStateJson());
  });

  // 3. Sync player wallet & Firebase Auth state (identical to original App.jsx)
  useAuthStore.getState().initPlayerAuth();
  Promise.all([import('firebase/auth'), import('@/services/firebase')])
    .then(([{ onAuthStateChanged }, { auth }]) => {
      onAuthStateChanged(auth, (user) => {
        const admin = isAdminEmail(user?.email);
        useAuthStore.getState().setAuth(user, admin);
        emitBridgeEvent('windhub:auth-changed', getAuthSnapshotJson());
      });
    })
    .catch((err) => {
      console.warn('[windhub-bridge] Firebase Auth bootstrap deferred:', err?.message || err);
    });

  useAuthStore.subscribe(() => {
    emitBridgeEvent('windhub:auth-changed', getAuthSnapshotJson());
  });

  useThemeStore.subscribe((state) => {
    applyAppearance({
      theme: state.theme,
      liquidGlass: state.liquidGlass,
      motionLevel: state.motionLevel,
    });
    emitBridgeEvent('windhub:theme-changed', getThemeSnapshotJson());
  });

  // 4. Subscribe to live Firestore `windhub_files` stats & recent files (identical to original Home.jsx)
  Promise.all([import('firebase/firestore'), import('@/services/firebase')])
    .then(([{ collection, onSnapshot, orderBy, query }, { db }]) => {
      const q = query(collection(db, 'windhub_files'), orderBy('timestamp', 'desc'));
      onSnapshot(
        q,
        (snapshot) => {
          const docs = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
          const filesByRoot = {
            video: getStoredFilesInRoot(docs, 'root_video'),
            image: getStoredFilesInRoot(docs, 'root_image'),
            document: getStoredFilesInRoot(docs, 'root_document'),
            raw: getStoredFilesInRoot(docs, 'root_other'),
          };
          const total =
            filesByRoot.video.length +
            filesByRoot.image.length +
            filesByRoot.document.length +
            filesByRoot.raw.length;

          const recentFiles = docs
            .filter((item) => item.type !== 'folder')
            .slice(0, 6)
            .map((f) => ({
              id: String(f.id || ''),
              name: String(f.name || 'Tệp không tên'),
              fileType: String(f.type || 'document'),
              thumbnailUrl: String(f.thumbnailUrl || ''),
              createdAt: String(f.createdAt || 'Mới tải lên'),
            }));

          filesSnapshotState = {
            loading: false,
            error: '',
            total,
            image: filesByRoot.image.length,
            document: filesByRoot.document.length,
            video: filesByRoot.video.length,
            raw: filesByRoot.raw.length,
            recentFiles,
          };
          emitBridgeEvent('windhub:files-changed', getFilesStatsJson());
        },
        () => {
          filesSnapshotState = {
            ...filesSnapshotState,
            loading: false,
            error: 'Không thể đồng bộ dữ liệu lưu trữ lúc này. Vui lòng kiểm tra kết nối mạng.',
          };
          emitBridgeEvent('windhub:files-changed', getFilesStatsJson());
        },
      );
    })
    .catch(() => {
      filesSnapshotState = { ...filesSnapshotState, loading: false };
      emitBridgeEvent('windhub:files-changed', getFilesStatsJson());
    });

  // 5. Anti-DevTools guard for non-admin users (identical to original App.jsx)
  const blockDevTools = (e) => {
    if (useAuthStore.getState().isAdmin) return;
    if (e.key === 'F12') {
      e.preventDefault();
    }
    if (
      (e.ctrlKey && e.shiftKey && ['I', 'J', 'C'].includes(String(e.key || '').toUpperCase())) ||
      (e.ctrlKey && String(e.key || '').toUpperCase() === 'U')
    ) {
      e.preventDefault();
    }
  };
  const blockRightClick = (e) => {
    if (useAuthStore.getState().isAdmin) return;
    // Preserve custom context menu inside FileManager
    if (e.target?.closest?.('#windhub-files-sdk-slot')) return;
    e.preventDefault();
  };
  window.addEventListener('keydown', blockDevTools);
  window.addEventListener('contextmenu', blockRightClick);

  // 6. Warm WindTank offline PWA cache lazily without touching protected game code
  window.setTimeout(() => {
    if (navigator.onLine) {
      import('@/modules/Entertainment/WindTank/windtankOfflineSync')
        .then(({ syncWindTankOfflineCache }) => syncWindTankOfflineCache())
        .catch(() => {});
    }
  }, 2600);
}

export function getEnvConfigJson() {
  return JSON.stringify({
    locketStreakWorkerUrl:
      localStorage.getItem('windhub_locket_worker_url') || DEFAULT_LOCKET_STREAK_WORKER,
    locketCelebWorkerUrl:
      localStorage.getItem('windhub_locket_celebrity_worker_url') ||
      localStorage.getItem('windhub_locket_celeb_worker_url') ||
      DEFAULT_LOCKET_CELEB_WORKER,
    facebookWorkerUrl: DEFAULT_FACEBOOK_WORKER,
    siteOrigin:
      window.location.origin.includes('localhost') || window.location.origin.includes('127.0.0.1')
        ? 'https://windhub.vercel.app'
        : window.location.origin,
  });
}

export function getFilesStatsJson() {
  return JSON.stringify(filesSnapshotState);
}

export function getPwaStateJson() {
  pwaInstalled = pwaInstalled || checkPwaStandalone();
  return JSON.stringify({
    canInstall: Boolean(deferredInstallPrompt) && !pwaInstalled,
    isInstalled: Boolean(pwaInstalled),
  });
}

export async function triggerPwaInstall() {
  if (!deferredInstallPrompt) {
    return 'manual';
  }
  await deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  if (choice?.outcome === 'accepted') {
    pwaInstalled = true;
  }
  emitBridgeEvent('windhub:pwa-changed', getPwaStateJson());
  return choice?.outcome || 'dismissed';
}

export function toggleErudaConsole() {
  if (window.eruda) {
    if (window.eruda._isInit) {
      window.eruda.destroy();
      return 'off';
    }
    window.eruda.init();
    return 'on';
  }
  if (document.getElementById('eruda-plugin-script')) {
    return 'loading';
  }
  const script = document.createElement('script');
  script.id = 'eruda-plugin-script';
  script.src = 'https://cdn.jsdelivr.net/npm/eruda';
  script.onload = () => {
    window.eruda?.init();
  };
  document.head.appendChild(script);
  return 'loading';
}

export async function nativeShareUrl(title, text, url) {
  if (typeof navigator?.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'aborted';
    }
  }
  await copyTextSafe(url);
  return 'copied';
}

export async function copyTextSafe(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  const input = document.createElement('textarea');
  input.value = String(text ?? '');
  input.setAttribute('readonly', '');
  input.style.position = 'fixed';
  input.style.opacity = '0';
  document.body.appendChild(input);
  try {
    input.select();
    document.execCommand('copy');
    return true;
  } finally {
    input.remove();
  }
}

export async function readClipboardText() {
  if (navigator.clipboard?.readText) {
    try {
      return (await navigator.clipboard.readText()) || '';
    } catch {
      return '';
    }
  }
  return '';
}

export function getAuthSnapshotJson() {
  const s = useAuthStore.getState();
  const u = s.user;
  const p = s.player;
  const signedIn = Boolean(u || p);
  const balance =
    typeof s.betBalance === 'number'
      ? s.betBalance
      : Number(p?.balance || 0);
  return JSON.stringify({
    signedIn,
    loading: Boolean(s.loading),
    uid: u?.uid || p?.userId || p?.uid || '',
    email: p?.email || u?.email || '',
    displayName: p?.displayName || u?.displayName || '',
    photoUrl: p?.avatarUrl || u?.photoURL || p?.avatar || '',
    isAdmin: Boolean(s.isAdmin || isAdminEmail(u?.email || p?.email)),
    walletBalance: Number(balance || 0),
  });
}

export function getThemeSnapshotJson() {
  const s = useThemeStore.getState();
  return JSON.stringify({
    themeMode: s.themeMode || s.theme || 'dark',
    resolvedTheme: s.theme || 'dark',
    liquidGlass: Boolean(s.liquidGlass),
    motionLevel: s.motionLevel || 'full',
  });
}

export function updateThemeSettings(themeMode, liquidGlass, motionLevel) {
  const store = useThemeStore.getState();
  if (themeMode === 'reset' && typeof store.resetAppearance === 'function') {
    store.resetAppearance();
    return getThemeSnapshotJson();
  }
  if (themeMode && store.setThemeMode) {
    store.setThemeMode(themeMode);
  } else if (themeMode && store.setTheme) {
    store.setTheme(themeMode);
  }
  if (typeof liquidGlass === 'boolean' && store.setLiquidGlass) {
    store.setLiquidGlass(liquidGlass);
  }
  if (motionLevel && store.setMotionLevel) {
    const normalizedMotion =
      motionLevel === 'standard' ? 'full' : motionLevel;
    store.setMotionLevel(normalizedMotion);
  }
  const latest = useThemeStore.getState();
  applyAppearance({
    theme: latest.theme,
    liquidGlass: latest.liquidGlass,
    motionLevel: latest.motionLevel,
  });
  return getThemeSnapshotJson();
}

export async function signInWithGooglePopup() {
  const [{ GoogleAuthProvider, signInWithPopup }, { auth }] = await Promise.all([
    import('firebase/auth'),
    import('@/services/firebase'),
  ]);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  const user = result.user;

  // Sync game wallet & Cloudflare PlayerAccountDO session (100% parity with LoginModal.jsx)
  try {
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const googleIdToken = credential?.idToken;
    const fbIdToken = user ? await user.getIdToken() : '';
    const tokenToUse = googleIdToken || fbIdToken;
    if (tokenToUse) {
      await useAuthStore.getState().loginWithGoogle(tokenToUse);
    } else {
      await useAuthStore.getState().initPlayerAuth();
    }
  } catch {
    if (user) {
      try {
        const fbIdToken = await user.getIdToken();
        if (fbIdToken) await useAuthStore.getState().loginWithGoogle(fbIdToken);
      } catch {
        // Wallet sync fallback handled by Firestore listener
      }
    }
  }

  return getAuthSnapshotJson();
}

export async function signOutFirebase() {
  const authStore = useAuthStore.getState();
  if (typeof authStore.logout === 'function') {
    await authStore.logout();
  } else {
    const [{ signOut }, { auth }] = await Promise.all([
      import('firebase/auth'),
      import('@/services/firebase'),
    ]);
    await signOut(auth);
  }
  return getAuthSnapshotJson();
}

export async function getFirebaseIdToken() {
  const { auth } = await import('@/services/firebase');
  if (!auth.currentUser) {
    throw new Error('Vui lòng đăng nhập Google trên WindHub trước.');
  }
  return auth.currentUser.getIdToken();
}

export function navigateSpa(targetPath) {
  if (!targetPath || window.location.pathname + window.location.search === targetPath) return;
  window.history.pushState({}, '', targetPath);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function downloadTextBlob(filename, mimeType, content) {
  const blob = new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Samples an image DataURL/ObjectURL onto an offscreen HTML5 Canvas at exact pixel dimensions
 * for zero-copy RGBA transfer into `windhub_core::ascii::render_ascii_art`.
 */
export async function sampleImageRgba(imageSrc, targetWidth, targetHeight) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = () => reject(new Error('Không thể giải mã tệp hình ảnh.'));
    img.src = imageSrc;
  });
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
  return new Uint8Array(imgData.data.buffer);
}

export function exportAsciiCanvasPng(filename, asciiText, colorsRgb, columns, colorize, bgHex) {
  const lines = String(asciiText || '').split('\n');
  const rows = lines.length;
  const cellW = 8;
  const cellH = 14;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, columns * cellW + 24);
  canvas.height = Math.max(1, rows * cellH + 24);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bgHex || '#000000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = '12px "JetBrains Mono", monospace';
  ctx.textBaseline = 'top';

  for (let y = 0; y < rows; y++) {
    const chars = Array.from(lines[y] || '');
    for (let x = 0; x < chars.length; x++) {
      const ch = chars[x];
      if (ch === ' ') continue;
      if (colorize && colorsRgb && colorsRgb.length >= (y * columns + x) * 3 + 3) {
        const off = (y * columns + x) * 3;
        ctx.fillStyle = `rgb(${colorsRgb[off]},${colorsRgb[off + 1]},${colorsRgb[off + 2]})`;
      } else {
        ctx.fillStyle = '#FFFFFF';
      }
      ctx.fillText(ch, 12 + x * cellW, 12 + y * cellH);
    }
  }

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}

function escapeXml(str) {
  return String(str || '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch]);
}

export function exportAsciiSvgOrHtml(format, filename, asciiText, colorsRgb, columns, colorize, bgHex) {
  const lines = String(asciiText || '').split('\n');
  const rows = lines.length;
  const bg = bgHex || '#000000';

  if (format === 'svg') {
    const cellW = 7.5;
    const cellH = 13.5;
    const w = Math.max(64, Math.ceil(columns * cellW + 28));
    const h = Math.max(64, Math.ceil(rows * cellH + 28));
    const textEls = [];
    for (let y = 0; y < rows; y++) {
      const chars = Array.from(lines[y] || '');
      if (!colorize || !colorsRgb || colorsRgb.length === 0) {
        textEls.push(
          `<text x="14" y="${24 + y * cellH}" fill="#ffffff" xml:space="preserve">${escapeXml(lines[y] || '')}</text>`,
        );
      } else {
        const spans = [];
        for (let x = 0; x < chars.length; x++) {
          const ch = chars[x];
          const off = (y * columns + x) * 3;
          const fill =
            colorsRgb.length >= off + 3
              ? `rgb(${colorsRgb[off]},${colorsRgb[off + 1]},${colorsRgb[off + 2]})`
              : '#ffffff';
          spans.push(`<tspan fill="${fill}">${escapeXml(ch)}</tspan>`);
        }
        textEls.push(
          `<text x="14" y="${24 + y * cellH}" xml:space="preserve">${spans.join('')}</text>`,
        );
      }
    }
    const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n<rect width="100%" height="100%" fill="${bg}"/>\n<g font-family="JetBrains Mono, Consolas, monospace" font-size="12px">${textEls.join('\n')}</g>\n</svg>`;
    downloadTextBlob(filename, 'image/svg+xml;charset=utf-8', svg);
    return;
  }

  // Standalone HTML export
  const htmlRows = [];
  for (let y = 0; y < rows; y++) {
    if (!colorize || !colorsRgb || colorsRgb.length === 0) {
      htmlRows.push(escapeXml(lines[y] || ''));
    } else {
      const chars = Array.from(lines[y] || '');
      const rowSpans = chars.map((ch, x) => {
        if (ch === ' ') return ' ';
        const off = (y * columns + x) * 3;
        const col =
          colorsRgb.length >= off + 3
            ? `rgb(${colorsRgb[off]},${colorsRgb[off + 1]},${colorsRgb[off + 2]})`
            : '#ffffff';
        return `<span style="color:${col}">${escapeXml(ch)}</span>`;
      });
      htmlRows.push(rowSpans.join(''));
    }
  }
  const htmlDoc = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"/><title>${escapeXml(filename)}</title><style>body{margin:0;padding:24px;background:${bg};color:#fff;font-family:'JetBrains Mono',Consolas,monospace;font-size:11px;line-height:1.15;}pre{margin:0;white-space:pre;}</style></head><body><pre>${htmlRows.join('\n')}</pre></body></html>`;
  downloadTextBlob(filename, 'text/html;charset=utf-8', htmlDoc);
}

/**
 * Isolated Legacy React Compatibility Boundary.
 * Lazily mounts untouched Protected Entertainment games (`/entertainment`, `/entertainment/tai-xiu`,
 * `/entertainment/windtank`) and heavy browser SDK views (`/files`, `/p2p`) inside a dedicated DOM container
 * without contaminating the Leptos WASM DOM tree.
 */
export async function mountIsolatedReactRoute(containerId, routeKey) {
  const el = document.getElementById(containerId);
  if (!el) return false;

  unmountIsolatedReactRoute(containerId);

  const [
    React,
    { createRoot },
    { BrowserRouter },
    { MotionConfig },
    { Toaster },
    LoaderMod,
    OfflineGateMod,
  ] = await Promise.all([
    import('react'),
    import('react-dom/client'),
    import('react-router-dom'),
    import('framer-motion'),
    import('sonner'),
    import('@/components/ui/Loader'),
    import('@/components/ui/OfflineGate'),
  ]);

  const Loader = LoaderMod.default;
  const OfflineGate = OfflineGateMod.default;
  const theme = useThemeStore.getState().theme || 'dark';
  const motionLevel = useThemeStore.getState().motionLevel || 'full';

  let TargetComponent = null;
  let wrapOfflineTitle = '';
  let isTaiXiuStage = false;
  let isWindTankStage = false;

  if (routeKey === 'entertainment') {
    TargetComponent = (await import('@/modules/Entertainment')).default;
  } else if (routeKey === 'tai-xiu') {
    TargetComponent = (await import('@/modules/Entertainment/TaiXiu')).default;
    wrapOfflineTitle = 'Tài Xỉu Dân Gian';
    isTaiXiuStage = true;
  } else if (routeKey === 'windtank') {
    TargetComponent = (await import('@/modules/Entertainment/WindTank')).default;
    isWindTankStage = true;
  } else if (routeKey === 'files') {
    TargetComponent = (await import('@/modules/FileManager')).default;
    wrapOfflineTitle = 'Quản lý Tệp';
  } else if (routeKey === 'p2p') {
    TargetComponent = (await import('@/modules/P2P')).default;
  }

  if (!TargetComponent) return false;

  // Intercept <Link> clicks inside the isolated React island so Leptos router updates immediately
  const onCapturedPop = () => {
    emitBridgeEvent('windhub:route-changed', window.location.pathname + window.location.search);
  };
  const origPush = window.history.pushState;
  if (!window.__whHistoryPatched) {
    window.__whHistoryPatched = true;
    window.history.pushState = function patchedPushState(...args) {
      const ret = origPush.apply(this, args);
      onCapturedPop();
      return ret;
    };
  }

  if (!document.getElementById(containerId)) return false;
  const root = createRoot(el);
  activeReactRoots.set(containerId, root);

  let innerNode = React.createElement(TargetComponent);
  if (wrapOfflineTitle) {
    innerNode = React.createElement(OfflineGate, { pageTitle: wrapOfflineTitle }, innerNode);
  }

  let tree;
  if (isWindTankStage) {
    tree = React.createElement(
      BrowserRouter,
      null,
      React.createElement(
        MotionConfig,
        { reducedMotion: 'never', transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] } },
        React.createElement(Toaster, { position: 'top-right', richColors: true, theme }),
        React.createElement(
          React.Suspense,
          { fallback: React.createElement(Loader, { fullScreen: true, text: 'Đang mở đấu trường WindTank Trouble...' }) },
          innerNode,
        ),
      ),
    );
  } else if (isTaiXiuStage) {
    tree = React.createElement(
      BrowserRouter,
      null,
      React.createElement(
        MotionConfig,
        { reducedMotion: 'never', transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] } },
        React.createElement(Toaster, { position: 'top-right', richColors: true, theme }),
        React.createElement(
          'div',
          {
            className:
              'fixed inset-0 w-screen h-[100dvh] max-h-[100dvh] overflow-hidden lg:overflow-y-auto overflow-x-hidden bg-gradient-to-b from-[#1a0f07] via-[#24140b] to-[#0d0704] select-none text-amber-100 flex flex-col p-1 xs:p-1.5 sm:p-3 lg:p-4 z-50 overscroll-none',
          },
          React.createElement(
            React.Suspense,
            { fallback: React.createElement(Loader, { fullScreen: true, text: 'Đang tải sòng quay số...' }) },
            innerNode,
          ),
        ),
      ),
    );
  } else {
    tree = React.createElement(
      BrowserRouter,
      null,
      React.createElement(
        MotionConfig,
        {
          reducedMotion: motionLevel === 'reduced' ? 'always' : 'user',
          transition: { duration: 0.18, ease: [0.16, 1, 0.3, 1] },
        },
        React.createElement(Toaster, { position: 'top-right', richColors: true, theme }),
        React.createElement(
          React.Suspense,
          { fallback: React.createElement(Loader, { text: 'Đang tải mô-đun...' }) },
          innerNode,
        ),
      ),
    );
  }

  root.render(tree);
  return true;
}

export function unmountIsolatedReactRoute(containerId) {
  const existing = activeReactRoots.get(containerId);
  if (existing) {
    activeReactRoots.delete(containerId);
    try {
      existing.unmount();
    } catch {
      // Ignore unmount race on removed container
    }
  }
}

window.__WINDHUB_BRIDGE__ = {
  initWindHubHostBridge,
  getEnvConfigJson,
  getFilesStatsJson,
  getPwaStateJson,
  triggerPwaInstall,
  toggleErudaConsole,
  nativeShareUrl,
  copyTextSafe,
  readClipboardText,
  getAuthSnapshotJson,
  getThemeSnapshotJson,
  updateThemeSettings,
  signInWithGooglePopup,
  signOutFirebase,
  getFirebaseIdToken,
  navigateSpa,
  downloadTextBlob,
  sampleImageRgba,
  exportAsciiCanvasPng,
  exportAsciiSvgOrHtml,
  mountIsolatedReactRoute,
  unmountIsolatedReactRoute,
};
