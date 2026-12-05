import { Suspense, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Maximize2, Minimize2, Share2, ShieldCheck, Sparkles, X } from 'lucide-react';
import { SPRING_OS_SNAPPY, modalBackdropVariants } from '@/design-system/motion';
import { useGlobalAnimatedElements } from '@/components/ui/AnimatedContent/useGlobalAnimatedElements';
import LoadingState from '@/components/os/LoadingState';
import { ToolEmblem } from '@/components/studio/StudioPrimitives';

const studioWindowVariants = {
  hidden: {
    opacity: 0,
    scale: 0.965,
    y: 18,
  },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      duration: 0.28,
      ease: [0.22, 1, 0.36, 1],
    },
  },
  exit: {
    opacity: 0,
    scale: 0.98,
    y: 10,
    transition: {
      duration: 0.18,
      ease: [0.55, 0, 1, 0.45],
    },
  },
};

/**
 * Spatial WindOS Studio Floating Window dùng chung cho cả Kho Công cụ (`ToolDialog`)
 * và Tiện ích mở rộng (`ExtensionDialog`).
 */
export default function StudioFloatingWindow({
  open = true,
  itemId = '',
  title = '',
  categoryLabel = 'WINDOS STUDIO',
  statusBadge = '',
  protocolNote = '',
  tags = [],
  emblem = 'casio',
  accent = 'orange',
  defaultExpanded = false,
  maxWidthClass = 'max-w-6xl',
  siblings = [],
  onSelectSibling,
  onShare,
  onClose,
  loadingLabel = 'Đang khởi tạo không gian làm việc...',
  children,
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [scrollProgress, setScrollProgress] = useState(0);
  const titleId = useId();
  const panelRef = useRef(null);
  const viewportRef = useRef(null);
  const switchPillGroupId = useId();

  useGlobalAnimatedElements(viewportRef, itemId);

  // Lock background scroll & restore focus to trigger element when closed
  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const previouslyFocused = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const rafId = window.requestAnimationFrame(() => {
      panelRef.current?.focus({ preventScroll: true });
    });

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [open, onClose]);

  // Reset scroll position when switching between sibling tools/extensions inside the window
  useEffect(() => {
    if (viewportRef.current) {
      viewportRef.current.scrollTop = 0;
    }
  }, [itemId]);

  const handleViewportScroll = (e) => {
    const el = e.currentTarget;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 4) {
      if (scrollProgress !== 0) setScrollProgress(0);
      return;
    }
    const ratio = Math.min(1, Math.max(0, el.scrollTop / maxScroll));
    setScrollProgress(ratio);
  };

  if (!open || typeof document === 'undefined') return null;

  const hasSiblings = Array.isArray(siblings) && siblings.length > 1 && Boolean(onSelectSibling);

  return createPortal(
    <AnimatePresence>
      <div className="fixed inset-0 z-[var(--z-modal)] flex items-end justify-center p-0 sm:items-center sm:p-3.5 md:p-5">
        {/* Frosted Ambient Backdrop */}
        <motion.button
          type="button"
          tabIndex={-1}
          aria-label={`Đóng ${title}`}
          variants={modalBackdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={onClose}
          className="fixed inset-0 border-0 cursor-default bg-[var(--os-backdrop)] backdrop-blur-md"
        />

        {/* Spatial Two-Layer Bezel Window */}
        <motion.section
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          data-window-accent={accent}
          variants={studioWindowVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className={`os-studio-window relative z-10 flex w-full flex-col overflow-hidden text-[var(--os-text-primary)] outline-none sm:p-1.5 transition-[max-width,height] duration-200 ${
            expanded
              ? 'h-[97dvh] max-w-[98.5vw] rounded-t-[var(--radius-2xl)] sm:h-[96dvh] sm:rounded-[var(--radius-2xl)]'
              : `max-h-[94dvh] sm:h-[89vh] sm:max-h-[890px] ${maxWidthClass} rounded-t-[var(--radius-2xl)] sm:rounded-[var(--radius-2xl)]`
          }`}
        >
          {/* Specular Top Accent Beam */}
          <div className="os-studio-top-beam" aria-hidden="true" />

          {/* Mobile Drag Handle Indicator */}
          <div className="flex justify-center pt-2 pb-0.5 sm:hidden" aria-hidden="true">
            <span className="h-1 w-10 rounded-full bg-[var(--os-border-strong)]" />
          </div>

          {/* 1. SPATIAL STUDIO COMMAND TITLEBAR */}
          <header
            onDoubleClick={(e) => {
              if (e.target === e.currentTarget || !e.target.closest('button, a, input')) {
                setExpanded((v) => !v);
              }
            }}
            className="flex shrink-0 items-center justify-between gap-2.5 px-3.5 py-2.5 sm:px-3.5 sm:py-2 select-none"
          >
            {/* Left: Glowing Squircle Emblem + Title + Live Badge */}
            <div className="flex min-w-0 items-center gap-3">
              <span className="os-studio-emblem size-9.5 sm:size-10 shrink-0">
                <ToolEmblem variant={emblem} size={19} />
              </span>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.13em] text-[var(--win-accent)]">
                    <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                    <span>{categoryLabel}</span>
                  </span>

                  {statusBadge ? (
                    <span className="rounded-full border border-[var(--win-accent-border)] bg-[var(--win-accent-soft)] px-2 py-0.2 font-mono text-[10px] font-bold text-[var(--win-accent)]">
                      {statusBadge}
                    </span>
                  ) : null}
                </div>

                <h2
                  id={titleId}
                  className="truncate font-display text-sm sm:text-[16px] font-extrabold leading-tight tracking-tight text-[var(--os-text-primary)]"
                >
                  {title}
                </h2>
              </div>
            </div>

            {/* Center: Desktop Quick-Switcher Dock between Sibling Tools/Extensions */}
            {hasSiblings && (
              <nav
                aria-label="Chuyển nhanh không gian làm việc"
                className="hidden xl:flex max-w-md items-center gap-0.5 overflow-x-auto no-scrollbar rounded-full border border-[var(--os-border-default)] bg-[var(--os-surface-1)]/80 p-1 shadow-2xs"
              >
                {siblings.map((sib) => {
                  const isCurrent = sib.id === itemId;
                  return (
                    <button
                      key={sib.id}
                      type="button"
                      onClick={() => {
                        if (!isCurrent) onSelectSibling(sib);
                      }}
                      className={`os-focus-ring relative inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                        isCurrent
                          ? 'text-[var(--os-text-primary)]'
                          : 'text-[var(--os-text-muted)] hover:text-[var(--os-text-primary)]'
                      }`}
                    >
                      {isCurrent && (
                        <motion.span
                          layoutId={`studio-win-dock-${switchPillGroupId}`}
                          transition={SPRING_OS_SNAPPY}
                          className="pointer-events-none absolute inset-0 rounded-full border border-[var(--win-accent-border)] bg-[var(--win-accent-soft)]"
                        />
                      )}
                      <ToolEmblem
                        variant={sib.emblem || emblem}
                        size={12}
                        className={`relative z-10 ${isCurrent ? 'text-[var(--win-accent)]' : 'opacity-70'}`}
                      />
                      <span className="relative z-10 max-w-[118px] truncate">{sib.title}</span>
                    </button>
                  );
                })}
              </nav>
            )}

            {/* Right: Unified Tactile Window Control Capsule */}
            <div className="flex shrink-0 items-center gap-1.5">
              <div className="flex items-center gap-0.5 rounded-full border border-[var(--os-border-default)] bg-[var(--os-surface-1)]/85 p-1 shadow-2xs">
                {onShare && (
                  <button
                    type="button"
                    onClick={onShare}
                    title="Chia sẻ liên kết trực tiếp"
                    aria-label={`Chia sẻ ${title}`}
                    className="os-focus-ring inline-flex h-7.5 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-bold text-[var(--os-text-secondary)] hover:bg-[var(--os-surface-hover)] hover:text-[var(--os-text-primary)] transition-colors cursor-pointer"
                  >
                    <Share2 size={13.5} />
                    <span className="hidden md:inline">Chia sẻ</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  title={expanded ? 'Thu về khung tiêu chuẩn' : 'Mở rộng toàn không gian'}
                  aria-label={expanded ? 'Thu nhỏ cửa sổ' : 'Phóng to cửa sổ'}
                  aria-pressed={expanded}
                  className="os-focus-ring hidden sm:inline-flex size-7.5 items-center justify-center rounded-full text-[var(--os-text-secondary)] hover:bg-[var(--os-surface-hover)] hover:text-[var(--os-text-primary)] transition-colors cursor-pointer"
                >
                  {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                </button>

                <span
                  className="hidden sm:block mx-0.5 h-4 w-px bg-[var(--os-border-default)]"
                  aria-hidden="true"
                />

                <button
                  type="button"
                  onClick={onClose}
                  title="Đóng cửa sổ (Esc)"
                  aria-label="Đóng cửa sổ (Esc)"
                  className="os-focus-ring inline-flex size-7.5 items-center justify-center rounded-full text-[var(--os-text-secondary)] hover:bg-[var(--os-danger-soft)] hover:text-[var(--os-danger)] transition-colors cursor-pointer"
                >
                  <X size={15} strokeWidth={2.4} />
                </button>
              </div>
            </div>
          </header>

          {/* Compact Sibling Strip for Mobile / Tablet (< xl) */}
          {hasSiblings && (
            <div className="flex xl:hidden items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-[var(--os-border-subtle)] px-3.5 py-1.5 sm:border-t-0 sm:pt-0 sm:pb-1.5">
              {siblings.map((sib) => {
                const isCurrent = sib.id === itemId;
                return (
                  <button
                    key={sib.id}
                    type="button"
                    onClick={() => {
                      if (!isCurrent) onSelectSibling(sib);
                    }}
                    className={`os-focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                      isCurrent
                        ? 'border border-[var(--win-accent-border)] bg-[var(--win-accent-soft)] text-[var(--win-accent)]'
                        : 'border border-[var(--os-border-subtle)] bg-[var(--os-surface-1)]/70 text-[var(--os-text-muted)] hover:text-[var(--os-text-primary)]'
                    }`}
                  >
                    <ToolEmblem variant={sib.emblem || emblem} size={11} />
                    <span className="max-w-[130px] truncate">{sib.title}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 2. RECESSED INNER STUDIO CANVAS VIEWPORT */}
          <div className="os-studio-viewport relative min-h-0 flex-1 flex flex-col overflow-hidden sm:rounded-[calc(var(--radius-2xl)-7px)]">
            {/* Live Top Scroll Progress Hairline */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px] origin-left bg-[var(--win-accent)] transition-transform duration-150"
              style={{
                transform: `scaleX(${scrollProgress})`,
                opacity: scrollProgress > 0.01 ? 0.85 : 0,
              }}
            />

            <div
              ref={viewportRef}
              onScroll={handleViewportScroll}
              data-animated-scroller="true"
              className="min-h-0 flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 pb-[max(1rem,var(--safe-bottom))] text-[var(--os-text-primary)]"
            >
              <Suspense fallback={<LoadingState label={loadingLabel} />}>{children}</Suspense>
            </div>
          </div>

          {/* 3. SUBTLE ARCHITECTURAL TELEMETRY FOOTER (Desktop) */}
          <footer className="hidden sm:flex shrink-0 items-center justify-between gap-3 px-3.5 pt-1.5 pb-0.5 text-[11px] text-[var(--os-text-muted)] select-none">
            <div className="flex min-w-0 items-center gap-2 truncate">
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--os-text-secondary)]">
                <ShieldCheck size={12} className="text-[var(--win-accent)]" />
                <span>{protocolNote || 'WindOS Isolated Sandbox'}</span>
              </span>

              {Array.isArray(tags) && tags.length > 0 && (
                <>
                  <span className="opacity-40" aria-hidden="true">
                    ·
                  </span>
                  <div className="hidden md:flex items-center gap-1.5 truncate">
                    {tags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--os-text-muted)]"
                      >
                        <Sparkles size={9} className="opacity-60" />
                        <span>{tag}</span>
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2 font-mono text-[10px]">
              <span className="hidden lg:inline opacity-75">Đúp thanh tiêu đề để phóng to</span>
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--os-border-default)] bg-[var(--os-surface-1)]/75 px-1.5 py-0.2 text-[var(--os-text-secondary)]">
                <span>ESC</span>
                <span className="opacity-65">Đóng</span>
              </span>
            </div>
          </footer>
        </motion.section>
      </div>
    </AnimatePresence>,
    document.body
  );
}
