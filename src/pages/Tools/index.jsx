import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Blocks,
  ChevronRight,
  Clock3,
  Flame,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  Radar,
  ScanEye,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, EmptyState, IconButton, LoadingState } from '@/components/os';
import AnimatedContent from '@/components/ui/AnimatedContent';
import { useGlobalAnimatedElements } from '@/components/ui/AnimatedContent/useGlobalAnimatedElements';
import { ToolEmblem } from '@/components/studio/StudioPrimitives';
import useRecentTools, { formatRelativeVisit, trackRecentToolOpen } from '@/hooks/useRecentTools';
import { isAdminEmail } from '@/services/auth';
import { useAuthStore } from '@/store/useAuthStore';
import {
  SPRING_OS_SNAPPY,
  modalBackdropVariants,
  modalPanelVariants,
  pageTransitionVariants,
} from '@/design-system/motion';

const extensionModules = import.meta.glob('../../modules/Extension/*/index.jsx');

const EXTENSION_CATALOG = {
  LocketStreakTool: {
    id: 'locket-streak-auto',
    folderId: 'LocketStreakTool',
    order: 1,
    title: 'Locket Auto Streak',
    subtitle:
      'Tự động đăng thẻ giữ chuỗi Locket đúng khung giờ mỗi ngày với két lưu trữ mã hóa AES-256-GCM.',
    category: 'automation',
    categoryLabel: 'Tự động hóa',
    emblem: 'locket-streak',
    accent: 'amber',
    statusBadge: 'AES-256-GCM',
    protocolNote: 'Cloud Worker · Firebase',
    tags: ['Giữ chuỗi 24/7', 'Thẻ QR riêng', 'Auto Cron'],
  },
  LocketCelebrityTool: {
    id: 'locket-celebrity-hub',
    folderId: 'LocketCelebrityTool',
    order: 2,
    title: 'Locket Celebrity Hub',
    subtitle:
      'Trích xuất toàn bộ tài khoản Celebrity đang kết bạn, kiểm tra slot trống từ kho 112+ ngôi sao và quản lý lời mời.',
    category: 'automation',
    categoryLabel: 'Tự động hóa',
    emblem: 'locket-celeb',
    accent: 'emerald',
    statusBadge: 'Chỉ Admin',
    protocolNote: 'Tạm khóa nội bộ',
    tags: ['Chỉ Admin', 'Quét Celeb', 'Firestore Sync'],
    adminOnly: true,
  },
  FacebookProfileTool: {
    id: 'facebook-profile',
    folderId: 'FacebookProfileTool',
    order: 3,
    title: 'Facebook Analyzer',
    subtitle:
      'Bóc tách mọi định dạng URL Facebook, trích xuất UID và tạo liên kết chuẩn hóa v4.1 không dùng Cookie.',
    category: 'osint',
    categoryLabel: 'OSINT & URL',
    emblem: 'fb-osint',
    accent: 'sky',
    statusBadge: 'Zero-Cookie',
    protocolNote: '100% Client-Side',
    tags: ['Trích xuất UID', 'Canonical URL', 'Xuất JSON'],
  },
  AnimeTraceTool: {
    id: 'anime-frame-finder',
    folderId: 'AnimeTraceTool',
    order: 4,
    title: 'Anime Frame Finder',
    subtitle:
      'Nhận diện ngược khung hình anime qua trace.moe & AniList để tìm chính xác tên phim, tập và mốc giây.',
    category: 'vision',
    categoryLabel: 'Thị giác AI',
    emblem: 'anime-trace',
    accent: 'violet',
    statusBadge: 'trace.moe AI',
    protocolNote: 'Ctrl+V · Video Preview',
    tags: ['Dán ảnh nhanh', 'Mốc thời gian', 'AniList'],
  },
};

