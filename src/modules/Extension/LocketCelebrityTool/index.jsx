import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Crown,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Inbox,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  Server,
  Settings2,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, EmptyState, LoadingState } from '@/components/os';
import { ToolEmblem } from '@/components/studio/StudioPrimitives';
import { isAdminEmail } from '@/services/auth';
import { auth } from '@/services/firebase';
import { useAuthStore } from '@/store/useAuthStore';

// Tách riêng hoàn toàn URL của Render Celebrity & Kết bạn khỏi Render Giữ Chuỗi
const CELEBRITY_WORKER_STORAGE_KEY = 'windhub_locket_celebrity_worker_url';
const STREAK_WORKER_STORAGE_KEY = 'windhub_locket_worker_url';
const DIRECT_SESSION_KEY = 'windhub_locket_celeb_direct_session';

const DEFAULT_CELEBRITY_WORKER_URL = (
  import.meta.env.VITE_LOCKET_CELEBRITY_WORKER_URL ||
  'https://locketwindhub-sendrequest-backend.onrender.com'
).replace(/\/+$/, '');
const DEFAULT_STREAK_WORKER_URL = (
  import.meta.env.VITE_LOCKET_STREAK_WORKER_URL || 'https://locketwindhub-backend.onrender.com'
).replace(/\/+$/, '');

function getCelebrityWorkerBaseUrl() {
  if (typeof window === 'undefined') return DEFAULT_CELEBRITY_WORKER_URL;
  const saved = window.localStorage.getItem(CELEBRITY_WORKER_STORAGE_KEY);
  return (saved && saved.trim() ? saved.trim() : DEFAULT_CELEBRITY_WORKER_URL).replace(/\/+$/, '');
}

function getStreakWorkerBaseUrl() {
  if (typeof window === 'undefined') return DEFAULT_STREAK_WORKER_URL;
  const saved = window.localStorage.getItem(STREAK_WORKER_STORAGE_KEY);
  return (saved && saved.trim() ? saved.trim() : DEFAULT_STREAK_WORKER_URL).replace(/\/+$/, '');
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
  { id: 'friends', label: 'Bạn bè' },
  { id: 'waitlist', label: 'Đang xếp hàng' },
  { id: 'waitaccept', label: 'Chờ duyệt' },
  { id: 'noSlot', label: 'Đầy slot' },
];

function CelebrityCard({ item, busyUid, onAddFriend }) {
  const status = item.friendshipStatus || 'none';
  const hasMax = item.maxFriends > 0;
  const isFull = hasMax && !item.hasSlot;
  const percent = hasMax ? item.slotPercent : 0;
  const isBusy = busyUid === item.uid;
  const initials = (item.displayName || item.username || 'L').slice(0, 2).toUpperCase();

  const handleCopyUsername = () => {
    const text = item.username ? `https://locket.cam/${item.username}` : item.inviteUrl;
    navigator.clipboard?.writeText(text);
    toast.success(`Đã sao chép liên kết của ${item.displayName}`);
  };

  return (
    <article className="os-card group relative flex flex-col justify-between gap-3 rounded-2xl p-3.5 sm:p-4 transition-all duration-200 hover:border-emerald-500/40">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative shrink-0">
            {item.avatarUrl ? (
              <img
                src={item.avatarUrl}
                alt={item.displayName}
                loading="lazy"
                className="size-12 rounded-full border-2 border-amber-400/70 object-cover bg-[var(--os-surface-2)]"
              />
            ) : (
              <div className="flex size-12 items-center justify-center rounded-full border-2 border-amber-400/60 bg-emerald-500/15 font-display text-sm font-extrabold text-emerald-600 dark:text-emerald-300">
                {initials}
              </div>
            )}
            {item.isCelebrity ? (
              <span
                title="Locket Celebrity"
                className="absolute -bottom-0.5 -right-0.5 flex size-4.5 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-xs"
              >
                <Crown size={10} strokeWidth={2.6} />
              </span>
            ) : null}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h4 className="truncate font-display text-sm font-extrabold text-[var(--os-text-primary)]">
                {item.displayName}
              </h4>
              {!item.isCelebrity && (
                <span className="rounded-full bg-[var(--os-surface-2)] px-2 py-0.5 text-[10px] font-semibold text-[var(--os-text-muted)]">
                  Cá nhân
                </span>
              )}
            </div>

            {item.username ? (
              <button
                type="button"
                onClick={handleCopyUsername}
                className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate font-mono text-xs text-[var(--os-text-secondary)] hover:text-emerald-500 cursor-pointer"
                title="Nhấn để sao chép liên kết locket.cam"
              >
                <span className="truncate">@{item.username}</span>
                <Copy size={11} className="shrink-0 opacity-70" />
              </button>
            ) : (
              <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--os-text-muted)]">
                UID: {item.uid.slice(0, 10)}…
              </p>
            )}

            {item.note && item.note !== item.displayName ? (
              <p className="mt-0.5 truncate text-[11px] text-[var(--os-text-muted)]">{item.note}</p>
            ) : null}
          </div>
        </div>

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
          ) : status === 'outgoing-follow-request' || status === 'outgoing-request' ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/12 px-2.5 py-1 text-[11px] font-bold text-sky-700 dark:text-sky-300">
              <Clock3 size={12} />
              <span>Đã gửi lời mời</span>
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
              {isFull
                ? 'Đầy slot'
                : `Còn ${(item.maxFriends - item.friendCount).toLocaleString()} chỗ`}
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

