import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Blocks,
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Cpu,
  Hand,
  Layers,
  ScanText,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, EmptyState, IconButton } from '@/components/os';
import AnimatedContent from '@/components/ui/AnimatedContent';
import CircularGallery from '@/components/ui/CircularGallery';
import { ToolEmblem } from '@/components/studio/StudioPrimitives';
import useRecentTools, { formatRelativeVisit, trackRecentToolOpen } from '@/hooks/useRecentTools';
import { useThemeStore } from '@/store/useThemeStore';
import { SPRING_OS_SNAPPY, pageTransitionVariants } from '@/design-system/motion';
import ToolDialog from './components/ToolDialog';
import ToolShareDialog from './components/ToolShareDialog';
import { toolEntries } from './toolRegistry';
import { getToolPosterDataUrl } from './utils/toolPosterGenerator';

const CATEGORY_DEFS = [
  { id: 'all', label: 'Tất cả', icon: Layers },
  { id: 'hardware', label: 'Kỹ thuật', icon: Cpu },
  { id: 'graphics', label: 'Đồ họa & Ký tự', icon: ScanText },
  { id: 'language', label: 'Ngôn ngữ', icon: BookOpenCheck },
];

const STAGE_THEMES = {
  sky: {
    spotlight: 'radial-gradient(ellipse 68% 52% at 50% 0%, rgba(56, 189, 248, 0.22), transparent 72%)',
    arcStroke: 'rgba(56, 189, 248, 0.26)',
    pillActive: 'bg-sky-500 text-white shadow-[0_6px_18px_-4px_rgba(14,165,233,0.55)]',
    badgeTone: 'border-sky-500/30 bg-sky-500/12 text-sky-600 dark:text-sky-300',
    dotActive: 'bg-sky-500',
    ctaClass: 'bg-sky-600 hover:bg-sky-500 text-white shadow-[0_8px_20px_-6px_rgba(2,132,199,0.6)]',
  },
  orange: {
    spotlight: 'radial-gradient(ellipse 68% 52% at 50% 0%, rgba(249, 115, 22, 0.22), transparent 72%)',
    arcStroke: 'rgba(249, 115, 22, 0.26)',
    pillActive: 'bg-orange-500 text-white shadow-[0_6px_18px_-4px_rgba(249,115,22,0.55)]',
    badgeTone: 'border-orange-500/30 bg-orange-500/12 text-orange-600 dark:text-orange-300',
    dotActive: 'bg-orange-500',
    ctaClass: 'bg-orange-600 hover:bg-orange-500 text-white shadow-[0_8px_20px_-6px_rgba(234,88,12,0.6)]',
  },
  emerald: {
    spotlight: 'radial-gradient(ellipse 68% 52% at 50% 0%, rgba(16, 185, 129, 0.22), transparent 72%)',
    arcStroke: 'rgba(16, 185, 129, 0.26)',
    pillActive: 'bg-emerald-500 text-white shadow-[0_6px_18px_-4px_rgba(16,185,129,0.55)]',
    badgeTone: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-600 dark:text-emerald-300',
    dotActive: 'bg-emerald-500',
    ctaClass: 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_8px_20px_-6px_rgba(5,150,105,0.6)]',
  },
};

