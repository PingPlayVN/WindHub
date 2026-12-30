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

  // 6. Warm WindTank & WindBattleground offline PWA caches + common lazy island chunks on idle
  window.setTimeout(() => {
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const saveData = Boolean(conn?.saveData);
    if (navigator.onLine) {
      import('@/modules/Entertainment/WindTank/windtankOfflineSync')
        .then(({ syncWindTankOfflineCache }) => syncWindTankOfflineCache())
        .catch(() => {});
      import('@/modules/Entertainment/WindBattleground/windbattlegroundOfflineSync')
        .then(({ syncWindBattlegroundOfflineCache }) => syncWindBattlegroundOfflineCache())
        .catch(() => {});

      if (!saveData) {
        const prewarmChunks = () => {
          void Promise.allSettled([
            import('react'),
            import('react-dom/client'),
            import('react-router-dom'),
            import('@/modules/Entertainment'),
            import('@/modules/P2P'),
          ]);
        };
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(prewarmChunks, { timeout: 4000 });
        } else {
          window.setTimeout(prewarmChunks, 1600);
        }
      }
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
    mobileSwipe: s.mobileSwipe !== false,
  });
}

export function updateThemeSettings(themeMode, liquidGlass, motionLevel, mobileSwipe) {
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
  if (typeof mobileSwipe === 'boolean' && store.setMobileSwipe) {
    store.setMobileSwipe(mobileSwipe);
  }
  const latest = useThemeStore.getState();
  applyAppearance({
    theme: latest.theme,
    liquidGlass: latest.liquidGlass,
    motionLevel: latest.motionLevel,
    mobileSwipe: latest.mobileSwipe !== false,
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
  let isWindBattlegroundStage = false;

  if (routeKey === 'entertainment') {
    TargetComponent = (await import('@/modules/Entertainment')).default;
  } else if (routeKey === 'tai-xiu') {
    TargetComponent = (await import('@/modules/Entertainment/TaiXiu')).default;
    wrapOfflineTitle = 'Tài Xỉu Dân Gian';
    isTaiXiuStage = true;
  } else if (routeKey === 'windtank') {
    TargetComponent = (await import('@/modules/Entertainment/WindTank')).default;
    isWindTankStage = true;
  } else if (routeKey === 'windbattleground') {
    TargetComponent = (await import('@/modules/Entertainment/WindBattleground')).default;
    isWindBattlegroundStage = true;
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

  const currentEl = document.getElementById(containerId);
  if (!currentEl || !currentEl.isConnected) return false;
  let root = currentEl.__whReactRoot;
  if (!root) {
    root = createRoot(currentEl);
    currentEl.__whReactRoot = root;
  }
  activeReactRoots.set(containerId, root);

  let innerNode = React.createElement(TargetComponent);
  if (wrapOfflineTitle) {
    innerNode = React.createElement(OfflineGate, { pageTitle: wrapOfflineTitle }, innerNode);
  }

  let tree;
  if (isWindTankStage || isWindBattlegroundStage) {
    const loaderText = isWindBattlegroundStage
      ? 'Đang mở Đấu Trường Khắc Nghiệt...'
      : 'Đang mở đấu trường WindTank Trouble...';
    tree = React.createElement(
      BrowserRouter,
      null,
      React.createElement(
        MotionConfig,
        { reducedMotion: 'never', transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] } },
        React.createElement(Toaster, { position: 'top-right', richColors: true, theme }),
        React.createElement(
          React.Suspense,
          { fallback: React.createElement(Loader, { fullScreen: true, text: loaderText }) },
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

const prefetchedRouteKeys = new Set();

export function prefetchIsolatedReactRoute(routeKey) {
  if (typeof window === 'undefined' || !routeKey || prefetchedRouteKeys.has(routeKey)) {
    return;
  }
  prefetchedRouteKeys.add(routeKey);
  const run = () => {
    if (routeKey === 'files') {
      import('@/modules/FileManager').catch(() => {});
    } else if (routeKey === 'p2p') {
      import('@/modules/P2P').catch(() => {});
    } else if (routeKey === 'entertainment') {
      import('@/modules/Entertainment').catch(() => {});
    }
  };
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(run, { timeout: 900 });
  } else {
    window.setTimeout(run, 180);
  }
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
  const el = document.getElementById(containerId);
  if (el && el.__whReactRoot) {
    delete el.__whReactRoot;
  }
}

function ensureAdminSession() {
  const s = useAuthStore.getState();
  const email = s.user?.email || s.player?.email || '';
  if (!s.isAdmin && !isAdminEmail(email)) {
    throw new Error('Từ chối truy cập: Chức năng này chỉ dành riêng cho Quản trị viên (Admin).');
  }
  return s;
}

function toTimestampMs(val) {
  if (!val) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val < 1e12 ? val * 1000 : val;
  }
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatViTime(ms) {
  if (!ms || ms <= 0) return 'Chưa rõ';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString();
  }
}

async function collectAllWindHubUsers() {
  const authState = ensureAdminSession();
  const [{ collection, getDocs }, { db }] = await Promise.all([
    import('firebase/firestore'),
    import('@/services/firebase'),
  ]);

  const userMap = new Map();

  const [playersSnap, locketSnap] = await Promise.all([
    getDocs(collection(db, 'players')).catch(() => null),
    getDocs(collection(db, 'locket_streak_accounts')).catch(() => null),
  ]);

  if (playersSnap) {
    playersSnap.forEach((docSnap) => {
      const d = docSnap.data() || {};
      const uid = String(docSnap.id || d.userId || '').trim();
      if (!uid) return;
      const email = String(d.email || '').trim();
      const updatedAtMs = Math.max(
        toTimestampMs(d.updatedAt),
        toTimestampMs(d.lastLoginAt),
        toTimestampMs(d.createdAt),
      );
      const skins = Array.isArray(d.ownedTankSkins) ? d.ownedTankSkins : [];
      const codes = Array.isArray(d.redeemedGiftcodes) ? d.redeemedGiftcodes : [];

      userMap.set(uid, {
        uid,
        displayName: String(d.displayName || email.split('@')[0] || 'Người dùng').trim(),
        email,
        avatarUrl: String(d.avatarUrl || d.photoURL || '').trim(),
        isAdmin: Boolean(isAdminEmail(email)),
        balance: Math.max(0, Math.round(Number(d.balance) || 0)),
        dailyStreak: Math.max(0, Number(d.dailyReward?.currentStreak) || 0),
        ownedSkinsCount: skins.length,
        redeemedCodesCount: codes.length,
        totalBets: Math.max(0, Number(d.stats?.totalBets) || 0),
        totalWon: Math.max(0, Number(d.stats?.totalWon) || 0),
        locketConnected: false,
        locketDisplayName: '',
        locketUsername: '',
        locketStreakEnabled: false,
        locketStreakCount: 0,
        locketScheduleTime: '',
        updatedAtMs,
        updatedLabel: formatViTime(updatedAtMs),
      });
    });
  }

  const mergeLocketAccountIntoUserMap = (uidRaw, d = {}) => {
    const uid = String(uidRaw || d.windhubUid || '').trim();
    if (!uid) return;
    const email = String(d.windhubEmail || '').trim();
    const locketUpdatedMs = toTimestampMs(d.updatedAt) || toTimestampMs(d.lastPostAt);
    const locketConnected = Boolean(
      d.connected ?? (d.encryptedCredentials || d.locketUid || d.displayName || d.username),
    );
    const locketStreakCount = Math.max(0, Number(d.lastStreakCount ?? d.streakCount) || 0);
    const hasScheduleHour =
      d.scheduleHour !== null &&
      d.scheduleHour !== undefined &&
      d.scheduleHour !== '' &&
      Number.isFinite(Number(d.scheduleHour));
    const hasScheduleMinute =
      d.scheduleMinute !== null &&
      d.scheduleMinute !== undefined &&
      d.scheduleMinute !== '' &&
      Number.isFinite(Number(d.scheduleMinute));
    const scheduleFallback =
      hasScheduleHour && hasScheduleMinute
        ? `${String(Number(d.scheduleHour)).padStart(2, '0')}:${String(Number(d.scheduleMinute)).padStart(2, '0')}`
        : '';
    const locketScheduleTime = String(d.scheduleTime || scheduleFallback).trim();
    const prev = userMap.get(uid);

    if (prev) {
      prev.email = prev.email || email;
      prev.isAdmin = prev.isAdmin || Boolean(isAdminEmail(prev.email));
      prev.avatarUrl = prev.avatarUrl || String(d.avatarUrl || '').trim();
      prev.locketConnected = locketConnected;
      prev.locketDisplayName = String(d.displayName || '').trim();
      prev.locketUsername = String(d.username || '').trim();
      prev.locketStreakEnabled = Boolean(d.streakEnabled);
      prev.locketStreakCount = locketStreakCount;
      prev.locketScheduleTime = locketScheduleTime;
      if (locketUpdatedMs > prev.updatedAtMs) {
        prev.updatedAtMs = locketUpdatedMs;
        prev.updatedLabel = formatViTime(locketUpdatedMs);
      }
    } else {
      userMap.set(uid, {
        uid,
        displayName: String(d.displayName || email.split('@')[0] || 'Tài khoản Locket').trim(),
        email,
        avatarUrl: String(d.avatarUrl || '').trim(),
        isAdmin: Boolean(isAdminEmail(email)),
        balance: 0,
        dailyStreak: 0,
        ownedSkinsCount: 0,
        redeemedCodesCount: 0,
        totalBets: 0,
        totalWon: 0,
        locketConnected,
        locketDisplayName: String(d.displayName || '').trim(),
        locketUsername: String(d.username || '').trim(),
        locketStreakEnabled: Boolean(d.streakEnabled),
        locketStreakCount,
        locketScheduleTime,
        updatedAtMs: locketUpdatedMs,
        updatedLabel: formatViTime(locketUpdatedMs),
      });
    }
  };

  if (locketSnap && locketSnap.size > 0) {
    locketSnap.forEach((docSnap) => {
      mergeLocketAccountIntoUserMap(docSnap.id, docSnap.data() || {});
    });
  } else {
    try {
      const idToken =
        typeof authState.user?.getIdToken === 'function'
          ? await authState.user.getIdToken().catch(() => '')
          : '';
      if (idToken) {
        const workerBase = String(
          localStorage.getItem('windhub_locket_worker_url') || DEFAULT_LOCKET_STREAK_WORKER,
        ).replace(/\/+$/, '');
        const res = await fetch(`${workerBase}/api/admin/locket-accounts`, {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (res.ok) {
          const payload = await res.json().catch(() => null);
          const list = Array.isArray(payload?.accounts) ? payload.accounts : [];
          for (const acc of list) {
            mergeLocketAccountIntoUserMap(acc.uid || acc.windhubUid, acc);
          }
        }
      }
    } catch {
      // Bỏ qua nếu worker không phản hồi
    }
  }

  // Ensure current signed-in admin appears even if Firestore rules are in local fallback
  const selfUid = authState.user?.uid || authState.player?.userId || '';
  if (selfUid && !userMap.has(selfUid)) {
    const selfEmail = authState.user?.email || authState.player?.email || '';
    const nowMs = Date.now();
    userMap.set(selfUid, {
      uid: selfUid,
      displayName: authState.user?.displayName || authState.player?.displayName || 'Admin',
      email: selfEmail,
      avatarUrl: authState.user?.photoURL || authState.player?.avatarUrl || '',
      isAdmin: true,
      balance: Math.max(0, Math.round(Number(authState.betBalance) || 0)),
      dailyStreak: Math.max(0, Number(authState.dailyReward?.currentStreak) || 0),
      ownedSkinsCount: Array.isArray(authState.ownedTankSkins) ? authState.ownedTankSkins.length : 1,
      redeemedCodesCount: 0,
      totalBets: 0,
      totalWon: 0,
      locketConnected: false,
      locketDisplayName: '',
      locketUsername: '',
      locketStreakEnabled: false,
      locketStreakCount: 0,
      locketScheduleTime: '',
      updatedAtMs: nowMs,
      updatedLabel: formatViTime(nowMs),
    });
  }

  const users = Array.from(userMap.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  const totalBalance = users.reduce((acc, u) => acc + (Number(u.balance) || 0), 0);
  const locketCount = users.filter((u) => u.locketConnected).length;
  const adminCount = users.filter((u) => u.isAdmin).length;

  return {
    ok: true,
    totalUsers: users.length,
    totalBalance,
    locketCount,
    adminCount,
    users,
  };
}

export async function adminListUsersJson() {
  try {
    const payload = await collectAllWindHubUsers();
    return JSON.stringify(payload);
  } catch (err) {
    return JSON.stringify({
      ok: false,
      error: err?.message || 'Không thể tải danh sách người dùng.',
      totalUsers: 0,
      totalBalance: 0,
      locketCount: 0,
      adminCount: 0,
      users: [],
    });
  }
}

function parseAdminConsoleInput(rawInput) {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return { cmd: '', args: [] };

  // Support JS function call syntax: e.g. get_money("uid", 50000) or get_money(50000) or dev_help()
  const fnMatch = /^([a-zA-Z0-9_]+)\s*\((.*)\)\s*;?$/.exec(trimmed);
  if (fnMatch) {
    const cmd = fnMatch[1].toLowerCase();
    const inner = fnMatch[2].trim();
    if (!inner) return { cmd, args: [] };
    const args = [];
    let cur = '';
    let quote = null;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (quote) {
        if (ch === quote) quote = null;
        else cur += ch;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ',') {
        args.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) args.push(cur.trim());
    return { cmd, args };
  }

  // Support CLI space-separated syntax with optional quoted strings
  const tokens = [];
  let cur = '';
  let quote = null;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (cur) {
        tokens.push(cur);
        cur = '';
      }
    } else {
      cur += ch;
    }
  }
  if (cur) tokens.push(cur);
  const [first = '', ...rest] = tokens;
  return { cmd: first.toLowerCase(), args: rest };
}

export async function adminExecuteCommandJson(rawCommand) {
  try {
    const authState = ensureAdminSession();
    const selfUid = authState.user?.uid || authState.player?.userId || '';
    const { cmd, args } = parseAdminConsoleInput(rawCommand);

    if (!cmd) {
      return JSON.stringify({ ok: true, level: 'info', lines: [] });
    }

    if (cmd === 'clear' || cmd === 'cls') {
      return JSON.stringify({ ok: true, clear: true, level: 'info', lines: [] });
    }

    if (cmd === 'help' || cmd === 'dev_help') {
      return JSON.stringify({
        ok: true,
        level: 'info',
        lines: [
          'DANH SÁCH LỆNH QUẢN TRỊ ADMIN WINDHUB:',
          '• dev_help() / help                     : Xem danh sách toàn bộ lệnh quản trị',
          '• get_user_id()                         : Xem UID và thông tin phiên Admin hiện tại',
          '• users [từ_khóa]                       : Liệt kê / tìm nhanh user trên Firestore',
          '• userinfo <uid_hoặc_email>             : Xem chi tiết hồ sơ, ví xu, Chiến Xa & Locket của user',
          '• tx <uid>                              : Xem 10 giao dịch sổ cái ví xu gần nhất của user',
          '• get_money(50000)                      : Cộng +xu vào ví Admin hiện tại',
          '• get_money("<uid>", 50000) / give_xu   : Cộng +xu cho một User ID cụ thể',
          '• debit_xu <uid> <số_xu>                : Trừ xu khỏi ví của một User ID',
          '• set_money(100000) / set_xu <uid> <xu> : Đặt số dư ví Firestore về mức cố định',
          '• reward_all <số_xu> [lý_do]            : Thưởng / đền bù xu hàng loạt cho tất cả user',
          '• giftcodes                             : Xem danh sách mã Giftcode trên Firestore',
          '• create_giftcode <MÃ> <xu> [lượt_nhập] : Tạo hoặc cập nhật mã Giftcode mới',
          '• toggle_giftcode <MÃ> <on|off>         : Bật hoặc khóa mã Giftcode',
          '• locket_users                          : Xem danh sách tài khoản đang bật Locket Auto Streak',
          '• files_stats                           : Thống kê tệp lưu trữ Cloud theo phân mục',
          '• push_test [nội_dung]                  : Gửi thông báo Web Push test tới điện thoại đã bật thông báo',
          '• eruda                                 : Bật / tắt bảng Eruda Mobile DevTools',
          '• clear                                 : Xóa màn hình khung Console',
        ],
      });
    }

    if (cmd === 'get_user_id' || cmd === 'getuserid' || cmd === 'whoami') {
      const email = authState.user?.email || authState.player?.email || '';
      const bal = Number(authState.betBalance || 0).toLocaleString('vi-VN');
      return JSON.stringify({
        ok: true,
        level: 'success',
        lines: [
          `Admin UID   : ${selfUid || 'Chưa xác định'}`,
          `Email       : ${email}`,
          `Ví hiện tại : ${bal} xu`,
        ],
      });
    }

    if (cmd === 'eruda') {
      const state = toggleErudaConsole();
      return JSON.stringify({
        ok: true,
        level: 'success',
        lines: [`Trạng thái Eruda DevTools Console: ${state.toUpperCase()}`],
      });
    }

    if (cmd === 'files_stats') {
      return JSON.stringify({
        ok: true,
        level: 'info',
        lines: [
          `Tổng tài nguyên Cloud : ${filesSnapshotState.total} tệp`,
          `• Hình ảnh            : ${filesSnapshotState.image}`,
          `• Tài liệu            : ${filesSnapshotState.document}`,
          `• Video & Media       : ${filesSnapshotState.video}`,
          `• Định dạng khác      : ${filesSnapshotState.raw}`,
        ],
      });
    }

    if (cmd === 'users' || cmd === 'find') {
      const kw = args.join(' ').trim().toLowerCase();
      const snapshot = await collectAllWindHubUsers();
      const matched = snapshot.users.filter((u) => {
        if (!kw) return true;
        return (
          u.uid.toLowerCase().includes(kw) ||
          u.displayName.toLowerCase().includes(kw) ||
          u.email.toLowerCase().includes(kw) ||
          u.locketDisplayName.toLowerCase().includes(kw)
        );
      });
      const preview = matched.slice(0, 20).map(
        (u, idx) =>
          `${String(idx + 1).padStart(2, '0')}. ${u.displayName} (${u.email || 'no-email'}) | UID: ${u.uid} | Ví: ${u.balance.toLocaleString('vi-VN')} xu${u.locketConnected ? ` | Locket: ${u.locketDisplayName || 'ON'}` : ''}`,
      );
      return JSON.stringify({
        ok: true,
        level: 'info',
        lines: [
          `Tìm thấy ${matched.length}/${snapshot.totalUsers} người dùng (Tổng quỹ: ${snapshot.totalBalance.toLocaleString('vi-VN')} xu):`,
          ...preview,
          ...(matched.length > 20 ? [`... và ${matched.length - 20} người dùng khác (dùng ô Tìm kiếm ở bảng trên để lọc).`] : []),
        ],
      });
    }

    if (cmd === 'locket_users' || cmd === 'locket_accounts') {
      const snapshot = await collectAllWindHubUsers();
      const locketList = snapshot.users.filter((u) => u.locketConnected);
      return JSON.stringify({
        ok: true,
        level: 'info',
        lines:
          locketList.length === 0
            ? ['Chưa có tài khoản nào liên kết Locket Auto Streak trên Firestore.']
            : [
                `Danh sách ${locketList.length} tài khoản Locket Auto Streak:`,
                ...locketList.map(
                  (u, i) =>
                    `${i + 1}. ${u.locketDisplayName || u.displayName} | Chuỗi: ${u.locketStreakCount} ngày | Giờ hẹn: ${u.locketScheduleTime || '--:--'} | Auto: ${u.locketStreakEnabled ? 'ON' : 'OFF'} | UID: ${u.uid}`,
                ),
              ],
      });
    }

    if (cmd === 'userinfo') {
      const targetKey = (args[0] || selfUid).trim().toLowerCase();
      if (!targetKey) {
        return JSON.stringify({ ok: false, level: 'error', lines: ['Cú pháp: userinfo <uid_hoặc_email>'] });
      }
      const snapshot = await collectAllWindHubUsers();
      const found = snapshot.users.find(
        (u) => u.uid.toLowerCase() === targetKey || (u.email && u.email.toLowerCase() === targetKey),
      );
      if (!found) {
        return JSON.stringify({
          ok: false,
          level: 'error',
          lines: [`Không tìm thấy user khớp với "${args[0]}".`],
        });
      }
      return JSON.stringify({
        ok: true,
        level: 'info',
        lines: [
          `=== HỒ SƠ NGƯỜI DÙNG: ${found.displayName} ===`,
          `• UID              : ${found.uid}`,
          `• Email            : ${found.email || 'Chưa cập nhật'}`,
          `• Quyền hạn        : ${found.isAdmin ? 'QUẢN TRỊ VIÊN (ADMIN)' : 'Thành viên'}`,
          `• Số dư Ví Xu      : ${found.balance.toLocaleString('vi-VN')} xu`,
          `• Điểm danh        : Chuỗi ${found.dailyStreak} ngày | Đã nhập ${found.redeemedCodesCount} Giftcode`,
          `• Chiến Xa sở hữu  : ${found.ownedSkinsCount} xe | Tổng ván cược: ${found.totalBets}`,
          `• Locket Streak    : ${found.locketConnected ? `${found.locketDisplayName} (${found.locketStreakCount} ngày · Auto ${found.locketStreakEnabled ? 'ON' : 'OFF'})` : 'Chưa liên kết'}`,
          `• Cập nhật cuối    : ${found.updatedLabel}`,
        ],
      });
    }

    const [
      { creditPlayerWallet, debitPlayerWallet, setPlayerBalanceInFirestore, fetchPlayerTransactionsFromFirestore, normalizeGiftCode },
      { collection, doc, getDocs, setDoc, updateDoc },
      { db },
    ] = await Promise.all([
      import('@/services/firebaseWallet'),
      import('firebase/firestore'),
      import('@/services/firebase'),
    ]);

    if (cmd === 'tx' || cmd === 'transactions') {
      const uid = (args[0] || selfUid).trim();
      const list = await fetchPlayerTransactionsFromFirestore(uid, 10);
      return JSON.stringify({
        ok: true,
        level: 'info',
        lines:
          list.length === 0
            ? [`Chưa có giao dịch sổ cái nào cho UID: ${uid}`]
            : [
                `10 giao dịch gần nhất của ${uid}:`,
                ...list.map(
                  (t) =>
                    `• [${formatViTime(toTimestampMs(t.createdAt))}] ${t.type || 'TX'}: ${Number(t.amount || 0) >= 0 ? '+' : ''}${Number(t.amount || 0).toLocaleString('vi-VN')} xu -> Số dư: ${Number(t.balanceAfter || 0).toLocaleString('vi-VN')} xu (${t.description || ''})`,
                ),
              ],
      });
    }

    if (cmd === 'get_money' || cmd === 'getmoney' || cmd === 'give_xu') {
      let targetUid = selfUid;
      let amount = 50000;
      if (args.length === 1) {
        const parsed = Number(args[0]);
        if (Number.isFinite(parsed) && !String(args[0]).includes('@')) {
          amount = parsed;
        } else {
          targetUid = args[0];
        }
      } else if (args.length >= 2) {
        targetUid = args[0] === 'me' ? selfUid : args[0];
        amount = Number(args[1]);
      }
      if (!targetUid || !Number.isFinite(amount) || amount <= 0) {
        return JSON.stringify({
          ok: false,
          level: 'error',
          lines: ['Cú pháp: get_money(50000) hoặc get_money("<uid>", 50000) (số xu > 0).'],
        });
      }
      const res = await creditPlayerWallet(targetUid, Math.round(amount), {
        type: 'ADMIN_CREDIT',
        description: `Admin cộng +${Math.round(amount).toLocaleString('vi-VN')} xu`,
      });
      if (targetUid === selfUid && typeof res?.balance === 'number') {
        useAuthStore.getState().updateBetBalance(res.balance);
      }
      return JSON.stringify({
        ok: true,
        refreshUsers: true,
        level: 'success',
        lines: [
          `Đã cộng +${Math.round(amount).toLocaleString('vi-VN')} xu cho UID "${targetUid}".`,
          `Số dư mới trên Firestore: ${Number(res?.balance || 0).toLocaleString('vi-VN')} xu.`,
        ],
      });
    }

    if (cmd === 'debit_xu') {
      const targetUid = args[0] === 'me' ? selfUid : (args[0] || '').trim();
      const amount = Math.round(Number(args[1] || 0));
      if (!targetUid || !Number.isFinite(amount) || amount <= 0) {
        return JSON.stringify({
          ok: false,
          level: 'error',
          lines: ['Cú pháp: debit_xu <uid> <số_xu>'],
        });
      }
      const res = await debitPlayerWallet(targetUid, amount, {
        type: 'ADMIN_DEBIT',
        description: `Admin trừ -${amount.toLocaleString('vi-VN')} xu`,
      });
      if (!res?.success) {
        return JSON.stringify({
          ok: false,
          level: 'error',
          lines: [res?.message || 'Không thể trừ xu cho tài khoản này.'],
        });
      }
      if (targetUid === selfUid && typeof res?.balance === 'number') {
        useAuthStore.getState().updateBetBalance(res.balance);
      }
      return JSON.stringify({
        ok: true,
        refreshUsers: true,
        level: 'success',
        lines: [
          `Đã trừ -${amount.toLocaleString('vi-VN')} xu khỏi UID "${targetUid}".`,
          `Số dư còn lại: ${Number(res.balance || 0).toLocaleString('vi-VN')} xu.`,
        ],
      });
    }

    if (cmd === 'set_money' || cmd === 'setmoney' || cmd === 'set_xu') {
      let targetUid = selfUid;
      let amount = 100000;
      if (args.length === 1) {
        amount = Number(args[0]);
      } else if (args.length >= 2) {
        targetUid = args[0] === 'me' ? selfUid : args[0];
        amount = Number(args[1]);
      }
      if (!targetUid || !Number.isFinite(amount) || amount < 0) {
        return JSON.stringify({
          ok: false,
          level: 'error',
          lines: ['Cú pháp: set_money(100000) hoặc set_money("<uid>", 100000)'],
        });
      }
      const finalBal = await setPlayerBalanceInFirestore(targetUid, Math.round(amount));
      if (targetUid === selfUid) {
        useAuthStore.getState().updateBetBalance(finalBal);
      }
      return JSON.stringify({
        ok: true,
        refreshUsers: true,
        level: 'success',
        lines: [
          `Đã đặt số dư ví Firestore của "${targetUid}" = ${Number(finalBal).toLocaleString('vi-VN')} xu.`,
        ],
      });
    }

    if (cmd === 'reward_all') {
      const amount = Math.round(Number(args[0] || 0));
      const reason = args.slice(1).join(' ').trim() || `Admin thưởng toàn hệ thống +${amount.toLocaleString('vi-VN')} xu`;
      if (!Number.isFinite(amount) || amount <= 0) {
        return JSON.stringify({
          ok: false,
          level: 'error',
          lines: ['Cú pháp: reward_all <số_xu> [lý_do] (ví dụ: reward_all 100000 Đền bù sự cố)'],
        });
      }
      const playersSnap = await getDocs(collection(db, 'players'));
      let count = 0;
      const batchId = Date.now();
      for (const pDoc of playersSnap.docs) {
        const uid = pDoc.id;
        const res = await creditPlayerWallet(uid, amount, {
          type: 'ADMIN_COMPENSATION',
          description: reason,
          txId: `tx_reward_all_${batchId}_${uid}`,
        });
        if (uid === selfUid && typeof res?.balance === 'number') {
          useAuthStore.getState().updateBetBalance(res.balance);
        }
        count++;
      }
      return JSON.stringify({
        ok: true,
        refreshUsers: true,
        level: 'success',
        lines: [
          `Hoàn tất thưởng hàng loạt +${amount.toLocaleString('vi-VN')} xu cho ${count} tài khoản người chơi trên Firestore!`,
          `Nội dung sổ cái: "${reason}"`,
        ],
      });
    }

    if (cmd === 'giftcodes') {
      const snap = await getDocs(collection(db, 'giftcodes'));
      const lines = [];
      snap.forEach((gDoc) => {
        const g = gDoc.data() || {};
        const reward = Number(g.reward ?? g.amount ?? g.coins ?? 0);
        const used = Array.isArray(g.usedBy) ? g.usedBy.length : Number(g.usedCount || 0);
        const max = g.maxUses ? `/${g.maxUses}` : '/∞';
        const active = g.isActive !== false && g.enabled !== false && g.status !== 'inactive';
        lines.push(
          `• ${gDoc.id} | +${reward.toLocaleString('vi-VN')} xu | Đã dùng: ${used}${max} | Trạng thái: ${active ? 'ĐANG MỞ' : 'TẠM KHÓA'}`,
        );
      });
      return JSON.stringify({
        ok: true,
        level: 'info',
        lines:
          lines.length === 0
            ? ['Chưa có mã Giftcode nào trong collection "giftcodes". Dùng create_giftcode <MÃ> <xu> [lượt] để tạo.']
            : [`Danh sách ${lines.length} mã Giftcode trên Firestore:`, ...lines],
      });
    }

    if (cmd === 'create_giftcode') {
      const code = normalizeGiftCode(args[0] || '');
      const reward = Math.round(Number(args[1] || 0));
      const maxUses = args[2] ? Math.max(0, Math.round(Number(args[2]) || 0)) : 0;
      if (!code || !Number.isFinite(reward) || reward <= 0) {
        return JSON.stringify({
          ok: false,
          level: 'error',
          lines: ['Cú pháp: create_giftcode <MÃ_CODE> <số_xu> [giới_hạn_lượt]'],
        });
      }
      await setDoc(
        doc(db, 'giftcodes', code),
        {
          code,
          reward,
          isActive: true,
          ...(maxUses > 0 ? { maxUses } : {}),
          updatedAt: Date.now(),
        },
        { merge: true },
      );
      return JSON.stringify({
        ok: true,
        level: 'success',
        lines: [
          `Đã lưu mã Giftcode "${code}" (+${reward.toLocaleString('vi-VN')} xu${maxUses > 0 ? `, tối đa ${maxUses} lượt` : ', không giới hạn lượt'}) lên Firestore!`,
        ],
      });
    }

    if (cmd === 'toggle_giftcode') {
      const code = normalizeGiftCode(args[0] || '');
      const stateArg = String(args[1] || 'off').toLowerCase();
      if (!code) {
        return JSON.stringify({
          ok: false,
          level: 'error',
          lines: ['Cú pháp: toggle_giftcode <MÃ_CODE> <on|off>'],
        });
      }
      const nextActive = stateArg === 'on' || stateArg === 'true' || stateArg === '1';
      await updateDoc(doc(db, 'giftcodes', code), {
        isActive: nextActive,
        enabled: nextActive,
        status: nextActive ? 'active' : 'inactive',
        updatedAt: Date.now(),
      });
      return JSON.stringify({
        ok: true,
        level: 'success',
        lines: [`Đã chuyển trạng thái Giftcode "${code}" -> ${nextActive ? 'ĐANG MỞ' : 'TẠM KHÓA'}.`],
      });
    }

    if (cmd === 'push_test' || cmd === 'test_push' || cmd === 'push_notify') {
      const customBody =
        args.join(' ').trim() ||
        'Thông báo test realtime từ WindHub Admin Console — bấm để mở trang chủ.';
      const resRaw = await adminBroadcastWebPushJson(
        'WindHub • Thông báo thử nghiệm',
        customBody,
        '/',
      );
      const res = JSON.parse(resRaw);
      if (!res?.ok) {
        return JSON.stringify({
          ok: false,
          level: 'error',
          lines: [res?.error || 'Gửi thông báo test thất bại.'],
        });
      }
      return JSON.stringify({
        ok: true,
        level: 'success',
        lines: [
          `Đã gửi Web Push Test: "${customBody}"`,
          `Kết quả: ${res.sent}/${res.total} thiết bị nhận thành công (dọn ${res.removed || 0} hết hạn, lỗi ${res.failed || 0}).`,
        ],
      });
    }

    return JSON.stringify({
      ok: false,
      level: 'error',
      lines: [`Lệnh không tồn tại: "${cmd}". Gõ help hoặc dev_help() để xem danh sách lệnh.`],
    });
  } catch (err) {
    return JSON.stringify({
      ok: false,
      level: 'error',
      lines: [err?.message || 'Lỗi khi thực thi lệnh quản trị.'],
    });
  }
}

function base64UrlToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function getPushWorkerBaseUrl() {
  return (
    localStorage.getItem('windhub_locket_worker_url') || DEFAULT_LOCKET_STREAK_WORKER
  ).replace(/\/+$/, '');
}

export async function getWebPushStateJson() {
  const supported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;
  if (!supported) {
    return JSON.stringify({
      supported: false,
      permission: 'unsupported',
      subscribed: false,
      isStandalone: checkPwaStandalone(),
      endpoint: '',
    });
  }

  let subscribed = false;
  let endpoint = '';
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      subscribed = true;
      endpoint = sub.endpoint || '';
    }
  } catch {
    // Ignore SW inspection errors
  }

  return JSON.stringify({
    supported: true,
    permission: Notification.permission || 'default',
    subscribed,
    isStandalone: checkPwaStandalone(),
    endpoint,
  });
}

export async function subscribeWebPushJson() {
  try {
    if (
      typeof window === 'undefined' ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window) ||
      !('Notification' in window)
    ) {
      return JSON.stringify({
        ok: false,
        error: 'Trình duyệt này chưa hỗ trợ Web Push. Trên iPhone, hãy Thêm vào Màn hình chính (PWA) trước.',
      });
    }

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return JSON.stringify({
        ok: false,
        error: 'Bạn đã từ chối quyền Thông báo. Hãy bật lại trong Cài đặt trình duyệt.',
      });
    }

    const workerBase = getPushWorkerBaseUrl();
    const keyRes = await fetch(`${workerBase}/api/push/vapid-public-key`);
    const keyJson = await keyRes.json().catch(() => null);
    if (!keyRes.ok || !keyJson?.publicKey) {
      throw new Error(keyJson?.error || 'Không lấy được khóa VAPID từ máy chủ.');
    }

    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: base64UrlToUint8Array(keyJson.publicKey),
      });
    }

    const idToken = await getFirebaseIdToken().catch(() => '');
    const headers = { 'Content-Type': 'application/json' };
    if (idToken) headers.Authorization = `Bearer ${idToken}`;

    const saveRes = await fetch(`${workerBase}/api/push/subscribe`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ subscription: sub.toJSON() }),
    });
    const saveJson = await saveRes.json().catch(() => null);
    if (!saveRes.ok || !saveJson?.ok) {
      throw new Error(saveJson?.error || 'Không lưu được đăng ký thông báo.');
    }

    return JSON.stringify({
      ok: true,
      subscribed: true,
      endpoint: sub.endpoint || '',
    });
  } catch (err) {
    return JSON.stringify({
      ok: false,
      error: err?.message || 'Không thể bật thông báo cập nhật.',
    });
  }
}