function FriendRequestRow({ item, direction, busyUid, onAccept, onDelete }) {
  const isBusy = busyUid === item.uid;
  const initials = (item.displayName || item.username || 'U').slice(0, 2).toUpperCase();

  return (
    <div className="os-card flex items-center justify-between gap-3 rounded-2xl p-3">
      <div className="flex min-w-0 items-center gap-3">
        {item.avatarUrl ? (
          <img
            src={item.avatarUrl}
            alt={item.displayName}
            loading="lazy"
            className="size-10 rounded-full object-cover bg-[var(--os-surface-2)]"
          />
        ) : (
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 font-display text-xs font-extrabold text-emerald-600 dark:text-emerald-300">
            {initials}
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate font-display text-xs sm:text-sm font-bold text-[var(--os-text-primary)]">
            {item.displayName}
          </p>
          <p className="truncate font-mono text-[11px] text-[var(--os-text-muted)]">
            {item.username ? `@${item.username}` : `UID: ${item.uid.slice(0, 12)}…`}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {direction === 'incoming' && (
          <Button
            variant="primary"
            size="sm"
            disabled={isBusy}
            icon={<Check size={13} />}
            onClick={() => onAccept(item)}
          >
            Chấp nhận
          </Button>
        )}
        <Button
          variant="secondary"
          size="sm"
          disabled={isBusy}
          icon={direction === 'incoming' ? <X size={13} /> : <UserMinus size={13} />}
          onClick={() => onDelete(item, direction)}
        >
          {direction === 'incoming' ? 'Từ chối' : 'Thu hồi'}
        </Button>
      </div>
    </div>
  );
}

export default function LocketCelebrityTool() {
  const { user: windhubUser, player, isAdmin } = useAuthStore();
  const hasAdminAccess = Boolean(
    isAdmin || isAdminEmail(windhubUser?.email || player?.email)
  );

  const [workerUrlInput, setWorkerUrlInput] = useState(() => getCelebrityWorkerBaseUrl());
  const [activeWorkerUrl, setActiveWorkerUrl] = useState(() => getCelebrityWorkerBaseUrl());
  const [showServerPanel, setShowServerPanel] = useState(() => !getCelebrityWorkerBaseUrl());
  const [appCheckStatus, setAppCheckStatus] = useState(null);
  const [deviceTokenInput, setDeviceTokenInput] = useState('');
  const [collabKeyInput, setCollabKeyInput] = useState('');
  const [savingDeviceToken, setSavingDeviceToken] = useState(false);

  const [mode, setMode] = useState('directory'); // 'my-celebs' | 'directory' | 'lookup' | 'requests'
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

  // Friend Requests State
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [outgoingRequests, setOutgoingRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(false);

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

  const fetchAppCheckHealth = useCallback(async (baseUrl) => {
    if (!baseUrl) {
      setAppCheckStatus(null);
      return;
    }
    try {
      const headers = {};
      if (auth?.currentUser) {
        const token = await auth.currentUser.getIdToken();
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(`${baseUrl}/api/appcheck/status`, { headers });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        setAppCheckStatus(json.appCheck);
      } else {
        setAppCheckStatus(null);
      }
    } catch {
      setAppCheckStatus(null);
    }
  }, []);

  const loadFirestoreCatalogSnapshot = useCallback(
    async (forceRefresh = false, customBase = activeWorkerUrl) => {
      if (!customBase) return;
      setLoadingDirectory(true);
      try {
        const headers = {};
        if (auth?.currentUser) {
          const token = await auth.currentUser.getIdToken();
          headers.Authorization = `Bearer ${token}`;
        }
        const qs = forceRefresh ? '?refresh=1' : '';
        const res = await fetch(`${customBase}/api/locket/celebrities/catalog${qs}`, { headers });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json.ok && Array.isArray(json.items)) {
          setDirectoryItems(json.items);
          setTotalCatalog(Number(json.totalCatalog || json.items.length || 0));
          setDirectoryFromFirestore(Boolean(json.fromFirestore));
        }
      } catch {
        // Silent until user configures server URL
      } finally {
        setLoadingDirectory(false);
      }
    },
    [activeWorkerUrl]
  );

  const runAccountScan = useCallback(
    async (overrideCreds = null, customBase = activeWorkerUrl) => {
      if (!customBase) {
        setShowServerPanel(true);
        toast.warning('Vui lòng nhập URL Render Celebrity riêng trước khi quét.');
        return;
      }
      setScanningMyCelebs(true);
      setErrorMessage('');
      try {
        let headers = { 'Content-Type': 'application/json' };
        let body = {};

        if (overrideCreds?.email && overrideCreds?.password) {
          if (auth?.currentUser) {
            const token = await auth.currentUser.getIdToken();
            headers.Authorization = `Bearer ${token}`;
          }
          body = { email: overrideCreds.email.trim(), password: overrideCreds.password };
        } else {
          const resolved = await getAuthHeadersAndBody();
          headers = resolved.headers;
          body = resolved.body;
        }

        const res = await fetch(`${customBase}/api/locket/celebrities/scan`, {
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
        setMode('my-celebs');
        if (Number(json.autoSavedToFirestore) > 0) {
          toast.success(
            `Đã tự động lưu thêm ${json.autoSavedToFirestore} Celebrity mới vào Firestore!`
          );
        }
      } catch (err) {
        setErrorMessage(err?.message || 'Lỗi kết nối máy chủ Celebrity.');
      } finally {
        setScanningMyCelebs(false);
      }
    },
    [activeWorkerUrl, getAuthHeadersAndBody]
  );

  useEffect(() => {
    if (!hasAdminAccess) {
      return undefined;
    }
    let cancelled = false;
    async function init() {
      setCheckingStatus(true);
      try {
        if (activeWorkerUrl) {
          fetchAppCheckHealth(activeWorkerUrl);
        }

        if (activeWorkerUrl && directSession?.locketRefreshToken) {
          await runAccountScan(null, activeWorkerUrl);
          return;
        }

        if (auth?.currentUser) {
          const token = await auth.currentUser.getIdToken();
          const streakRes = await fetch(`${getStreakWorkerBaseUrl()}/api/locket/status`, {
            headers: { Authorization: `Bearer ${token}` },
          }).catch(() => null);
          const streakJson = streakRes ? await streakRes.json().catch(() => null) : null;
          if (!cancelled && streakJson?.connected && streakJson?.account) {
            setLinkedAccount(streakJson.account);
            if (activeWorkerUrl) {
              await runAccountScan(null, activeWorkerUrl);
              return;
            }
          }
        }

        if (!cancelled && activeWorkerUrl) {
          setMode('directory');
          await loadFirestoreCatalogSnapshot(false, activeWorkerUrl);
        }
      } finally {
        if (!cancelled) setCheckingStatus(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [
    hasAdminAccess,
    windhubUser?.uid,
    activeWorkerUrl,
    directSession?.locketRefreshToken,
    fetchAppCheckHealth,
    runAccountScan,
    loadFirestoreCatalogSnapshot,
  ]);

  const handleSaveWorkerUrl = async (e) => {
    e.preventDefault();
    const cleaned = workerUrlInput.trim().replace(/\/+$/, '');
    if (cleaned) {
      window.localStorage.setItem(CELEBRITY_WORKER_STORAGE_KEY, cleaned);
    } else {
      window.localStorage.removeItem(CELEBRITY_WORKER_STORAGE_KEY);
    }
    const nextActive = cleaned || DEFAULT_CELEBRITY_WORKER_URL;
    setActiveWorkerUrl(nextActive);
    toast.success('Đã lưu địa chỉ máy chủ Render Celebrity riêng!');
    if (nextActive) {
      await fetchAppCheckHealth(nextActive);
      await loadFirestoreCatalogSnapshot(true, nextActive);
    }
  };

  const handleRegisterDeviceToken = async (e) => {
    e.preventDefault();
    if (!activeWorkerUrl) {
      toast.warning('Hãy lưu URL Render Celebrity trước.');
      return;
    }
    if (!deviceTokenInput.trim()) {
      toast.warning('Vui lòng dán chuỗi LOCKET_APP_CHECK_DEVICE_TOKEN.');
      return;
    }
    setSavingDeviceToken(true);
    try {
      const { headers } = await getAuthHeadersAndBody();
      if (collabKeyInput.trim()) {
        headers['X-Collab-Key'] = collabKeyInput.trim();
      }
      const res = await fetch(`${activeWorkerUrl}/api/appcheck/register`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ deviceToken: deviceTokenInput.trim(), verifyExchange: true }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Đổi thử AppCheck thất bại.');
      }
      toast.success('Đã xác thực Apple DeviceCheck & kích hoạt AppCheck thành công!');
      setDeviceTokenInput('');
      await fetchAppCheckHealth(activeWorkerUrl);
    } catch (err) {
      toast.error(err?.message || 'Không thể đăng ký DeviceCheck token.');
    } finally {
      setSavingDeviceToken(false);
    }
  };

  const loadDirectory = useCallback(
    async (forceRefresh = false) => {
      if (!activeWorkerUrl) {
        setShowServerPanel(true);
        return;
      }
      const hasSession = Boolean(directSession?.locketRefreshToken || linkedAccount);
      if (!hasSession) {
        await loadFirestoreCatalogSnapshot(forceRefresh, activeWorkerUrl);
        return;
      }
      setLoadingDirectory(true);
      setErrorMessage('');
      try {
        const { headers, body } = await getAuthHeadersAndBody({ limit: 112, forceRefresh });
        const res = await fetch(`${activeWorkerUrl}/api/locket/celebrities/directory`, {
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
    [
      activeWorkerUrl,
      directSession?.locketRefreshToken,
      linkedAccount,
      getAuthHeadersAndBody,
      loadFirestoreCatalogSnapshot,
    ]
  );

  const loadFriendRequests = useCallback(async () => {
    if (!activeWorkerUrl) return;
    setLoadingRequests(true);
    setErrorMessage('');
    try {
      const { headers, body } = await getAuthHeadersAndBody({ limit: 80 });
      const res = await fetch(`${activeWorkerUrl}/api/locket/friends/requests`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Không thể tải danh sách lời mời kết bạn.');
      }
      setIncomingRequests(Array.isArray(json.incoming) ? json.incoming : []);
      setOutgoingRequests(Array.isArray(json.outgoing) ? json.outgoing : []);
    } catch (err) {
      setErrorMessage(err?.message || 'Lỗi tải lời mời kết bạn.');
    } finally {
      setLoadingRequests(false);
    }
  }, [activeWorkerUrl, getAuthHeadersAndBody]);

  const handleSyncFirestore = async () => {
    if (!activeWorkerUrl) {
      setShowServerPanel(true);
      toast.warning('Vui lòng cấu hình URL Render Celebrity trước.');
      return;
    }
    setSyncingFirestore(true);
    setErrorMessage('');
    try {
      const { headers } = await getAuthHeadersAndBody();
      const res = await fetch(`${activeWorkerUrl}/api/locket/celebrities/sync-firestore`, {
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
          `Đã đồng bộ ${json.syncedCount || json.totalCatalog} Celebrity lên Firestore (${json.projectId || 'windhub1407'}).`
        );
      } else {
        toast.info('Máy chủ chưa bật FIREBASE_SERVICE_ACCOUNT_JSON.');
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
    if (
      nextMode === 'requests' &&
      (directSession?.locketRefreshToken || linkedAccount) &&
      !loadingRequests
    ) {
      loadFriendRequests();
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
    setIncomingRequests([]);
    setOutgoingRequests([]);
    toast.info('Đã thoát phiên Locket tạm thời.');
  };

  const handleLookupSubmit = async (e) => {
    e.preventDefault();
    if (!lookupQuery.trim() || !activeWorkerUrl) return;
    setLookupLoading(true);
    setErrorMessage('');
    try {
      const { headers, body } = await getAuthHeadersAndBody({ query: lookupQuery.trim() });
      const res = await fetch(`${activeWorkerUrl}/api/locket/celebrities/lookup`, {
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
    if (!hasSession || !activeWorkerUrl) {
      toast.info(
        'Đang mở liên kết mời Locket trực tiếp. Đăng nhập Locket phía trên để gửi kết bạn trực tiếp!'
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
        isCelebrity: Boolean(celeb.isCelebrity),
      });
      const res = await fetch(`${activeWorkerUrl}/api/locket/friends/send-request`, {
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
        toast.success(
          json.alreadyConnected
            ? `Bạn đã kết nối hoặc gửi lời mời tới ${celeb.displayName} trước đó.`
            : `Đã gửi lời mời kết bạn trực tiếp tới ${celeb.displayName}!`
        );
      } else if (json.appCheckRequired) {
        toast.warning(
          'Máy chủ chưa nạp LOCKET_APP_CHECK_DEVICE_TOKEN nên chuyển sang mở link mời Locket trực tiếp.'
        );
        window.open(json.inviteUrl || celeb.inviteUrl, '_blank', 'noopener,noreferrer');
      } else {
        toast.info(`Đang mở liên kết mời Locket cho @${celeb.username || celeb.displayName}...`);
        window.open(json.inviteUrl || celeb.inviteUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      toast.error(err?.message || 'Lỗi gửi kết bạn.');
    } finally {
      setBusyUid('');
    }
  };

  const handleAcceptRequest = async (item) => {
    if (!item?.uid || !activeWorkerUrl) return;
    setBusyUid(item.uid);
    try {
      const { headers, body } = await getAuthHeadersAndBody({ targetUid: item.uid });
      const res = await fetch(`${activeWorkerUrl}/api/locket/friends/accept`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Không thể chấp nhận lời mời.');
      }
      setIncomingRequests((prev) => prev.filter((r) => r.uid !== item.uid));
      toast.success(`Đã chấp nhận kết bạn với ${item.displayName}!`);
    } catch (err) {
      toast.error(err?.message || 'Chấp nhận kết bạn thất bại.');
    } finally {
      setBusyUid('');
    }
  };

  const handleDeleteRequest = async (item, direction) => {
    if (!item?.uid || !activeWorkerUrl) return;
    setBusyUid(item.uid);
    try {
      const { headers, body } = await getAuthHeadersAndBody({
        targetUids: [item.uid],
        direction,
      });
      const res = await fetch(`${activeWorkerUrl}/api/locket/friends/delete-requests`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Không thể xóa lời mời.');
      }
      if (direction === 'incoming') {
        setIncomingRequests((prev) => prev.filter((r) => r.uid !== item.uid));
        toast.success(`Đã từ chối lời mời của ${item.displayName}.`);
      } else {
        setOutgoingRequests((prev) => prev.filter((r) => r.uid !== item.uid));
        toast.success(`Đã thu hồi lời mời gửi tới ${item.displayName}.`);
      }
    } catch (err) {
      toast.error(err?.message || 'Xóa lời mời thất bại.');
    } finally {
      setBusyUid('');
    }
  };

  const handleClearAllRequests = async (direction) => {
    const list = direction === 'incoming' ? incomingRequests : outgoingRequests;
    if (!list.length || !activeWorkerUrl) return;
    setLoadingRequests(true);
    try {
      const { headers, body } = await getAuthHeadersAndBody({
        targetUids: list.map((i) => i.uid),
        direction,
      });
      const res = await fetch(`${activeWorkerUrl}/api/locket/friends/delete-requests`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Không thể dọn danh sách lời mời.');
      }
      if (direction === 'incoming') setIncomingRequests([]);
      else setOutgoingRequests([]);
      toast.success(`Đã dọn sạch ${json.deletedCount} lời mời!`);
    } catch (err) {
      toast.error(err?.message || 'Dọn lời mời thất bại.');
    } finally {
      setLoadingRequests(false);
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
      const header = [
        'UID',
        'Username',
        'DisplayName',
        'Status',
        'Friends',
        'MaxFriends',
        'ProfileURL',
      ];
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
    toast.success(`Đã xuất danh sách Celebrity (${ext.toUpperCase()})`);
  };

  const filteredMyCelebrities = useMemo(() => {
    const q = mySearch.trim().toLowerCase();
    if (!q) return myCelebrities;
    return myCelebrities.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        (c.note || '').toLowerCase().includes(q)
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
      waitaccept: base.filter(
        (u) =>
          u.friendshipStatus === 'outgoing-follow-request' ||
          u.friendshipStatus === 'outgoing-request'
      ),
      noSlot: base.filter((u) => !u.hasSlot),
    };
  }, [directoryItems, dirSearch]);

  const hasActiveSession = Boolean(directSession?.locketRefreshToken || linkedAccount);

  if (!hasAdminAccess) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <div className="os-card rounded-3xl p-6 sm:p-8">
          <EmptyState
            icon={<Lock size={28} />}
            title="Tiện ích tạm khóa — Chỉ dành cho Quản trị viên"
            description="Locket Celebrity Hub hiện đang được khóa giới hạn nội bộ. Chỉ tài khoản Quản trị viên WindHub mới có quyền truy cập."
          />
        </div>
      </div>
    );
  }

  if (checkingStatus) {
    return <LoadingState label="Đang khởi tạo hệ thống Celebrity & Kết bạn Locket..." />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {/* 1. TOP ACCOUNT & DEDICATED SERVER BAR */}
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
                    'Locket Celebrity & Friends Hub'}
                </h3>
                {hasActiveSession && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 size={11} />
                    <span>{directSession ? 'Phiên trực tiếp' : 'WindHub Vault'}</span>
                  </span>
                )}
                {appCheckStatus?.ready ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/12 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                    <ShieldCheck size={11} />
                    <span>AppCheck Sẵn sàng</span>
                  </span>
                ) : null}
              </div>
              <p className="truncate text-xs text-[var(--os-text-secondary)]">
                {ownerSummary?.username
                  ? `@${ownerSummary.username} · ${ownerSummary.totalFriends} bạn bè · ${ownerSummary.celebrityCount} Celebrity`
                  : activeWorkerUrl
                    ? `Render riêng: ${activeWorkerUrl.replace(/^https?:\/\//, '')}`
                    : 'Hãy gắn URL Render Free Tier thứ 2 (locket-celebrity-worker) bên dưới để chạy độc lập với Giữ Chuỗi.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<Settings2 size={14} />}
              onClick={() => setShowServerPanel((v) => !v)}
            >
              {showServerPanel ? 'Ẩn cấu hình Server' : 'Server & AppCheck'}
            </Button>

            {hasActiveSession && activeWorkerUrl && (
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

        {/* Dedicated Render Free Tier #2 & AppCheck Configuration Panel */}
        {showServerPanel && (
          <div className="mt-4 space-y-3 rounded-2xl border border-[var(--os-border-default)] bg-[var(--os-surface-2)] p-3.5">
            <form onSubmit={handleSaveWorkerUrl} className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--os-text-secondary)]">
                <Server size={13} className="text-emerald-500" />
                <span>URL Render Free Tier riêng cho Celebrity & Kết bạn (`locket-celebrity-worker`)</span>
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="url"
                  value={workerUrlInput}
                  onChange={(e) => setWorkerUrlInput(e.target.value)}
                  placeholder="https://windhub-locket-celebrity.onrender.com"
                  className="os-focus-ring h-9.5 flex-1 rounded-xl border border-[var(--os-border-default)] bg-[var(--os-surface-1)] px-3 text-xs font-mono text-[var(--os-text-primary)]"
                />
                <Button type="submit" variant="primary" size="sm">
                  Lưu URL Máy chủ
                </Button>
              </div>
            </form>

            <form
              onSubmit={handleRegisterDeviceToken}
              className="space-y-2 border-t border-[var(--os-border-subtle)] pt-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--os-text-secondary)]">
                  <KeyRound size={13} className="text-amber-500" />
                  <span>
                    Nạp nhanh `LOCKET_APP_CHECK_DEVICE_TOKEN` (lưu Firestore & tự đổi AppCheck mỗi 55 phút)
                  </span>
                </label>
                <span className="font-mono text-[10px] text-[var(--os-text-muted)]">
                  {appCheckStatus?.ready
                    ? 'Trạng thái: Đã kích hoạt DeviceCheck'
                    : 'Trạng thái: Chưa nạp DeviceCheck'}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input
                  type="password"
                  value={deviceTokenInput}
                  onChange={(e) => setDeviceTokenInput(e.target.value)}
                  placeholder="Dán chuỗi Base64 Apple DeviceCheck token..."
                  className="os-focus-ring sm:col-span-6 h-9 rounded-xl border border-[var(--os-border-default)] bg-[var(--os-surface-1)] px-3 text-xs font-mono text-[var(--os-text-primary)]"
                />
                <input
                  type="password"
                  value={collabKeyInput}
                  onChange={(e) => setCollabKeyInput(e.target.value)}
                  placeholder="X-Collab-Key (nếu có đặt)"
                  className="os-focus-ring sm:col-span-3 h-9 rounded-xl border border-[var(--os-border-default)] bg-[var(--os-surface-1)] px-3 text-xs font-mono text-[var(--os-text-primary)]"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  disabled={savingDeviceToken || !activeWorkerUrl}
                  className="sm:col-span-3"
                >
                  {savingDeviceToken ? 'Đang xác thực…' : 'Nạp DeviceToken'}
                </Button>
              </div>
            </form>
          </div>
        )}

        {/* Inline Direct Locket Login Form */}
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
              disabled={scanningMyCelebs || !activeWorkerUrl}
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

      {/* 2. KPI SUMMARY METRICS */}
      {ownerSummary && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          <div className="os-card rounded-2xl p-3">
            <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--os-text-muted)]">
              Tổng bạn bè
            </span>
            <p className="mt-1 font-display text-xl font-extrabold text-[var(--os-text-primary)]">
              {ownerSummary.totalFriends}
            </p>
          </div>
          <div className="os-card rounded-2xl border-emerald-500/25 bg-emerald-500/[0.06] p-3">
            <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Celebrity đã kết bạn
            </span>
            <p className="mt-1 font-display text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {ownerSummary.celebrityCount}
            </p>
          </div>
          <div className="os-card rounded-2xl border-amber-500/25 bg-amber-500/[0.06] p-3">
            <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Đang chờ / Xếp hàng
            </span>
            <p className="mt-1 font-display text-xl font-extrabold text-amber-600 dark:text-amber-400">
              {ownerSummary.pendingCelebrityCount}
            </p>
          </div>
          <div className="os-card rounded-2xl border-sky-500/25 bg-sky-500/[0.06] p-3">
            <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
              Lời mời kết bạn đến
            </span>
            <p className="mt-1 font-display text-xl font-extrabold text-sky-600 dark:text-sky-400">
              {ownerSummary.totalIncomingRequests ?? incomingRequests.length}
            </p>
          </div>
        </div>
      )}

      {/* 3. MODE TABS */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Chế độ Celebrity & Bạn bè"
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
            <span>Kho Celebrity {totalCatalog ? `(${totalCatalog})` : ''}</span>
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

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'requests'}
            onClick={() => handleSwitchMode('requests')}
            className={`os-focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
              mode === 'requests'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)]'
            }`}
          >
            <Inbox size={13} />
            <span>Lời mời kết bạn</span>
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
                title={
                  hasActiveSession
                    ? 'Chưa phát hiện tài khoản Celebrity nào trong danh sách bạn bè'
                    : 'Đăng nhập Locket để quét danh sách Celebrity của bạn'
                }
                description="Chuyển sang tab Kho Celebrity để xem những ngôi sao đang còn trống slot và gửi kết bạn ngay."
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleSwitchMode('directory')}
                  >
                    Mở Kho Celebrity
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
                disabled={syncingFirestore || loadingDirectory || !activeWorkerUrl}
                icon={<Database size={13} className={syncingFirestore ? 'animate-pulse' : ''} />}
                onClick={handleSyncFirestore}
              >
                {syncingFirestore ? 'Đang lưu…' : 'Đồng bộ Firestore'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={loadingDirectory || !activeWorkerUrl}
                icon={<RefreshCw size={13} className={loadingDirectory ? 'animate-spin' : ''} />}
                onClick={() => loadDirectory(true)}
              >
                Làm mới
              </Button>
            </div>
          </div>

          {!activeWorkerUrl ? (
            <div className="os-card rounded-3xl p-6">
              <EmptyState
                compact
                icon={<Server size={24} />}
                title="Chưa gắn địa chỉ Render Celebrity riêng"
                description="Hãy deploy thư mục locket-celebrity-worker lên Render Free Tier thứ 2 rồi dán URL vào mục Server & AppCheck ở phía trên."
                action={
                  <Button variant="primary" size="sm" onClick={() => setShowServerPanel(true)}>
                    Mở cài đặt URL Render
                  </Button>
                }
              />
            </div>
          ) : loadingDirectory ? (
            <LoadingState label="Đang tải danh bạ Celebrity từ Firestore & kiểm tra slot thời gian thực..." />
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

      {/* TAB 3: DIRECT USERNAME / LINK / UID LOOKUP & ADD FRIEND */}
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
                placeholder="Nhập @username, link https://locket.cam/..., link invites hoặc UID..."
                className="os-focus-ring h-10.5 w-full rounded-xl border border-[var(--os-border-default)] bg-[var(--os-surface-2)] pl-9.5 pr-3.5 text-xs sm:text-sm text-[var(--os-text-primary)]"
              />
            </div>
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={lookupLoading || !lookupQuery.trim() || !activeWorkerUrl || !hasActiveSession}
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

      {/* TAB 4: INCOMING & OUTGOING FRIEND REQUESTS MANAGER */}
      {mode === 'requests' && (
        <section className="space-y-4">
          {!hasActiveSession ? (
            <div className="os-card rounded-3xl p-6">
              <EmptyState
                compact
                icon={<Inbox size={24} />}
                title="Đăng nhập tài khoản Locket để quản lý lời mời kết bạn"
                description="Chấp nhận, từ chối lời mời kết bạn đến và thu hồi hàng loạt lời mời đã gửi không cần mở ứng dụng."
              />
            </div>
          ) : loadingRequests ? (
            <LoadingState label="Đang tải danh sách lời mời kết bạn đến & đi..." />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Incoming Requests */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="font-display text-xs sm:text-sm font-extrabold text-[var(--os-text-primary)]">
                    Lời mời kết bạn đến ({incomingRequests.length})
                  </h4>
                  <div className="flex items-center gap-1.5">
                    {incomingRequests.length > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<Trash2 size={13} />}
                        onClick={() => handleClearAllRequests('incoming')}
                      >
                        Từ chối hết
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<RefreshCw size={12} />}
                      onClick={loadFriendRequests}
                    >
                      Tải lại
                    </Button>
                  </div>
                </div>

                {incomingRequests.length > 0 ? (
                  <div className="space-y-2">
                    {incomingRequests.map((req) => (
                      <FriendRequestRow
                        key={req.uid}
                        item={req}
                        direction="incoming"
                        busyUid={busyUid}
                        onAccept={handleAcceptRequest}
                        onDelete={handleDeleteRequest}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="os-card rounded-2xl p-5 text-center text-xs text-[var(--os-text-muted)]">
                    Không có lời mời kết bạn đến nào đang chờ.
                  </div>
                )}
              </div>

              {/* Outgoing Requests */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="font-display text-xs sm:text-sm font-extrabold text-[var(--os-text-primary)]">
                    Lời mời đã gửi ({outgoingRequests.length})
                  </h4>
                  {outgoingRequests.length > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Trash2 size={13} />}
                      onClick={() => handleClearAllRequests('outgoing')}
                    >
                      Thu hồi hết
                    </Button>
                  )}
                </div>

                {outgoingRequests.length > 0 ? (
                  <div className="space-y-2">
                    {outgoingRequests.map((req) => (
                      <FriendRequestRow
                        key={req.uid}
                        item={req}
                        direction="outgoing"
                        busyUid={busyUid}
                        onAccept={handleAcceptRequest}
                        onDelete={handleDeleteRequest}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="os-card rounded-2xl p-5 text-center text-xs text-[var(--os-text-muted)]">
                    Chưa có lời mời đã gửi nào đang chờ phản hồi.
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
