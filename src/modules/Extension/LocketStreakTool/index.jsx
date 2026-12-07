import {
  memo,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock3,
  CloudCheck,
  Eye,
  EyeOff,
  Flame,
  FolderHeart,
  FolderSync,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  QrCode,
  RefreshCw,
  Repeat,
  RotateCcw,
  Send,
  Server,
  ShieldCheck,
  Ticket,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, LoadingState, Modal } from '@/components/os';
import { ToolEmblem } from '@/components/studio/StudioPrimitives';
import { auth } from '@/services/firebase';
import { useAuthStore } from '@/store/useAuthStore';

const WORKER_STORAGE_KEY = 'windhub_locket_worker_url';
const DEFAULT_WORKER_URL =
  import.meta.env.VITE_LOCKET_STREAK_WORKER_URL || 'https://locketwindhub-backend.onrender.com';

const PRESET_TIMES = ['00:05', '07:00', '12:00', '18:00', '20:00', '22:00', '23:30'];
const DRIVE_QUEUE_PAGE_SIZE = 8;

function resolveLocketDisplayName(displayName, username, fallback = 'Người dùng Locket') {
  const cleanDisplay = String(displayName || '').replace(/^@+/, '').trim();
  if (cleanDisplay) return cleanDisplay;
  const cleanUsername = String(username || '').replace(/^@+/, '').trim();
  return cleanUsername || fallback;
}

function getDriveThumbSrc(file) {
  if (!file) return '';
  if (file.thumbUrl) return file.thumbUrl;
  if (file.id) {
    return `https://drive.google.com/thumbnail?id=${encodeURIComponent(file.id)}&sz=w160`;
  }
  return file.previewUrl || '';
}

function getDriveStageSrc(file) {
  if (!file) return '';
  if (file.previewUrl) return file.previewUrl;
  if (file.id) {
    return `https://drive.google.com/thumbnail?id=${encodeURIComponent(file.id)}&sz=w640`;
  }
  return '';
}

function getCurrentSiteExtensionsUrl() {
  if (typeof window === 'undefined') return 'https://windhub.vercel.app/extensions';
  const origin = window.location.origin;
  if (origin.includes('localhost') || origin.includes('127.0.0.1')) {
    return 'https://windhub.vercel.app/extensions';
  }
  return `${origin}/extensions`;
}

function getDisplayHost(siteUrl) {
  try {
    const h = new URL(siteUrl).host;
    if (h && !h.includes('localhost') && !h.includes('127.0.0.1')) return h;
  } catch {
    // Fallback to default host
  }
  return 'windhub.vercel.app';
}

function getDisplayOriginUrl(siteUrl) {
  try {
    const parsed = new URL(siteUrl);
    if (parsed.host && !parsed.host.includes('localhost') && !parsed.host.includes('127.0.0.1')) {
      return `${parsed.protocol}//${parsed.host}`;
    }
  } catch {
    // Fallback to default origin
  }
  return 'https://windhub.vercel.app';
}

function getVnDateParts(ms) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = {};
  for (const p of formatter.formatToParts(new Date(ms))) {
    parts[p.type] = p.value;
  }
  const hour = parts.hour === '24' ? 0 : Number(parts.hour || 0);
  const minute = Number(parts.minute || 0);
  return {
    yyyymmdd: `${parts.year}${parts.month}${parts.day}`,
    weekdayEn: parts.weekday || 'Mon',
    minutesOfDay: hour * 60 + minute,
  };
}

function getVietnameseWeekday(ms) {
  const { weekdayEn } = getVnDateParts(ms);
  const map = {
    Mon: 'THỨ 2',
    Tue: 'THỨ 3',
    Wed: 'THỨ 4',
    Thu: 'THỨ 5',
    Fri: 'THỨ 6',
    Sat: 'THỨ 7',
    Sun: 'CHỦ NHẬT',
  };
  return map[weekdayEn] || 'HÔM NAY';
}

function parseHHMM(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value || '').trim());
  if (!match) return { hour: 20, minute: 0 };
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

function formatHHMM(hour, minute) {
  const h = ((hour % 24) + 24) % 24;
  const m = ((minute % 60) + 60) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function computeNextScheduleStatus(nowMs, scheduleTime, lastStreakDateVN, streakEnabled) {
  const todayParts = getVnDateParts(nowMs);
  const postedToday = Boolean(lastStreakDateVN && lastStreakDateVN === todayParts.yyyymmdd);
  if (!streakEnabled) {
    return {
      postedToday,
      badgeText: 'Đang tạm dừng tự động',
      tone: 'muted',
    };
  }

  const { hour, minute } = parseHHMM(scheduleTime);
  const targetMinutes = hour * 60 + minute;
  let diffMinutes;

  if (!postedToday && todayParts.minutesOfDay <= targetMinutes) {
    diffMinutes = targetMinutes - todayParts.minutesOfDay;
  } else if (!postedToday && todayParts.minutesOfDay > targetMinutes) {
    return {
      postedToday: false,
      badgeText: `Đang chờ nhịp Cron (${scheduleTime})`,
      tone: 'gold',
    };
  } else {
    diffMinutes = 24 * 60 - todayParts.minutesOfDay + targetMinutes;
  }

  const hrs = Math.floor(diffMinutes / 60);
  const mins = diffMinutes % 60;
  const timeLabel = hrs > 0 ? `${hrs}g ${String(mins).padStart(2, '0')}p` : `${mins} phút`;
  return {
    postedToday,
    badgeText: postedToday
      ? `Đã đăng hôm nay · Kế tiếp sau ${timeLabel}`
      : `Tự động đăng sau ${timeLabel}`,
    tone: postedToday ? 'success' : 'gold',
  };
}

const StreakTimePicker = memo(function StreakTimePicker({
  value,
  onChange,
  label = 'Giờ hẹn giữ chuỗi hằng ngày',
}) {
  const { hour, minute } = parseHHMM(value);

  const adjustHour = (delta) => onChange(formatHHMM(hour + delta, minute));
  const adjustMinute = (delta) => onChange(formatHHMM(hour, minute + delta));

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--os-border-default)] bg-[var(--os-surface-2)]/80 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[var(--os-text-primary)]">
          <Clock3 size={14} className="shrink-0 text-amber-500" aria-hidden="true" />
          <span className="truncate">{label}</span>
        </span>
        <span className="shrink-0 whitespace-nowrap rounded-full border border-amber-500/30 bg-amber-500/12 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-500">
          GMT+7 · VN
        </span>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--os-border-subtle)] bg-[var(--os-surface-1)] px-3 py-2.5">
        <div className="flex items-center gap-2">
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={() => adjustHour(1)}
              className="os-focus-ring rounded p-0.5 text-[var(--os-text-muted)] hover:bg-[var(--os-surface-2)] hover:text-[var(--os-text-primary)] cursor-pointer"
              aria-label="Tăng giờ"
            >
              <ChevronUp size={15} />
            </button>
            <select
              value={hour}
              onChange={(e) => onChange(formatHHMM(Number(e.target.value), minute))}
              aria-label="Chọn giờ"
              className="appearance-none bg-transparent text-center font-mono text-2xl font-extrabold text-[var(--os-text-primary)] outline-none cursor-pointer"
            >
              {Array.from({ length: 24 }, (_, i) => (
                <option key={i} value={i} className="bg-slate-900 text-white text-sm">
                  {String(i).padStart(2, '0')}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => adjustHour(-1)}
              className="os-focus-ring rounded p-0.5 text-[var(--os-text-muted)] hover:bg-[var(--os-surface-2)] hover:text-[var(--os-text-primary)] cursor-pointer"
              aria-label="Giảm giờ"
            >
              <ChevronDown size={15} />
            </button>
          </div>

          <span className="font-mono text-2xl font-extrabold text-amber-500">:</span>

          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={() => adjustMinute(5)}
              className="os-focus-ring rounded p-0.5 text-[var(--os-text-muted)] hover:bg-[var(--os-surface-2)] hover:text-[var(--os-text-primary)] cursor-pointer"
              aria-label="Tăng 5 phút"
            >
              <ChevronUp size={15} />
            </button>
            <select
              value={minute}
              onChange={(e) => onChange(formatHHMM(hour, Number(e.target.value)))}
              aria-label="Chọn phút"
              className="appearance-none bg-transparent text-center font-mono text-2xl font-extrabold text-[var(--os-text-primary)] outline-none cursor-pointer"
            >
              {Array.from({ length: 60 }, (_, i) => (
                <option key={i} value={i} className="bg-slate-900 text-white text-sm">
                  {String(i).padStart(2, '0')}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => adjustMinute(-5)}
              className="os-focus-ring rounded p-0.5 text-[var(--os-text-muted)] hover:bg-[var(--os-surface-2)] hover:text-[var(--os-text-primary)] cursor-pointer"
              aria-label="Giảm 5 phút"
            >
              <ChevronDown size={15} />
            </button>
          </div>
        </div>

        <div className="text-right text-[11px] text-[var(--os-text-secondary)]">
          <span className="block font-semibold text-[var(--os-text-primary)]">
            {hour < 12 ? 'Buổi sáng' : hour < 18 ? 'Buổi chiều' : 'Buổi tối'}
          </span>
          <span className="font-mono text-[10px] text-[var(--os-text-muted)]">
            Đăng lúc {formatHHMM(hour, minute)}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {PRESET_TIMES.map((preset) => {
          const active = value === preset;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => onChange(preset)}
              className={`os-focus-ring rounded-full px-2.5 py-1 font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                active
                  ? 'locket-gold-pill font-extrabold'
                  : 'border border-[var(--os-border-default)] bg-[var(--os-surface-1)] text-[var(--os-text-secondary)] hover:border-amber-500/50 hover:text-[var(--os-text-primary)]'
              }`}
            >
              {preset}
            </button>
          );
        })}
      </div>
    </div>
  );
});

