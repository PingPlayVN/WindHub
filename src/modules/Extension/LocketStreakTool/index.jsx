import { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock3,
  Eye,
  EyeOff,
  Flame,
  FolderHeart,
  FolderSync,
  Image as ImageIcon,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Plus,
  QrCode,
  RefreshCw,
  Repeat,
  RotateCcw,
  Send,
  Server,
  ShieldCheck,
  Sparkles,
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
    dayNum: Number(parts.day || 1),
    monthNum: Number(parts.month || 1),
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

function getShortWeekdayLabel(weekdayEn) {
  const map = {
    Mon: 'T2',
    Tue: 'T3',
    Wed: 'T4',
    Thu: 'T5',
    Fri: 'T6',
    Sat: 'T7',
    Sun: 'CN',
  };
  return map[weekdayEn] || 'HN';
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
    badgeText: postedToday ? `Đã giữ hôm nay · Kế tiếp sau ${timeLabel}` : `Còn ${timeLabel} tới giờ đăng`,
    tone: postedToday ? 'success' : 'gold',
  };
}

function buildSevenDayStreakRibbon(nowMs, lastStreakDateVN, lastStreakCount) {
  const todayParts = getVnDateParts(nowMs);
  const streakLen = Math.max(0, Number(lastStreakCount) || 0);
  const days = [];

  for (let offset = 6; offset >= 0; offset -= 1) {
    const dayMs = nowMs - offset * 86_400_000;
    const parts = getVnDateParts(dayMs);
    const isToday = offset === 0;

    let isCompleted = false;
    if (streakLen > 0 && lastStreakDateVN) {
      if (lastStreakDateVN === todayParts.yyyymmdd) {
        isCompleted = offset < streakLen;
      } else {
        const yesterdayParts = getVnDateParts(nowMs - 86_400_000);
        if (lastStreakDateVN === yesterdayParts.yyyymmdd) {
          isCompleted = offset >= 1 && offset <= streakLen;
        }
      }
    }

    days.push({
      key: parts.yyyymmdd,
      shortDay: getShortWeekdayLabel(parts.weekdayEn),
      dayNum: parts.dayNum,
      isToday,
      isCompleted,
      needsTodayCheckIn: isToday && !isCompleted,
    });
  }

  return days;
}

/**
 * Dải Lịch Chuỗi 7 Ngày lấy cảm hứng từ Locket Calendar (viền vàng Locket cho ngày giữ chuỗi & dấu + hôm nay).
 */