export async function unsubscribeWebPushJson() {
  try {
    if (!('serviceWorker' in navigator)) {
      return JSON.stringify({ ok: true, subscribed: false });
    }
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe().catch(() => {});
      const workerBase = getPushWorkerBaseUrl();
      await fetch(`${workerBase}/api/push/unsubscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
    }
    return JSON.stringify({ ok: true, subscribed: false });
  } catch (err) {
    return JSON.stringify({
      ok: false,
      error: err?.message || 'Không thể tắt thông báo.',
    });
  }
}

export async function adminBroadcastWebPushJson(title, body, url) {
  try {
    ensureAdminSession();
    const idToken = await getFirebaseIdToken();
    if (!idToken) {
      throw new Error('Cần đăng nhập Admin để phát thông báo cập nhật.');
    }
    const workerBase = getPushWorkerBaseUrl();
    const res = await fetch(`${workerBase}/api/push/broadcast`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        title: String(title || '').trim(),
        body: String(body || '').trim(),
        url: String(url || '/').trim() || '/',
      }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || `Gửi thông báo thất bại (${res.status}).`);
    }
    return JSON.stringify(json);
  } catch (err) {
    return JSON.stringify({
      ok: false,
      error: err?.message || 'Lỗi khi phát thông báo cập nhật.',
    });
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
  prefetchIsolatedReactRoute,
  adminListUsersJson,
  adminExecuteCommandJson,
  getWebPushStateJson,
  subscribeWebPushJson,
  unsubscribeWebPushJson,
  adminBroadcastWebPushJson,
};
