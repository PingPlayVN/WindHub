import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  QrCode,
  RefreshCw,
  Send,
  Server,
  ShieldCheck,
  Trash2,
  UserCheck,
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

function getVietnameseWeekdayToday() {
  const wd = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    weekday: 'short',
  }).format(new Date());
  const map = {
    Mon: 'THỨ 2',
    Tue: 'THỨ 3',
    Wed: 'THỨ 4',
    Thu: 'THỨ 5',
    Fri: 'THỨ 6',
    Sat: 'THỨ 7',
    Sun: 'CHỦ NHẬT',
  };
  return map[wd] || 'HÔM NAY';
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

function StreakTimePicker({ value, onChange, label = 'Giờ hẹn giữ chuỗi hằng ngày' }) {
  const { hour, minute } = parseHHMM(value);

  const adjustHour = (delta) => onChange(formatHHMM(hour + delta, minute));
  const adjustMinute = (delta) => onChange(formatHHMM(hour, minute + delta));

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--os-border-default)] bg-[var(--os-surface-2)]/80 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[var(--os-text-primary)]">
          <Clock3 size={14} className="shrink-0 text-amber-500" />
          <span className="truncate">{label}</span>
        </span>
        <span className="shrink-0 whitespace-nowrap rounded-full border border-amber-500/30 bg-amber-500/12 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-500">
          GMT+7 · VN
        </span>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--os-border-subtle)] bg-[var(--os-surface-1)] px-3 py-2.5">
        {/* Hour control */}
        <div className="flex items-center gap-2">
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={() => adjustHour(1)}
              className="rounded p-0.5 text-[var(--os-text-muted)] hover:bg-[var(--os-surface-2)] hover:text-[var(--os-text-primary)] cursor-pointer"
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
              className="rounded p-0.5 text-[var(--os-text-muted)] hover:bg-[var(--os-surface-2)] hover:text-[var(--os-text-primary)] cursor-pointer"
              aria-label="Giảm giờ"
            >
              <ChevronDown size={15} />
            </button>
          </div>

          <span className="font-mono text-2xl font-extrabold text-amber-500">:</span>

          {/* Minute control */}
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={() => adjustMinute(5)}
              className="rounded p-0.5 text-[var(--os-text-muted)] hover:bg-[var(--os-surface-2)] hover:text-[var(--os-text-primary)] cursor-pointer"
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
              className="rounded p-0.5 text-[var(--os-text-muted)] hover:bg-[var(--os-surface-2)] hover:text-[var(--os-text-primary)] cursor-pointer"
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

      {/* Quick preset chips */}
      <div className="flex flex-wrap gap-1.5">
        {PRESET_TIMES.map((preset) => {
          const active = value === preset;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => onChange(preset)}
              className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                active
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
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

function WindHubStreakTicketPreview({ username, displayName, scheduleTime, streakCount, siteUrl }) {
  const handle = `@${(username || displayName || 'windhub_user').replace(/^@+/, '')}`;
  const weekday = getVietnameseWeekdayToday();
  const safeStreak = Math.max(1, Number(streakCount) || 1);
  const host = getDisplayHost(siteUrl);

  return (
    <div className="rounded-2xl bg-gradient-to-br from-[#FBECE1] via-[#F6DFCF] to-[#F2D1BE] p-2.5 sm:p-3.5 text-[#231B18] shadow-inner select-none">
      <div className="overflow-hidden rounded-2xl bg-white shadow-md">
        {/* Dark striped header */}
        <div
          className="flex items-center justify-between gap-2 px-3.5 sm:px-4 py-2.5 sm:py-3 text-white"
          style={{
            backgroundImage:
              'repeating-linear-gradient(125deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 8px, transparent 8px, transparent 16px), linear-gradient(135deg, #2D1912, #21110C)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-b from-[#FFD24C] to-[#F0A51A] text-[#2A1710]">
              <Flame size={17} fill="currentColor" />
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

        {/* Body */}
        <div className="px-4 py-3.5 space-y-3">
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

          <div className="grid grid-cols-3 gap-1.5 sm:gap-2 rounded-xl border border-[#F1E4DC] bg-[#FCF7F4] px-2.5 sm:px-3 py-2 text-[10px]">
            <div className="min-w-0">
              <span className="block truncate font-bold uppercase tracking-wide text-[#8C7E76]">
                Tài khoản
              </span>
              <strong className="mt-0.5 block truncate text-[11px] sm:text-xs text-[#2A201D]">
                {handle}
              </strong>
            </div>
            <div className="min-w-0">
              <span className="block truncate font-bold uppercase tracking-wide text-[#8C7E76]">
                Chuỗi
              </span>
              <strong className="mt-0.5 inline-flex items-center gap-1 text-[11px] sm:text-xs text-[#2A201D]">
                <Flame size={12} className="shrink-0 text-[#F29C1F]" fill="currentColor" />
                <span className="truncate">{safeStreak} ngày</span>
              </strong>
            </div>
            <div className="min-w-0">
              <span className="block truncate font-bold uppercase tracking-wide text-[#8C7E76]">
                Khung giờ
              </span>
              <strong className="mt-0.5 block font-mono text-[11px] sm:text-xs text-[#2A201D]">
                {scheduleTime}
              </strong>
            </div>
          </div>
        </div>

        {/* Perforation */}
        <div className="relative flex items-center">
          <span className="-ml-2 size-4 rounded-full bg-[#F6DFCF]" />
          <div className="flex-1 border-t-2 border-dashed border-[#E4CFC3]" />
          <span className="-mr-2 size-4 rounded-full bg-[#F2D1BE]" />
        </div>

        {/* Footer stub */}
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0 space-y-0.5">
            <span className="block text-[9px] font-extrabold uppercase tracking-wider text-[#DA6A38]">
              TỰ ĐỘNG GIỮ CHUỖI MIỄN PHÍ
            </span>
            <strong className="block truncate text-sm font-extrabold text-[#1F1815]">{host}</strong>
            <span className="block text-[10px] leading-snug text-[#5D514B]">
              Quét mã QR hoặc mở link để cài đặt cho tài khoản của bạn.
            </span>
          </div>

          <div className="shrink-0 text-center">
            <div className="flex size-12 items-center justify-center rounded-xl border border-[#F0E3DB] bg-white shadow-xs">
              <QrCode size={28} className="text-[#141110]" />
            </div>
            <span className="mt-0.5 block text-[8px] text-[#7E7068]">Quét để mở web</span>
          </div>
        </div>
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
  const [savingConfig, setSavingConfig] = useState(false);
  const [postingNow, setPostingNow] = useState(false);
  const [serverHealth, setServerHealth] = useState(null);

  const siteUrl = getCurrentSiteExtensionsUrl();

  const fetchStatus = useCallback(async () => {
    fetch(`${workerUrl}/health`, { method: 'GET' })
      .then((r) => (r.ok ? r.json() : null))
      .then((h) => {
        if (h?.configured) setServerHealth(h.configured);
      })
      .catch(() => {});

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
        setStreakEnabled(Boolean(json.account.streakEnabled));
        setScheduleTime(json.account.scheduleTime || '20:00');
        setIsPrivate(json.account.isPrivate !== false);
        setAutoDelete(Boolean(json.account.autoDelete));
      }
    } catch (err) {
      toast.error(err.message || 'Không kết nối được tới Locket Streak Worker.');
    } finally {
      setCheckingStatus(false);
    }
  }, [workerUrl]);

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
        setStreakEnabled(Boolean(json.account.streakEnabled));
        setScheduleTime(json.account.scheduleTime || '20:00');
        setIsPrivate(json.account.isPrivate !== false);
        setAutoDelete(Boolean(json.account.autoDelete));
      }
      setPassword('');
      setErrorMessage('');
      toast.success('Đăng nhập Locket thành công! Thông tin đã được mã hóa AES-256-GCM và lưu trên Firebase.');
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
      toast.success('Đã xóa thông tin Locket khỏi Firebase.');
    } catch (err) {
      toast.error(err?.message || 'Lỗi khi ngắt kết nối.');
    } finally {
      setDisconnecting(false);
    }
  };

  const handleSaveStreakConfig = async () => {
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
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json?.error || 'Không thể lưu cấu hình giữ chuỗi.');
      }
      setAccount(json.account || null);
      toast.success('Đã lưu cấu hình tự động giữ chuỗi!');
    } catch (err) {
      const msg = err?.message || 'Lỗi khi lưu cấu hình.';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setSavingConfig(false);
    }
  };

  const handlePostStreakNow = async () => {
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
        body: JSON.stringify({ siteUrl }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json?.error || 'Đăng thẻ giữ chuỗi thất bại.');
      }
      if (json.account) setAccount(json.account);
      if (json.usedFallbackBlackImage) {
        toast.warning(
          `Đã giữ chuỗi ngày ${json.yyyymmdd}, nhưng server đang dùng ảnh đen dự phòng vì thiếu thư viện render (${json.renderError || 'hãy đặt Build Command = npm install trên Render'}).`,
        );
      } else {
        toast.success(
          json.deletedAfterPost
            ? `Đã giữ chuỗi ngày ${json.yyyymmdd} bằng thẻ WindHub và tự xóa khỏi tường!`
            : `Đã đăng thẻ giữ chuỗi WindHub ngày ${json.yyyymmdd} thành công!`,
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

  return (
    <div className="space-y-3.5 sm:space-y-4">
      {/* Header / Compact Backend Endpoint Bar */}
      <div
        className={`rounded-[var(--radius-lg)] border border-[var(--os-border-default)] bg-[var(--os-surface-2)] ${
          embedded ? 'px-3.5 py-2.5' : 'p-4'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {embedded ? (
            <div className="flex min-w-0 items-center gap-2 text-xs text-[var(--os-text-secondary)]">
              <ShieldCheck size={15} className="shrink-0 text-amber-500" />
              <span className="truncate font-medium">
                Két mã hóa AES-256-GCM · Firebase Cloud
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-[var(--radius-sm)] border border-amber-500/30 bg-amber-500/15 text-amber-500">
                <Flame size={20} />
              </span>
              <div>
                <h3 className="text-sm font-bold text-[var(--os-text-primary)]">
                  Liên kết Locket & Giữ Chuỗi Tự Động
                </h3>
                <p className="text-xs text-[var(--os-text-secondary)]">
                  Xác thực qua Render Backend · Mã hóa AES-256-GCM lưu trên Firebase Firestore
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowWorkerConfig((prev) => !prev)}
            className="os-focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--os-border-default)] bg-[var(--os-surface-1)] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)] cursor-pointer"
          >
            <Server size={13} />
            <span>Backend URL</span>
          </button>
        </div>

        {showWorkerConfig && (
          <div className="mt-3 flex flex-col sm:flex-row gap-2 border-t border-[var(--os-border-subtle)] pt-3">
            <input
              type="url"
              value={workerUrl}
              onChange={(e) => setWorkerUrl(e.target.value)}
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
                fetchStatus();
              }}
            >
              Lưu & Kiểm tra
            </Button>
          </div>
        )}
      </div>

      {/* Step 1: WindHub Google Sign-In Gate */}
      {!user ? (
        <div className="rounded-[var(--radius-lg)] border border-amber-500/30 bg-amber-500/10 p-5 text-center space-y-3">
          <ShieldCheck size={28} className="mx-auto text-amber-500" />
          <div>
            <h4 className="text-sm font-bold text-[var(--os-text-primary)]">
              Đăng nhập WindHub để bảo vệ tài khoản Locket của bạn
            </h4>
            <p className="mt-1 text-xs text-[var(--os-text-secondary)]">
              Mỗi người dùng được định danh bằng Google UID riêng trên Firebase (`windhub1407`) để cô lập dữ liệu mã hóa.
            </p>
          </div>
          <Button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={signingInGoogle}
            className="mx-auto inline-flex items-center gap-2"
          >
            <LogIn size={15} />
            <span>{signingInGoogle ? 'Đang đăng nhập...' : 'Đăng nhập với Google'}</span>
          </Button>
        </div>
      ) : checkingStatus ? (
        <LoadingState label="Đang kiểm tra trạng thái liên kết Locket..." />
      ) : connected && account ? (
        /* Connected State — Clean non-nested mobile layout */
        <div className="space-y-3.5 sm:rounded-[var(--radius-lg)] sm:border sm:border-emerald-500/30 sm:bg-emerald-500/[0.05] sm:p-5 sm:space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-emerald-500/25 bg-emerald-500/[0.06] p-3 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0">
            <div className="flex min-w-0 items-center gap-3">
              {account.avatarUrl ? (
                <img
                  src={account.avatarUrl}
                  alt={account.displayName || 'Locket Avatar'}
                  className="size-11 sm:size-12 shrink-0 rounded-full border-2 border-amber-400 object-cover"
                />
              ) : (
                <div className="flex size-11 sm:size-12 shrink-0 items-center justify-center rounded-full border-2 border-amber-400 bg-amber-500/15 text-amber-500 font-bold">
                  {(account.displayName || 'L')[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h4 className="truncate text-sm sm:text-base font-extrabold text-[var(--os-text-primary)]">
                    {account.displayName || 'Tài khoản Locket'}
                  </h4>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                    <CheckCircle2 size={11} />
                    <span>Đã mã hóa</span>
                  </span>
                </div>
                <p className="truncate font-mono text-xs text-[var(--os-text-secondary)]">
                  {account.username ? `@${account.username} · ` : ''}
                  {account.locketEmailMasked}
                </p>
              </div>
            </div>

            <div className="flex w-full sm:w-auto items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={fetchStatus}
                title="Tải lại trạng thái"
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
                {disconnecting ? 'Đang xóa...' : 'Ngắt kết nối'}
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            <div className="rounded-[var(--radius-sm)] border border-[var(--os-border-subtle)] bg-[var(--os-surface-1)] p-2.5 sm:p-3">
              <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[var(--os-text-muted)]">
                <Lock size={11} className="shrink-0" />
                <span className="truncate">Bảo mật</span>
              </span>
              <strong className="mt-1 block truncate font-mono text-[var(--os-text-primary)]">
                {account.encryptionAlgorithm || 'AES-256-GCM'}
              </strong>
            </div>

            <div className="rounded-[var(--radius-sm)] border border-[var(--os-border-subtle)] bg-[var(--os-surface-1)] p-2.5 sm:p-3">
              <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[var(--os-text-muted)]">
                <Clock3 size={11} className="shrink-0" />
                <span className="truncate">Giờ hẹn</span>
              </span>
              <strong className="mt-1 block truncate font-mono text-[var(--os-text-primary)]">
                {account.scheduleTime} (VN)
              </strong>
            </div>

            <div className="col-span-2 sm:col-span-1 rounded-[var(--radius-sm)] border border-[var(--os-border-subtle)] bg-[var(--os-surface-1)] p-2.5 sm:p-3">
              <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[var(--os-text-muted)]">
                <UserCheck size={11} className="shrink-0" />
                <span className="truncate">Locket UID</span>
              </span>
              <strong className="mt-1 block truncate font-mono text-[var(--os-text-primary)]">
                {account.locketUid}
              </strong>
            </div>
          </div>

          {/* WindHub Streak Ticket Preview & Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-start">
            <div className="lg:col-span-5">
              <WindHubStreakTicketPreview
                username={account.username}
                displayName={account.displayName}
                scheduleTime={scheduleTime}
                streakCount={account.lastStreakCount || 1}
                siteUrl={siteUrl}
              />
            </div>

            <div className="lg:col-span-7 rounded-[var(--radius-md)] border border-[var(--os-border-default)] bg-[var(--os-surface-1)] p-3.5 sm:p-4 space-y-3.5 sm:space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <div className="min-w-0">
                  <h5 className="text-sm font-bold text-[var(--os-text-primary)]">
                    Cấu hình Thẻ Giữ Chuỗi WindHub
                  </h5>
                  <p className="mt-0.5 text-xs text-[var(--os-text-secondary)]">
                    {account.lastStreakDateVN
                      ? `Giữ chuỗi gần nhất: ${account.lastStreakDateVN} (${account.lastPostStatus || 'ok'})`
                      : 'Chưa có lượt đăng giữ chuỗi nào từ WindHub.'}
                  </p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  icon={<Send size={14} />}
                  onClick={handlePostStreakNow}
                  disabled={postingNow}
                  className="w-full sm:w-auto shrink-0"
                >
                  {postingNow ? 'Đang tạo & đăng thẻ...' : 'Đăng giữ chuỗi ngay'}
                </Button>
              </div>

              {errorMessage ? (
                <div className="rounded-[var(--radius-sm)] border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
                  {errorMessage}
                </div>
              ) : null}

              {serverHealth && !serverHealth.rendererReady ? (
                <div className="rounded-[var(--radius-sm)] border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-600 dark:text-amber-300 space-y-1">
                  <div>
                    • <strong>Ảnh thẻ WindHub chưa render được trên Render:</strong> Vào Render Settings đổi <code>Build Command</code> thành <code>npm install</code> và Deploy lại. ({serverHealth.rendererError || 'thiếu @resvg/resvg-js / sharp'})
                  </div>
                </div>
              ) : null}

              <StreakTimePicker value={scheduleTime} onChange={setScheduleTime} />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <label className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--os-border-subtle)] bg-[var(--os-surface-2)]/60 px-3 py-2 text-xs text-[var(--os-text-primary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={streakEnabled}
                    onChange={(e) => setStreakEnabled(e.target.checked)}
                  />
                  <span>Tự động giữ chuỗi</span>
                </label>

                <label className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--os-border-subtle)] bg-[var(--os-surface-2)]/60 px-3 py-2 text-xs text-[var(--os-text-primary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isPrivate}
                    onChange={(e) => setIsPrivate(e.target.checked)}
                  />
                  <span>Chỉ mình tôi</span>
                </label>

                <label className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--os-border-subtle)] bg-[var(--os-surface-2)]/60 px-3 py-2 text-xs text-[var(--os-text-primary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoDelete}
                    onChange={(e) => setAutoDelete(e.target.checked)}
                  />
                  <span className="inline-flex items-center gap-1">
                    <Trash2 size={12} /> Tự xóa ảnh
                  </span>
                </label>
              </div>

              <div className="flex justify-end border-t border-[var(--os-border-subtle)] pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleSaveStreakConfig}
                  disabled={savingConfig}
                  className="w-full sm:w-auto"
                >
                  {savingConfig ? 'Đang lưu...' : 'Lưu cấu hình giữ chuỗi'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Login Form */
        <form
          onSubmit={handleLoginSubmit}
          className="rounded-[var(--radius-lg)] border border-[var(--os-border-default)] bg-[var(--os-surface-1)] p-5 space-y-4"
        >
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
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--os-text-muted)] hover:text-[var(--os-text-primary)] cursor-pointer"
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
              Lưu kèm mật khẩu (đã mã hóa AES-256-GCM) để tự đăng nhập lại nếu Refresh Token hết hạn.
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--os-border-subtle)] pt-4">
            {errorMessage ? (
              <div className="w-full rounded-[var(--radius-sm)] border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
                {errorMessage}
              </div>
            ) : null}
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--os-text-muted)]">
              <KeyRound size={13} className="text-amber-500" />
              Mật khẩu chỉ gửi qua HTTPS để xác thực & mã hóa trước khi ghi vào Firebase.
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
          <span className="flex size-10 items-center justify-center rounded-[var(--radius-sm)] border border-amber-500/30 bg-amber-500/12 text-amber-500">
            <ToolEmblem variant="fb-osint" size={20} />
          </span>
          <div>
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-500">
              Automation · Render & Firebase
            </span>
            <h3 className="text-base font-bold text-[var(--os-text-primary)]">
              Locket Auto Streak
            </h3>
          </div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[var(--os-text-secondary)]">
          Đăng nhập Locket, mã hóa AES-256-GCM và tự động đăng thẻ xác nhận WindHub đúng giờ để giữ chuỗi.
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
