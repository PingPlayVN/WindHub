// src/host/bridge.js
// Typed interoperability & isolation boundary between the Leptos 0.7 Rust/WASM Application Shell
// and browser SDKs (Firebase Auth, Appearance tokens, Canvas image sampling, and the lazy React Island
// hosting Protected Entertainment games + heavy document/WebRTC binary engines).

import { applyAppearance, useThemeStore } from '@/store/useThemeStore';
import { useAuthStore } from '@/store/useAuthStore';
import { isAdminEmail } from '@/services/auth';

const DEFAULT_LOCKET_STREAK_WORKER =
  import.meta.env.VITE_LOCKET_STREAK_WORKER_URL || 'https://locketwindhub-backend.onrender.com';
const DEFAULT_LOCKET_CELEB_WORKER =
  import.meta.env.VITE_LOCKET_CELEBRITY_WORKER_URL ||
  'https://locketwindhub-sendrequest-backend.onrender.com';
const DEFAULT_FACEBOOK_WORKER = import.meta.env.VITE_FACEBOOK_WORKER_URL || '';

const activeReactRoots = new Map();
let authInitialized = false;

function emitBridgeEvent(eventName, detail) {
  window.dispatchEvent(new CustomEvent(eventName, { detail }));
}

export function initWindHubHostBridge() {
  if (authInitialized) return;
  authInitialized = true;

  // Apply persisted appearance immediately
  const initialTheme = useThemeStore.getState();
  applyAppearance({
    theme: initialTheme.theme,
    liquidGlass: initialTheme.liquidGlass,
    motionLevel: initialTheme.motionLevel,
  });

  // Sync player wallet & Firebase Auth state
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

  // Warm WindTank offline PWA cache lazily without touching protected game code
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
      localStorage.getItem('windhub_locket_celeb_worker_url') || DEFAULT_LOCKET_CELEB_WORKER,
    facebookWorkerUrl: DEFAULT_FACEBOOK_WORKER,
    siteOrigin:
      window.location.origin.includes('localhost') || window.location.origin.includes('127.0.0.1')
        ? 'https://windhub.vercel.app'
        : window.location.origin,
  });
}

export function getAuthSnapshotJson() {
  const s = useAuthStore.getState();
  const u = s.user;
  return JSON.stringify({
    signedIn: Boolean(u),
    loading: Boolean(s.loading),
    uid: u?.uid || '',
    email: u?.email || '',
    displayName: u?.displayName || s.player?.displayName || '',
    photoUrl: u?.photoURL || s.player?.avatar || '',
    isAdmin: Boolean(s.isAdmin),
    walletBalance: Number(s.player?.balance || 0),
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
  if (themeMode && store.setThemeMode) {
    store.setThemeMode(themeMode);
  } else if (themeMode && store.setTheme) {
    store.setTheme(themeMode);
  }
  if (typeof liquidGlass === 'boolean' && store.setLiquidGlass) {
    store.setLiquidGlass(liquidGlass);
  }
  if (motionLevel && store.setMotionLevel) {
    store.setMotionLevel(motionLevel);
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
  await signInWithPopup(auth, provider);
  return getAuthSnapshotJson();
}

export async function signOutFirebase() {
  const [{ signOut }, { auth }] = await Promise.all([
    import('firebase/auth'),
    import('@/services/firebase'),
  ]);
  await signOut(auth);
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
  ctx.fillStyle = bgHex || '#111214';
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
        ctx.fillStyle = '#E8E8E5';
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
        React.createElement(Toaster, { position: 'bottom-right', richColors: true, theme }),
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
  mountIsolatedReactRoute,
  unmountIsolatedReactRoute,
};
