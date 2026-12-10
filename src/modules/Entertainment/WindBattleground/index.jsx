import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Crosshair, Maximize2, RefreshCw, WifiOff, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  WINDBATTLEGROUND_ENTRY_PATH,
  hasWindBattlegroundOfflineCache,
  subscribeWindBattlegroundSync,
  syncWindBattlegroundOfflineCache,
} from './windbattlegroundOfflineSync';

const BRIDGE_ID = 'windhub-exit-bridge';
const FS_BANNER_ID = 'windhub-fs-recommend-banner';
const BRIDGE_STYLE_ID = 'windhub-battleground-bridge-style';

/**
 * Bespoke Gun Mayhem Redux / Đấu Trường Khắc Nghiệt Tactical Industrial HUD Styling
 * Built from WindBattleground's own diagonal-striped dark slate (#242629 / #1D1F22),
 * obsidian bevels (#0C0D0F), blazing arena orange (#FF6600), and gold (#FFD13B).
 */
const BRIDGE_CSS = `
#${BRIDGE_ID} {
  position: absolute;
  top: max(7px, env(safe-area-inset-top, 0px));
  left: max(10px, env(safe-area-inset-left, 0px));
  z-index: 9999;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: 'GM_CenturyGothicBold', 'Century Gothic', 'Segoe UI', Arial, sans-serif;
  user-select: none;
  -webkit-user-select: none;
  touch-action: manipulation;
  transition: top 150ms ease, left 150ms ease, opacity 150ms ease;
}
#${BRIDGE_ID}[data-mobile-controls="true"] {
  left: calc(max(10px, env(safe-area-inset-left, 0px)) + 52px);
}
#${BRIDGE_ID}[data-combat="true"][data-confirm="false"] {
  opacity: 0.86;
}
#${BRIDGE_ID}[data-combat="true"][data-confirm="false"]:hover {
  opacity: 1;
}
#${BRIDGE_ID} .wh-gm-exit-btn {
  appearance: none;
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 31px;
  padding: 0 12px 0 13px;
  border-radius: 5px;
  border: 2px solid #0C0D0F;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.08) 0%, rgba(0, 0, 0, 0.14) 100%),
    repeating-linear-gradient(
      -58deg,
      #272A33 0px,
      #272A33 9px,
      #1E2028 9px,
      #1E2028 18px
    );
  color: #F4F6FA;
  box-shadow:
    inset 3.5px 0 0 #FF6600,
    inset 0 1px 0 rgba(255, 255, 255, 0.16),
    3px 3px 0 rgba(8, 9, 11, 0.86);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  text-shadow: 0 1.5px 0 #000000;
  line-height: 1;
  cursor: pointer;
  transition: transform 80ms ease, border-color 120ms ease, box-shadow 80ms ease, color 120ms ease;
}
#${BRIDGE_ID} .wh-gm-exit-btn .wh-gm-chevron {
  color: #FFD13B;
  font-size: 13px;
  line-height: 1;
  transition: transform 120ms ease;
}
#${BRIDGE_ID}[data-combat="true"][data-confirm="false"] .wh-gm-exit-btn {
  min-height: 28px;
  padding: 0 10px 0 11px;
  font-size: 10.5px;
}
#${BRIDGE_ID} .wh-gm-exit-btn:hover {
  border-color: #FFD13B;
  color: #FFD13B;
  box-shadow:
    inset 3.5px 0 0 #FFD13B,
    inset 0 1px 0 rgba(255, 209, 59, 0.28),
    3px 3px 0 rgba(8, 9, 11, 0.92),
    0 0 12px rgba(255, 102, 0, 0.32);
}
#${BRIDGE_ID} .wh-gm-exit-btn:hover .wh-gm-chevron {
  transform: translateX(-2px);
}
#${BRIDGE_ID} .wh-gm-exit-btn:active {
  transform: translate(2px, 2px);
  box-shadow:
    inset 3.5px 0 0 #FF6600,
    1px 1px 0 rgba(8, 9, 11, 0.95);
}
#${BRIDGE_ID} .wh-gm-exit-btn:focus-visible {
  outline: 2px solid #FFD13B;
  outline-offset: 2px;
}
#${BRIDGE_ID} .wh-gm-exit-confirm {
  background:
    repeating-linear-gradient(
      -58deg,
      #C93312 0px,
      #C93312 9px,
      #AD290C 9px,
      #AD290C 18px
    );
  color: #FFFFFF;
  box-shadow:
    inset 3.5px 0 0 #FFD13B,
    inset 0 1px 0 rgba(255, 255, 255, 0.24),
    3px 3px 0 rgba(8, 9, 11, 0.88);
}
#${BRIDGE_ID} .wh-gm-exit-confirm:hover {
  border-color: #FFD13B;
  color: #FFF8E1;
}
#${BRIDGE_ID} .wh-gm-exit-cancel {
  min-width: 31px;
  padding: 0 9px;
  background: #323642;
  color: #E2E6F0;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    3px 3px 0 rgba(8, 9, 11, 0.86);
}
#${BRIDGE_ID} .wh-gm-exit-cancel:hover {
  background: #424857;
  border-color: #FFD13B;
  color: #FFD13B;
}

/* Gun Mayhem Tactical Arena Fullscreen Command Bar */
@keyframes whGmBannerDrop {
  0% {
    opacity: 0;
    transform: translate3d(-50%, -20px, 0) scale(0.98);
  }
  100% {
    opacity: 1;
    transform: translate3d(-50%, 0, 0) scale(1);
  }
}
#${FS_BANNER_ID} {
  position: absolute;
  top: max(45px, calc(env(safe-area-inset-top, 0px) + 41px));
  left: 50%;
  transform: translate3d(-50%, 0, 0);
  z-index: 9998;
  width: min(868px, calc(100% - 24px));
  min-height: 48px;
  padding: 7px 9px 7px 14px;
  border-radius: 6px;
  border: 2px solid #0C0D0F;
  background:
    linear-gradient(90deg, rgba(255, 102, 0, 0.14) 0%, rgba(255, 102, 0, 0) 36%),
    repeating-linear-gradient(
      -58deg,
      rgba(36, 39, 47, 0.97) 0px,
      rgba(36, 39, 47, 0.97) 14px,
      rgba(28, 30, 37, 0.97) 14px,
      rgba(28, 30, 37, 0.97) 28px
    );
  box-shadow:
    inset 4px 0 0 #FF6600,
    inset 0 1px 0 rgba(255, 209, 59, 0.25),
    4px 4px 0 rgba(8, 9, 11, 0.86),
    0 14px 30px rgba(0, 0, 0, 0.62);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-family: 'GM_CenturyGothicBold', 'Century Gothic', 'Segoe UI', Arial, sans-serif;
  color: #F3F5F9;
  user-select: none;
  -webkit-user-select: none;
  touch-action: manipulation;
  animation: whGmBannerDrop 240ms cubic-bezier(0.22, 1, 0.36, 1) 150ms both;
  transition: opacity 160ms ease, transform 160ms ease;
}
#${FS_BANNER_ID}[data-closing="true"] {
  opacity: 0;
  transform: translate3d(-50%, -18px, 0);
  pointer-events: none;
}
#${FS_BANNER_ID} .wh-gm-fs-lead {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 0;
}
#${FS_BANNER_ID} .wh-gm-fs-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: 4px;
  border: 1.5px solid rgba(255, 209, 59, 0.48);
  background: rgba(14, 16, 20, 0.88);
  color: #FFD13B;
  font-size: 10.5px;
  font-weight: 900;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  white-space: nowrap;
  flex-shrink: 0;
}
#${FS_BANNER_ID} .wh-gm-fs-text {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  font-weight: 700;
  line-height: 1.32;
  color: #ECEFF6;
  text-shadow: 0 1.5px 0 #000000;
}
#${FS_BANNER_ID} .wh-gm-fs-text strong {
  color: #FFD13B;
  font-weight: 900;
}
#${FS_BANNER_ID} .wh-gm-fs-actions {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
}
#${FS_BANNER_ID} .wh-gm-fs-enable-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 32px;
  padding: 0 14px;
  border-radius: 4px;
  border: 2px solid #0C0D0F;
  background: linear-gradient(180deg, #FF7B1F 0%, #FF5E00 100%);
  color: #FFFFFF;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.34),
    3px 3px 0 #08090B;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 900;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  text-shadow: 0 1.5px 0 rgba(0, 0, 0, 0.88);
  white-space: nowrap;
  cursor: pointer;
  transition: transform 80ms ease, background 120ms ease, color 120ms ease, border-color 120ms ease, box-shadow 80ms ease;
}
#${FS_BANNER_ID} .wh-gm-fs-enable-btn:hover {
  background: #FFD13B;
  border-color: #0C0D0F;
  color: #141519;
  text-shadow: none;
}
#${FS_BANNER_ID} .wh-gm-fs-enable-btn:active {
  transform: translate(2px, 2px);
  box-shadow: 1px 1px 0 #08090B;
}
#${FS_BANNER_ID} .wh-gm-fs-close-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  min-height: 32px;
  border-radius: 4px;
  border: 2px solid #0C0D0F;
  background: #373B47;
  color: #E2E6F0;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    3px 3px 0 #08090B;
  font-family: inherit;
  font-size: 13px;
  font-weight: 900;
  cursor: pointer;
  transition: transform 80ms ease, background-color 120ms ease, color 120ms ease, border-color 120ms ease;
}
#${FS_BANNER_ID} .wh-gm-fs-close-btn:hover {
  background: #474D5D;
  border-color: #FFD13B;
  color: #FFD13B;
}
#${FS_BANNER_ID} .wh-gm-fs-close-btn:active {
  transform: translate(2px, 2px);
  box-shadow: 1px 1px 0 #08090B;
}
@media (max-width: 720px) {
  #${FS_BANNER_ID} {
    padding: 6px 8px 6px 11px;
    gap: 8px;
  }
  #${FS_BANNER_ID} .wh-gm-fs-tag {
    display: none;
  }
  #${FS_BANNER_ID} .wh-gm-fs-text {
    font-size: 11px;
  }
  #${FS_BANNER_ID} .wh-gm-fs-enable-btn {
    padding: 0 10px;
    font-size: 10.5px;
  }
  #${FS_BANNER_ID} .wh-gm-fs-close-btn {
    width: 30px;
  }
}
`;

