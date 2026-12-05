import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock3,
  Copy,
  Crown,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, EmptyState, LoadingState } from '@/components/os';
import { ToolEmblem } from '@/components/studio/StudioPrimitives';
import { auth } from '@/services/firebase';
import { useAuthStore } from '@/store/useAuthStore';

const WORKER_STORAGE_KEY = 'windhub_locket_worker_url';
const DIRECT_SESSION_KEY = 'windhub_locket_celeb_direct_session';
const DEFAULT_WORKER_URL =
  import.meta.env.VITE_LOCKET_STREAK_WORKER_URL || 'https://locketwindhub-backend.onrender.com';

function getWorkerBaseUrl() {
  if (typeof window === 'undefined') return DEFAULT_WORKER_URL;
  const saved = window.localStorage.getItem(WORKER_STORAGE_KEY);
  return (saved && saved.trim() ? saved.trim() : DEFAULT_WORKER_URL).replace(/\/+$/, '');
}

function readDirectSession() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(DIRECT_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveDirectSession(session) {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.sessionStorage.removeItem(DIRECT_SESSION_KEY);
    } else {
      window.sessionStorage.setItem(DIRECT_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota errors
  }
}

const DIRECTORY_FILTERS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'hasSlot', label: 'Còn slot' },
  { id: 'friends', label: 'Đã kết bạn' },
  { id: 'waitlist', label: 'Đang xếp hàng' },
  { id: 'waitaccept', label: 'Chờ duyệt' },
  { id: 'noSlot', label: 'Hết slot' },
];