const WindHubStreakTicketPreview = memo(function WindHubStreakTicketPreview({
  username,
  displayName,
  scheduleTime,
  siteUrl,
  weekday,
}) {
  const displayLabel = resolveLocketDisplayName(displayName, username, 'Người dùng Locket');
  const host = getDisplayHost(siteUrl);

  return (
    <div className="rounded-2xl bg-gradient-to-br from-[#FBECE1] via-[#F6DFCF] to-[#F2D1BE] p-2.5 sm:p-3 text-[#231B18] shadow-inner select-none">
      <div className="overflow-hidden rounded-2xl bg-white shadow-md">
        <div
          className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-white"
          style={{
            backgroundImage:
              'repeating-linear-gradient(125deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 8px, transparent 8px, transparent 16px), linear-gradient(135deg, #2D1912, #21110C)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="locket-gold-pill flex size-8 shrink-0 items-center justify-center rounded-lg">
              <Flame size={17} fill="currentColor" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold leading-tight">Locket Streak</div>
              <div className="truncate text-[10px] text-[#D5BFB3]">
                Tự động duy trì chuỗi Locket cùng WindHub
              </div>
            </div>
          </div>

          <span className="shrink-0 rounded-full bg-[#F28554] px-2.5 py-1 text-[10px] font-extrabold tracking-wide text-white">
            {weekday}
          </span>
        </div>

        <div className="px-3.5 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-[#F4E6DC] pb-2">
            <div className="flex items-center gap-1.5">
              <span className="h-3.5 w-1 rounded-full bg-[#F07B45]" />
              <span className="text-[11px] font-extrabold tracking-wide text-[#231B18]">
                XÁC NHẬN GIỮ CHUỖI
              </span>
            </div>
            <span className="rounded-full border border-[#E59872] bg-[#FFF7F2] px-2.5 py-0.5 text-[10px] font-bold text-[#D96B38]">
              AUTO CHECK-IN
            </span>
          </div>

          <p className="text-xs leading-relaxed text-[#4B403B]">
            Tài khoản{' '}
            <span className="inline-block max-w-full truncate align-bottom rounded-md bg-[#FCECE2] px-1.5 py-0.5 font-bold text-[#DE6B37]">
              {displayLabel}
            </span>{' '}
            đã được duy trì chuỗi Locket cùng{' '}
            <span className="inline-block rounded-md bg-[#FCECE2] px-1.5 py-0.5 font-bold text-[#DE6B37]">
              WindHub
            </span>
          </p>

          <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#F1E4DC] bg-[#FCF7F4] px-3 py-2 text-[10px]">
            <div className="min-w-0">
              <span className="block truncate font-bold uppercase tracking-wide text-[#8C7E76]">
                Tên hiển thị
              </span>
              <strong className="mt-0.5 block truncate text-[11px] text-[#2A201D]">
                {displayLabel}
              </strong>
            </div>
            <div className="min-w-0 text-right">
              <span className="block truncate font-bold uppercase tracking-wide text-[#8C7E76]">
                Khung giờ hẹn
              </span>
              <strong className="mt-0.5 block font-mono text-[11px] text-[#2A201D]">
                {scheduleTime} (GMT+7)
              </strong>
            </div>
          </div>
        </div>

        <div className="relative flex items-center">
          <span className="-ml-2 size-4 rounded-full bg-[#F6DFCF]" />
          <div className="flex-1 border-t-2 border-dashed border-[#E4CFC3]" />
          <span className="-mr-2 size-4 rounded-full bg-[#F2D1BE]" />
        </div>

        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
          <div className="min-w-0 space-y-0.5">
            <span className="block text-[9px] font-extrabold uppercase tracking-wider text-[#DA6A38]">
              TỰ ĐỘNG GIỮ CHUỖI MIỄN PHÍ
            </span>
            <strong className="block truncate text-sm font-extrabold text-[#1F1815]">{host}</strong>
            <span className="block text-[10px] leading-snug text-[#5D514B]">
              Quét mã QR hoặc mở link để cài đặt.
            </span>
          </div>

          <div className="shrink-0 text-center">
            <div className="flex size-11 items-center justify-center rounded-xl border border-[#F0E3DB] bg-white shadow-xs">
              <QrCode size={25} className="text-[#141110]" aria-hidden="true" />
            </div>
            <span className="mt-0.5 block text-[8px] text-[#7E7068]">Quét mở web</span>
          </div>
        </div>
      </div>
    </div>
  );
});

/**
 * Hàng đợi ảnh Google Drive phân trang nhẹ (tối đa 8 ảnh thu nhỏ 160px trên DOM mỗi thời điểm)
 * giúp giao diện mượt 60fps ngay cả khi thư mục có hàng trăm/nghìn ảnh.
 */
const DrivePhotoQueuePager = memo(function DrivePhotoQueuePager({
  driveFiles,
  driveTotal,
  driveNextIndex,
  onSelectIndex,
}) {
  const count = driveFiles.length;
  const totalPages = Math.max(1, Math.ceil(count / DRIVE_QUEUE_PAGE_SIZE));
  const targetPage = Math.min(
    totalPages - 1,
    Math.floor(Math.max(0, driveNextIndex) / DRIVE_QUEUE_PAGE_SIZE),
  );
  const [pageState, setPageState] = useState({
    syncedIndex: driveNextIndex,
    syncedCount: count,
    page: targetPage,
  });
  const [jumpInput, setJumpInput] = useState('');

  const currentPage =
    pageState.syncedIndex === driveNextIndex && pageState.syncedCount === count
      ? Math.min(totalPages - 1, Math.max(0, pageState.page))
      : targetPage;

  const pageSlice = useMemo(() => {
    const start = currentPage * DRIVE_QUEUE_PAGE_SIZE;
    return driveFiles.slice(start, start + DRIVE_QUEUE_PAGE_SIZE).map((item, offset) => ({
      item,
      absIndex: start + offset,
    }));
  }, [driveFiles, currentPage]);

  const goToPage = (nextPage) => {
    const clamped = Math.min(totalPages - 1, Math.max(0, nextPage));
    setPageState({
      syncedIndex: driveNextIndex,
      syncedCount: count,
      page: clamped,
    });
  };

  const handleJumpSubmit = (e) => {
    e.preventDefault();
    const num = Number.parseInt(jumpInput, 10);
    if (!Number.isFinite(num) || count === 0) return;
    const targetIdx = Math.min(count - 1, Math.max(0, num - 1));
    onSelectIndex(targetIdx);
    setJumpInput('');
  };

  if (count === 0) return null;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-[var(--os-text-primary)]">
          Ảnh sẽ tự đăng tiếp theo:{' '}
          <strong className="font-mono text-amber-600 dark:text-amber-400">
            Ảnh #{Math.min(driveNextIndex + 1, driveTotal || count)}/{driveTotal || count}
          </strong>
        </span>

        <div className="flex items-center gap-2">
          {driveNextIndex > 0 ? (
            <button
              type="button"
              onClick={() => onSelectIndex(0)}
              className="os-focus-ring inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 cursor-pointer"
            >
              <RotateCcw size={11} aria-hidden="true" />
              <span>Về ảnh #1</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Lưới cố định tối đa 8 thumbnail 160px mỗi trang — không mount hàng loạt ảnh gây lag */}
      <div className="grid grid-cols-4 sm:grid-cols-8 gap-2" style={{ contain: 'content' }}>
        {pageSlice.map(({ item, absIndex }) => {
          const isNext = absIndex === driveNextIndex;
          const isPostedBefore = absIndex < driveNextIndex;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectIndex(absIndex)}
              title={`Chọn đăng tiếp từ #${absIndex + 1}: ${item.name}`}
              className={`os-focus-ring relative aspect-square w-full overflow-hidden rounded-[var(--radius-sm)] border bg-black/25 transition-colors cursor-pointer ${
                isNext
                  ? 'border-2 border-amber-400 ring-2 ring-amber-400/35'
                  : isPostedBefore
                    ? 'border-[var(--os-border-subtle)] opacity-55 hover:opacity-90'
                    : 'border-[var(--os-border-default)] hover:border-amber-400/70'
              }`}
            >
              <img
                src={getDriveThumbSrc(item)}
                alt={item.name}
                width={64}
                height={64}
                loading="lazy"
                decoding="async"
                fetchPriority="low"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <span
                className={`absolute top-1 left-1 rounded px-1 py-0.2 font-mono text-[9px] font-black ${
                  isNext ? 'locket-gold-pill' : 'bg-black/75 text-white'
                }`}
              >
                {isNext ? 'TIẾP' : `#${absIndex + 1}`}
              </span>
            </button>
          );
        })}
      </div>

      {totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => goToPage(currentPage - 1)}
              disabled={currentPage === 0}
              className="os-focus-ring inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--os-border-default)] bg-[var(--os-surface-1)] px-2 py-1 font-semibold text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              aria-label="Trang ảnh trước"
            >
              <ChevronLeft size={13} />
              <span>Trước</span>
            </button>
            <span className="px-1.5 font-mono text-[11px] font-bold text-[var(--os-text-secondary)]">
              Trang {currentPage + 1}/{totalPages}
            </span>
            <button
              type="button"
              onClick={() => goToPage(currentPage + 1)}
              disabled={currentPage >= totalPages - 1}
              className="os-focus-ring inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--os-border-default)] bg-[var(--os-surface-1)] px-2 py-1 font-semibold text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              aria-label="Trang ảnh kế tiếp"
            >
              <span>Sau</span>
              <ChevronRight size={13} />
            </button>
          </div>

          <form onSubmit={handleJumpSubmit} className="inline-flex items-center gap-1.5">
            <input
              type="number"
              min={1}
              max={count}
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              placeholder={`Tới #1-${count}`}
              aria-label="Nhập số thứ tự ảnh muốn nhảy tới"
              className="w-24 rounded-[var(--radius-sm)] border border-[var(--os-border-default)] bg-[var(--os-surface-1)] px-2 py-1 font-mono text-[11px] text-[var(--os-text-primary)] outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              className="os-focus-ring rounded-[var(--radius-sm)] border border-amber-500/40 bg-amber-500/12 px-2 py-1 font-semibold text-amber-600 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
            >
              Đến
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
});

/**
 * Khung Locket Camera iOS 1:1 kèm xem trước Banner ép góc dưới bên phải (chỉ áp dụng cho ảnh Google Drive).
 */
const LocketViewfinderStage = memo(function LocketViewfinderStage({
  photoSource,
  displayName,
  username,
  hasSavedDriveFolder,
  scheduleTime,
  siteUrl,
  weekday,
  isPrivate,
  activeDriveFile,
  driveFileCount,
  totalCount,
  safeIndex,
  onChangeDriveIndex,
  onPostNow,
  postingNow,
}) {
  const resolvedName = resolveLocketDisplayName(displayName, username, 'Người dùng Locket');
  const originLink = getDisplayOriginUrl(siteUrl);

  return (
    <div className="locket-viewfinder p-3 sm:p-4 text-white space-y-3">
      {/* Top iOS Locket Glass Pills (không hiển thị số chuỗi) */}
      <div className="flex items-center justify-between gap-2">
        <span className="locket-glass-caption inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold">
          {isPrivate ? (
            <>
              <Lock size={11} className="text-amber-300" aria-hidden="true" />
              <span>Chỉ mình tôi</span>
            </>
          ) : (
            <>
              <Users size={11} className="text-emerald-300" aria-hidden="true" />
              <span>Tất cả bạn bè</span>
            </>
          )}
        </span>

        <span className="locket-gold-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] font-extrabold">
          {photoSource === 'drive' ? (
            <>
              <FolderHeart size={12} aria-hidden="true" />
              <span>Google Drive · {scheduleTime}</span>
            </>
          ) : (
            <>
              <Ticket size={12} aria-hidden="true" />
              <span>Thẻ WindHub · {scheduleTime}</span>
            </>
          )}
        </span>
      </div>

      {/* Main 1:1 Locket Camera Frame or WindHub Ticket */}
      {photoSource === 'drive' ? (
        <div className="relative aspect-square w-full overflow-hidden rounded-[26px] sm:rounded-[30px] border border-white/15 bg-black/55 shadow-lg">
          {activeDriveFile ? (
            <img
              key={activeDriveFile.id}
              src={getDriveStageSrc(activeDriveFile)}
              alt={`Ảnh sắp đăng: ${activeDriveFile.name}`}
              className="h-full w-full object-cover"
              decoding="async"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 p-5 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-400/15 text-amber-300">
                <FolderHeart size={24} aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <p className="text-sm font-bold text-white">
                  {hasSavedDriveFolder
                    ? `Đã lưu thư mục Drive (${totalCount || '?'} ảnh)`
                    : 'Chưa gắn link thư mục Google Drive'}
                </p>
                <p className="text-xs leading-relaxed text-white/70">
                  Dán link thư mục Google Drive công khai rồi bấm{' '}
                  <strong className="text-amber-300">Lưu & Nạp thư mục</strong> để tự động đăng mỗi ngày 1 tấm theo thứ tự.
                </p>
              </div>
            </div>
          )}

          {/* Top-left file order chip */}
          {activeDriveFile ? (
            <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
              <span className="locket-glass-caption truncate rounded-full px-2.5 py-1 font-mono text-[10px] font-bold">
                #{safeIndex + 1}/{totalCount || driveFileCount} · {activeDriveFile.name}
              </span>
            </div>
          ) : null}

          {/* Burned-in Bottom-Right Banner Preview (chỉ dành cho ảnh Google Drive) */}
          <div
            aria-label="Xem trước banner ép góc dưới bên phải"
            className="pointer-events-none absolute right-3 bottom-3 max-w-[88%] rounded-xl border border-amber-300/45 bg-[#120F0D]/85 px-2.5 py-1.5 shadow-lg"
          >
            <div className="flex items-center gap-2">
              <span className="locket-gold-pill flex size-6 shrink-0 items-center justify-center rounded-md">
                <Flame size={12} fill="currentColor" aria-hidden="true" />
              </span>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-[10px] text-[#FAF5EB]">
                  <strong className="font-bold text-[#FFD25F]">{resolvedName}</strong> đã dùng tính năng giữ chuỗi tự động
                </p>
                <p className="truncate font-mono text-[9.5px] font-bold text-white/95">
                  {originLink}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <WindHubStreakTicketPreview
          username={username}
          displayName={displayName}
          scheduleTime={scheduleTime}
          siteUrl={siteUrl}
          weekday={weekday}
        />
      )}

      {/* Locket iOS Camera Action Row (Prev / Shutter Post Now / Next) */}
      <div className="flex items-center justify-between gap-2 pt-1">
        {photoSource === 'drive' && driveFileCount > 1 ? (
          <button
            type="button"
            onClick={() =>
              onChangeDriveIndex((safeIndex - 1 + driveFileCount) % driveFileCount)
            }
            className="os-focus-ring inline-flex size-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/18 cursor-pointer"
            aria-label="Chọn ảnh trước đó"
            title="Lùi về ảnh trước"
          >
            <ChevronLeft size={18} />
          </button>
        ) : (
          <span className="size-10" aria-hidden="true" />
        )}

        <button
          type="button"
          onClick={onPostNow}
          disabled={postingNow}
          className="locket-shutter-ring os-focus-ring disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          aria-label="Đăng giữ chuỗi Locket ngay bây giờ"
        >
          <span className="locket-gold-pill inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-black">
            <Send size={13} aria-hidden="true" />
            <span>
              {postingNow
                ? 'Đang ép banner & đăng...'
                : photoSource === 'drive'
                  ? 'Đăng tấm này ngay'
                  : 'Đăng giữ chuỗi ngay'}
            </span>
          </span>
        </button>

        {photoSource === 'drive' && driveFileCount > 1 ? (
          <button
            type="button"
            onClick={() => onChangeDriveIndex((safeIndex + 1) % driveFileCount)}
            className="os-focus-ring inline-flex size-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/18 cursor-pointer"
            aria-label="Bỏ qua sang ảnh kế tiếp"
            title="Chuyển sang ảnh tiếp theo"
          >
            <ChevronRight size={18} />
          </button>
        ) : (
          <span className="size-10" aria-hidden="true" />
        )}
      </div>
    </div>
  );
});

function readStoredWorkerUrl() {
  try {
    return (localStorage.getItem(WORKER_STORAGE_KEY) || DEFAULT_WORKER_URL).replace(/\/+$/, '');
  } catch {
    return DEFAULT_WORKER_URL.replace(/\/+$/, '');
  }
}

function saveStoredWorkerUrl(url) {
  try {
    const cleaned = String(url || '').trim().replace(/\/+$/, '');
    if (cleaned) localStorage.setItem(WORKER_STORAGE_KEY, cleaned);
    else localStorage.removeItem(WORKER_STORAGE_KEY);
  } catch {
    // Ignore storage quota errors
  }
}

async function getWindHubIdToken() {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('Bạn cần đăng nhập tài khoản Google WindHub trước.');
  }
  return current.getIdToken();
}

function LocketStreakWorkspace({ embedded = false }) {
  const user = useAuthStore((s) => s.user);
  const [workerUrl, setWorkerUrl] = useState(readStoredWorkerUrl);
  const [showWorkerConfig, setShowWorkerConfig] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [checkingStatus, setCheckingStatus] = useState(false);
  const [account, setAccount] = useState(null);
  const [connected, setConnected] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [scheduleTime, setScheduleTime] = useState('20:00');
  const [savePassword, setSavePassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [streakEnabled, setStreakEnabled] = useState(true);
  const [isPrivate, setIsPrivate] = useState(true);
  const [autoDelete, setAutoDelete] = useState(false);

  // Google Drive Sequential Photo Queue State (Persisted in Firestore `locket_streak_accounts/{uid}`)
  const [photoSource, setPhotoSource] = useState('ticket'); // 'ticket' | 'drive'
  const [driveFolderUrl, setDriveFolderUrl] = useState('');
  const [driveNextIndex, setDriveNextIndex] = useState(0);
  const [driveWhenFinished, setDriveWhenFinished] = useState('loop'); // 'loop' | 'ticket'
  const [driveFiles, setDriveFiles] = useState([]);
  const [driveTotal, setDriveTotal] = useState(0);
  const [inspectingDrive, setInspectingDrive] = useState(false);
  const [driveInspectError, setDriveInspectError] = useState('');

  const [savingConfig, setSavingConfig] = useState(false);
  const [postingNow, setPostingNow] = useState(false);
  const [serverHealth, setServerHealth] = useState(null);

  const siteUrl = getCurrentSiteExtensionsUrl();
  const deferredInspectTimerRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => {
      clearInterval(timer);
      if (deferredInspectTimerRef.current) {
        clearTimeout(deferredInspectTimerRef.current);
      }
    };
  }, []);

  const inspectDriveFolder = useCallback(
    async (targetUrl, { silent = false, autoSave = true } = {}) => {
      const cleaned = String(targetUrl || '').trim();
      if (!cleaned) {
        if (!silent) toast.error('Vui lòng dán link thư mục Google Drive trước.');
        return null;
      }
      setInspectingDrive(true);
      setDriveInspectError('');
      try {
        const token = await getWindHubIdToken();
        const res = await fetch(`${workerUrl}/api/locket/drive/inspect`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            driveFolderUrl: cleaned,
            autoSave,
            siteUrl,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.ok) {
          throw new Error(json?.error || 'Không đọc được thư mục Google Drive.');
        }
        const incomingFiles = Array.isArray(json.files) ? json.files : [];
        startTransition(() => {
          setDriveFiles(incomingFiles);
          setDriveTotal(Number(json.totalImages || 0));
          if (json.folderUrl) {
            setDriveFolderUrl(json.folderUrl);
          }
          if (json.savedToFirestore && json.account) {
            setAccount(json.account);
            setPhotoSource('drive');
            setStreakEnabled(Boolean(json.account.streakEnabled));
            setDriveNextIndex(Math.max(0, Number(json.account.driveNextIndex || 0)));
          }
        });
        if (!silent) {
          if (json.totalImages > 0) {
            toast.success(
              json.savedToFirestore
                ? `Đã lưu thư mục (${json.totalImages} ảnh) lên Firestore! Hệ thống sẽ tự đăng đúng giờ hẹn.`
                : `Đã tìm thấy ${json.totalImages} ảnh theo thứ tự trong thư mục Google Drive!`,
            );
          } else {
            toast.warning('Thư mục hợp lệ nhưng hiện chưa có ảnh nào bên trong.');
          }
        }
        return json;
      } catch (err) {
        const msg = err?.message || 'Lỗi kiểm tra thư mục Google Drive.';
        setDriveInspectError(msg);
        if (!silent) toast.error(msg);
        return null;
      } finally {
        setInspectingDrive(false);
      }
    },
    [workerUrl, siteUrl],
  );

  const applyAccountToState = useCallback(
    (acc) => {
      if (!acc) return;
      const isDriveMode = acc.photoSource === 'drive';
      setStreakEnabled(Boolean(acc.streakEnabled));
      setScheduleTime(acc.scheduleTime || '20:00');
      setIsPrivate(acc.isPrivate !== false);
      setAutoDelete(Boolean(acc.autoDelete));
      setPhotoSource(isDriveMode ? 'drive' : 'ticket');
      setDriveFolderUrl(acc.driveFolderUrl || '');
      setDriveNextIndex(Math.max(0, Number(acc.driveNextIndex || 0)));
      setDriveWhenFinished(acc.driveWhenFinished === 'ticket' ? 'ticket' : 'loop');
      setDriveTotal(Math.max(0, Number(acc.driveCachedTotal || 0)));

      if (deferredInspectTimerRef.current) {
        clearTimeout(deferredInspectTimerRef.current);
        deferredInspectTimerRef.current = null;
      }
      // Trì hoãn nạp danh sách ảnh sau khi cửa sổ nổi mở xong và chỉ tự nạp khi đang ở chế độ Drive
      if (isDriveMode && acc.driveFolderUrl) {
        deferredInspectTimerRef.current = setTimeout(() => {
          void inspectDriveFolder(acc.driveFolderUrl, { silent: true, autoSave: false });
        }, 180);
      }
    },
    [inspectDriveFolder],
  );

  const fetchStatus = useCallback(async () => {
    fetch(`${workerUrl}/health`, { method: 'GET' })
      .then((r) => (r.ok ? r.json() : null))
      .then((h) => {
        if (h?.configured) setServerHealth(h.configured);
      })
      .catch(() => {
        // Ignore background health error
      });

    if (!auth.currentUser) {
      setConnected(false);
      setAccount(null);
      return;
    }
    setCheckingStatus(true);
    try {
      const token = await getWindHubIdToken();
      const res = await fetch(`${workerUrl}/api/locket/status`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      setConnected(Boolean(json.connected));
      setAccount(json.account || null);
      if (json.account) {
        applyAccountToState(json.account);
      }
    } catch (err) {
      toast.error(err.message || 'Không kết nối được tới Locket Streak Worker.');
    } finally {
      setCheckingStatus(false);
    }
  }, [workerUrl, applyAccountToState]);

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        void fetchStatus();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user, fetchStatus]);

  const handleGoogleSignIn = async () => {
    setSigningInGoogle(true);
    try {
      const { signInWithPopup, GoogleAuthProvider } = await import('firebase/auth');
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      toast.success('Đã đăng nhập WindHub!');
    } catch (err) {
      toast.error(err?.message || 'Đăng nhập Google thất bại.');
    } finally {
      setSigningInGoogle(false);
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      toast.error('Vui lòng nhập đầy đủ Email và Mật khẩu Locket.');
      return;
    }
    setSubmitting(true);
    setErrorMessage('');
    try {
      const token = await getWindHubIdToken();
      const res = await fetch(`${workerUrl}/api/locket/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
          scheduleTime,
          timezone: 'Asia/Ho_Chi_Minh',
          savePassword,
          siteUrl,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json?.error || 'Đăng nhập Locket thất bại.');
      }
      setConnected(true);
      setAccount(json.account || null);
      if (json.account) {
        applyAccountToState(json.account);
      }
      setPassword('');
      setErrorMessage('');
      toast.success('Đã liên kết Locket & mã hóa AES-256-GCM an toàn trên Firebase!');
    } catch (err) {
      const msg = err?.message || 'Không thể liên kết tài khoản Locket.';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    try {
      const token = await getWindHubIdToken();
      const res = await fetch(`${workerUrl}/api/locket/logout`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json?.error || 'Không thể ngắt kết nối tài khoản.');
      }
      setConnected(false);
      setAccount(null);
      setDriveFiles([]);
      setDriveTotal(0);
      toast.success('Đã xóa thông tin Locket khỏi Firebase.');
    } catch (err) {
      toast.error(err?.message || 'Lỗi khi ngắt kết nối.');
    } finally {
      setDisconnecting(false);
    }
  };

  const handleSaveStreakConfig = async () => {
    if (photoSource === 'drive' && !driveFolderUrl.trim()) {
      toast.error('Vui lòng dán link thư mục Google Drive hoặc chuyển sang chế độ Thẻ WindHub.');
      return;
    }

    setSavingConfig(true);
    setErrorMessage('');
    try {
      const token = await getWindHubIdToken();
      const res = await fetch(`${workerUrl}/api/locket/streak/config`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          streakEnabled,
          scheduleTime,
          isPrivate,
          autoDelete,
          siteUrl,
          photoSource,
          driveFolderUrl: driveFolderUrl.trim(),
          driveNextIndex,
          driveCachedTotal: driveTotal,
          driveWhenFinished,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json?.error || 'Không thể lưu cấu hình giữ chuỗi.');
      }
      setAccount(json.account || null);
      if (json.account) {
        setDriveNextIndex(Math.max(0, Number(json.account.driveNextIndex || 0)));
      }
      toast.success(
        photoSource === 'drive'
          ? 'Đã lưu link Google Drive & giờ hẹn lên Firestore!'
          : 'Đã lưu cấu hình tự động giữ chuỗi lên Firestore!',
      );
    } catch (err) {
      const msg = err?.message || 'Lỗi khi lưu cấu hình.';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setSavingConfig(false);
    }
  };

  const handlePostStreakNow = async () => {
    if (photoSource === 'drive' && !driveFolderUrl.trim()) {
      toast.error('Hãy dán link thư mục Google Drive trước khi đăng ảnh.');
      return;
    }
    setPostingNow(true);
    setErrorMessage('');
    try {
      const token = await getWindHubIdToken();
      const res = await fetch(`${workerUrl}/api/locket/streak/post-now`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          siteUrl,
          isPrivate,
          autoDelete,
          photoSource,
          driveFolderUrl: driveFolderUrl.trim(),
          driveNextIndex,
          driveCachedTotal: driveTotal,
          driveWhenFinished,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json?.error || 'Đăng bài giữ chuỗi thất bại.');
      }
      if (json.account) {
        setAccount(json.account);
        setDriveNextIndex(Math.max(0, Number(json.account.driveNextIndex || 0)));
        if (json.account.driveCachedTotal) {
          setDriveTotal(Number(json.account.driveCachedTotal));
        }
      }

      if (json.postedSource === 'drive' && json.postedDriveFile) {
        const f = json.postedDriveFile;
        toast.success(
          `📸 Đã ép banner & đăng ảnh "${f.name}" (#${f.index + 1}/${f.total}) từ Google Drive lên Locket!`,
        );
      } else if (json.driveWarning) {
        toast.warning(`Đã giữ chuỗi bằng Thẻ WindHub dự phòng (${json.driveWarning})`);
      } else if (json.usedFallbackBlackImage) {
        toast.warning(
          `Đã giữ chuỗi ngày ${json.yyyymmdd}, nhưng server dùng ảnh dự phòng (${json.renderError || 'thiếu sharp'}).`,
        );
      } else {
        toast.success(
          json.deletedAfterPost
            ? `Đã giữ chuỗi ngày ${json.yyyymmdd} bằng Thẻ WindHub và tự xóa khỏi tường!`
            : `🔥 Đã đăng Thẻ Giữ Chuỗi WindHub ngày ${json.yyyymmdd} thành công!`,
        );
      }
    } catch (err) {
      const msg = err?.message || 'Lỗi khi đăng bài giữ chuỗi.';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setPostingNow(false);
    }
  };

  const scheduleStatus = computeNextScheduleStatus(
    nowMs,
    scheduleTime,
    account?.lastStreakDateVN,
    streakEnabled,
  );
  const currentWeekday = getVietnameseWeekday(nowMs);
  const accountDisplayName = resolveLocketDisplayName(
    account?.displayName,
    account?.username,
    'Tài khoản Locket',
  );
  const effectiveDriveCount =
    driveTotal || driveFiles.length || Number(account?.driveCachedTotal || 0);
  const safeDriveIndex =
    driveFiles.length > 0
      ? Math.min(Math.max(0, driveNextIndex), driveFiles.length - 1)
      : Math.max(0, driveNextIndex);
  const activeDriveFile = driveFiles.length > 0 ? driveFiles[safeDriveIndex] : null;

  const handleSelectDriveIndex = useCallback((idx) => {
    setDriveNextIndex(idx);
  }, []);

  const handleSwitchPhotoSource = useCallback(
    (nextSource) => {
      setPhotoSource(nextSource);
      if (
        nextSource === 'drive' &&
        driveFolderUrl.trim() &&
        driveFiles.length === 0 &&
        !inspectingDrive
      ) {
        void inspectDriveFolder(driveFolderUrl, { silent: true, autoSave: false });
      }
    },
    [driveFolderUrl, driveFiles.length, inspectingDrive, inspectDriveFolder],
  );

  const isDriveSavedInFirestore = Boolean(
    account?.photoSource === 'drive' && account?.driveFolderId,
  );

  return (
    <div className="space-y-3.5 sm:space-y-4">
      {/* Compact Vault & Endpoint Bar */}
      <div
        className={`rounded-[var(--radius-lg)] border border-[var(--os-border-default)] bg-[var(--os-surface-2)] ${
          embedded ? 'px-3.5 py-2.5' : 'p-4'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {embedded ? (
            <div className="flex min-w-0 items-center gap-2 text-xs text-[var(--os-text-secondary)]">
              <ShieldCheck size={15} className="shrink-0 text-amber-500" aria-hidden="true" />
              <span className="truncate font-medium">
                Két mã hóa AES-256-GCM · Đồng bộ tự động trên Cloud Firestore
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <span className="locket-gold-pill flex size-10 items-center justify-center rounded-[var(--radius-sm)]">
                <Flame size={20} fill="currentColor" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-[var(--os-text-primary)]">
                  Locket Auto Streak Studio
                </h3>
                <p className="text-xs text-[var(--os-text-secondary)]">
                  Đăng ảnh tuần tự từ Google Drive hoặc Thẻ WindHub · Lưu trực tiếp trên Firestore
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowWorkerConfig((prev) => !prev)}
            className="os-focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--os-border-default)] bg-[var(--os-surface-1)] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)] cursor-pointer"
          >
            <Server size={13} aria-hidden="true" />
            <span>Backend</span>
          </button>
        </div>

        {showWorkerConfig && (
          <div className="mt-3 flex flex-col sm:flex-row gap-2 border-t border-[var(--os-border-subtle)] pt-3">
            <input
              type="url"
              value={workerUrl}
              onChange={(e) => setWorkerUrl(e.target.value)}
              aria-label="Địa chỉ máy chủ Locket Streak Worker"
              placeholder="https://locketwindhub-backend.onrender.com"
              className="flex-1 rounded-[var(--radius-sm)] border border-[var(--os-border-default)] bg-[var(--os-surface-1)] px-3 py-1.5 font-mono text-xs text-[var(--os-text-primary)] outline-none focus:border-[var(--os-accent)]"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                saveStoredWorkerUrl(workerUrl);
                toast.success('Đã lưu Backend Endpoint.');
                void fetchStatus();
              }}
            >
              Lưu & Kiểm tra
            </Button>
          </div>
        )}
      </div>

      {/* Step 1: WindHub Google Sign-In Gate */}
      {!user ? (
        <div className="locket-viewfinder p-6 text-center text-white space-y-4">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl locket-gold-pill">
            <Flame size={28} fill="currentColor" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h4 className="text-base font-extrabold text-white">
              Đăng nhập WindHub để kích hoạt Giữ Chuỗi Locket
            </h4>
            <p className="text-xs leading-relaxed text-white/75">
              Lưu link thư mục Google Drive lên Cloud Firestore để hệ thống tự động bốc từng tấm ảnh theo thứ tự đăng đúng giờ mỗi ngày.
            </p>
          </div>
          <Button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={signingInGoogle}
            icon={<LogIn size={15} />}
            className="mx-auto"
          >
            {signingInGoogle ? 'Đang đăng nhập...' : 'Đăng nhập với Google'}
          </Button>
        </div>
      ) : checkingStatus ? (
        <LoadingState label="Đang đồng bộ cấu hình Locket từ Firestore..." />
      ) : connected && account ? (
        <div className="space-y-3.5 sm:space-y-4">
          {/* 1. Locket Profile & Schedule Status Bar (Không hiển thị số chuỗi) */}
          <div className="rounded-[var(--radius-lg)] border border-[var(--os-border-default)] bg-[var(--os-surface-1)] p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="relative shrink-0">
                  {account.avatarUrl ? (
                    <img
                      src={account.avatarUrl}
                      alt={accountDisplayName}
                      width={48}
                      height={48}
                      className="size-11 sm:size-12 rounded-full border-2 border-amber-400 object-cover shadow-sm"
                    />
                  ) : (
                    <div className="locket-gold-pill flex size-11 sm:size-12 items-center justify-center rounded-full text-base font-black">
                      {(accountDisplayName || 'L')[0].toUpperCase()}
                    </div>
                  )}
                  <span
                    className="absolute -right-0.5 -bottom-0.5 flex size-4 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-[var(--os-surface-1)]"
                    title="Đã lưu trên Firestore (AES-256-GCM)"
                  >
                    <Check size={10} strokeWidth={3} aria-hidden="true" />
                  </span>
                </div>

                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="truncate text-sm sm:text-base font-extrabold text-[var(--os-text-primary)]">
                      {accountDisplayName}
                    </h4>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      <CloudCheck size={11} aria-hidden="true" />
                      <span>Firestore Sync</span>
                    </span>
                  </div>

                  <p className="truncate font-mono text-xs text-[var(--os-text-secondary)]">
                    {account.locketEmailMasked}
                  </p>
                </div>
              </div>

              <div className="flex w-full sm:w-auto flex-wrap items-center justify-between sm:justify-end gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    scheduleStatus.tone === 'success'
                      ? 'border border-emerald-500/30 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                      : scheduleStatus.tone === 'gold'
                        ? 'border border-amber-500/35 bg-amber-500/12 text-amber-600 dark:text-amber-300'
                        : 'border border-[var(--os-border-default)] bg-[var(--os-surface-2)] text-[var(--os-text-muted)]'
                  }`}
                >
                  <Clock3 size={12} aria-hidden="true" />
                  <span>{scheduleStatus.badgeText}</span>
                </span>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={fetchStatus}
                    aria-label="Làm mới trạng thái Locket"
                    title="Làm mới trạng thái"
                  >
                    <RefreshCw size={14} />
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    icon={<LogOut size={14} />}
                    onClick={handleDisconnect}
                    disabled={disconnecting}
                  >
                    {disconnecting ? 'Đang xóa...' : 'Ngắt'}
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Main Studio Split: Locket Viewfinder Stage + Source/Schedule Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-start">
            <div className="lg:col-span-5 space-y-2">
              <LocketViewfinderStage
                photoSource={photoSource}
                displayName={account.displayName}
                username={account.username}
                hasSavedDriveFolder={Boolean(account.driveFolderId)}
                scheduleTime={scheduleTime}
                siteUrl={siteUrl}
                weekday={currentWeekday}
                isPrivate={isPrivate}
                activeDriveFile={activeDriveFile}
                driveFileCount={driveFiles.length}
                totalCount={effectiveDriveCount}
                safeIndex={safeDriveIndex}
                onChangeDriveIndex={handleSelectDriveIndex}
                onPostNow={handlePostStreakNow}
                postingNow={postingNow}
              />

              {photoSource === 'drive' ? (
                <p className="px-1 text-[11px] leading-relaxed text-[var(--os-text-muted)]">
                  Banner nhỏ ở góc dưới bên phải sẽ được máy chủ ép trực tiếp vào ảnh khi đăng từ Google Drive.
                </p>
              ) : null}

              {account.lastDriveFileName && account.lastPostSource === 'drive' ? (
                <div className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--os-border-subtle)] bg-[var(--os-surface-1)] px-3 py-2 text-[11px] text-[var(--os-text-secondary)]">
                  <span className="truncate">
                    Ảnh Drive vừa đăng:{' '}
                    <strong className="text-[var(--os-text-primary)]">
                      {account.lastDriveFileName}
                    </strong>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-emerald-500 font-bold">
                    {account.lastStreakDateVN}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="lg:col-span-7 rounded-[var(--radius-lg)] border border-[var(--os-border-default)] bg-[var(--os-surface-1)] p-3.5 sm:p-4 space-y-4">
              {/* Source Mode Segmented Switcher */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--os-text-primary)]">
                    Nguồn ảnh giữ chuỗi tự động
                  </span>
                  <span className="rounded-full bg-amber-500/12 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-600 dark:text-amber-300">
                    Lưu Cloud Firestore
                  </span>
                </div>

                <div
                  role="tablist"
                  aria-label="Chọn nguồn ảnh giữ chuỗi"
                  className="grid grid-cols-2 gap-1.5 rounded-[var(--radius-md)] border border-[var(--os-border-subtle)] bg-[var(--os-surface-2)] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={photoSource === 'ticket'}
                    onClick={() => handleSwitchPhotoSource('ticket')}
                    className={`os-focus-ring flex items-center justify-center gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                      photoSource === 'ticket'
                        ? 'bg-[var(--os-surface-1)] text-[var(--os-text-primary)] shadow-sm ring-1 ring-amber-500/40'
                        : 'text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)]'
                    }`}
                  >
                    <Ticket size={14} className="shrink-0 text-amber-500" aria-hidden="true" />
                    <span className="truncate">Thẻ WindHub</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={photoSource === 'drive'}
                    onClick={() => handleSwitchPhotoSource('drive')}
                    className={`os-focus-ring flex items-center justify-center gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                      photoSource === 'drive'
                        ? 'bg-[var(--os-surface-1)] text-[var(--os-text-primary)] shadow-sm ring-1 ring-amber-500/40'
                        : 'text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)]'
                    }`}
                  >
                    <FolderHeart size={14} className="shrink-0 text-amber-500" aria-hidden="true" />
                    <span className="truncate">Album Google Drive</span>
                  </button>
                </div>
              </div>

              {/* Google Drive Sequential Queue Configuration */}
              {photoSource === 'drive' ? (
                <div className="rounded-[var(--radius-md)] border border-amber-500/30 bg-amber-500/[0.04] p-3.5 space-y-3.5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="locket-drive-folder-url"
                      className="flex items-center justify-between gap-2 text-xs font-bold text-[var(--os-text-primary)]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <FolderSync size={14} className="text-amber-500" aria-hidden="true" />
                        <span>Link thư mục Google Drive (lưu lên Firestore)</span>
                      </span>
                      {driveTotal > 0 ? (
                        <span className="font-mono text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                          {driveTotal} ảnh theo thứ tự
                        </span>
                      ) : null}
                    </label>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id="locket-drive-folder-url"
                        type="url"
                        value={driveFolderUrl}
                        onChange={(e) => setDriveFolderUrl(e.target.value)}
                        placeholder="https://drive.google.com/drive/folders/..."
                        className="flex-1 rounded-[var(--radius-sm)] border border-[var(--os-border-default)] bg-[var(--os-surface-1)] px-3 py-2 font-mono text-xs text-[var(--os-text-primary)] outline-none focus:border-amber-500"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        icon={<RefreshCw size={13} className={inspectingDrive ? 'animate-spin' : ''} />}
                        disabled={inspectingDrive}
                        onClick={() => void inspectDriveFolder(driveFolderUrl, { autoSave: true })}
                        className="w-full sm:w-auto shrink-0"
                      >
                        {inspectingDrive ? 'Đang lưu & quét...' : 'Lưu & Nạp thư mục'}
                      </Button>
                    </div>

                    {isDriveSavedInFirestore ? (
                      <div className="flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        <CloudCheck size={14} className="shrink-0" aria-hidden="true" />
                        <span>
                          Đã lưu link thư mục trên <strong>Firestore</strong> · Tự động chạy lúc{' '}
                          <strong className="font-mono">{account.scheduleTime || scheduleTime}</strong> mỗi ngày.
                        </span>
                      </div>
                    ) : (
                      <p className="text-[11px] leading-relaxed text-[var(--os-text-secondary)]">
                        Mở quyền thư mục Google Drive: <strong>Chia sẻ</strong> →{' '}
                        <strong>Bất kỳ ai có đường liên kết (Người xem)</strong>, sau đó bấm{' '}
                        <strong>Lưu & Nạp thư mục</strong> để lưu thẳng lên Firestore.
                      </p>
                    )}
                  </div>

                  {driveInspectError ? (
                    <div
                      role="alert"
                      className="rounded-[var(--radius-sm)] border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-500"
                    >
                      {driveInspectError}
                    </div>
                  ) : null}

                  {/* Paginated 8-item Photo Queue Grid (chống lag khi thư mục có nhiều ảnh) */}
                  <DrivePhotoQueuePager
                    driveFiles={driveFiles}
                    driveTotal={driveTotal}
                    driveNextIndex={driveNextIndex}
                    onSelectIndex={handleSelectDriveIndex}
                  />

                  {/* When Folder Finishes */}
                  <div className="space-y-1.5">
                    <span className="block text-xs font-bold text-[var(--os-text-primary)]">
                      Khi đăng hết ảnh trong thư mục
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDriveWhenFinished('loop')}
                        className={`os-focus-ring flex items-center gap-2 rounded-[var(--radius-sm)] border px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                          driveWhenFinished === 'loop'
                            ? 'border-amber-500 bg-amber-500/15 text-[var(--os-text-primary)]'
                            : 'border-[var(--os-border-default)] bg-[var(--os-surface-1)] text-[var(--os-text-secondary)]'
                        }`}
                      >
                        <Repeat size={14} className="shrink-0 text-amber-500" aria-hidden="true" />
                        <span>Quay vòng lại từ ảnh #1</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDriveWhenFinished('ticket')}
                        className={`os-focus-ring flex items-center gap-2 rounded-[var(--radius-sm)] border px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                          driveWhenFinished === 'ticket'
                            ? 'border-amber-500 bg-amber-500/15 text-[var(--os-text-primary)]'
                            : 'border-[var(--os-border-default)] bg-[var(--os-surface-1)] text-[var(--os-text-secondary)]'
                        }`}
                      >
                        <Ticket size={14} className="shrink-0 text-amber-500" aria-hidden="true" />
                        <span>Chuyển sang Thẻ WindHub</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              {errorMessage ? (
                <div
                  role="alert"
                  className="rounded-[var(--radius-sm)] border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-500"
                >
                  {errorMessage}
                </div>
              ) : null}

              {account.lastDriveWarning ? (
                <div className="rounded-[var(--radius-sm)] border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-600 dark:text-amber-300">
                  Lưu ý lần đăng gần nhất: {account.lastDriveWarning}
                </div>
              ) : null}

              {serverHealth && !serverHealth.rendererReady ? (
                <div className="rounded-[var(--radius-sm)] border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-600 dark:text-amber-300">
                  • <strong>Thiếu thư viện xử lý ảnh trên Render:</strong> Hãy đặt{' '}
                  <code>Build Command = npm install</code> trên Render rồi Deploy lại. (
                  {serverHealth.rendererError || 'thiếu sharp'})
                </div>
              ) : null}

              {/* Daily Time Picker */}
              <StreakTimePicker value={scheduleTime} onChange={setScheduleTime} />

              {/* Privacy & Automation Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--os-border-subtle)] bg-[var(--os-surface-2)]/60 px-3 py-2.5 text-xs font-medium text-[var(--os-text-primary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={streakEnabled}
                    onChange={(e) => setStreakEnabled(e.target.checked)}
                  />
                  <span>Tự động giữ chuỗi</span>
                </label>

                <label className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--os-border-subtle)] bg-[var(--os-surface-2)]/60 px-3 py-2.5 text-xs font-medium text-[var(--os-text-primary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isPrivate}
                    onChange={(e) => setIsPrivate(e.target.checked)}
                  />
                  <span>Chỉ mình tôi</span>
                </label>

                <label className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--os-border-subtle)] bg-[var(--os-surface-2)]/60 px-3 py-2.5 text-xs font-medium text-[var(--os-text-primary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoDelete}
                    onChange={(e) => setAutoDelete(e.target.checked)}
                  />
                  <span className="inline-flex items-center gap-1">
                    <Trash2 size={12} aria-hidden="true" /> Tự xóa ảnh
                  </span>
                </label>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-t border-[var(--os-border-subtle)] pt-3">
                <span className="text-[11px] text-[var(--os-text-muted)]">
                  {account.lastStreakDateVN
                    ? `Lần giữ gần nhất: ${account.lastStreakDateVN} (${account.lastPostStatus || 'ok'})`
                    : 'Chưa có lượt đăng tự động nào.'}
                </span>

                <Button
                  type="button"
                  onClick={handleSaveStreakConfig}
                  disabled={savingConfig}
                  icon={<CheckCircle2 size={14} />}
                  className="w-full sm:w-auto"
                >
                  {savingConfig ? 'Đang lưu lên Firestore...' : 'Lưu cấu hình giữ chuỗi'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Unconnected Locket Login Form with Locket Gold Hero */
        <form
          onSubmit={handleLoginSubmit}
          className="rounded-[var(--radius-lg)] border border-[var(--os-border-default)] bg-[var(--os-surface-1)] p-4 sm:p-5 space-y-4"
        >
          <div className="locket-viewfinder p-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="locket-gold-pill flex size-11 shrink-0 items-center justify-center rounded-2xl">
                <Flame size={22} fill="currentColor" aria-hidden="true" />
              </span>
              <div>
                <h4 className="text-sm font-extrabold text-white">Liên kết tài khoản Locket</h4>
                <p className="text-xs text-white/75">
                  Hỗ trợ lưu link thư mục Google Drive lên Firestore để tự động đăng ảnh theo thứ tự mỗi ngày.
                </p>
              </div>
            </div>
            <span className="self-start sm:self-center shrink-0 rounded-full border border-amber-400/40 bg-amber-400/15 px-2.5 py-1 font-mono text-[10px] font-bold text-amber-300">
              AES-256-GCM
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--os-text-primary)]">
                Email Locket
              </span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                autoComplete="email"
                className="w-full rounded-[var(--radius-sm)] border border-[var(--os-border-default)] bg-[var(--os-surface-2)] px-3 py-2 text-sm text-[var(--os-text-primary)] outline-none focus:border-[var(--os-accent)]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--os-text-primary)]">
                Mật khẩu Locket
              </span>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="w-full rounded-[var(--radius-sm)] border border-[var(--os-border-default)] bg-[var(--os-surface-2)] px-3 py-2 pr-9 text-sm text-[var(--os-text-primary)] outline-none focus:border-[var(--os-accent)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="os-focus-ring absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--os-text-muted)] hover:text-[var(--os-text-primary)] cursor-pointer"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </label>
          </div>

          <StreakTimePicker value={scheduleTime} onChange={setScheduleTime} />

          <label className="flex items-start gap-2.5 text-xs text-[var(--os-text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={savePassword}
              onChange={(e) => setSavePassword(e.target.checked)}
              className="mt-0.5 rounded border-[var(--os-border-default)]"
            />
            <span>
              Lưu kèm mật khẩu (mã hóa AES-256-GCM) để tự đăng nhập lại nếu Refresh Token hết hạn.
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--os-border-subtle)] pt-4">
            {errorMessage ? (
              <div
                role="alert"
                className="w-full rounded-[var(--radius-sm)] border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-500"
              >
                {errorMessage}
              </div>
            ) : null}
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--os-text-muted)]">
              <KeyRound size={13} className="text-amber-500" aria-hidden="true" />
              Mật khẩu chỉ truyền qua HTTPS để xác thực & mã hóa trước khi lưu lên Firebase.
            </span>

            <Button
              type="submit"
              icon={<Lock size={14} />}
              disabled={submitting}
              className="w-full sm:w-auto"
            >
              {submitting ? 'Đang xác thực & mã hóa...' : 'Đăng nhập & Lưu lên Firebase'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

function LocketStreakTool({ embedded = false }) {
  const [isOpen, setIsOpen] = useState(false);

  if (embedded) {
    return <LocketStreakWorkspace embedded />;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="os-card os-card-interactive os-focus-ring w-full p-5 text-left cursor-pointer"
        aria-label="Mở Locket Auto Streak"
      >
        <div className="flex items-center gap-3">
          <span className="locket-gold-pill flex size-10 items-center justify-center rounded-[var(--radius-sm)]">
            <ToolEmblem variant="fb-osint" size={20} />
          </span>
          <div>
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-500">
              Google Drive Queue · Firestore Sync
            </span>
            <h3 className="text-base font-bold text-[var(--os-text-primary)]">
              Locket Auto Streak
            </h3>
          </div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[var(--os-text-secondary)]">
          Lưu link thư mục Google Drive lên Firestore để tự động đăng mỗi ngày 1 tấm ảnh theo thứ tự hoặc dùng Thẻ Check-in WindHub.
        </p>
      </button>

      <Modal
        open={isOpen}
        onClose={() => setIsOpen(false)}
        size="xl"
        subtitle="WINDOS EXTENSION"
        title="Locket Auto Streak"
      >
        <LocketStreakWorkspace />
      </Modal>
    </>
  );
}

LocketStreakTool.tool = { id: 'locket-streak-auto', Component: LocketStreakTool };
export default LocketStreakTool;