const extensionEntries = Object.entries(extensionModules)
  .map(([path, importer]) => {
    const folderId = path.split('/').slice(-2, -1)[0];
    const meta = EXTENSION_CATALOG[folderId] || {
      id: folderId.toLowerCase(),
      folderId,
      order: 99,
      title: folderId,
      subtitle: 'Tiện ích mở rộng chuyên biệt trên hệ sinh thái WindHub.',
      category: 'osint',
      categoryLabel: 'Tiện ích',
      emblem: 'fb-osint',
      accent: 'emerald',
      statusBadge: 'Sẵn sàng',
      protocolNote: 'Client Module',
      tags: ['Extension'],
    };
    return {
      ...meta,
      Component: lazy(async () => {
        const module = await importer();
        return { default: module.default?.tool?.Component || module.default };
      }),
    };
  })
  .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.title.localeCompare(b.title));

const CATEGORY_DEFS = [
  {
    id: 'all',
    label: 'Tất cả',
    icon: Layers,
    activePill: 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white shadow-sm',
  },
  {
    id: 'automation',
    label: 'Tự động hóa',
    icon: Flame,
    activePill: 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-sm',
  },
  {
    id: 'osint',
    label: 'OSINT & URL',
    icon: Radar,
    activePill: 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-sm',
  },
  {
    id: 'vision',
    label: 'Thị giác AI',
    icon: ScanEye,
    activePill: 'bg-gradient-to-r from-violet-500 to-fuchsia-600 text-white shadow-sm',
  },
];

const RECENT_ACCENT_DOT = {
  amber: 'text-amber-500 dark:text-amber-400',
  sky: 'text-sky-500 dark:text-sky-400',
  violet: 'text-violet-500 dark:text-violet-400',
  emerald: 'text-emerald-500 dark:text-emerald-400',
};