function CelebrityCard({ item, busyUid, onAddFriend }) {
  const isBusy = busyUid === item.uid;
  const status = item.friendshipStatus || 'none';
  const hasMax = item.maxFriends > 0;
  const isFull = hasMax && item.friendCount >= item.maxFriends;
  const percent = hasMax ? Math.min(100, Math.round((item.friendCount / item.maxFriends) * 100)) : 0;

  const copyProfileLink = () => {
    const link = item.profileUrl || `https://locket.cam/${item.username || item.uid}`;
    navigator.clipboard?.writeText(link);
    toast.success(`Đã sao chép ${link}`);
  };

  const initials = (item.displayName || item.username || 'L').slice(0, 2).toUpperCase();

  return (
    <article className="os-card flex flex-col justify-between gap-3 rounded-[22px] border border-[var(--os-border-default)] bg-[var(--os-surface-1)] p-3.5 sm:p-4 transition-all hover:border-emerald-500/35">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {/* Avatar + Gold / Celebrity Verified Ring */}
          <div className="relative size-12 shrink-0">
            {item.avatarUrl ? (
              <img
                src={item.avatarUrl}
                alt={item.displayName}
                loading="lazy"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                className="size-12 rounded-full border-2 border-amber-400 object-cover p-0.5 bg-[var(--os-surface-2)]"
              />
            ) : (
              <div className="flex size-12 items-center justify-center rounded-full border-2 border-amber-400 bg-gradient-to-br from-amber-500/20 to-emerald-500/20 font-display text-sm font-extrabold text-[var(--os-text-primary)]">
                {initials}
              </div>
            )}
            <span
              title={item.badge === 'locket_gold' ? 'Locket Gold' : 'Locket Celebrity'}
              className="absolute -bottom-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full border border-[var(--os-surface-1)] bg-amber-400 text-slate-950 shadow-xs"
            >
              {item.badge === 'locket_gold' ? <Crown size={11} /> : <Star size={11} fill="currentColor" />}
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="truncate text-sm font-extrabold text-[var(--os-text-primary)]">
                {item.displayName}
              </h3>
            </div>

            {item.username ? (
              <button
                type="button"
                onClick={copyProfileLink}
                title="Nhấn để sao chép liên kết locket.cam"
                className="inline-flex max-w-full items-center gap-1 truncate font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                <span className="truncate">@{item.username}</span>
                <Copy size={11} className="shrink-0 opacity-70" />
              </button>
            ) : (
              <span className="block truncate font-mono text-[11px] text-[var(--os-text-muted)]">
                UID: {item.uid.slice(0, 12)}…
              </span>
            )}

            {item.note && item.note !== item.displayName && (
              <p className="mt-0.5 truncate text-[11px] text-[var(--os-text-muted)]">{item.note}</p>
            )}
          </div>
        </div>

        {/* Friendship Status / Action Button */}
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {status === 'friends' ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              <UserCheck size={13} />
              <span>Bạn bè</span>
            </span>
          ) : status === 'follower-waitlist' ? (
            <button
              type="button"
              disabled={isFull || isBusy}
              onClick={() => onAddFriend(item)}
              className={`os-focus-ring inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                isFull
                  ? 'border border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300 cursor-default'
                  : 'bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer'
              }`}
            >
              <Clock3 size={12} />
              <span>{isFull ? 'Đang xếp hàng' : 'Gửi lại'}</span>
            </button>
          ) : status === 'outgoing-follow-request' ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/12 px-2.5 py-1 text-[11px] font-bold text-sky-700 dark:text-sky-300">
              <Clock3 size={12} />
              <span>Chờ duyệt</span>
            </span>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onAddFriend(item)}
              className={`os-focus-ring inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-extrabold transition-all cursor-pointer active:scale-95 ${
                isFull
                  ? 'border border-[var(--os-border-default)] bg-[var(--os-surface-2)] text-[var(--os-text-secondary)] hover:border-amber-500/40'
                  : 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-xs'
              }`}
            >
              <UserPlus size={13} />
              <span>{isBusy ? 'Đang gửi…' : isFull ? 'Xếp hàng' : 'Kết bạn'}</span>
            </button>
          )}

          <a
            href={item.inviteUrl || item.profileUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--os-text-muted)] hover:text-[var(--os-accent)]"
          >
            <span>Mở link Locket</span>
            <ExternalLink size={10} />
          </a>
        </div>
      </div>

      {/* Slot Capacity Bar */}
      {hasMax ? (
        <div className="space-y-1 pt-0.5">
          <div className="flex items-center justify-between font-mono text-[11px]">
            <span className="text-[var(--os-text-secondary)]">
              Slot bạn bè:{' '}
              <strong className="text-[var(--os-text-primary)]">
                {item.friendCount.toLocaleString()}
              </strong>{' '}
              / {item.maxFriends.toLocaleString()}
            </span>
            <span
              className={`font-bold ${
                isFull ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {isFull ? 'Đầy slot' : `Còn ${(item.maxFriends - item.friendCount).toLocaleString()} chỗ`}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--os-surface-3)]">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                isFull ? 'bg-rose-500' : percent > 88 ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
      ) : null}
    </article>
  );
}

export default function LocketCelebrityTool() {
  const { user: windhubUser } = useAuthStore();

  const [mode, setMode] = useState('my-celebs'); // 'my-celebs' | 'directory' | 'lookup'
  const [linkedAccount, setLinkedAccount] = useState(null);
  const [directSession, setDirectSession] = useState(() => readDirectSession());
  const [checkingStatus, setCheckingStatus] = useState(true);

  // Quick Direct Login Form
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showManualLogin, setShowManualLogin] = useState(false);

  // Account Scan State
  const [ownerSummary, setOwnerSummary] = useState(null);
  const [myCelebrities, setMyCelebrities] = useState([]);
  const [scanningMyCelebs, setScanningMyCelebs] = useState(false);
  const [mySearch, setMySearch] = useState('');

  // Public Directory State
  const [directoryItems, setDirectoryItems] = useState([]);
  const [totalCatalog, setTotalCatalog] = useState(0);
  const [directoryFromFirestore, setDirectoryFromFirestore] = useState(false);
  const [loadingDirectory, setLoadingDirectory] = useState(false);
  const [syncingFirestore, setSyncingFirestore] = useState(false);
  const [dirFilter, setDirFilter] = useState('all');
  const [dirSearch, setDirSearch] = useState('');

  // Lookup State
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState(null);

  const [busyUid, setBusyUid] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const getAuthHeadersAndBody = useCallback(
    async (extraBody = {}) => {
      const headers = { 'Content-Type': 'application/json' };
      const body = { ...extraBody };

      if (auth?.currentUser) {
        const token = await auth.currentUser.getIdToken();
        headers.Authorization = `Bearer ${token}`;
      }

      if (directSession?.locketRefreshToken) {
        body.locketRefreshToken = directSession.locketRefreshToken;
      }

      return { headers, body };
    },
    [directSession]
  );

  const runAccountScan = useCallback(
    async (overrideCreds = null) => {
      setScanningMyCelebs(true);
      setErrorMessage('');
      try {
        const base = getWorkerBaseUrl();
        let headers = { 'Content-Type': 'application/json' };
        let body = {};

        if (overrideCreds?.email && overrideCreds?.password) {
          body = { email: overrideCreds.email.trim(), password: overrideCreds.password };
        } else {
          const resolved = await getAuthHeadersAndBody();
          headers = resolved.headers;
          body = resolved.body;
        }

        const res = await fetch(`${base}/api/locket/celebrities/scan`, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.ok) {
          throw new Error(json.error || `Không thể quét tài khoản Locket (${res.status}).`);
        }

        if (json.locketRefreshToken) {
          const nextDirect = {
            locketRefreshToken: json.locketRefreshToken,
            username: json.owner?.username || '',
            displayName: json.owner?.displayName || overrideCreds?.email || 'Tài khoản Locket',
          };
          setDirectSession(nextDirect);
          saveDirectSession(nextDirect);
          setShowManualLogin(false);
          setPassword('');
        }

        setOwnerSummary(json.owner || null);
        setMyCelebrities(Array.isArray(json.celebrities) ? json.celebrities : []);
        if (Number(json.autoSavedToFirestore) > 0) {
          toast.success(
            `Đã tự động lưu thêm ${json.autoSavedToFirestore} Celebrity mới vào Firestore!`
          );
        }
      } catch (err) {
        setErrorMessage(err?.message || 'Lỗi kết nối máy chủ Locket.');
      } finally {
        setScanningMyCelebs(false);
      }
    },
    [getAuthHeadersAndBody]
  );

  // Check linked WindHub Locket status on mount & load Firestore catalog
  const loadFirestoreCatalogSnapshot = useCallback(async (forceRefresh = false) => {
    setLoadingDirectory(true);
    try {
      const qs = forceRefresh ? '?refresh=1' : '';
      const res = await fetch(`${getWorkerBaseUrl()}/api/locket/celebrities/catalog${qs}`);
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.ok && Array.isArray(json.items)) {
        setDirectoryItems(json.items);
        setTotalCatalog(Number(json.totalCatalog || json.items.length || 0));
        setDirectoryFromFirestore(Boolean(json.fromFirestore));
      }
    } catch {
      // Silent fallback until manual refresh
    } finally {
      setLoadingDirectory(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function checkInitialConnection() {
      setCheckingStatus(true);
      try {
        if (directSession?.locketRefreshToken) {
          await runAccountScan();
          return;
        }
        if (auth?.currentUser) {
          const token = await auth.currentUser.getIdToken();
          const res = await fetch(`${getWorkerBaseUrl()}/api/locket/status`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          const json = await res.json().catch(() => null);
          if (!cancelled && json?.connected && json?.account) {
            setLinkedAccount(json.account);
            await runAccountScan();
            return;
          }
        }
        if (!cancelled) {
          setMode('directory');
          await loadFirestoreCatalogSnapshot(false);
        }
      } catch {
        // Ignore silent status check errors
      } finally {
        if (!cancelled) setCheckingStatus(false);
      }
    }
    checkInitialConnection();
    return () => {
      cancelled = true;
    };
  }, [windhubUser?.uid, directSession?.locketRefreshToken, runAccountScan, loadFirestoreCatalogSnapshot]);

  const loadDirectory = useCallback(
    async (forceRefresh = false) => {
      const hasSession = Boolean(directSession?.locketRefreshToken || linkedAccount);
      if (!hasSession) {
        await loadFirestoreCatalogSnapshot(forceRefresh);
        return;
      }
      setLoadingDirectory(true);
      setErrorMessage('');
      try {
        const { headers, body } = await getAuthHeadersAndBody({ limit: 112, forceRefresh });
        const res = await fetch(`${getWorkerBaseUrl()}/api/locket/celebrities/directory`, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.ok) {
          throw new Error(json.error || 'Không thể tải danh bạ Celebrity.');
        }
        setDirectoryItems(Array.isArray(json.items) ? json.items : []);
        setTotalCatalog(Number(json.totalCatalog || json.items?.length || 0));
        setDirectoryFromFirestore(Boolean(json.fromFirestore));
      } catch (err) {
        setErrorMessage(err?.message || 'Không thể tải danh bạ Celebrity.');
      } finally {
        setLoadingDirectory(false);
      }
    },
    [directSession?.locketRefreshToken, linkedAccount, getAuthHeadersAndBody, loadFirestoreCatalogSnapshot]
  );

  const handleSyncFirestore = async () => {
    setSyncingFirestore(true);
    setErrorMessage('');
    try {
      const { headers } = await getAuthHeadersAndBody();
      const res = await fetch(`${getWorkerBaseUrl()}/api/locket/celebrities/sync-firestore`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ force: true }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Không thể đồng bộ lên Firestore.');
      }
      if (json.fromFirestore) {
        toast.success(
          `Đã đẩy ${json.syncedCount || json.totalCatalog} Celebrity lên Firestore (${json.projectId || 'windhub1407'}/${json.collection || 'locket_celebrities'}).`
        );
      } else {
        toast.info('Máy chủ chưa bật Service Account, đang sử dụng danh bạ dự phòng nội bộ.');
      }
      await loadDirectory(true);
    } catch (err) {
      toast.error(err?.message || 'Đồng bộ Firestore thất bại.');
    } finally {
      setSyncingFirestore(false);
    }
  };

  const handleSwitchMode = (nextMode) => {
    setMode(nextMode);
    if (nextMode === 'directory' && directoryItems.length === 0 && !loadingDirectory) {
      loadDirectory(false);
    }
  };

  const handleDirectLoginSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      toast.warning('Vui lòng nhập đầy đủ Email và Mật khẩu Locket.');
      return;
    }
    await runAccountScan({ email, password });
  };

  const handleDisconnectDirect = () => {
    setDirectSession(null);
    saveDirectSession(null);
    setOwnerSummary(null);
    setMyCelebrities([]);
    setDirectoryItems([]);
    toast.info('Đã thoát phiên Locket tạm thời.');
  };

  const handleLookupSubmit = async (e) => {
    e.preventDefault();
    if (!lookupQuery.trim()) return;
    setLookupLoading(true);
    setErrorMessage('');
    try {
      const { headers, body } = await getAuthHeadersAndBody({ query: lookupQuery.trim() });
      const res = await fetch(`${getWorkerBaseUrl()}/api/locket/celebrities/lookup`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Không tìm thấy tài khoản này.');
      }
      setLookupResult(json.user);
    } catch (err) {
      setLookupResult(null);
      toast.error(err?.message || 'Tra cứu thất bại.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleAddFriend = async (celeb) => {
    if (!celeb?.uid) return;
    const hasSession = Boolean(directSession?.locketRefreshToken || linkedAccount);
    if (!hasSession) {
      toast.info(
        'Đang mở liên kết mời Locket trực tiếp. Đăng nhập Locket phía trên nếu muốn gửi kết bạn 1 chạm!'
      );
      window.open(celeb.inviteUrl || celeb.profileUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    setBusyUid(celeb.uid);
    try {
      const { headers, body } = await getAuthHeadersAndBody({
        targetUid: celeb.uid,
        username: celeb.username || '',
        inviteToken: celeb.inviteToken || '',
      });
      const res = await fetch(`${getWorkerBaseUrl()}/api/locket/celebrities/add-friend`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Không thể gửi yêu cầu kết bạn.');
      }

      const updatedUser = json.user || {
        ...celeb,
        friendshipStatus: json.friendshipStatus || celeb.friendshipStatus,
      };

      setMyCelebrities((prev) =>
        prev.map((item) => (item.uid === celeb.uid ? { ...item, ...updatedUser } : item))
      );
      setDirectoryItems((prev) =>
        prev.map((item) => (item.uid === celeb.uid ? { ...item, ...updatedUser } : item))
      );
      if (lookupResult?.uid === celeb.uid) {
        setLookupResult((prev) => (prev ? { ...prev, ...updatedUser } : prev));
      }

      if (json.requestSent) {
        toast.success(`Đã gửi yêu cầu kết bạn tới ${celeb.displayName}!`);
      } else {
        toast.info(
          `Locket yêu cầu xác nhận qua liên kết mời cho @${celeb.username || celeb.displayName}. Đang mở liên kết Locket...`
        );
        window.open(json.inviteUrl || celeb.inviteUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      toast.error(err?.message || 'Lỗi gửi kết bạn.');
    } finally {
      setBusyUid('');
    }
  };

  const handleExportMyCelebrities = (format = 'json') => {
    if (!myCelebrities.length) {
      toast.warning('Chưa có dữ liệu Celebrity để xuất.');
      return;
    }
    let content;
    let mime = 'application/json;charset=utf-8';
    let ext = 'json';

    if (format === 'csv') {
      mime = 'text/csv;charset=utf-8';
      ext = 'csv';
      const header = ['UID', 'Username', 'DisplayName', 'Status', 'Friends', 'MaxFriends', 'ProfileURL'];
      const rows = myCelebrities.map((c) => [
        c.uid,
        c.username,
        `"${String(c.displayName || '').replace(/"/g, '""')}"`,
        c.friendshipStatus,
        c.friendCount,
        c.maxFriends,
        c.profileUrl,
      ]);
      content = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    } else {
      content = JSON.stringify(myCelebrities, null, 2);
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `locket-celebrities-${ownerSummary?.username || 'account'}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Đã tải xuống tệp .${ext.toUpperCase()}`);
  };

  const filteredMyCelebrities = useMemo(() => {
    const q = mySearch.trim().toLowerCase();
    if (!q) return myCelebrities;
    return myCelebrities.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        c.uid.toLowerCase().includes(q)
    );
  }, [myCelebrities, mySearch]);

  const categorizedDirectory = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    const base = !q
      ? directoryItems
      : directoryItems.filter(
          (c) =>
            c.displayName.toLowerCase().includes(q) ||
            c.username.toLowerCase().includes(q) ||
            (c.note || '').toLowerCase().includes(q)
        );

    return {
      all: base,
      hasSlot: base.filter((u) => u.hasSlot && u.friendshipStatus !== 'friends'),
      friends: base.filter((u) => u.friendshipStatus === 'friends'),
      waitlist: base.filter((u) => u.friendshipStatus === 'follower-waitlist'),
      waitaccept: base.filter((u) => u.friendshipStatus === 'outgoing-follow-request'),
      noSlot: base.filter((u) => !u.hasSlot),
    };
  }, [directoryItems, dirSearch]);

  const hasActiveSession = Boolean(directSession?.locketRefreshToken || linkedAccount);

  if (checkingStatus) {
    return <LoadingState label="Đang kiểm tra kết nối tài khoản Locket..." />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {/* 1. TOP ACCOUNT STATUS / LOGIN BAR */}
      <section className="os-card rounded-[24px] border border-emerald-500/25 bg-gradient-to-br from-emerald-500/[0.08] via-[var(--os-surface-1)] to-[var(--os-surface-1)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <ToolEmblem variant="locket-celeb" size={20} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-extrabold text-[var(--os-text-primary)]">
                  {ownerSummary?.displayName ||
                    directSession?.displayName ||
                    linkedAccount?.displayName ||
                    'Locket Celebrity Scanner'}
                </h3>
                {hasActiveSession && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 size={11} />
                    <span>
                      {directSession ? 'Phiên trực tiếp' : 'Đồng bộ từ WindHub Vault'}
                    </span>
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-[var(--os-text-secondary)]">
                {ownerSummary?.username
                  ? `@${ownerSummary.username} · Tổng ${ownerSummary.totalFriends} bạn bè · ${ownerSummary.celebrityCount} Celebrity`
                  : hasActiveSession
                    ? 'Tài khoản đã sẵn sàng quét danh sách Celebrity & gửi lời mời kết bạn.'
                    : 'Đăng nhập tài khoản Locket bên dưới để trích xuất danh sách Celebrity đang kết bạn.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasActiveSession && (
              <Button
                variant="secondary"
                size="sm"
                icon={<RefreshCw size={14} className={scanningMyCelebs ? 'animate-spin' : ''} />}
                disabled={scanningMyCelebs}
                onClick={() => runAccountScan()}
              >
                Quét lại
              </Button>
            )}

            {directSession ? (
              <Button
                variant="ghost"
                size="sm"
                icon={<LogOut size={14} />}
                onClick={handleDisconnectDirect}
              >
                Đổi tài khoản
              </Button>
            ) : hasActiveSession ? (
              <Button
                variant="ghost"
                size="sm"
                icon={<LogIn size={14} />}
                onClick={() => setShowManualLogin((v) => !v)}
              >
                {showManualLogin ? 'Ẩn đăng nhập khác' : 'Quét tài khoản khác'}
              </Button>
            ) : null}
          </div>
        </div>

        {/* Inline Direct Locket Login Form (when not connected or switching accounts) */}
        {(!hasActiveSession || showManualLogin) && (
          <form
            onSubmit={handleDirectLoginSubmit}
            className="mt-4 grid grid-cols-1 gap-2.5 border-t border-[var(--os-border-subtle)] pt-4 sm:grid-cols-12"
          >
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email tài khoản Locket..."
              aria-label="Email Locket"
              className="os-focus-ring sm:col-span-5 h-10 rounded-xl border border-[var(--os-border-default)] bg-[var(--os-surface-2)] px-3.5 text-xs sm:text-sm text-[var(--os-text-primary)]"
            />
            <div className="relative sm:col-span-4">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mật khẩu Locket..."
                aria-label="Mật khẩu Locket"
                className="os-focus-ring h-10 w-full rounded-xl border border-[var(--os-border-default)] bg-[var(--os-surface-2)] pl-3.5 pr-9 text-xs sm:text-sm text-[var(--os-text-primary)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--os-text-muted)] hover:text-[var(--os-text-primary)] cursor-pointer"
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={scanningMyCelebs}
              icon={<Sparkles size={15} />}
              className="sm:col-span-3"
            >
              {scanningMyCelebs ? 'Đang quét…' : 'Đăng nhập & Quét'}
            </Button>
          </form>
        )}

        {errorMessage ? (
          <div className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-500">
            {errorMessage}
          </div>
        ) : null}
      </section>

      {/* 2. KPI SUMMARY METRICS WHEN SCANNED */}
      {ownerSummary && (
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
          <div className="os-card rounded-2xl p-3 sm:p-3.5">
            <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--os-text-muted)]">
              Tổng bạn bè
            </span>
            <p className="mt-1 font-display text-xl sm:text-2xl font-extrabold text-[var(--os-text-primary)]">
              {ownerSummary.totalFriends}
            </p>
          </div>
          <div className="os-card rounded-2xl border-emerald-500/25 bg-emerald-500/[0.06] p-3 sm:p-3.5">
            <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Celebrity đã kết bạn
            </span>
            <p className="mt-1 font-display text-xl sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {ownerSummary.celebrityCount}
            </p>
          </div>
          <div className="os-card rounded-2xl border-amber-500/25 bg-amber-500/[0.06] p-3 sm:p-3.5">
            <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Đang chờ / Xếp hàng
            </span>
            <p className="mt-1 font-display text-xl sm:text-2xl font-extrabold text-amber-600 dark:text-amber-400">
              {ownerSummary.pendingCelebrityCount}
            </p>
          </div>
        </div>
      )}

      {/* 3. MODE TABS */}
      {(hasActiveSession || directoryItems.length > 0 || mode === 'directory') && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Chế độ Celebrity"
              className="flex max-w-full items-center gap-1 overflow-x-auto no-scrollbar rounded-full border border-[var(--os-border-default)] bg-[var(--os-surface-2)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'my-celebs'}
                onClick={() => handleSwitchMode('my-celebs')}
                className={`os-focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                  mode === 'my-celebs'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)]'
                }`}
              >
                <Users size={13} />
                <span>Celebrity của bạn ({myCelebrities.length})</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mode === 'directory'}
                onClick={() => handleSwitchMode('directory')}
                className={`os-focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                  mode === 'directory'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)]'
                }`}
              >
                <Star size={13} />
                <span>Kho Celebrity công khai {totalCatalog ? `(${totalCatalog})` : ''}</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mode === 'lookup'}
                onClick={() => handleSwitchMode('lookup')}
                className={`os-focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                  mode === 'lookup'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)]'
                }`}
              >
                <Search size={13} />
                <span>Tìm & Kết bạn</span>
              </button>
            </div>

            {mode === 'my-celebs' && myCelebrities.length > 0 && (
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Download size={13} />}
                  onClick={() => handleExportMyCelebrities('csv')}
                >
                  Xuất CSV
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Download size={13} />}
                  onClick={() => handleExportMyCelebrities('json')}
                >
                  JSON
                </Button>
              </div>
            )}
          </div>

          {/* TAB 1: ACCOUNT'S CONNECTED CELEBRITIES */}
          {mode === 'my-celebs' && (
            <section className="space-y-3">
              {myCelebrities.length > 0 && (
                <div className="relative">
                  <Search
                    size={15}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--os-text-muted)]"
                  />
                  <input
                    type="search"
                    value={mySearch}
                    onChange={(e) => setMySearch(e.target.value)}
                    placeholder="Lọc trong danh sách Celebrity của bạn..."
                    className="os-focus-ring h-9.5 w-full rounded-full border border-[var(--os-border-default)] bg-[var(--os-surface-1)] pl-9.5 pr-4 text-xs font-medium text-[var(--os-text-primary)]"
                  />
                </div>
              )}

              {scanningMyCelebs ? (
                <LoadingState label="Đang quét danh sách bạn bè & trích xuất các tài khoản Celebrity..." />
              ) : filteredMyCelebrities.length > 0 ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {filteredMyCelebrities.map((celeb) => (
                    <CelebrityCard
                      key={celeb.uid}
                      item={celeb}
                      busyUid={busyUid}
                      onAddFriend={handleAddFriend}
                    />
                  ))}
                </div>
              ) : (
                <div className="os-card rounded-3xl p-6">
                  <EmptyState
                    compact
                    icon={<Star size={24} />}
                    title="Chưa phát hiện tài khoản Celebrity nào trong danh sách bạn bè"
                    description="Chuyển sang tab Kho Celebrity công khai để xem những ngôi sao đang còn trống slot và gửi kết bạn ngay."
                    action={
                      <Button variant="primary" size="sm" onClick={() => handleSwitchMode('directory')}>
                        Mở Kho Celebrity công khai
                      </Button>
                    }
                  />
                </div>
              )}
            </section>
          )}

          {/* TAB 2: GLOBAL PUBLIC CELEBRITY DIRECTORY */}
          {mode === 'directory' && (
            <section className="space-y-3">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                  {DIRECTORY_FILTERS.map((f) => {
                    const count = categorizedDirectory[f.id]?.length || 0;
                    const active = dirFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setDirFilter(f.id)}
                        className={`os-focus-ring shrink-0 rounded-full px-3 py-1 text-xs font-bold cursor-pointer transition-colors ${
                          active
                            ? 'bg-[var(--os-text-primary)] text-[var(--os-bg)]'
                            : 'border border-[var(--os-border-default)] bg-[var(--os-surface-1)] text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)]'
                        }`}
                      >
                        {f.label} ({count})
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {directoryFromFirestore && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      <Database size={12} />
                      <span>Firestore Cloud</span>
                    </span>
                  )}
                  <div className="relative flex-1 sm:w-52">
                    <Search
                      size={14}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--os-text-muted)]"
                    />
                    <input
                      type="search"
                      value={dirSearch}
                      onChange={(e) => setDirSearch(e.target.value)}
                      placeholder="Tìm nghệ sĩ, @username..."
                      className="os-focus-ring h-9 w-full rounded-full border border-[var(--os-border-default)] bg-[var(--os-surface-1)] pl-8.5 pr-3 text-xs text-[var(--os-text-primary)]"
                    />
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={syncingFirestore || loadingDirectory}
                    icon={<Database size={13} className={syncingFirestore ? 'animate-pulse' : ''} />}
                    onClick={handleSyncFirestore}
                  >
                    {syncingFirestore ? 'Đang lưu…' : 'Đồng bộ Firestore'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={loadingDirectory}
                    icon={<RefreshCw size={13} className={loadingDirectory ? 'animate-spin' : ''} />}
                    onClick={() => loadDirectory(true)}
                  >
                    Làm mới
                  </Button>
                </div>
              </div>

              {loadingDirectory ? (
                <LoadingState label="Đang tải danh bạ Celebrity & kiểm tra slot thời gian thực..." />
              ) : categorizedDirectory[dirFilter]?.length > 0 ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {categorizedDirectory[dirFilter].map((celeb) => (
                    <CelebrityCard
                      key={celeb.uid}
                      item={celeb}
                      busyUid={busyUid}
                      onAddFriend={handleAddFriend}
                    />
                  ))}
                </div>
              ) : (
                <div className="os-card rounded-3xl p-6">
                  <EmptyState
                    compact
                    icon={<Users size={22} />}
                    title="Không có Celebrity nào trong bộ lọc này"
                    description="Thử chuyển sang nhóm Tất cả hoặc xóa từ khóa tìm kiếm."
                  />
                </div>
              )}
            </section>
          )}

          {/* TAB 3: DIRECT USERNAME / LINK / UID LOOKUP */}
          {mode === 'lookup' && (
            <section className="space-y-4">
              <form
                onSubmit={handleLookupSubmit}
                className="os-card flex flex-col gap-2.5 rounded-2xl p-4 sm:flex-row"
              >
                <div className="relative flex-1">
                  <Search
                    size={15}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--os-text-muted)]"
                  />
                  <input
                    type="text"
                    value={lookupQuery}
                    onChange={(e) => setLookupQuery(e.target.value)}
                    placeholder="Nhập @username, link https://locket.cam/... hoặc UID 28 ký tự..."
                    className="os-focus-ring h-10.5 w-full rounded-xl border border-[var(--os-border-default)] bg-[var(--os-surface-2)] pl-9.5 pr-3.5 text-xs sm:text-sm text-[var(--os-text-primary)]"
                  />
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={lookupLoading || !lookupQuery.trim()}
                  icon={<Search size={15} />}
                >
                  {lookupLoading ? 'Đang tìm…' : 'Tra cứu hồ sơ'}
                </Button>
              </form>

              {lookupResult && (
                <div className="max-w-xl">
                  <CelebrityCard
                    item={lookupResult}
                    busyUid={busyUid}
                    onAddFriend={handleAddFriend}
                  />
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