function checkAnyFullscreen(iframeDoc) {
  const outerFs = Boolean(
    typeof document !== 'undefined' &&
      (document.fullscreenElement || document.webkitFullscreenElement),
  );
  const innerFs = Boolean(
    iframeDoc && (iframeDoc.fullscreenElement || iframeDoc.webkitFullscreenElement),
  );
  return outerFs || innerFs;
}

function tryLockMobileLandscape(iframeWin) {
  try {
    window.screen?.orientation?.lock?.('landscape')?.catch(() => {});
  } catch {
    // Ignore unsupported orientation lock
  }
  try {
    iframeWin?.screen?.orientation?.lock?.('landscape')?.catch(() => {});
  } catch {
    // Ignore unsupported orientation lock
  }
}

export default function WindBattlegroundGame() {
  const navigate = useNavigate();
  const location = useLocation();
  const stageRef = useRef(null);
  const iframeRef = useRef(null);
  const cleanupBridgeRef = useRef(null);
  const fsPromptDismissedRef = useRef(false);

  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [checkingCache, setCheckingCache] = useState(() => !navigator.onLine);
  const [hasOfflineCopy, setHasOfflineCopy] = useState(true);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [bridgeMounted, setBridgeMounted] = useState(false);
  const [fallbackBannerOpen, setFallbackBannerOpen] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [syncStatus, setSyncStatus] = useState({ syncing: false, done: 0, total: 0, justCompleted: false });

  const iframeSrc = useMemo(() => {
    const params = new URLSearchParams(location.search);
    if (reloadNonce > 0) params.set('_wh', String(reloadNonce));
    const qs = params.toString();
    return qs ? `${WINDBATTLEGROUND_ENTRY_PATH}?${qs}` : WINDBATTLEGROUND_ENTRY_PATH;
  }, [location.search, reloadNonce]);

  const requestGameFullscreen = useCallback(async () => {
    const iframeDoc = iframeRef.current?.contentDocument;
    const iframeWin = iframeRef.current?.contentWindow;

    if (checkAnyFullscreen(iframeDoc)) {
      fsPromptDismissedRef.current = true;
      setFallbackBannerOpen(false);
      return { ok: true, isFullscreen: true };
    }

    const candidates = [
      iframeDoc?.documentElement,
      stageRef.current,
      document.documentElement,
    ].filter(Boolean);

    let hasApi = false;
    for (const el of candidates) {
      const reqFn = el.requestFullscreen || el.webkitRequestFullscreen;
      if (typeof reqFn === 'function') {
        hasApi = true;
        try {
          await reqFn.call(el, { navigationUI: 'hide' });
          fsPromptDismissedRef.current = true;
          setFallbackBannerOpen(false);
          tryLockMobileLandscape(iframeWin);
          return { ok: true, isFullscreen: true };
        } catch {
          // Try next candidate container
        }
      }
    }

    fsPromptDismissedRef.current = true;
    setFallbackBannerOpen(false);
    const isIos = /iPad|iPhone|iPod/i.test(navigator.userAgent || '');
    const reason = !hasApi || isIos
      ? 'Trên iPhone Safari: bấm nút Chia Sẻ → "Thêm vào MH chính" để mở Toàn Màn Hình!'
      : 'Trình duyệt chặn tự động Toàn Màn Hình — hãy mở bằng Chrome hoặc Thêm vào Màn Hình Chính!';
    toast.info(reason);
    return { ok: false, isFullscreen: false, unsupportedReason: reason };
  }, []);

  const exitToWindHub = useCallback(async () => {
    try {
      const iframeDoc = iframeRef.current?.contentDocument;
      const iframeWin = iframeRef.current?.contentWindow;

      if (iframeDoc?.fullscreenElement && typeof iframeDoc.exitFullscreen === 'function') {
        await iframeDoc.exitFullscreen().catch(() => {});
      } else if (
        iframeDoc?.webkitFullscreenElement &&
        typeof iframeDoc.webkitExitFullscreen === 'function'
      ) {
        await iframeDoc.webkitExitFullscreen();
      } else if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        await document.exitFullscreen().catch(() => {});
      } else if (
        document.webkitFullscreenElement &&
        typeof document.webkitExitFullscreen === 'function'
      ) {
        await document.webkitExitFullscreen();
      }

      const gmGame = iframeWin?.__GM_GAME__;
      if (typeof gmGame?.destroy === 'function') {
        gmGame.destroy(true);
      }
    } catch {
      // Cross-origin or already torn down; proceed cleanly
    }

    navigate('/entertainment');
  }, [navigate]);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((reg) => reg?.update?.().catch(() => {}))
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    let hideTimer = null;
    let sawSyncing = false;
    const unsub = subscribeWindBattlegroundSync((st) => {
      if (st.syncing) {
        sawSyncing = true;
        if (hideTimer) window.clearTimeout(hideTimer);
        setSyncStatus({
          syncing: true,
          done: st.done,
          total: st.total,
          justCompleted: false,
        });
      } else if (sawSyncing && st.ready) {
        sawSyncing = false;
        setSyncStatus({
          syncing: false,
          done: st.total,
          total: st.total,
          justCompleted: true,
        });
        hideTimer = window.setTimeout(() => {
          setSyncStatus((prev) => ({ ...prev, justCompleted: false }));
        }, 2600);
      } else {
        setSyncStatus((prev) => (prev.syncing ? { ...prev, syncing: false } : prev));
      }
    });
    return () => {
      unsub();
      if (hideTimer) window.clearTimeout(hideTimer);
    };
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncWindBattlegroundOfflineCache().then((res) => {
        if (res.cached) setHasOfflineCopy(true);
      });
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (navigator.onLine) {
        const res = await syncWindBattlegroundOfflineCache();
        if (cancelled) return;
        setHasOfflineCopy(Boolean(res.cached || navigator.onLine));
        setCheckingCache(false);
      } else {
        const cached = await hasWindBattlegroundOfflineCache();
        if (cancelled) return;
        setHasOfflineCopy(cached);
        setCheckingCache(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadNonce]);

  useEffect(() => {
    return () => {
      cleanupBridgeRef.current?.();
      cleanupBridgeRef.current = null;
    };
  }, []);

  const mountWindHubBattlegroundBridge = useCallback(() => {
    cleanupBridgeRef.current?.();
    cleanupBridgeRef.current = null;

    const iframe = iframeRef.current;
    if (!iframe) return;

    try {
      const iframeDoc = iframe.contentDocument;
      const iframeWin = iframe.contentWindow;
      if (!iframeDoc || !iframeWin || !iframeDoc.body) return;

      const gameWrapper = iframeDoc.getElementById('game-wrapper');
      if (!gameWrapper) {
        if (!navigator.onLine) setHasOfflineCopy(false);
        return;
      }

      if (!iframeDoc.getElementById(BRIDGE_STYLE_ID)) {
        const styleEl = iframeDoc.createElement('style');
        styleEl.id = BRIDGE_STYLE_ID;
        styleEl.textContent = BRIDGE_CSS;
        (iframeDoc.head || iframeDoc.documentElement).appendChild(styleEl);
      }

      iframeDoc.getElementById(BRIDGE_ID)?.remove();
      iframeDoc.getElementById(FS_BANNER_ID)?.remove();

      const stopCanvasLeak = (e) => {
        e.stopPropagation();
      };

      // 1. Mount Tactical Gunmetal Exit Bridge (`◄ WINDHUB` / `◄ HUB`) inside `#game-wrapper`
      const host = iframeDoc.createElement('div');
      host.id = BRIDGE_ID;
      host.dataset.combat = 'false';
      host.dataset.confirm = 'false';
      host.dataset.mobileControls = 'false';
      host.setAttribute('role', 'region');
      host.setAttribute('aria-label', 'Điều hướng WindHub');

      let confirmOpen = false;
      let confirmTimer = null;

      const clearConfirmTimer = () => {
        if (confirmTimer) {
          iframeWin.clearTimeout(confirmTimer);
          confirmTimer = null;
        }
      };

      const isCombatUnpaused = () => {
        const game = iframeWin.__GM_GAME__;
        if (!game?.scene?.isActive?.('ArenaScene')) return false;
        const arena = game.scene.getScene?.('ArenaScene');
        if (arena?.manualPause) return false;
        return true;
      };

      const isMobileControlsVisible = () => {
        const mc = iframeDoc.getElementById('mobile-controls');
        return Boolean(mc?.classList?.contains('visible'));
      };

      for (const evtName of [
        'pointerdown',
        'pointerup',
        'mousedown',
        'mouseup',
        'touchstart',
        'touchend',
        'click',
      ]) {
        host.addEventListener(evtName, stopCanvasLeak);
      }

      const renderExitButtons = () => {
        const inCombat = isCombatUnpaused();
        const mcVisible = isMobileControlsVisible();
        if (!inCombat && confirmOpen) {
          confirmOpen = false;
          clearConfirmTimer();
        }
        host.dataset.combat = inCombat ? 'true' : 'false';
        host.dataset.confirm = confirmOpen ? 'true' : 'false';
        host.dataset.mobileControls = mcVisible ? 'true' : 'false';
        host.replaceChildren();

        if (!confirmOpen) {
          const triggerBtn = iframeDoc.createElement('button');
          triggerBtn.type = 'button';
          triggerBtn.className = 'wh-gm-exit-btn';
          triggerBtn.setAttribute('aria-label', 'Thoát trò chơi về lại WindHub');
          triggerBtn.title = inCombat
            ? 'Nhấn để mở xác nhận rời trận đấu về WindHub'
            : 'Rời Đấu Trường về lại WindHub';

          const chev = iframeDoc.createElement('span');
          chev.className = 'wh-gm-chevron';
          chev.textContent = '◄';

          const txt = iframeDoc.createElement('span');
          txt.textContent = inCombat ? 'HUB' : 'WINDHUB';

          triggerBtn.appendChild(chev);
          triggerBtn.appendChild(txt);
          triggerBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (isCombatUnpaused()) {
              confirmOpen = true;
              renderExitButtons();
              clearConfirmTimer();
              confirmTimer = iframeWin.setTimeout(() => {
                confirmOpen = false;
                renderExitButtons();
              }, 3500);
            } else {
              void exitToWindHub();
            }
          });
          host.appendChild(triggerBtn);
          return;
        }

        const confirmBtn = iframeDoc.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = 'wh-gm-exit-btn wh-gm-exit-confirm';
        confirmBtn.setAttribute('aria-label', 'Xác nhận rời trận về lại WindHub');
        confirmBtn.textContent = '◄ RỜI TRẬN VỀ HUB';
        confirmBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          clearConfirmTimer();
          void exitToWindHub();
        });

        const cancelBtn = iframeDoc.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'wh-gm-exit-btn wh-gm-exit-cancel';
        cancelBtn.setAttribute('aria-label', 'Hủy thoát và chiến đấu tiếp');
        cancelBtn.title = 'Chiến đấu tiếp';
        cancelBtn.textContent = '✕';
        cancelBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          clearConfirmTimer();
          confirmOpen = false;
          renderExitButtons();
        });

        host.appendChild(confirmBtn);
        host.appendChild(cancelBtn);
      };

      renderExitButtons();
      gameWrapper.appendChild(host);

      // 2. Mount Bespoke Gun Mayhem Tactical Fullscreen Command Bar inside `#game-wrapper`
      let fsBannerEl = null;
      let fsCloseTimer = null;

      const closeFsBanner = (markDismissed = true) => {
        if (markDismissed) {
          fsPromptDismissedRef.current = true;
        }
        if (!fsBannerEl) return;
        const target = fsBannerEl;
        fsBannerEl = null;
        target.dataset.closing = 'true';
        fsCloseTimer = iframeWin.setTimeout(() => {
          target.remove();
        }, 175);
      };

      if (!fsPromptDismissedRef.current && !checkAnyFullscreen(iframeDoc)) {
        fsBannerEl = iframeDoc.createElement('div');
        fsBannerEl.id = FS_BANNER_ID;
        fsBannerEl.setAttribute('role', 'region');
        fsBannerEl.setAttribute('aria-label', 'Gợi ý chế độ toàn màn hình Đấu Trường Khắc Nghiệt');

        for (const evtName of [
          'pointerdown',
          'pointerup',
          'mousedown',
          'mouseup',
          'touchstart',
          'touchend',
          'click',
        ]) {
          fsBannerEl.addEventListener(evtName, stopCanvasLeak);
        }

        const leadWrap = iframeDoc.createElement('div');
        leadWrap.className = 'wh-gm-fs-lead';

        const tagPill = iframeDoc.createElement('span');
        tagPill.className = 'wh-gm-fs-tag';
        tagPill.textContent = '⌖ ARENA HUD';

        const msgSpan = iframeDoc.createElement('span');
        msgSpan.className = 'wh-gm-fs-text';
        const msgPrefix = iframeDoc.createTextNode('Bật chế độ ');
        const msgStrong = iframeDoc.createElement('strong');
        msgStrong.textContent = 'TOÀN MÀN HÌNH';
        const msgSuffix = iframeDoc.createTextNode(
          ' để mở rộng tầm nhìn đảo bay, ẩn thanh trình duyệt & khóa xoay ngang chuẩn nhất!',
        );
        msgSpan.appendChild(msgPrefix);
        msgSpan.appendChild(msgStrong);
        msgSpan.appendChild(msgSuffix);

        leadWrap.appendChild(tagPill);
        leadWrap.appendChild(msgSpan);

        const actionsWrap = iframeDoc.createElement('div');
        actionsWrap.className = 'wh-gm-fs-actions';

        const enableBtn = iframeDoc.createElement('button');
        enableBtn.type = 'button';
        enableBtn.className = 'wh-gm-fs-enable-btn';
        enableBtn.textContent = '⛶ TOÀN MÀN HÌNH';
        enableBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          void requestGameFullscreen().then(() => {
            closeFsBanner(true);
          });
        });

        const dismissBtn = iframeDoc.createElement('button');
        dismissBtn.type = 'button';
        dismissBtn.className = 'wh-gm-fs-close-btn';
        dismissBtn.setAttribute('aria-label', 'Đóng thanh gợi ý toàn màn hình');
        dismissBtn.title = 'Đóng gợi ý';
        dismissBtn.textContent = '✕';
        dismissBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          closeFsBanner(true);
        });

        actionsWrap.appendChild(enableBtn);
        actionsWrap.appendChild(dismissBtn);
        fsBannerEl.appendChild(leadWrap);
        fsBannerEl.appendChild(actionsWrap);
        gameWrapper.appendChild(fsBannerEl);
      }

      const onFullscreenSync = () => {
        if (checkAnyFullscreen(iframeDoc)) {
          tryLockMobileLandscape(iframeWin);
          closeFsBanner(true);
        }
      };

      iframeDoc.addEventListener('fullscreenchange', onFullscreenSync);
      iframeDoc.addEventListener('webkitfullscreenchange', onFullscreenSync);
      document.addEventListener('fullscreenchange', onFullscreenSync);
      document.addEventListener('webkitfullscreenchange', onFullscreenSync);

      setBridgeMounted(true);
      setFallbackBannerOpen(false);

      let lastCombatState = isCombatUnpaused();
      let lastMcVisible = isMobileControlsVisible();
      const statePoll = iframeWin.setInterval(() => {
        if (!host.isConnected) {
          const nextRoot = iframeDoc.getElementById('game-wrapper');
          if (nextRoot) nextRoot.appendChild(host);
        }
        const nowCombat = isCombatUnpaused();
        const nowMc = isMobileControlsVisible();
        if (nowCombat && fsBannerEl) {
          closeFsBanner(true);
        }
        if (nowCombat !== lastCombatState || nowMc !== lastMcVisible) {
          lastCombatState = nowCombat;
          lastMcVisible = nowMc;
          renderExitButtons();
        }
      }, 240);

      cleanupBridgeRef.current = () => {
        clearConfirmTimer();
        if (fsCloseTimer) iframeWin.clearTimeout(fsCloseTimer);
        iframeWin.clearInterval(statePoll);
        iframeDoc.removeEventListener('fullscreenchange', onFullscreenSync);
        iframeDoc.removeEventListener('webkitfullscreenchange', onFullscreenSync);
        document.removeEventListener('fullscreenchange', onFullscreenSync);
        document.removeEventListener('webkitfullscreenchange', onFullscreenSync);
        host.remove();
        fsBannerEl?.remove();
      };
    } catch {
      setBridgeMounted(false);
      if (!fsPromptDismissedRef.current && !checkAnyFullscreen(null)) {
        setFallbackBannerOpen(true);
      }
    }
  }, [exitToWindHub, requestGameFullscreen]);

  const showOfflineFirstTimeNotice = !isOnline && !checkingCache && !hasOfflineCopy;

  return (
    <div
      ref={stageRef}
      className="fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#0e1014] select-none overscroll-none"
    >
      {/* Fallback Gun Mayhem Tactical WindHub Exit Button before iframe mounts */}
      {(!bridgeMounted || showOfflineFirstTimeNotice) && (
        <div
          style={{
            top: 'max(7px, env(safe-area-inset-top, 0px))',
            left: 'max(10px, env(safe-area-inset-left, 0px))',
          }}
          className="fixed z-[60]"
        >
          <button
            type="button"
            onClick={exitToWindHub}
            aria-label="Rời Đấu Trường về lại WindHub"
            style={{
              background:
                'repeating-linear-gradient(-58deg, #272A33 0px, #272A33 9px, #1E2028 9px, #1E2028 18px)',
              boxShadow:
                'inset 3.5px 0 0 #FF6600, inset 0 1px 0 rgba(255,255,255,0.16), 3px 3px 0 rgba(8,9,11,0.86)',
            }}
            className="os-focus-ring inline-flex min-h-[31px] items-center gap-1.5 rounded-[5px] border-2 border-[#0C0D0F] px-3 text-[11.5px] font-extrabold uppercase tracking-wider text-[#F4F6FA] hover:border-[#FFD13B] hover:text-[#FFD13B] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer transition-all"
          >
            <ArrowLeft size={13} strokeWidth={2.8} className="text-[#FFD13B]" />
            <span>WINDHUB</span>
          </button>
        </div>
      )}

      {/* Fallback Gun Mayhem Tactical Fullscreen Bar if cross-origin */}
      {!showOfflineFirstTimeNotice && !bridgeMounted && fallbackBannerOpen && (
        <div
          role="region"
          aria-label="Gợi ý chế độ toàn màn hình Đấu Trường Khắc Nghiệt"
          style={{
            top: 'max(45px, calc(env(safe-area-inset-top, 0px) + 41px))',
            background:
              'linear-gradient(90deg, rgba(255,102,0,0.14) 0%, rgba(255,102,0,0) 36%), repeating-linear-gradient(-58deg, rgba(36,39,47,0.97) 0px, rgba(36,39,47,0.97) 14px, rgba(28,30,37,0.97) 14px, rgba(28,30,37,0.97) 28px)',
            boxShadow:
              'inset 4px 0 0 #FF6600, inset 0 1px 0 rgba(255,209,59,0.25), 4px 4px 0 rgba(8,9,11,0.86), 0 14px 30px rgba(0,0,0,0.62)',
          }}
          className="fixed left-1/2 z-[60] flex w-[min(868px,calc(100%-24px))] min-h-12 -translate-x-1/2 items-center justify-between gap-3 rounded-[6px] border-2 border-[#0C0D0F] px-3.5 py-2 text-[#F3F5F9]"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="hidden sm:inline-flex shrink-0 items-center gap-1 rounded-[4px] border border-[#FFD13B]/50 bg-[#0E1014]/90 px-2 py-0.5 text-[10.5px] font-black uppercase tracking-wider text-[#FFD13B]">
              <Crosshair size={11} strokeWidth={2.6} />
              <span>ARENA HUD</span>
            </span>
            <span className="text-xs sm:text-[12.5px] font-bold leading-snug text-[#ECEFF6]">
              Bật chế độ <strong className="font-black text-[#FFD13B]">TOÀN MÀN HÌNH</strong> để mở rộng tầm nhìn đảo bay, ẩn thanh trình duyệt &amp; khóa xoay ngang chuẩn nhất!
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void requestGameFullscreen()}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-[4px] border-2 border-[#0C0D0F] bg-gradient-to-b from-[#FF7B1F] to-[#FF5E00] px-3 text-[11.5px] font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#08090B] hover:bg-[#FFD13B] hover:from-[#FFD13B] hover:to-[#FFD13B] hover:text-[#141519] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer transition-all"
            >
              <Maximize2 size={12} strokeWidth={2.8} />
              <span>TOÀN MÀN HÌNH</span>
            </button>
            <button
              type="button"
              onClick={() => {
                fsPromptDismissedRef.current = true;
                setFallbackBannerOpen(false);
              }}
              aria-label="Đóng thanh gợi ý toàn màn hình"
              className="inline-flex min-h-8 w-8 items-center justify-center rounded-[4px] border-2 border-[#0C0D0F] bg-[#373B47] text-xs font-black text-[#E2E6F0] shadow-[3px_3px_0_#08090B] hover:border-[#FFD13B] hover:bg-[#474D5D] hover:text-[#FFD13B] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer transition-all"
            >
              <X size={14} strokeWidth={2.8} />
            </button>
          </div>
        </div>
      )}

      {showOfflineFirstTimeNotice ? (
        <div className="flex flex-1 items-center justify-center bg-[var(--os-bg)] p-4 text-[var(--os-text-primary)]">
          <section
            role="status"
            aria-live="polite"
            className="os-floating-surface w-full max-w-md rounded-[var(--radius-xl)] p-6 text-center"
          >
            <span className="mx-auto grid size-12 place-items-center rounded-2xl border border-[var(--os-warning-border)] bg-[var(--os-warning-soft)] text-[var(--os-warning)]">
              <WifiOff size={22} />
            </span>
            <h1 className="mt-4 text-lg font-extrabold text-[var(--os-text-primary)]">
              Chưa có bản lưu đệm Đấu Trường Khắc Nghiệt trên thiết bị này
            </h1>
            <p className="mt-2 text-sm leading-6 text-[var(--os-text-secondary)]">
              Hãy kết nối mạng và mở <strong>Đấu Trường Khắc Nghiệt</strong> một lần đầu tiên để WindHub tự động lưu bộ đệm trò chơi. Từ những lần sau, bạn có thể vào chơi hoàn toàn Offline.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCheckingCache(true);
                  setReloadNonce((n) => n + 1);
                }}
                className="os-focus-ring inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--os-border-default)] bg-[var(--os-surface-2)] px-4 text-xs font-bold text-[var(--os-text-primary)] hover:bg-[var(--os-surface-1)] cursor-pointer transition-colors"
              >
                <RefreshCw size={14} />
                <span>Thử kiểm tra lại</span>
              </button>
              <button
                type="button"
                onClick={exitToWindHub}
                className="os-focus-ring inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-md)] bg-[var(--os-accent)] px-4 text-xs font-bold text-[var(--os-accent-fg)] hover:bg-[var(--os-accent-hover)] cursor-pointer transition-colors"
              >
                <ArrowLeft size={14} />
                <span>Quay về WindHub</span>
              </button>
            </div>
          </section>
        </div>
      ) : (
        <div className="relative flex-1 w-full h-full">
          {!iframeLoaded && (
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#0e1014] text-[#f0f0f0]"
            >
              <div className="size-9 animate-spin rounded-full border-3 border-white/20 border-t-[#ffd13b]" />
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#d0d5e0]">
                Đang nạp Đấu Trường Khắc Nghiệt...
              </p>
            </div>
          )}

          <iframe
            ref={iframeRef}
            key={reloadNonce}
            src={iframeSrc}
            title="Đấu Trường Khắc Nghiệt — Gun Mayhem Redux"
            allow="fullscreen; autoplay; gamepad; clipboard-read; clipboard-write"
            onLoad={() => {
              setIframeLoaded(true);
              mountWindHubBattlegroundBridge();
            }}
            className="block h-full w-full border-0 bg-[#0e1014]"
          />

          {(syncStatus.syncing || syncStatus.justCompleted) && (
            <div
              role="status"
              aria-live="polite"
              style={{
                bottom: 'max(10px, env(safe-area-inset-bottom, 0px))',
                left: 'max(12px, env(safe-area-inset-left, 0px))',
              }}
              className="pointer-events-none fixed z-[65] inline-flex items-center gap-2 rounded-[5px] border-2 border-[#0C0D0F] bg-[#1D2028]/95 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#F3F5F9] shadow-[3px_3px_0_rgba(8,9,11,0.85)]"
            >
              {syncStatus.syncing ? (
                <>
                  <span className="size-2.5 animate-pulse rounded-full bg-[#FF6600]" />
                  <span>
                    Lưu gói Offline:{' '}
                    <strong className="text-[#FFD13B]">
                      {syncStatus.total > 0
                        ? `${Math.round((syncStatus.done / syncStatus.total) * 100)}%`
                        : '0%'}
                    </strong>{' '}
                    ({syncStatus.done}/{syncStatus.total})
                  </span>
                </>
              ) : (
                <>
                  <span className="size-2.5 rounded-full bg-[#4ADE80]" />
                  <span className="text-[#86EFAC]">✓ Đã lưu đủ 100% tài nguyên Offline</span>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