function ExtensionCard({ ext, isLocked = false, onOpen, onShare }) {
  return (
    <div
      className={`ext-3d-parent h-full ${isLocked ? 'opacity-80' : ''}`}
      data-theme-variant={ext.accent || 'emerald'}
    >
      <article
        role="button"
        tabIndex={0}
        aria-disabled={isLocked}
        onClick={() => onOpen(ext, false)}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
            e.preventDefault();
            onOpen(ext, false);
          }
        }}
        aria-label={isLocked ? `${ext.title} (Tạm khóa - Chỉ Admin)` : `Mở tiện ích ${ext.title}`}
        className={`ext-3d-card os-focus-ring text-left select-none ${
          isLocked ? 'cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        <div className="ext-3d-logo" aria-hidden="true">
          <span className="ext-3d-circle ext-3d-circle1" />
          <span className="ext-3d-circle ext-3d-circle2" />
          <span className="ext-3d-circle ext-3d-circle3" />
          <span className="ext-3d-circle ext-3d-circle4" />
          <span className="ext-3d-circle ext-3d-circle5">
            <ToolEmblem variant={ext.emblem} size={18} />
          </span>
        </div>

        <div className="ext-3d-glass" aria-hidden="true" />

        <div className="ext-3d-content">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ext-accent-border)] bg-[var(--ext-accent-soft)] px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-[var(--ext-accent)]">
            {isLocked ? <Lock size={10} /> : <span className="size-1.5 rounded-full bg-current" />}
            <span>{isLocked ? 'Tạm khóa' : ext.categoryLabel}</span>
            <span className="opacity-50">·</span>
            <span className="font-mono">{ext.statusBadge}</span>
          </div>

          <h2 className="mt-2.5 font-display text-[17px] sm:text-lg font-extrabold leading-snug tracking-tight text-[var(--ext-title)]">
            {ext.title}
          </h2>

          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--ext-text)]">
            {ext.subtitle}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {ext.tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="rounded-md border border-black/[0.06] dark:border-white/[0.09] bg-black/[0.035] dark:bg-white/[0.05] px-2 py-0.5 text-[10px] font-semibold text-[var(--ext-muted)]"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        <div className="ext-3d-bottom">
          <div className="ext-3d-actions">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onShare(ext);
              }}
              title="Sao chép liên kết tiện ích"
              aria-label={`Chia sẻ liên kết ${ext.title}`}
              className="ext-3d-action-btn os-focus-ring"
            >
              <Share2 size={13} />
            </button>

            {!isLocked && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpen(ext, true);
                }}
                title="Mở ở chế độ cửa sổ rộng"
                aria-label={`Mở rộng ${ext.title}`}
                className="ext-3d-action-btn os-focus-ring hidden sm:grid"
              >
                <Maximize2 size={13} />
              </button>
            )}
          </div>

          <span className="ext-3d-cta">
            {isLocked ? (
              <>
                <Lock size={13} strokeWidth={2.4} />
                <span>Chỉ Admin</span>
              </>
            ) : (
              <>
                <span>Mở ngay</span>
                <ChevronRight size={14} strokeWidth={2.6} />
              </>
            )}
          </span>
        </div>
      </article>
    </div>
  );
}

function ExtensionDialog({ extension, defaultExpanded = false, onClose, onShare }) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const dialogBodyRef = useRef(null);
  useGlobalAnimatedElements(dialogBodyRef, extension?.id || '');

  useEffect(() => {
    if (!extension) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [extension, onClose]);

  if (!extension || typeof document === 'undefined') return null;
  const ExtComponent = extension.Component;

  return createPortal(
    <AnimatePresence>
      <div className="fixed inset-0 z-[var(--z-modal)] flex items-end sm:items-center justify-center p-0 sm:p-4">
        <motion.button
          type="button"
          aria-label="Đóng tiện ích"
          variants={modalBackdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={onClose}
          className="fixed inset-0 border-0 cursor-default bg-[var(--os-backdrop)] backdrop-blur-xs"
        />

        <motion.section
          role="dialog"
          aria-modal="true"
          aria-labelledby="ext-dialog-title"
          variants={modalPanelVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className={`os-floating-surface relative z-10 flex flex-col overflow-hidden text-[var(--os-text-primary)] transition-[max-width,height] duration-200 ${
            expanded
              ? 'h-[96dvh] w-full max-w-[97vw] rounded-t-[var(--radius-xl)] sm:rounded-[var(--radius-xl)]'
              : 'max-h-[92dvh] sm:max-h-[90vh] w-full max-w-5xl rounded-t-[var(--radius-xl)] sm:rounded-[var(--radius-xl)]'
          }`}
        >
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--os-border-subtle)] bg-[var(--os-surface-1)]/95 px-4 sm:px-5 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-8.5 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--os-accent-border)] bg-[var(--os-accent-soft)] text-[var(--os-accent)]">
                <ToolEmblem variant={extension.emblem} size={17} />
              </span>
              <div className="min-w-0">
                <span className="block truncate font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--os-text-muted)]">
                  {extension.categoryLabel} · {extension.statusBadge}
                </span>
                <h2
                  id="ext-dialog-title"
                  className="truncate text-sm sm:text-base font-bold text-[var(--os-text-primary)]"
                >
                  {extension.title}
                </h2>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <IconButton
                label="Sao chép liên kết tiện ích"
                size="sm"
                variant="subtle"
                onClick={() => onShare(extension)}
              >
                <Share2 size={15} />
              </IconButton>
              <IconButton
                label={expanded ? 'Thu nhỏ cửa sổ' : 'Phóng to cửa sổ'}
                size="sm"
                variant="subtle"
                onClick={() => setExpanded((v) => !v)}
                className="hidden sm:inline-flex"
              >
                {expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </IconButton>
              <IconButton label="Đóng tiện ích (Esc)" size="sm" variant="subtle" onClick={onClose}>
                <X size={17} />
              </IconButton>
            </div>
          </header>

          <div
            ref={dialogBodyRef}
            data-animated-scroller="true"
            className="min-h-0 flex-1 overflow-y-auto custom-scrollbar bg-[var(--os-bg)] p-3.5 sm:p-6 pb-[max(1rem,var(--safe-bottom))] text-[var(--os-text-primary)]"
          >
            <Suspense fallback={<LoadingState label={`Đang mở ${extension.title}...`} />}>
              <ExtComponent embedded />
            </Suspense>
          </div>
        </motion.section>
      </div>
    </AnimatePresence>,
    document.body
  );
}

export default function Tools() {
  const { user, player, isAdmin } = useAuthStore();
  const hasAdminAccess = Boolean(isAdmin || isAdminEmail(user?.email || player?.email));

  const [searchParams, setSearchParams] = useSearchParams();
  const [category, setCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [openExpanded, setOpenExpanded] = useState(false);
  const searchInputRef = useRef(null);

  const { recentItems, clearRecent } = useRecentTools('extension');

  const extParam = searchParams.get('ext') || '';

  const matchedExtension = useMemo(() => {
    if (!extParam) return null;
    return (
      extensionEntries.find(
        (e) =>
          e.id.toLowerCase() === extParam.toLowerCase() ||
          e.folderId.toLowerCase() === extParam.toLowerCase()
      ) || null
    );
  }, [extParam]);

  const activeExtension = useMemo(() => {
    if (!matchedExtension) return null;
    if (matchedExtension.adminOnly && !hasAdminAccess) return null;
    return matchedExtension;
  }, [matchedExtension, hasAdminAccess]);

  useEffect(() => {
    if (matchedExtension?.adminOnly && !hasAdminAccess) {
      toast.warning('Tiện ích này hiện đang tạm khóa, chỉ dành cho Quản trị viên.');
      const next = new URLSearchParams(searchParams);
      next.delete('ext');
      setSearchParams(next, { replace: true });
    }
  }, [matchedExtension, hasAdminAccess, searchParams, setSearchParams]);

  useEffect(() => {
    if (activeExtension) {
      trackRecentToolOpen(activeExtension.id, 'extension');
    }
  }, [activeExtension]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (
        e.key === '/' &&
        !activeExtension &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeExtension]);

  const handleOpenExtension = (ext, expand = false) => {
    if (ext.adminOnly && !hasAdminAccess) {
      toast.warning('Tiện ích này hiện đang tạm khóa, chỉ dành cho Quản trị viên.');
      return;
    }
    setOpenExpanded(Boolean(expand));
    trackRecentToolOpen(ext.id, 'extension');
    const next = new URLSearchParams(searchParams);
    next.set('ext', ext.id);
    setSearchParams(next);
  };

  const handleCloseExtension = () => {
    setOpenExpanded(false);
    const next = new URLSearchParams(searchParams);
    next.delete('ext');
    setSearchParams(next);
  };

  const handleShareExtension = async (ext) => {
    const shareUrl = `${window.location.origin}/extensions?ext=${encodeURIComponent(ext.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success(`Đã sao chép liên kết đến ${ext.title}`);
    } catch {
      toast.error('Không thể sao chép liên kết');
    }
  };

  const categoriesWithCount = useMemo(
    () =>
      CATEGORY_DEFS.map((cat) => ({
        ...cat,
        count:
          cat.id === 'all'
            ? extensionEntries.length
            : extensionEntries.filter((e) => e.category === cat.id).length,
      })),
    []
  );

  const recentExtensionsResolved = useMemo(
    () =>
      recentItems
        .map((rec) => {
          const found = extensionEntries.find((e) => e.id === rec.id);
          return found ? { ...found, lastOpenedAt: rec.lastOpenedAt } : null;
        })
        .filter(Boolean)
        .slice(0, 3),
    [recentItems]
  );

  const filteredExtensions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return extensionEntries.filter((ext) => {
      const matchesCat = category === 'all' || ext.category === category;
      const matchesQuery =
        !q ||
        ext.title.toLowerCase().includes(q) ||
        ext.subtitle.toLowerCase().includes(q) ||
        ext.categoryLabel.toLowerCase().includes(q) ||
        ext.tags.some((t) => t.toLowerCase().includes(q));
      return matchesCat && matchesQuery;
    });
  }, [category, searchQuery]);

  return (
    <motion.div
      variants={pageTransitionVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="mx-auto flex min-h-full w-full max-w-6xl flex-col gap-4 sm:gap-5 pb-8"
    >
      {/* 1. SPATIAL 3D FROSTED GLASS DASHBOARD (Matching .ext-3d-card DNA) */}
      <AnimatedContent distance={28} duration={0.62} scale={0.985} blur={4}>
        <section className="ext-spatial-dashboard" data-active-cat={category}>
          {/* Concentric 3D Floating Orbs in Top-Right Corner */}
          <div className="ext-dash-orbs" aria-hidden="true">
            <span className="ext-dash-orb ext-dash-orb1" />
            <span className="ext-dash-orb ext-dash-orb2" />
            <span className="ext-dash-orb ext-dash-orb3" />
            <span className="ext-dash-orb ext-dash-orb4">
              <Blocks size={20} strokeWidth={2.2} />
            </span>
          </div>

          {/* Swept Frosted Glass Surface */}
          <div className="ext-spatial-dashboard-glass" aria-hidden="true" />

          {/* Foreground Spatial Content */}
          <div className="relative z-10 flex flex-col gap-4 p-4 sm:p-6 lg:p-7">
            {/* Top Row: Spatial Store Badge + Switch Link (padded clear of orbs) */}
            <div className="flex flex-wrap items-center gap-2 pr-24 sm:pr-36">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-500/15 via-sky-500/15 to-violet-500/15 border border-black/[0.08] dark:border-white/[0.14] px-3 py-1 text-[11px] font-extrabold tracking-wide text-[var(--os-text-primary)]">
                <Sparkles size={12} className="text-amber-500" />
                <span>Spatial Store</span>
                <span className="opacity-40">·</span>
                <span className="font-mono">{extensionEntries.length} Cloud Apps</span>
              </span>

              <Link
                to="/tools"
                className="os-focus-ring inline-flex items-center gap-1 rounded-full border border-black/[0.08] dark:border-white/[0.14] bg-white/80 dark:bg-white/[0.07] px-3 py-1 text-[11px] font-bold text-[var(--os-text-primary)] shadow-2xs hover:scale-[1.02] active:scale-[0.98] transition-all"
              >
                <span>Kho Công cụ</span>
                <ArrowUpRight size={12} />
              </Link>
            </div>

            {/* Middle Row: Headline + 3 Tactile Glass Spec Chips */}
            <div className="flex flex-col gap-3.5 lg:flex-row lg:items-end lg:justify-between pr-4 sm:pr-28 lg:pr-32">
              <div className="max-w-xl">
                <h1 className="font-display text-xl sm:text-2xl lg:text-[28px] font-extrabold tracking-tight text-[var(--os-text-primary)]">
                  Tiện ích Mở rộng Đám mây
                </h1>
                <p className="mt-1 text-xs sm:text-[13px] leading-relaxed text-[var(--os-text-secondary)]">
                  Không gian các mô-đun tự động hóa Locket, phân tích tín hiệu OSINT và nhận diện khung hình AI trên nền kính nổi 3D.
                </p>
              </div>

              {/* 3 Tactile Glass Mini-Pods matching card badges */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  <Flame size={13} />
                  <span>Auto Cron 24/7</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck size={13} />
                  <span>AES-256 Vault</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-2xl border border-sky-500/25 bg-sky-500/10 px-3 py-1.5 text-[11px] font-bold text-sky-700 dark:text-sky-300">
                  <Zap size={13} />
                  <span>Zero-Cookie</span>
                </span>
              </div>
            </div>

            {/* Floating Glass Control Bar: Search Capsule + Chromatic Category Pills */}
            <div className="flex flex-col gap-2.5 pt-0.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative w-full lg:max-w-xs">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--os-text-muted)]"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm nhanh (Locket, UID, Anime...)"
                  aria-label="Tìm kiếm tiện ích mở rộng"
                  className="os-focus-ring h-10 w-full rounded-full border border-black/[0.08] dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.06] pl-9.5 pr-14 text-xs sm:text-[13px] font-medium text-[var(--os-text-primary)] placeholder:text-[var(--os-text-muted)] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] dark:shadow-none transition-colors focus:border-[var(--os-accent)]"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Xóa từ khóa"
                    className="os-focus-ring absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-full bg-black/[0.07] dark:bg-white/[0.12] px-2.5 py-1 text-[11px] font-semibold text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)] cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                ) : (
                  <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 hidden sm:inline-flex items-center rounded-full border border-black/[0.08] dark:border-white/[0.12] bg-black/[0.03] dark:bg-white/[0.05] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--os-text-muted)]">
                    /
                  </kbd>
                )}
              </div>

              {/* Chromatic Spatial Category Switcher */}
              <div
                role="tablist"
                aria-label="Danh mục tiện ích"
                className="-mx-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar px-1 py-0.5"
              >
                {categoriesWithCount.map((cat) => {
                  const active = cat.id === category;
                  const Icon = cat.icon;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setCategory(cat.id)}
                      className={`os-focus-ring relative inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
                        active
                          ? 'text-white'
                          : 'border border-black/[0.07] dark:border-white/[0.1] bg-white/70 dark:bg-white/[0.05] text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="ext-spatial-cat-pill"
                          transition={SPRING_OS_SNAPPY}
                          className={`pointer-events-none absolute inset-0 rounded-full ${cat.activePill}`}
                        />
                      )}
                      <Icon size={13} className="relative z-10" />
                      <span className="relative z-10">{cat.label}</span>
                      <span
                        className={`relative z-10 rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                          active
                            ? 'bg-white/25 text-white'
                            : 'bg-black/[0.06] dark:bg-white/[0.1] text-[var(--os-text-muted)]'
                        }`}
                      >
                        {cat.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Color-Coded Floating Recent Strip */}
            <AnimatePresence initial={false}>
              {recentExtensionsResolved.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden border-t border-black/[0.06] dark:border-white/[0.08] pt-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[var(--os-text-muted)]">
                        <Clock3 size={12} />
                        <span className="hidden sm:inline">Gần đây:</span>
                      </span>
                      {recentExtensionsResolved.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleOpenExtension(item, false)}
                          className="os-focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-full border border-black/[0.07] dark:border-white/[0.11] bg-white/80 dark:bg-white/[0.06] px-2.5 py-1 text-[11px] shadow-2xs cursor-pointer transition-transform hover:-translate-y-0.5"
                        >
                          <ToolEmblem
                            variant={item.emblem}
                            size={13}
                            className={RECENT_ACCENT_DOT[item.accent] || 'text-amber-500'}
                          />
                          <span className="font-bold text-[var(--os-text-primary)]">
                            {item.title}
                          </span>
                          <span className="hidden md:inline font-mono text-[10px] text-[var(--os-text-muted)]">
                            · {formatRelativeVisit(item.lastOpenedAt)}
                          </span>
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={clearRecent}
                      aria-label="Xóa lịch sử mở gần đây"
                      className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-[var(--os-text-muted)] hover:text-[var(--os-danger)] cursor-pointer"
                    >
                      <Trash2 size={12} />
                      <span className="hidden sm:inline">Xóa</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>
      </AnimatedContent>

      {/* 2. COMPACT 3D SPATIAL EXTENSIONS GRID */}
      {filteredExtensions.length > 0 ? (
        <AnimatedContent
          key={`${category}-${searchQuery}`}
          distance={36}
          duration={0.65}
          scale={0.96}
          tilt={6}
          stagger={0.07}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3"
        >
          {filteredExtensions.map((ext) => (
            <div key={ext.id} className="h-full">
              <ExtensionCard
                ext={ext}
                isLocked={Boolean(ext.adminOnly && !hasAdminAccess)}
                onOpen={handleOpenExtension}
                onShare={handleShareExtension}
              />
            </div>
          ))}
        </AnimatedContent>
      ) : (
        <div className="os-card rounded-[var(--radius-xl)] p-8">
          <EmptyState
            icon={<Search size={24} />}
            title="Không tìm thấy tiện ích phù hợp"
            description={`Không có tiện ích nào khớp với từ khóa "${searchQuery}".`}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setCategory('all');
                  setSearchQuery('');
                }}
              >
                Đặt lại bộ lọc
              </Button>
            }
          />
        </div>
      )}

      {activeExtension && (
        <ExtensionDialog
          key={`${activeExtension.id}-${openExpanded}`}
          extension={activeExtension}
          defaultExpanded={openExpanded}
          onClose={handleCloseExtension}
          onShare={handleShareExtension}
        />
      )}
    </motion.div>
  );
}
