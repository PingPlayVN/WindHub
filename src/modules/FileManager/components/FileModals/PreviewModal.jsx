import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, Eye, Maximize2, Minimize2, X } from 'lucide-react';
import { DUR, EASE_OS_IN, EASE_OS_OUT, modalBackdropVariants } from '@/design-system/motion';
import { IconButton } from '@/components/os';
import PreviewContent from '../Preview/PreviewContent';

// Clears residual CSS transform after entrance so cross-origin <iframe> Fullscreen Top-Layer
// on Android Chrome & iOS Safari is never trapped inside a transformed containing block.
const previewDialogVariants = {
  hidden: { opacity: 0, scale: 0.97, y: 10 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: DUR.large, ease: EASE_OS_OUT },
    transitionEnd: { transform: 'none' },
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 8,
    transition: { duration: DUR.uiExit, ease: EASE_OS_IN },
  },
};

function checkMobileLandscapeViewport() {
  if (typeof window === 'undefined') return false;
  const w = window.visualViewport?.width || window.innerWidth;
  const h = window.visualViewport?.height || window.innerHeight;
  return w > h && h <= 540;
}

export default function PreviewModal({
  previewFile,
  setPreviewFile,
  viewerEngine,
  setViewerEngine,
}) {
  const stageSectionRef = useRef(null);
  const [cinemaFileId, setCinemaFileId] = useState(null);
  const [isMobileLandscape, setIsMobileLandscape] = useState(() => checkMobileLandscapeViewport());

  const isCinemaMode = Boolean(previewFile && cinemaFileId === previewFile.id);
  const isGDrivePreview = Boolean(
    previewFile?.url &&
      (previewFile.url.includes('drive.google.com') || previewFile.url.includes('docs.google.com')),
  );
  const isVideoPreview =
    previewFile?.type === 'video' || (isGDrivePreview && previewFile?.type !== 'image');
  const isImmersive = Boolean(isCinemaMode || (isVideoPreview && isMobileLandscape));

  const exitNativeFullscreenSafe = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    } catch {
      // Ignore if browser already exited fullscreen
    }
    try {
      screen.orientation?.unlock?.();
    } catch {
      // Orientation unlock unsupported on some browsers
    }
  }, []);

  const closeModal = useCallback(() => {
    setCinemaFileId(null);
    exitNativeFullscreenSafe();
    setPreviewFile(null);
  }, [exitNativeFullscreenSafe, setPreviewFile]);

  const toggleCinemaFullscreen = useCallback(async () => {
    if (isCinemaMode || document.fullscreenElement) {
      setCinemaFileId(null);
      await exitNativeFullscreenSafe();
      return;
    }

    if (previewFile?.id) {
      setCinemaFileId(previewFile.id);
    }
    const el = stageSectionRef.current;
    try {
      if (el?.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el?.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      }
    } catch {
      // iOS Safari falls back cleanly to 100dvw x 100dvh edge-to-edge Cinema Mode
    }
    if (isVideoPreview) {
      try {
        await screen.orientation?.lock?.('landscape');
      } catch {
        // Browsers without orientation lock allow manual phone rotation
      }
    }
  }, [exitNativeFullscreenSafe, isCinemaMode, isVideoPreview, previewFile]);

  useEffect(() => {
    if (!previewFile) return undefined;

    const syncViewportState = () => {
      setIsMobileLandscape(checkMobileLandscapeViewport());
    };
    const syncFullscreenState = () => {
      const hasFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      if (!hasFs && document.fullscreenEnabled && stageSectionRef.current) {
        setCinemaFileId(null);
      }
      syncViewportState();
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        if (isCinemaMode && !document.fullscreenElement) {
          setCinemaFileId(null);
        } else if (!document.fullscreenElement) {
          closeModal();
        }
      }
    };

    const rafId = requestAnimationFrame(syncViewportState);
    window.addEventListener('keydown', handleEscape);
    window.addEventListener('resize', syncViewportState);
    window.addEventListener('orientationchange', syncViewportState);
    window.visualViewport?.addEventListener('resize', syncViewportState);
    document.addEventListener('fullscreenchange', syncFullscreenState);
    document.addEventListener('webkitfullscreenchange', syncFullscreenState);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleEscape);
      window.removeEventListener('resize', syncViewportState);
      window.removeEventListener('orientationchange', syncViewportState);
      window.visualViewport?.removeEventListener('resize', syncViewportState);
      document.removeEventListener('fullscreenchange', syncFullscreenState);
      document.removeEventListener('webkitfullscreenchange', syncFullscreenState);
    };
  }, [closeModal, isCinemaMode, previewFile]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {previewFile && (
        <div
          className={`fixed inset-0 z-[var(--z-modal)] flex items-center justify-center ${
            isImmersive ? 'p-0' : 'p-2 sm:p-5'
          }`}
        >
          <motion.button
            type="button"
            aria-label="Đóng trình xem trước"
            variants={modalBackdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={closeModal}
            className="absolute inset-0 border-0 cursor-default bg-black/85"
          />

          <motion.section
            ref={stageSectionRef}
            key={previewFile.id}
            role="dialog"
            aria-modal="true"
            aria-label={previewFile.name}
            variants={previewDialogVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className={`wh-preview-dialog relative z-10 flex flex-col overflow-hidden bg-[#090a0e] text-[var(--os-text-primary)] ${
              isImmersive
                ? 'h-[100dvh] w-[100dvw] max-w-none rounded-none border-0'
                : 'h-[90dvh] sm:h-[86vh] w-full max-w-5xl rounded-[var(--radius-xl)] border border-[var(--os-border-default)] shadow-2xl'
            }`}
          >
            {isImmersive ? (
              <div
                style={{
                  left: 'max(0.65rem, env(safe-area-inset-left, 0px))',
                  top: 'max(0.65rem, env(safe-area-inset-top, 0px))',
                }}
                className="pointer-events-none absolute z-30 flex items-center gap-1.5"
              >
                <button
                  type="button"
                  onClick={closeModal}
                  title="Đóng trình xem trước"
                  aria-label="Đóng trình xem trước"
                  className="pointer-events-auto inline-flex size-9 items-center justify-center rounded-full border border-white/20 bg-black/65 text-white/90 backdrop-blur-md active:scale-95 cursor-pointer"
                >
                  <X size={17} />
                </button>
                {isCinemaMode && (
                  <button
                    type="button"
                    onClick={toggleCinemaFullscreen}
                    title="Thu nhỏ"
                    aria-label="Thu nhỏ"
                    className="pointer-events-auto inline-flex size-9 items-center justify-center rounded-full border border-white/20 bg-black/65 text-white/90 backdrop-blur-md active:scale-95 cursor-pointer"
                  >
                    <Minimize2 size={15} />
                  </button>
                )}
              </div>
            ) : (
              <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#0d0f14] px-4 sm:px-5 py-3 text-white">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--os-accent-soft)] text-[var(--os-accent)] border border-[var(--os-accent-border)]">
                    <Eye size={17} />
                  </span>
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.15em] text-zinc-400">
                      Quick Look
                    </p>
                    <h3 className="truncate text-sm sm:text-base font-bold text-white">
                      {previewFile.name}
                    </h3>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {(isVideoPreview || previewFile.type === 'document') && (
                    <button
                      type="button"
                      onClick={toggleCinemaFullscreen}
                      title="Toàn màn hình (tự xoay ngang cho video)"
                      aria-label="Toàn màn hình"
                      className="os-focus-ring inline-flex size-9 items-center justify-center rounded-[var(--radius-sm)] border border-white/15 bg-white/5 text-zinc-200 hover:text-[var(--os-accent)] hover:border-[var(--os-accent-border)] transition-colors cursor-pointer"
                    >
                      <Maximize2 size={15} />
                    </button>
                  )}
                  {!previewFile.isLocked && previewFile.url && (
                    <a
                      href={previewFile.url}
                      target="_blank"
                      rel="noreferrer"
                      title="Mở trong thẻ mới"
                      aria-label="Mở trong thẻ mới"
                      className="os-focus-ring inline-flex size-9 items-center justify-center rounded-[var(--radius-sm)] border border-white/15 bg-white/5 text-zinc-200 hover:text-[var(--os-accent)] hover:border-[var(--os-accent-border)] transition-colors"
                    >
                      <ExternalLink size={16} />
                    </a>
                  )}
                  <IconButton
                    label="Đóng (Esc)"
                    size="sm"
                    variant="subtle"
                    onClick={closeModal}
                  >
                    <X size={17} />
                  </IconButton>
                </div>
              </header>
            )}

            <div className="dark flex min-h-0 flex-1 flex-col overflow-hidden bg-black text-slate-100">
              <PreviewContent
                previewFile={previewFile}
                viewerEngine={viewerEngine}
                setViewerEngine={setViewerEngine}
                isImmersive={isImmersive}
                onToggleFullscreen={toggleCinemaFullscreen}
              />
            </div>
          </motion.section>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