function LocketSevenDayRibbon({ nowMs, lastStreakDateVN, lastStreakCount, scheduleTime }) {
  const days = buildSevenDayStreakRibbon(nowMs, lastStreakDateVN, lastStreakCount);

  return (
    <div className="rounded-[var(--radius-lg)] border border-[var(--os-border-default)] bg-[var(--os-surface-1)] p-3 sm:p-3.5">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--os-text-primary)]">
          <CalendarDays size={14} className="text-amber-500" aria-hidden="true" />
          <span>Nhịp chuỗi 7 ngày gần nhất</span>
        </span>
        <span className="font-mono text-[11px] text-[var(--os-text-muted)]">
          Hẹn hằng ngày · <strong className="text-[var(--os-text-primary)]">{scheduleTime}</strong>
        </span>
      </div>

      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {days.map((d) => (
          <div
            key={d.key}
            className={`relative flex flex-col items-center justify-between rounded-[var(--radius-sm)] px-1 py-2 text-center transition-colors select-none ${
              d.isCompleted
                ? 'border-2 border-amber-400 bg-amber-500/12 text-[var(--os-text-primary)] shadow-xs'
                : d.needsTodayCheckIn
                  ? 'border-2 border-dashed border-amber-400/80 bg-amber-500/[0.06] text-[var(--os-text-primary)]'
                  : 'border border-[var(--os-border-subtle)] bg-[var(--os-surface-2)]/70 text-[var(--os-text-muted)]'
            }`}
          >
            <span className="font-mono text-[10px] font-bold uppercase tracking-tight">
              {d.isToday ? 'H.Nay' : d.shortDay}
            </span>

            <span className="my-1 flex size-6 sm:size-7 items-center justify-center rounded-full">
              {d.isCompleted ? (
                <span className="locket-gold-pill flex size-6 sm:size-7 items-center justify-center rounded-full">
                  <Flame size={13} fill="currentColor" aria-hidden="true" />
                </span>
              ) : d.needsTodayCheckIn ? (
                <span className="flex size-6 sm:size-7 items-center justify-center rounded-full bg-amber-500/20 text-amber-500">
                  <Plus size={14} strokeWidth={3} aria-hidden="true" />
                </span>
              ) : (
                <span className="font-mono text-xs font-bold">{d.dayNum}</span>
              )}
            </span>

            <span className="font-mono text-[10px] font-semibold opacity-80">
              {d.isCompleted ? (
                <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-bold">
                  <Check size={10} strokeWidth={3} aria-hidden="true" />
                  {d.dayNum}
                </span>
              ) : (
                d.dayNum
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function StreakTimePicker({ value, onChange, label = 'Giờ hẹn giữ chuỗi hằng ngày' }) {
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
}

function WindHubStreakTicketPreview({ username, displayName, scheduleTime, streakCount, siteUrl, nowMs }) {
  const handle = `@${(username || displayName || 'windhub_user').replace(/^@+/, '')}`;
  const weekday = getVietnameseWeekday(nowMs);
  const safeStreak = Math.max(1, Number(streakCount) || 1);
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
              CHECK-IN #{safeStreak}
            </span>
          </div>

          <p className="text-xs leading-relaxed text-[#4B403B]">
            Tài khoản{' '}
            <span className="inline-block rounded-md bg-[#FCECE2] px-1.5 py-0.5 font-bold text-[#DE6B37]">
              {handle}
            </span>{' '}
            đã được duy trì chuỗi Locket cùng{' '}
            <span className="inline-block rounded-md bg-[#FCECE2] px-1.5 py-0.5 font-bold text-[#DE6B37]">
              WindHub
            </span>
          </p>

          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#F1E4DC] bg-[#FCF7F4] px-2.5 py-2 text-[10px]">
            <div className="min-w-0">
              <span className="block truncate font-bold uppercase tracking-wide text-[#8C7E76]">
                Tài khoản
              </span>
              <strong className="mt-0.5 block truncate text-[11px] text-[#2A201D]">{handle}</strong>
            </div>
            <div className="min-w-0">
              <span className="block truncate font-bold uppercase tracking-wide text-[#8C7E76]">
                Chuỗi
              </span>
              <strong className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#2A201D]">
                <Flame size={12} className="shrink-0 text-[#F29C1F]" fill="currentColor" />
                <span className="truncate">{safeStreak} ngày</span>
              </strong>
            </div>
            <div className="min-w-0">
              <span className="block truncate font-bold uppercase tracking-wide text-[#8C7E76]">
                Khung giờ
              </span>
              <strong className="mt-0.5 block font-mono text-[11px] text-[#2A201D]">
                {scheduleTime}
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
}

/**
 * Khung Locket Camera iOS 1:1 kèm Caption Pill lơ lửng & Nút bấm chụp Locket Shutter.
 */
function LocketViewfinderStage({
  photoSource,
  account,
  scheduleTime,
  siteUrl,
  nowMs,
  isPrivate,
  driveFiles,
  driveTotal,
  driveNextIndex,
  onChangeDriveIndex,
  driveOverlayMode,
  driveCaptionText,
  onPostNow,
  postingNow,
}) {
  const streakDisplay = Math.max(1, Number(account?.lastStreakCount) || 1);
  const totalCount = driveTotal || driveFiles.length || Number(account?.driveCachedTotal || 0);
  const safeIndex =
    driveFiles.length > 0
      ? Math.min(Math.max(0, driveNextIndex), driveFiles.length - 1)
      : Math.max(0, driveNextIndex);
  const activeDriveFile = driveFiles.length > 0 ? driveFiles[safeIndex] : null;
  const resolvedCaption = String(driveCaptionText || '')
    .replace(/\{streak\}/gi, String(streakDisplay))
    .trim();

  return (
    <div className="locket-viewfinder p-3 sm:p-4 text-white space-y-3">
      {/* Top iOS Locket Glass Pills */}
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

        <span className="locket-gold-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[11px] font-extrabold">
          <Flame size={12} fill="currentColor" aria-hidden="true" />
          <span>{streakDisplay} ngày</span>
        </span>
      </div>

      {/* Main 1:1 Locket Camera Frame or Ticket */}
      {photoSource === 'drive' ? (
        <div className="relative aspect-square w-full overflow-hidden rounded-[26px] sm:rounded-[30px] border border-white/15 bg-black/55 shadow-lg">
          {activeDriveFile ? (
            <img
              key={activeDriveFile.id}
              src={activeDriveFile.previewUrl}
              alt={`Ảnh sắp đăng: ${activeDriveFile.name}`}
              className="h-full w-full object-cover"
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 p-5 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-400/15 text-amber-300">
                <FolderHeart size={24} aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <p className="text-sm font-bold text-white">
                  {account?.driveFolderId
                    ? `Thư mục đã gắn (${totalCount || '?'} ảnh)`
                    : 'Chưa nạp ảnh xem trước từ Google Drive'}
                </p>
                <p className="text-xs leading-relaxed text-white/70">
                  Dán link thư mục Google Drive công khai bên phải rồi bấm{' '}
                  <strong className="text-amber-300">Kiểm tra & Nạp ảnh</strong> để xem trước thứ tự đăng.
                </p>
              </div>
            </div>
          )}

          {/* Top-left file order chip inside camera frame */}
          {activeDriveFile ? (
            <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
              <span className="locket-glass-caption truncate rounded-full px-2.5 py-1 font-mono text-[10px] font-bold">
                #{safeIndex + 1}/{totalCount || driveFiles.length} · {activeDriveFile.name}
              </span>
            </div>
          ) : null}

          {/* Floating Locket Overlay Pill at bottom of square photo */}
          {driveOverlayMode === 'streak' ? (
            <div className="pointer-events-none absolute inset-x-3 bottom-3.5 flex justify-center">
              <span className="locket-gold-pill inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-black tracking-tight">
                <Flame size={16} fill="currentColor" aria-hidden="true" />
                <span>{streakDisplay}</span>
              </span>
            </div>
          ) : driveOverlayMode === 'caption' && resolvedCaption ? (
            <div className="pointer-events-none absolute inset-x-3 bottom-3.5 flex justify-center">
              <span className="locket-glass-caption max-w-full truncate rounded-full px-4 py-1.5 text-xs sm:text-sm font-bold">
                {resolvedCaption}
              </span>
            </div>
          ) : null}
        </div>
      ) : (
        <WindHubStreakTicketPreview
          username={account?.username}
          displayName={account?.displayName}
          scheduleTime={scheduleTime}
          streakCount={streakDisplay}
          siteUrl={siteUrl}
          nowMs={nowMs}
        />
      )}

      {/* Locket iOS Camera Action Row (Prev / Shutter Post Now / Next) */}
      <div className="flex items-center justify-between gap-2 pt-1">
        {photoSource === 'drive' && driveFiles.length > 1 ? (
          <button
            type="button"
            onClick={() =>
              onChangeDriveIndex((safeIndex - 1 + driveFiles.length) % driveFiles.length)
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
                ? 'Đang gửi lên Locket...'
                : photoSource === 'drive'
                  ? 'Đăng tấm này ngay'
                  : 'Đăng giữ chuỗi ngay'}
            </span>
          </span>
        </button>

        {photoSource === 'drive' && driveFiles.length > 1 ? (
          <button
            type="button"
            onClick={() => onChangeDriveIndex((safeIndex + 1) % driveFiles.length)}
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
}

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

  // Google Drive Sequential Photo Queue State
  const [photoSource, setPhotoSource] = useState('ticket'); // 'ticket' | 'drive'
  const [driveFolderUrl, setDriveFolderUrl] = useState('');
  const [driveNextIndex, setDriveNextIndex] = useState(0);
  const [driveWhenFinished, setDriveWhenFinished] = useState('loop'); // 'loop' | 'ticket'
  const [driveOverlayMode, setDriveOverlayMode] = useState('streak'); // 'streak' | 'caption' | 'none'
  const [driveCaptionText, setDriveCaptionText] = useState('');
  const [driveFiles, setDriveFiles] = useState([]);
  const [driveTotal, setDriveTotal] = useState(0);
  const [inspectingDrive, setInspectingDrive] = useState(false);
  const [driveInspectError, setDriveInspectError] = useState('');

  const [savingConfig, setSavingConfig] = useState(false);
  const [postingNow, setPostingNow] = useState(false);
  const [serverHealth, setServerHealth] = useState(null);

  const siteUrl = getCurrentSiteExtensionsUrl();

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  const inspectDriveFolder = useCallback(
    async (targetUrl, { silent = false } = {}) => {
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
          body: JSON.stringify({ driveFolderUrl: cleaned }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.ok) {
          throw new Error(json?.error || 'Không đọc được thư mục Google Drive.');
        }
        setDriveFiles(Array.isArray(json.files) ? json.files : []);
        setDriveTotal(Number(json.totalImages || 0));
        if (json.folderUrl) {
          setDriveFolderUrl(json.folderUrl);
        }
        if (!silent) {
          if (json.totalImages > 0) {
            toast.success(`Đã tìm thấy ${json.totalImages} ảnh theo thứ tự trong thư mục Google Drive!`);
          } else {
            toast.warning('Thư mục hợp lệ nhưng chưa có ảnh nào bên trong.');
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
    [workerUrl],
  );

  const applyAccountToState = useCallback(
    (acc) => {
      if (!acc) return;
      setStreakEnabled(Boolean(acc.streakEnabled));
      setScheduleTime(acc.scheduleTime || '20:00');
      setIsPrivate(acc.isPrivate !== false);
      setAutoDelete(Boolean(acc.autoDelete));
      setPhotoSource(acc.photoSource === 'drive' ? 'drive' : 'ticket');
      setDriveFolderUrl(acc.driveFolderUrl || '');
      setDriveNextIndex(Math.max(0, Number(acc.driveNextIndex || 0)));
      setDriveWhenFinished(acc.driveWhenFinished === 'ticket' ? 'ticket' : 'loop');
      setDriveOverlayMode(
        ['streak', 'caption', 'none'].includes(acc.driveOverlayMode)
          ? acc.driveOverlayMode
          : 'streak',
      );
      setDriveCaptionText(acc.driveCaptionText || '');
      setDriveTotal(Math.max(0, Number(acc.driveCachedTotal || 0)));

      if (acc.driveFolderUrl) {
        void inspectDriveFolder(acc.driveFolderUrl, { silent: true });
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
          driveOverlayMode,
          driveCaptionText,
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
          ? 'Đã lưu lịch đăng ảnh tự động từ Google Drive!'
          : 'Đã lưu cấu hình tự động giữ chuỗi!',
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
          driveOverlayMode,
          driveCaptionText,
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
          `📸 Đã đăng ảnh "${f.name}" (#${f.index + 1}/${f.total}) từ Google Drive lên Locket!`,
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
                Két mã hóa AES-256-GCM · Google Drive & Thẻ WindHub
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
                  Đăng ảnh tuần tự từ Google Drive hoặc Thẻ WindHub · Mã hóa AES-256-GCM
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
              Tự động đăng mỗi ngày 1 tấm ảnh theo thứ tự từ thư mục Google Drive cá nhân hoặc Thẻ Check-in WindHub. Mọi thông tin xác thực được khóa riêng bằng AES-256-GCM.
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
        <LoadingState label="Đang đồng bộ trạng thái chuỗi Locket..." />
      ) : connected && account ? (
        <div className="space-y-3.5 sm:space-y-4">
          {/* 1. Locket Profile & Gold Streak Pill Bar */}
          <div className="rounded-[var(--radius-lg)] border border-[var(--os-border-default)] bg-[var(--os-surface-1)] p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="relative shrink-0">
                  {account.avatarUrl ? (
                    <img
                      src={account.avatarUrl}
                      alt={account.displayName || 'Locket Avatar'}
                      width={48}
                      height={48}
                      className="size-11 sm:size-12 rounded-full border-2 border-amber-400 object-cover shadow-sm"
                    />
                  ) : (
                    <div className="locket-gold-pill flex size-11 sm:size-12 items-center justify-center rounded-full text-base font-black">
                      {(account.displayName || 'L')[0].toUpperCase()}
                    </div>
                  )}
                  <span
                    className="absolute -right-0.5 -bottom-0.5 flex size-4 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-[var(--os-surface-1)]"
                    title="Đã mã hóa AES-256-GCM"
                  >
                    <Check size={10} strokeWidth={3} aria-hidden="true" />
                  </span>
                </div>

                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="truncate text-sm sm:text-base font-extrabold text-[var(--os-text-primary)]">
                      {account.displayName || 'Tài khoản Locket'}
                    </h4>
                    <span className="locket-gold-pill inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-black">
                      <Flame size={11} fill="currentColor" aria-hidden="true" />
                      <span>{Math.max(1, Number(account.lastStreakCount) || 1)} ngày</span>
                    </span>
                  </div>

                  <p className="truncate font-mono text-xs text-[var(--os-text-secondary)]">
                    {account.username ? `@${account.username} · ` : ''}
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

          {/* 2. Locket 7-Day Streak Calendar Ribbon */}
          <LocketSevenDayRibbon
            nowMs={nowMs}
            lastStreakDateVN={account.lastStreakDateVN}
            lastStreakCount={account.lastStreakCount}
            scheduleTime={scheduleTime}
          />

          {/* 3. Main Studio Split: Locket Viewfinder Stage + Source/Schedule Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-start">
            <div className="lg:col-span-5 space-y-2.5">
              <LocketViewfinderStage
                photoSource={photoSource}
                account={account}
                scheduleTime={scheduleTime}
                siteUrl={siteUrl}
                nowMs={nowMs}
                isPrivate={isPrivate}
                driveFiles={driveFiles}
                driveTotal={driveTotal}
                driveNextIndex={driveNextIndex}
                onChangeDriveIndex={setDriveNextIndex}
                driveOverlayMode={driveOverlayMode}
                driveCaptionText={driveCaptionText}
                onPostNow={handlePostStreakNow}
                postingNow={postingNow}
              />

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
                    Nguồn ảnh giữ chuỗi mỗi ngày
                  </span>
                  <span className="rounded-full bg-amber-500/12 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-600 dark:text-amber-300">
                    100% Free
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
                    onClick={() => setPhotoSource('ticket')}
                    className={`os-focus-ring flex items-center justify-center gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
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
                    onClick={() => setPhotoSource('drive')}
                    className={`os-focus-ring flex items-center justify-center gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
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
                        <span>Link thư mục Google Drive chứa ảnh</span>
                      </span>
                      {driveTotal > 0 ? (
                        <span className="font-mono text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                          {driveTotal} ảnh sẵn sàng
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
                        onClick={() => void inspectDriveFolder(driveFolderUrl)}
                        className="w-full sm:w-auto shrink-0"
                      >
                        {inspectingDrive ? 'Đang quét...' : 'Kiểm tra & Nạp ảnh'}
                      </Button>
                    </div>

                    <p className="text-[11px] leading-relaxed text-[var(--os-text-secondary)]">
                      Mở quyền thư mục trên Google Drive: <strong>Chia sẻ</strong> →{' '}
                      <strong>Bất kỳ ai có đường liên kết (Người xem)</strong>. Hệ thống tự xếp ảnh theo thứ tự tên file (<code>1.jpg</code>, <code>2.jpg</code>, …, <code>10.jpg</code>).
                    </p>
                  </div>

                  {driveInspectError ? (
                    <div
                      role="alert"
                      className="rounded-[var(--radius-sm)] border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-500"
                    >
                      {driveInspectError}
                    </div>
                  ) : null}

                  {/* Ordered Photo Filmstrip Queue */}
                  {driveFiles.length > 0 ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-[var(--os-text-primary)]">
                          Hàng đợi đăng tiếp từ:{' '}
                          <strong className="font-mono text-amber-600 dark:text-amber-400">
                            Ảnh #{Math.min(driveNextIndex + 1, driveTotal || driveFiles.length)}
                          </strong>
                        </span>
                        {driveNextIndex > 0 ? (
                          <button
                            type="button"
                            onClick={() => setDriveNextIndex(0)}
                            className="os-focus-ring inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 cursor-pointer"
                          >
                            <RotateCcw size={11} aria-hidden="true" />
                            <span>Đặt lại từ ảnh #1</span>
                          </button>
                        ) : null}
                      </div>

                      <div className="flex gap-2 overflow-x-auto pb-1.5 pt-0.5">
                        {driveFiles.map((file, idx) => {
                          const isNext = idx === driveNextIndex;
                          const isPostedBefore = idx < driveNextIndex;
                          return (
                            <button
                              key={file.id}
                              type="button"
                              onClick={() => setDriveNextIndex(idx)}
                              title={`Chọn đăng tiếp từ #${idx + 1}: ${file.name}`}
                              className={`os-focus-ring group relative size-16 sm:size-18 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border transition-all cursor-pointer ${
                                isNext
                                  ? 'border-2 border-amber-400 ring-2 ring-amber-400/40 scale-[1.02]'
                                  : isPostedBefore
                                    ? 'border-[var(--os-border-subtle)] opacity-55 hover:opacity-90'
                                    : 'border-[var(--os-border-default)] hover:border-amber-400/70'
                              }`}
                            >
                              <img
                                src={file.previewUrl}
                                alt={file.name}
                                width={72}
                                height={72}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                              <span
                                className={`absolute top-1 left-1 rounded px-1 py-0.2 font-mono text-[9px] font-black ${
                                  isNext
                                    ? 'locket-gold-pill'
                                    : 'bg-black/70 text-white'
                                }`}
                              >
                                {isNext ? 'TIẾP' : `#${idx + 1}`}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {/* Locket Overlay Badge Style */}
                  <div className="space-y-2">
                    <span className="block text-xs font-bold text-[var(--os-text-primary)]">
                      Nhãn hiển thị trên ảnh Locket
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: 'streak', label: 'Chuỗi Vàng', icon: Flame },
                        { id: 'caption', label: 'Caption chữ', icon: Sparkles },
                        { id: 'none', label: 'Ảnh trơn', icon: ImageIcon },
                      ].map((opt) => {
                        const IconComp = opt.icon;
                        const active = driveOverlayMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setDriveOverlayMode(opt.id)}
                            className={`os-focus-ring flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 py-2 text-[11px] font-bold transition-colors cursor-pointer ${
                              active
                                ? 'border-amber-500 bg-amber-500/15 text-[var(--os-text-primary)]'
                                : 'border-[var(--os-border-default)] bg-[var(--os-surface-1)] text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)]'
                            }`}
                          >
                            <IconComp size={13} className="shrink-0 text-amber-500" aria-hidden="true" />
                            <span className="truncate">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {driveOverlayMode === 'caption' ? (
                      <input
                        type="text"
                        maxLength={120}
                        value={driveCaptionText}
                        onChange={(e) => setDriveCaptionText(e.target.value)}
                        aria-label="Nội dung caption đính kèm ảnh Locket"
                        placeholder="Ví dụ: Kỷ niệm ngày #{streak} ✨ (dùng {streak} để chèn số ngày)"
                        className="w-full rounded-[var(--radius-sm)] border border-[var(--os-border-default)] bg-[var(--os-surface-1)] px-3 py-2 text-xs text-[var(--os-text-primary)] outline-none focus:border-amber-500"
                      />
                    ) : null}
                  </div>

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
                  {savingConfig ? 'Đang lưu...' : 'Lưu cấu hình giữ chuỗi'}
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
                <h4 className="text-sm font-extrabold text-white">
                  Liên kết tài khoản Locket
                </h4>
                <p className="text-xs text-white/75">
                  Hỗ trợ tự động đăng ảnh theo thứ tự từ Google Drive hoặc Thẻ Check-in WindHub.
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
              Google Drive Queue · AES-256-GCM
            </span>
            <h3 className="text-base font-bold text-[var(--os-text-primary)]">
              Locket Auto Streak
            </h3>
          </div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[var(--os-text-secondary)]">
          Tự động giữ chuỗi Locket mỗi ngày bằng hàng đợi ảnh theo thứ tự từ thư mục Google Drive hoặc Thẻ Check-in WindHub.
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