export default function ToolsHub() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [sharingTool, setSharingTool] = useState(null);
  const [category, setCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [requestedIndex, setRequestedIndex] = useState(null);
  const searchInputRef = useRef(null);

  const theme = useThemeStore((state) => state.theme);
  const isDarkTheme = useMemo(() => {
    if (theme === 'dark') return true;
    if (theme === 'light') return false;
    if (typeof window !== 'undefined') {
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    }
    return false;
  }, [theme]);

  const { recentItems, clearRecent } = useRecentTools('tool');

  const toolParam = searchParams.get('toolId') || searchParams.get('tool') || '';

  const selectedTool = useMemo(() => {
    if (!toolParam) return null;
    const matched = toolEntries.find(
      (t) => t.id.toLowerCase() === toolParam.toLowerCase()
    );
    if (!matched || matched.isLocked) return null;
    return matched;
  }, [toolParam]);

  useEffect(() => {
    if (!toolParam) return;
    const matched = toolEntries.find(
      (t) => t.id.toLowerCase() === toolParam.toLowerCase()
    );
    if (!matched) {
      toast.error(`Không tìm thấy công cụ "${toolParam}"`);
    } else if (matched.isLocked) {
      toast.warning(matched.lockReason || 'Công cụ này hiện đang khóa.');
    } else {
      trackRecentToolOpen(matched.id, 'tool');
    }
  }, [toolParam]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (
        e.key === '/' &&
        !selectedTool &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedTool]);

  const handleOpenTool = (tool) => {
    if (!tool) return;
    if (tool?.isDirectLink && tool?.link) {
      navigate(tool.link);
      return;
    }
    if (tool?.isLocked) {
      toast.warning(tool.lockReason || 'Công cụ này hiện đang khóa.');
      return;
    }
    trackRecentToolOpen(tool.id, 'tool');
    const next = new URLSearchParams(searchParams);
    next.set('toolId', tool.id);
    next.delete('tool');
    setSearchParams(next);
  };

  const handleCloseTool = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('toolId');
    next.delete('tool');
    setSearchParams(next);
  };

  const categoriesWithCount = useMemo(
    () =>
      CATEGORY_DEFS.map((cat) => ({
        ...cat,
        count:
          cat.id === 'all'
            ? toolEntries.length
            : toolEntries.filter((t) => t.category === cat.id).length,
      })),
    []
  );

  const recentToolsResolved = useMemo(
    () =>
      recentItems
        .map((rec) => {
          const found = toolEntries.find((t) => t.id === rec.id);
          return found ? { ...found, lastOpenedAt: rec.lastOpenedAt } : null;
        })
        .filter(Boolean)
        .slice(0, 3),
    [recentItems]
  );

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return toolEntries.filter((tool) => {
      const matchesCat = category === 'all' || tool.category === category;
      const matchesQuery =
        !q ||
        tool.title.toLowerCase().includes(q) ||
        (tool.subtitle || '').toLowerCase().includes(q) ||
        (tool.categoryLabel || '').toLowerCase().includes(q) ||
        (tool.tags || []).some((tag) => tag.toLowerCase().includes(q));
      return matchesCat && matchesQuery;
    });
  }, [category, searchQuery]);

  const galleryItems = useMemo(
    () =>
      filteredTools.map((tool) => ({
        id: tool.id,
        image: getToolPosterDataUrl(tool),
        text: tool.title,
        description: tool.subtitle,
        tool,
      })),
    [filteredTools]
  );

  const safeActiveIndex =
    filteredTools.length > 0
      ? ((activeIndex % filteredTools.length) + filteredTools.length) % filteredTools.length
      : 0;
  const activeTool = filteredTools[safeActiveIndex] || filteredTools[0] || null;
  const stageTheme = STAGE_THEMES[activeTool?.accent] || STAGE_THEMES.sky;

  const handleSelectCategory = (nextCat) => {
    setCategory(nextCat);
    setActiveIndex(0);
    setRequestedIndex(0);
  };

  const handleStepGallery = (delta) => {
    if (!filteredTools.length) return;
    const nextIdx =
      (((safeActiveIndex + delta) % filteredTools.length) + filteredTools.length) %
      filteredTools.length;
    setActiveIndex(nextIdx);
    setRequestedIndex(nextIdx);
  };

  return (
    <motion.div
      variants={pageTransitionVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="mx-auto flex min-h-full w-full max-w-6xl flex-col pb-6"
    >
      {/* UNIFIED ORBITAL CINEMA-ARC STUDIO STAGE (Tailored to CircularGallery) */}
      <AnimatedContent distance={30} duration={0.64} scale={0.985} blur={4}>
        <section className="os-card relative overflow-hidden rounded-[28px] sm:rounded-[34px] border border-[var(--os-border-default)] bg-[var(--os-surface-1)] p-0 shadow-[var(--os-shadow-md)]">
          {/* Dynamic Reactive Spotlight Synced to Active Poster Card */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-all duration-500"
            style={{ background: stageTheme.spotlight }}
          />

          {/* Architectural Curved Horizon Lines Mirroring CircularGallery Bend */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1200 260"
            fill="none"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-x-0 top-0 h-52 w-full opacity-75"
          >
            <path
              d="M-80 230 Q 600 40 1280 230"
              stroke={stageTheme.arcStroke}
              strokeWidth="1.4"
              strokeDasharray="5 7"
            />
            <path
              d="M40 255 Q 600 95 1160 255"
              stroke={stageTheme.arcStroke}
              strokeWidth="1"
              opacity="0.55"
            />
          </svg>

          {/* 1. UPPER ORBITAL DASHBOARD CONSOLE */}
          <div className="relative z-10 flex flex-col items-center px-4 pt-4 pb-2 sm:px-7 sm:pt-6 text-center">
            {/* Top Studio Telemetry Row */}
            <div className="flex w-full items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[10px] sm:text-[11px] font-bold transition-colors duration-300 ${stageTheme.badgeTone}`}
              >
                <span className="size-1.5 rounded-full bg-current animate-pulse" />
                <span>
                  {filteredTools.length > 0
                    ? `${String(safeActiveIndex + 1).padStart(2, '0')} / ${String(
                        filteredTools.length
                      ).padStart(2, '0')} · ${activeTool?.categoryLabel || 'STUDIO'}`
                    : '00 / 00 · STUDIO'}
                </span>
              </span>

              <Link
                to="/extensions"
                className="os-focus-ring inline-flex items-center gap-1.5 rounded-full border border-[var(--os-border-default)] bg-[var(--os-surface-2)]/85 px-3 py-1 text-[11px] font-bold text-[var(--os-text-secondary)] hover:border-[var(--os-accent-border)] hover:text-[var(--os-text-primary)] backdrop-blur-md transition-colors"
              >
                <Blocks size={13} className="text-[var(--os-accent)]" />
                <span>Tiện ích mở rộng</span>
                <ArrowUpRight size={12} />
              </Link>
            </div>

            {/* Centered Cinema Title & Subtitle */}
            <h1 className="mt-3 font-display text-2xl sm:text-3xl lg:text-[34px] font-extrabold tracking-tight text-[var(--os-text-primary)]">
              Hệ sinh thái Công cụ
            </h1>
            <p className="mt-1 max-w-xl text-xs sm:text-[13px] leading-relaxed text-[var(--os-text-secondary)]">
              Xoay vòng cung poster 3D để khám phá các bộ xử lý kỹ thuật, đồ họa ký tự và ngôn ngữ chạy trực tiếp 100% trên thiết bị.
            </p>

            {/* Centered Floating Studio Lens Dock (Category Orbit Pills + Search Lens) */}
            <div className="mt-4 flex w-full max-w-4xl flex-col items-center justify-center gap-2.5 lg:flex-row">
              {/* Orbital Category Switcher */}
              <div
                role="tablist"
                aria-label="Danh mục công cụ"
                className="flex max-w-full items-center gap-1 overflow-x-auto no-scrollbar rounded-full border border-[var(--os-border-default)] bg-[var(--os-surface-2)]/85 p-1 backdrop-blur-md"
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
                      onClick={() => handleSelectCategory(cat.id)}
                      className={`os-focus-ring relative inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                        active
                          ? 'text-white'
                          : 'text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="tools-orbital-cat-pill"
                          transition={SPRING_OS_SNAPPY}
                          className={`pointer-events-none absolute inset-0 rounded-full ${stageTheme.pillActive}`}
                        />
                      )}
                      <Icon size={13} className="relative z-10" />
                      <span className="relative z-10">{cat.label}</span>
                      <span
                        className={`relative z-10 rounded-full px-1.5 font-mono text-[10px] ${
                          active ? 'bg-white/25 text-white' : 'text-[var(--os-text-muted)]'
                        }`}
                      >
                        {cat.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Compact Studio Search Lens */}
              <div className="relative w-full sm:w-64">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--os-text-muted)]"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setActiveIndex(0);
                    setRequestedIndex(0);
                  }}
                  placeholder="Lọc nhanh công cụ..."
                  aria-label="Tìm kiếm công cụ"
                  className="os-focus-ring h-9.5 w-full rounded-full border border-[var(--os-border-default)] bg-[var(--os-surface-2)]/85 pl-9 pr-12 text-xs font-medium text-[var(--os-text-primary)] placeholder:text-[var(--os-text-muted)] backdrop-blur-md transition-colors focus:border-[var(--os-accent)] focus:bg-[var(--os-surface-1)]"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveIndex(0);
                      setRequestedIndex(0);
                    }}
                    aria-label="Xóa từ khóa tìm kiếm"
                    className="os-focus-ring absolute right-2 top-1/2 -translate-y-1/2 inline-flex size-6 items-center justify-center rounded-full bg-[var(--os-surface-3)] text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)] cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                ) : (
                  <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 hidden sm:inline-flex items-center rounded-full border border-[var(--os-border-subtle)] bg-[var(--os-surface-1)] px-1.5 py-0.2 font-mono text-[10px] text-[var(--os-text-muted)]">
                    /
                  </kbd>
                )}
              </div>
            </div>

            {/* Subtle Centered Recent Strip */}
            <AnimatePresence initial={false}>
              {recentToolsResolved.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-2.5 flex max-w-full items-center justify-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
                >
                  <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[var(--os-text-muted)]">
                    <Clock3 size={11} />
                    <span className="hidden sm:inline">Vừa mở:</span>
                  </span>

                  {recentToolsResolved.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleOpenTool(item)}
                      className="os-focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--os-border-subtle)] bg-[var(--os-surface-2)]/70 px-2.5 py-0.5 text-[11px] cursor-pointer hover:border-[var(--os-border-strong)] transition-colors"
                    >
                      <ToolEmblem variant={item.emblem} size={12} className="text-[var(--os-accent)]" />
                      <span className="font-semibold text-[var(--os-text-primary)]">{item.title}</span>
                      <span className="hidden md:inline font-mono text-[10px] text-[var(--os-text-muted)]">
                        · {formatRelativeVisit(item.lastOpenedAt)}
                      </span>
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={clearRecent}
                    title="Xóa lịch sử mở gần đây"
                    aria-label="Xóa lịch sử mở gần đây"
                    className="os-focus-ring inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[var(--os-text-muted)] hover:text-[var(--os-danger)] cursor-pointer"
                  >
                    <Trash2 size={11} />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* 2. SEAMLESS WEBGL2 CURVED GALLERY STAGE */}
          {galleryItems.length > 0 ? (
            <>
              <div className="relative h-[360px] sm:h-[430px] lg:h-[465px] w-full">
                <CircularGallery
                  key={`${category}-${searchQuery}`}
                  items={galleryItems}
                  bend={2.6}
                  textColor={isDarkTheme ? '#f8fafc' : '#0f172a'}
                  borderRadius={0.068}
                  scrollSpeed={2}
                  scrollEase={0.06}
                  itemSize={1.08}
                  itemAspect={0.78}
                  gap={0.24}
                  wave={0.9}
                  fadeEdges={0.1}
                  shadow={isDarkTheme ? 0.44 : 0.22}
                  showTitles
                  snap
                  openOnClick={false}
                  activeIndex={requestedIndex}
                  onActiveChange={(idx) => setActiveIndex(idx)}
                  onItemClick={(item) => handleOpenTool(item.tool)}
                />
              </div>

              {/* 3. BOTTOM ORBITAL DOCK BAR */}
              {activeTool && (
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--os-border-subtle)] bg-[var(--os-surface-2)]/80 px-4 py-3 sm:px-6 sm:py-3.5 backdrop-blur-md">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex size-10 shrink-0 items-center justify-center rounded-2xl border transition-colors duration-300 ${stageTheme.badgeTone}`}
                    >
                      <ToolEmblem variant={activeTool.emblem} size={19} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="truncate text-sm sm:text-base font-extrabold text-[var(--os-text-primary)]">
                          {activeTool.title}
                        </h2>
                        <span className="hidden sm:inline-flex rounded-full border border-[var(--os-border-default)] bg-[var(--os-surface-1)] px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--os-text-muted)]">
                          {activeTool.runtimeNote}
                        </span>
                      </div>
                      <p className="truncate text-xs text-[var(--os-text-secondary)]">
                        {activeTool.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 ml-auto">
                    {/* Orbit Position Dots */}
                    <div className="hidden md:flex items-center gap-1.5 mr-2">
                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--os-text-muted)] mr-1">
                        <Hand size={12} />
                        <span>Kéo / Cuộn</span>
                      </span>
                      {filteredTools.map((t, idx) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setActiveIndex(idx);
                            setRequestedIndex(idx);
                          }}
                          aria-label={`Chọn ${t.title}`}
                          className={`h-2 rounded-full transition-all cursor-pointer ${
                            idx === safeActiveIndex
                              ? `w-6 ${stageTheme.dotActive}`
                              : 'w-2 bg-[var(--os-border-strong)] hover:bg-[var(--os-text-muted)]'
                          }`}
                        />
                      ))}
                    </div>

                    <IconButton
                      label="Công cụ trước"
                      size="sm"
                      variant="secondary"
                      onClick={() => handleStepGallery(-1)}
                    >
                      <ChevronLeft size={16} />
                    </IconButton>
                    <IconButton
                      label="Công cụ kế tiếp"
                      size="sm"
                      variant="secondary"
                      onClick={() => handleStepGallery(1)}
                    >
                      <ChevronRight size={16} />
                    </IconButton>
                    <IconButton
                      label={`Chia sẻ ${activeTool.title}`}
                      size="sm"
                      variant="secondary"
                      onClick={() => setSharingTool(activeTool)}
                    >
                      <Share2 size={15} />
                    </IconButton>
                    <button
                      type="button"
                      onClick={() => handleOpenTool(activeTool)}
                      className={`os-focus-ring inline-flex h-8.5 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold cursor-pointer transition-all active:scale-95 ${stageTheme.ctaClass}`}
                    >
                      <span>Mở công cụ</span>
                      <ArrowUpRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="p-8 sm:p-12">
              <EmptyState
                icon={<Search size={24} />}
                title="Không tìm thấy công cụ phù hợp"
                description={`Không có công cụ nào khớp với từ khóa "${searchQuery}" trong danh mục đang chọn.`}
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setCategory('all');
                      setSearchQuery('');
                      setActiveIndex(0);
                      setRequestedIndex(0);
                    }}
                  >
                    Đặt lại bộ lọc
                  </Button>
                }
              />
            </div>
          )}
        </section>
      </AnimatedContent>

      {selectedTool && (
        <ToolDialog
          tool={selectedTool}
          siblings={toolEntries.filter((t) => !t.isLocked && !t.isDirectLink)}
          onSelectTool={handleOpenTool}
          onClose={handleCloseTool}
          onShare={(t) => setSharingTool(t)}
        />
      )}

      {sharingTool && (
        <ToolShareDialog
          tool={sharingTool}
          onClose={() => setSharingTool(null)}
        />
      )}
    </motion.div>
  );
}
