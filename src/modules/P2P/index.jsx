import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Archive,
  Check,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileUp,
  FolderUp,
  Globe,
  Image as ImageIcon,
  Laptop,
  Lock,
  MessageSquare,
  QrCode,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import { Button, Card, EmptyState, GlassCard } from '@/components/os';
import AnimatedContent from '@/components/ui/AnimatedContent';
import WebRTCCore from './core/WebRTCCore.js';
import ManualPairingAdapter from './pairing/ManualPairingAdapter.js';
import { canTransitionPairing } from './pairing/PairingState.js';
import SignalingClient from './pairing/SignalingClient.js';
import TextTransfer from './transfers/TextTransfer.js';
import FileTransfer from './transfers/FileTransfer.js';
import { MAX_FILE_SIZE, MAX_TEXT_SIZE } from './transfers/protocol.js';
import { generateQrSvgDataUrl } from './utils/qrSvg.js';
import { buildStoreZipFile } from './utils/zipStore.js';

const connectionLabels = {
  idle: 'Sẵn sàng ghép nối',
  creating: 'Đang khởi tạo kênh',
  waiting: 'Đang chờ phản hồi',
  connecting: 'Đang thiết lập P2P',
  connected: 'Đã kết nối trực tiếp',
  disconnected: 'Đã ngắt kết nối',
  failed: 'Kết nối thất bại',
  closed: 'Đã đóng phiên',
};

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}

function formatSpeed(bytesPerSecond) {
  return `${formatBytes(bytesPerSecond)}/s`;
}

function formatTime(timestamp) {
  return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(timestamp);
}

function transferStatusLabel(status) {
  return ({
    preparing: 'Đang chờ thiết bị nhận',
    sending: 'Đang gửi',
    receiving: 'Đang nhận',
    sent: 'Đã gửi',
    received: 'Đã nhận',
    cancelled: 'Đã hủy',
    failed: 'Thất bại',
  })[status] || status;
}

function formatRemainingTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '';
  if (seconds < 60) return `Còn khoảng ${Math.ceil(seconds)} giây`;
  if (seconds < 3600) return `Còn khoảng ${Math.ceil(seconds / 60)} phút`;
  return `Còn khoảng ${Math.ceil(seconds / 3600)} giờ`;
}

function logP2PTiming(sessionId, event, durationMs = null) {
  if (!import.meta.env.DEV) return;
  console.info('[P2P timing]', {
    sessionId: sessionId || null,
    event,
    durationMs: Number.isFinite(durationMs) ? Math.round(durationMs) : null,
  });
}

function getP2PTimestamp() {
  return performance.now();
}

function getStableDeviceId() {
  const key = 'windhub-p2p-device-id';
  try {
    const storedId = window.localStorage.getItem(key);
    if (storedId) return storedId;
  } catch {
    // Continue with session storage when persistent storage is unavailable.
  }
  try {
    const storedId = window.sessionStorage.getItem(key);
    if (storedId) return storedId;
  } catch {
    // Use an in-memory identity when browser storage is disabled.
  }
  const nextId = crypto.randomUUID();
  try {
    window.localStorage.setItem(key, nextId);
  } catch {
    try {
      window.sessionStorage.setItem(key, nextId);
    } catch {
      return nextId;
    }
  }
  return nextId;
}

function cleanRoomCode(raw) {
  return String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '').trim().toUpperCase().slice(0, 24);
}

function generateRoomPin() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rnd = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(rnd, (b) => chars[b % chars.length]).join('');
}

function getInitialRoomCode() {
  try {
    const params = new URLSearchParams(window.location.search);
    return cleanRoomCode(params.get('room') || '');
  } catch {
    return '';
  }
}

const TEXT_PREVIEW_EXTS = new Set([
  'txt', 'json', 'csv', 'log', 'md', 'js', 'jsx', 'ts', 'tsx', 'rs', 'py', 'html', 'css', 'xml', 'svg', 'yaml', 'yml', 'toml', 'sql',
]);

function isTextPreviewable(fileName = '', mimeType = '') {
  if (String(mimeType).startsWith('text/') || mimeType === 'application/json') return true;
  const ext = String(fileName).split('.').pop()?.toLowerCase() || '';
  return TEXT_PREVIEW_EXTS.has(ext);
}

const URL_TOKEN_RE = /(https?:\/\/[^\s<>"']+)/gi;

function extractSafeUrls(raw = '') {
  const matches = String(raw || '').match(URL_TOKEN_RE) || [];
  const urls = [];
  for (const rawMatch of matches) {
    const cleaned = rawMatch.replace(/[.,;:!?)]+$/, '');
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        urls.push(parsed.href);
      }
    } catch {
      // ignore invalid URLs
    }
  }
  return [...new Set(urls)];
}

function renderTextWithLinks(raw = '') {
  const text = String(raw || '');
  if (!text) return null;
  const parts = text.split(URL_TOKEN_RE);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (/^https?:\/\//i.test(part)) {
      const trailing = part.match(/[.,;:!?)]+$/)?.[0] || '';
      const candidate = trailing ? part.slice(0, -trailing.length) : part;
      try {
        const parsed = new URL(candidate);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          return (
            <span key={idx}>
              <a
                href={parsed.href}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-[var(--os-accent)] underline-offset-2 font-semibold text-[var(--os-accent)] hover:opacity-85 break-all"
              >
                {candidate}
              </a>
              {trailing}
            </span>
          );
        }
      } catch {
        // fallback to plain text
      }
    }
    return <span key={idx}>{part}</span>;
  });
}

async function fileToQuickImageDataUrl(file) {
  if (file.size <= 650 * 1024 && /^image\/(png|jpeg|webp|gif)$/i.test(file.type || '')) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Không đọc được ảnh từ clipboard.'));
      reader.readAsDataURL(file);
    });
  }
  const bitmap = await createImageBitmap(file);
  try {
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, w, h);
    let dataUrl = canvas.toDataURL('image/webp', 0.85);
    if (dataUrl.length > 900 * 1024) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    }
    return dataUrl;
  } finally {
    bitmap.close();
  }
}

async function readDirectoryEntryFiles(entry, prefix = '') {
  if (!entry) return [];
  if (entry.isFile) {
    return new Promise((resolve) => {
      entry.file(
        (file) => resolve([{ file, relativePath: prefix ? `${prefix}/${file.name}` : file.name }]),
        () => resolve([]),
      );
    });
  }
  if (entry.isDirectory) {
    const reader = entry.createReader();
    const allEntries = [];
    const readBatch = () => new Promise((resolve) => {
      reader.readEntries((batch) => resolve(batch || []), () => resolve([]));
    });
    let batch = await readBatch();
    while (batch.length > 0) {
      allEntries.push(...batch);
      batch = await readBatch();
    }
    const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
    const nested = await Promise.all(allEntries.map((child) => readDirectoryEntryFiles(child, nextPrefix)));
    return nested.flat();
  }
  return [];
}

export default function P2P() {
  const sessionRef = useRef(null);
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);
  const objectUrlsRef = useRef([]);
  const lastPeerRef = useRef(null);
  const wakeLockRef = useRef(null);
  const signalingRef = useRef(null);
  const activePeerIdRef = useRef(null);
  const sessionIdRef = useRef(null);
  const requestIdRef = useRef(null);
  const initiatorIdRef = useRef(null);
  const queuedLocalCandidatesRef = useRef([]);
  const pairingStartedAtRef = useRef(null);
  const requestSentAtRef = useRef(null);
  const incomingRequestRef = useRef(null);
  const pairingStateRef = useRef('IDLE');
  const pairingTimerRef = useRef(null);
  const pairingTimeoutHandlerRef = useRef(() => {});
  const sessionGenerationRef = useRef(0);
  const timingRef = useRef({});
  const discoveryStartedAtRef = useRef(null);
  const discoveryLoggedRef = useRef(false);
  const [status, setStatus] = useState('idle');
  const [pairingState, setPairingState] = useState('IDLE');
  const [busy, setBusy] = useState(false);
  const [deviceId] = useState(getStableDeviceId);
  const [deviceName, setDeviceName] = useState(() => window.localStorage.getItem('windhub-p2p-device-name') || '');
  const [deviceNameInput, setDeviceNameInput] = useState(() => window.localStorage.getItem('windhub-p2p-device-name') || '');
  const [editingDeviceName, setEditingDeviceName] = useState(!window.localStorage.getItem('windhub-p2p-device-name'));
  const [roomCode, setRoomCode] = useState(getInitialRoomCode);
  const [roomInput, setRoomInput] = useState(getInitialRoomCode);
  const [showQrRoom, setShowQrRoom] = useState(false);
  const [roomCopied, setRoomCopied] = useState(false);
  const [signalingState, setSignalingState] = useState('offline');
  const [devices, setDevices] = useState([]);
  const [incomingRequest, setIncomingRequest] = useState(null);
  const [outgoingRequest, setOutgoingRequest] = useState(null);
  const [activePeer, setActivePeer] = useState(null);
  const [connectionStats, setConnectionStats] = useState(null);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('file');
  const [text, setText] = useState('');
  const [messages, setMessages] = useState([]);
  const [copiedMessageId, setCopiedMessageId] = useState(null);
  const [fileQueue, setFileQueue] = useState([]);
  const [enableCompression, setEnableCompression] = useState(true);
  const [previewFileId, setPreviewFileId] = useState(null);
  const [previewTextMap, setPreviewTextMap] = useState({});
  const [isDragging, setIsDragging] = useState(false);
  const [transfers, setTransfers] = useState([]);
  const [receivedFiles, setReceivedFiles] = useState([]);

  const clearPairingTimer = useCallback(() => {
    clearTimeout(pairingTimerRef.current);
    pairingTimerRef.current = null;
  }, []);

  const setPairingStage = useCallback((nextState, { timeoutMs = 0, onTimeout = null } = {}) => {
    const currentState = pairingStateRef.current;
    if (currentState !== nextState && !canTransitionPairing(currentState, nextState)) {
      if (import.meta.env.DEV) console.warn('[P2P pairing] Invalid state transition', { currentState, nextState });
      return false;
    }
    clearPairingTimer();
    pairingStateRef.current = nextState;
    setPairingState(nextState);
    if (timeoutMs > 0 && onTimeout) {
      const sessionId = sessionIdRef.current;
      pairingTimerRef.current = setTimeout(() => {
        pairingTimerRef.current = null;
        if (pairingStateRef.current === nextState && sessionIdRef.current === sessionId) onTimeout();
      }, timeoutMs);
    }
    return true;
  }, [clearPairingTimer]);

  const flushQueuedLocalCandidates = useCallback(() => {
    const targetId = activePeerIdRef.current;
    const currentSessionId = sessionIdRef.current;
    const client = signalingRef.current;
    if (!targetId || !currentSessionId || !client || client.socket?.readyState !== WebSocket.OPEN) {
      return;
    }
    while (queuedLocalCandidatesRef.current.length > 0) {
      const queuedCandidate = queuedLocalCandidatesRef.current[0];
      if (queuedCandidate.sessionId && queuedCandidate.sessionId !== currentSessionId) {
        queuedLocalCandidatesRef.current.shift();
        continue;
      }
      try {
        client.send({
          type: 'ice-candidate',
          targetId,
          sessionId: currentSessionId,
          candidate: queuedCandidate.candidate,
          usernameFragment: queuedCandidate.usernameFragment,
        });
      } catch (signalError) {
        setError(signalError.message || 'Không thể gửi ICE candidate qua signaling.');
        return;
      }
      queuedLocalCandidatesRef.current.shift();
    }
  }, []);

  const queueLocalIceCandidate = useCallback((candidate, usernameFragment) => {
    const nextSessionId = sessionIdRef.current;
    queuedLocalCandidatesRef.current.push({
      sessionId: nextSessionId,
      candidate: candidate ?? null,
      usernameFragment: usernameFragment || null,
    });
    flushQueuedLocalCandidates();
  }, [flushQueuedLocalCandidates]);

  const createSession = useCallback(() => {
    sessionGenerationRef.current += 1;
    const generation = sessionGenerationRef.current;
    sessionRef.current?.fileTransfer.close();
    sessionRef.current?.textTransfer.close();
    sessionRef.current?.pairing.close();
    sessionIdRef.current = null;
    queuedLocalCandidatesRef.current = [];

    const core = new WebRTCCore({
      onStateChange: (nextStatus) => {
        if (generation !== sessionGenerationRef.current) return;
        setStatus(nextStatus);
        if (nextStatus !== 'connected') setConnectionStats(null);
        if (nextStatus === 'connected' && pairingStateRef.current === 'NEGOTIATING') {
          setPairingStage('CONNECTED');
          const startedAt = pairingStartedAtRef.current;
          if (startedAt !== null && !timingRef.current.totalLogged) {
            timingRef.current.totalLogged = true;
            logP2PTiming(sessionIdRef.current, 'total-pairing', getP2PTimestamp() - startedAt);
          }
        }
      },
      onMessage: () => { },
      onSignal: (candidate, usernameFragment) => {
        if (generation !== sessionGenerationRef.current) return;
        const targetId = activePeerIdRef.current;
        if (!sessionIdRef.current || !targetId || !signalingRef.current) {
          queueLocalIceCandidate(candidate, usernameFragment);
          return;
        }
        try {
          signalingRef.current.send({
            type: 'ice-candidate',
            targetId,
            sessionId: sessionIdRef.current,
            candidate,
            usernameFragment,
          });
        } catch (signalError) {
          queueLocalIceCandidate(candidate, usernameFragment);
          setError(signalError.message || 'Không thể gửi ICE candidate qua signaling.');
        }
      },
      onError: (connectionError) => {
        if (generation === sessionGenerationRef.current) setError(connectionError.message || 'Không thể áp dụng ICE candidate.');
      },
      onTiming: (event, durationMs) => {
        if (generation === sessionGenerationRef.current) logP2PTiming(sessionIdRef.current, event, durationMs);
      },
      onIceRestartRequest: async () => {
        if (generation !== sessionGenerationRef.current) return;
        const targetId = activePeerIdRef.current;
        const currentSessionId = sessionIdRef.current;
        const client = signalingRef.current;
        if (!targetId || !currentSessionId || !client || !initiatorIdRef.current) {
          core.iceRestartInProgress = false;
          return;
        }
        try {
          if (pairingStateRef.current === 'CONNECTED') {
            setPairingStage('NEGOTIATING', {
              timeoutMs: 45_000,
              onTimeout: () => pairingTimeoutHandlerRef.current('FAILED', 'ICE restart mất quá nhiều thời gian.'),
            });
          }
          if (initiatorIdRef.current === deviceId) {
            const signal = await core.createIceRestartOffer();
            if (generation !== sessionGenerationRef.current || sessionIdRef.current !== currentSessionId) return;
            client.send({ type: 'offer', targetId, sessionId: currentSessionId, signal });
          } else {
            client.send({
              type: 'ice-restart-request',
              targetId: initiatorIdRef.current,
              sessionId: currentSessionId,
            });
          }
        } catch (restartError) {
          if (generation === sessionGenerationRef.current) {
            setError(restartError.message || 'Không thể khởi động lại kết nối ICE.');
          }
          throw restartError;
        }
      },
    });
    const pairing = new ManualPairingAdapter(core);
    const textTransfer = new TextTransfer(core, {
      onText: (message) => setMessages((current) => [...current, { ...message, direction: 'received' }]),
      onError: (transferError) => setError(transferError.message),
    });
    const fileTransfer = new FileTransfer(core, {
      onProgress: (progress) => setTransfers((current) => {
        const existingIndex = current.findIndex((item) => item.fileId === progress.fileId);
        if (existingIndex === -1) return [...current.slice(-9), progress];
        return current.map((item, index) => (index === existingIndex ? progress : item));
      }),
      onReceived: (file) => {
        const url = URL.createObjectURL(file.blob);
        objectUrlsRef.current.push(url);
        setReceivedFiles((current) => [...current, { ...file, url }]);
      },
      onError: (transferError) => setError(transferError.message),
    });
    sessionRef.current = { pairing, textTransfer, fileTransfer };
  }, [deviceId, queueLocalIceCandidate, setPairingStage]);

  const clearPairingRefs = useCallback(() => {
    clearPairingTimer();
    requestIdRef.current = null;
    sessionIdRef.current = null;
    activePeerIdRef.current = null;
    initiatorIdRef.current = null;
    queuedLocalCandidatesRef.current = [];
    pairingStartedAtRef.current = null;
    requestSentAtRef.current = null;
    incomingRequestRef.current = null;
    timingRef.current = {};
  }, [clearPairingTimer]);

  const terminatePairing = useCallback((nextState, message = '', { notify = true } = {}) => {
    const client = signalingRef.current;
    const currentStage = pairingStateRef.current;
    try {
      if (notify && client && currentStage === 'REQUESTED' && requestIdRef.current && sessionIdRef.current) {
        if (timingRef.current.requestDirection === 'incoming') {
          client.send({
            type: 'respond',
            requestId: requestIdRef.current,
            sessionId: sessionIdRef.current,
            accepted: false,
          });
        } else {
          client.send({
            type: 'cancel',
            requestId: requestIdRef.current,
            sessionId: sessionIdRef.current,
          });
          if (incomingRequestRef.current && incomingRequestRef.current.requestId !== requestIdRef.current) {
            client.send({
              type: 'respond',
              requestId: incomingRequestRef.current.requestId,
              sessionId: incomingRequestRef.current.sessionId,
              accepted: false,
            });
          }
        }
      } else if (notify && client && activePeerIdRef.current && sessionIdRef.current) {
        client.send({
          type: 'disconnect',
          targetId: activePeerIdRef.current,
          sessionId: sessionIdRef.current,
        });
      }
    } catch (signalError) {
      if (notify) setError(signalError.message || 'Không thể hủy phiên ghép nối qua signaling.');
    }

    clearPairingRefs();
    createSession();
    setStatus('idle');
    setBusy(false);
    setIncomingRequest(null);
    setOutgoingRequest(null);
    setActivePeer(null);
    setPairingStage(nextState);
    if (message) setError(message);
  }, [clearPairingRefs, createSession, setPairingStage]);

  useEffect(() => {
    pairingTimeoutHandlerRef.current = terminatePairing;
  }, [terminatePairing]);

  useEffect(() => {
    createSession();
    const objectUrls = objectUrlsRef.current;
    return () => {
      sessionGenerationRef.current += 1;
      clearPairingTimer();
      sessionRef.current?.fileTransfer.close();
      sessionRef.current?.textTransfer.close();
      sessionRef.current?.pairing.close();
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [clearPairingTimer, createSession]);

  useEffect(() => {
    if (status !== 'connected') return undefined;

    let active = true;
    const readStats = async () => {
      try {
        const stats = await sessionRef.current?.pairing.core.getConnectionStats();
        if (active) setConnectionStats(stats);
      } catch (statsError) {
        if (active) setError(`Không đọc được thống kê WebRTC: ${statsError.message}`);
      }
    };
    readStats();
    const timer = setInterval(readStats, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [status]);

  useEffect(() => {
    if (!deviceName) return undefined;
    const endpoint = import.meta.env.VITE_P2P_SIGNALING_URL || 'https://windhub-p2p-signaling.onrender.com';
    // Pre-warm signaling server (Render free tier) sớm với no-cors để tránh lỗi CORS console
    fetch(`${endpoint.replace(/\/+$/, '')}/health`, { mode: 'no-cors' }).catch(() => {});
    const client = new SignalingClient(endpoint, {
      name: deviceName,
      room: roomCode,
      deviceId,
      onStateChange: (nextState, message) => {
        setSignalingState(nextState);
        if (message) setError(message);
        if (nextState === 'offline' || nextState === 'error') {
          setDevices((currentDevices) => currentDevices.map((device) => ({ ...device, status: 'RECONNECTING' })));
          if (nextState === 'offline' && ['REQUESTED', 'ACCEPTED', 'NEGOTIATING'].includes(pairingStateRef.current)) {
            terminatePairing('INTERRUPTED', 'Signaling đã ngắt trong khi ghép nối. Hãy thử lại.', { notify: false });
          }
        }
        if (nextState === 'online') {
          setDevices([]);
          discoveryStartedAtRef.current = getP2PTimestamp();
          discoveryLoggedRef.current = false;
        }
      },
      onMessage: async (message) => {
        if (message.type === 'devices') {
          if (!discoveryLoggedRef.current && discoveryStartedAtRef.current !== null) {
            discoveryLoggedRef.current = true;
            logP2PTiming(null, 'device-discovery', getP2PTimestamp() - discoveryStartedAtRef.current);
          }
          const uniqueDevices = new Map(
            message.devices
              .filter((peer) => peer.id !== deviceId)
              .map((peer) => [peer.id, { ...peer, status: 'ACTIVE' }]),
          );
          setDevices([...uniqueDevices.values()]);
        } else if (message.type === 'device-upsert') {
          if (message.device?.id === deviceId) return;
          setDevices((currentDevices) => [
            ...currentDevices.filter((device) => device.id !== message.device.id),
            { ...message.device, status: 'ACTIVE' },
          ]);
        } else if (message.type === 'device-left') {
          setDevices((currentDevices) => currentDevices.filter((device) => (
            device.id !== message.deviceId
            || device.connectionId !== message.connectionId
          )));
        } else if (message.type === 'connection-request') {
          if (!message.requestId || !message.sessionId || !message.from?.id) return;
          if (
            message.requestId === requestIdRef.current
            || message.requestId === incomingRequestRef.current?.requestId
          ) return;
          const sameOutgoingPeer = timingRef.current.requestDirection === 'outgoing'
            && activePeerIdRef.current === message.from.id;
          const coreIsIdle = sessionRef.current?.pairing.core.state === 'idle';
          const canAcceptRequest = [
            'IDLE', 'REJECTED', 'EXPIRED', 'CANCELLED', 'FAILED', 'INTERRUPTED',
          ].includes(pairingStateRef.current) && coreIsIdle;
          if (canAcceptRequest) {
            requestIdRef.current = message.requestId;
            sessionIdRef.current = message.sessionId;
            activePeerIdRef.current = message.from.id;
            timingRef.current = {
              requestDirection: 'incoming',
              requestReceivedAt: getP2PTimestamp(),
            };
            pairingStartedAtRef.current = timingRef.current.requestReceivedAt;
            incomingRequestRef.current = message;
            setIncomingRequest(message);
            setPairingStage('REQUESTED', {
              timeoutMs: 90_000,
              onTimeout: () => terminatePairing('EXPIRED', 'Yêu cầu kết nối đã hết hạn.'),
            });
          } else if (sameOutgoingPeer && pairingStateRef.current === 'REQUESTED') {
            incomingRequestRef.current = message;
            setIncomingRequest(message);
          } else {
            client.send({
              type: 'respond',
              requestId: message.requestId,
              sessionId: message.sessionId,
              accepted: false,
            });
          }
        } else if (message.type === 'request-expired') {
          if (message.requestId !== requestIdRef.current) return;
          terminatePairing('EXPIRED', 'Yêu cầu kết nối đã hết hạn hoặc thiết bị kia đã ngoại tuyến.', { notify: false });
        } else if (message.type === 'request-cancelled') {
          if (message.requestId !== requestIdRef.current) return;
          terminatePairing('CANCELLED', 'Yêu cầu kết nối đã bị hủy.', { notify: false });
        } else if (message.type === 'request-sent') {
          if (
            message.requestId !== requestIdRef.current
            && pairingStateRef.current === 'REQUESTED'
            && timingRef.current.requestDirection === 'outgoing'
            && message.sessionId === sessionIdRef.current
          ) requestIdRef.current = message.requestId;
          if (message.requestId !== requestIdRef.current) return;
          if (message.sessionId) sessionIdRef.current = message.sessionId;
          setOutgoingRequest({ requestId: message.requestId, peer: message.to });
          if (requestSentAtRef.current !== null) {
            logP2PTiming(sessionIdRef.current, 'request-delivery', getP2PTimestamp() - requestSentAtRef.current);
          }
        } else if (message.type === 'connection-response') {
          if (message.requestId !== requestIdRef.current) return;
          if (message.sessionId) sessionIdRef.current = message.sessionId;
          incomingRequestRef.current = null;
          setIncomingRequest(null);
          setOutgoingRequest(null);
          if (!message.accepted) {
            terminatePairing('REJECTED', `${message.from?.name || 'Thiết bị'} đã từ chối yêu cầu kết nối.`, { notify: false });
            return;
          }
          const acceptedAt = getP2PTimestamp();
          const acceptanceBase = requestSentAtRef.current ?? timingRef.current.requestReceivedAt;
          if (acceptanceBase !== undefined && acceptanceBase !== null) {
            logP2PTiming(sessionIdRef.current, 'user-acceptance', acceptedAt - acceptanceBase);
          }
          requestSentAtRef.current = null;
          pairingStartedAtRef.current ??= acceptedAt;
          timingRef.current.initiatorId = message.initiatorId || deviceId;
          initiatorIdRef.current = timingRef.current.initiatorId;
          if (!setPairingStage('ACCEPTED', {
            timeoutMs: 10_000,
            onTimeout: () => terminatePairing('FAILED', 'Ghép nối không được xác nhận kịp thời.'),
          })) return;
          activePeerIdRef.current = message.from.id;
          setActivePeer(message.from);
          if (!setPairingStage('NEGOTIATING', {
            timeoutMs: 45_000,
            onTimeout: () => terminatePairing('FAILED', 'Kết nối WebRTC mất quá nhiều thời gian.'),
          })) return;
          if (initiatorIdRef.current === deviceId) {
            setBusy(true);
            try {
              const signal = await sessionRef.current.pairing.createOffer();
              if (pairingStateRef.current !== 'NEGOTIATING' || sessionIdRef.current !== message.sessionId) return;
              client.send({
                type: 'offer',
                targetId: message.from.id,
                sessionId: sessionIdRef.current,
                signal,
              });
              timingRef.current.offerSentAt = getP2PTimestamp();
              flushQueuedLocalCandidates();
            } catch (connectionError) {
              if (sessionIdRef.current === message.sessionId && pairingStateRef.current === 'NEGOTIATING') {
                terminatePairing('FAILED', connectionError.message || 'Không thể tạo kết nối WebRTC.');
              }
            } finally {
              if (sessionIdRef.current === message.sessionId) setBusy(false);
            }
          }
        } else if (message.type === 'response-sent') {
          if (message.requestId !== requestIdRef.current) return;
          if (message.sessionId) sessionIdRef.current = message.sessionId;
          if (!message.accepted) {
            terminatePairing('REJECTED', '', { notify: false });
            return;
          }
          const acceptedAt = getP2PTimestamp();
          const requestReceivedAt = timingRef.current.requestReceivedAt;
          if (requestReceivedAt !== undefined) {
            logP2PTiming(sessionIdRef.current, 'user-acceptance', acceptedAt - requestReceivedAt);
          }
          initiatorIdRef.current = message.initiatorId || message.from?.id;
          timingRef.current.initiatorId = initiatorIdRef.current;
          if (!setPairingStage('ACCEPTED', {
            timeoutMs: 10_000,
            onTimeout: () => terminatePairing('FAILED', 'Ghép nối không được xác nhận kịp thời.'),
          })) return;
          if (!setPairingStage('NEGOTIATING', {
            timeoutMs: 45_000,
            onTimeout: () => terminatePairing('FAILED', 'Kết nối WebRTC mất quá nhiều thời gian.'),
          })) return;
          activePeerIdRef.current = message.from.id;
          setActivePeer(message.from);
        } else if (message.type === 'offer') {
          if (
            message.sessionId !== sessionIdRef.current
            || message.from?.id !== activePeerIdRef.current
            || !['NEGOTIATING', 'CONNECTED'].includes(pairingStateRef.current)
            || initiatorIdRef.current !== message.from.id
          ) return;
          const offerKey = `${message.sessionId}:${message.signal}`;
          if (timingRef.current.remoteOfferKey === offerKey) return;
          timingRef.current.remoteOfferKey = offerKey;
          if (pairingStateRef.current === 'CONNECTED') {
            setPairingStage('NEGOTIATING', {
              timeoutMs: 45_000,
              onTimeout: () => terminatePairing('FAILED', 'ICE restart mất quá nhiều thời gian.'),
            });
          }
          activePeerIdRef.current = message.from.id;
          setActivePeer(message.from);
          setBusy(true);
          try {
            const signal = await sessionRef.current.pairing.createAnswer(message.signal);
            if (!['NEGOTIATING', 'CONNECTED'].includes(pairingStateRef.current) || message.sessionId !== sessionIdRef.current) return;
            client.send({
              type: 'answer',
              targetId: message.from.id,
              sessionId: sessionIdRef.current,
              signal,
            });
            timingRef.current.answerSentAt = getP2PTimestamp();
            flushQueuedLocalCandidates();
          } catch (connectionError) {
            if (sessionIdRef.current === message.sessionId && pairingStateRef.current === 'NEGOTIATING') {
              terminatePairing('FAILED', connectionError.message || 'Không thể trả lời yêu cầu kết nối.');
            }
          } finally {
            if (sessionIdRef.current === message.sessionId) setBusy(false);
          }
        } else if (message.type === 'answer') {
          if (
            message.sessionId !== sessionIdRef.current
            || message.from?.id !== activePeerIdRef.current
            || !['NEGOTIATING', 'CONNECTED'].includes(pairingStateRef.current)
            || initiatorIdRef.current !== deviceId
          ) return;
          if (timingRef.current.offerSentAt !== undefined) {
            logP2PTiming(sessionIdRef.current, 'answer-delivery', getP2PTimestamp() - timingRef.current.offerSentAt);
          }
          try {
            await sessionRef.current.pairing.acceptAnswer(message.signal);
            flushQueuedLocalCandidates();
          } catch (connectionError) {
            if (sessionIdRef.current === message.sessionId && pairingStateRef.current === 'NEGOTIATING') {
              terminatePairing('FAILED', connectionError.message || 'Không thể hoàn tất kết nối.');
            }
          }
        } else if (message.type === 'ice-candidate') {
          if (
            message.sessionId !== sessionIdRef.current
            || message.from?.id !== activePeerIdRef.current
            || !['NEGOTIATING', 'CONNECTED'].includes(pairingStateRef.current)
          ) return;
          try {
            await sessionRef.current.pairing.addIceCandidate(message.candidate, message.usernameFragment);
          } catch (connectionError) {
            if (sessionIdRef.current === message.sessionId) {
              setError(connectionError.message || 'Không thể áp dụng ICE candidate.');
            }
          }
        } else if (message.type === 'ice-restart-request') {
          if (
            message.sessionId !== sessionIdRef.current
            || message.from?.id !== activePeerIdRef.current
            || initiatorIdRef.current !== deviceId
            || pairingStateRef.current !== 'CONNECTED'
          ) return;
          setPairingStage('NEGOTIATING', {
            timeoutMs: 45_000,
            onTimeout: () => terminatePairing('FAILED', 'ICE restart mất quá nhiều thời gian.'),
          });
          try {
            const signal = await sessionRef.current.pairing.core.createIceRestartOffer();
            if (message.sessionId !== sessionIdRef.current || pairingStateRef.current !== 'NEGOTIATING') return;
            client.send({
              type: 'offer',
              targetId: activePeerIdRef.current,
              sessionId: sessionIdRef.current,
              signal,
            });
            timingRef.current.offerSentAt = getP2PTimestamp();
          } catch (restartError) {
            if (sessionIdRef.current === message.sessionId && pairingStateRef.current === 'NEGOTIATING') {
              terminatePairing('FAILED', restartError.message || 'Không thể khởi động lại kết nối ICE.');
            }
          }
        } else if (message.type === 'disconnect' || message.type === 'session-interrupted') {
          if (message.sessionId !== sessionIdRef.current) return;
          terminatePairing(
            'INTERRUPTED',
            message.reason === 'disconnected' ? 'Thiết bị kia đã ngắt kết nối.' : '',
            { notify: false },
          );
        } else if (message.type === 'error') {
          setError(message.message);
        }
      },
    });
    signalingRef.current = client;
    client.connect();
    return () => {
      client.close();
      if (signalingRef.current === client) signalingRef.current = null;
    };
  }, [deviceId, deviceName, roomCode, flushQueuedLocalCandidates, setPairingStage, terminatePairing]);

  useEffect(() => {
    if (sessionRef.current?.fileTransfer) {
      sessionRef.current.fileTransfer.enableCompression = enableCompression;
    }
  }, [enableCompression]);

  useEffect(() => {
    if (status !== 'connected') return undefined;
    const onPaste = (event) => {
      const clipboard = event.clipboardData;
      if (!clipboard) return;
      const files = [];
      for (const item of clipboard.items || []) {
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f) {
            const name = f.name && f.name !== 'image.png'
              ? f.name
              : `pasted-${Date.now()}.${(f.type || 'image/png').split('/')[1] || 'png'}`;
            files.push(new File([f], name, { type: f.type || 'application/octet-stream' }));
          }
        }
      }
      if (files.length > 0) {
        event.preventDefault();
        const imageFiles = files.filter((f) => String(f.type || '').startsWith('image/'));
        if (activeTab === 'text' && imageFiles.length > 0 && sessionRef.current?.textTransfer) {
          Promise.all(
            imageFiles.map(async (imgFile) => {
              const dataUrl = await fileToQuickImageDataUrl(imgFile);
              const sent = sessionRef.current.textTransfer.sendImage(dataUrl, imgFile.name);
              setMessages((current) => [...current, { ...sent, direction: 'sent' }]);
            }),
          ).catch((err) => setError(err.message || 'Không thể gửi ảnh clipboard.'));
          return;
        }
        setFileQueue((prev) => [
          ...prev,
          ...files.map((file) => ({ id: crypto.randomUUID(), file, status: 'pending' })),
        ]);
        setActiveTab('file');
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [status, activeTab]);

  // Ghi nhớ peer gần nhất trong phòng riêng để hỗ trợ kết nối lại 1 chạm khi rớt mạng/chuyển Wi-Fi
  useEffect(() => {
    if (status === 'connected' && activePeer?.id) {
      lastPeerRef.current = activePeer;
    }
  }, [status, activePeer]);

  // Giữ màn hình sáng trên điện thoại trong lúc đang truyền/nhận file lớn
  const hasActiveTransfer = transfers.some((t) => ['preparing', 'sending', 'receiving'].includes(t.status));
  useEffect(() => {
    if (!hasActiveTransfer) {
      wakeLockRef.current?.release?.().catch(() => {});
      wakeLockRef.current = null;
      return undefined;
    }
    let cancelled = false;
    if (typeof navigator !== 'undefined' && typeof navigator.wakeLock?.request === 'function') {
      navigator.wakeLock.request('screen')
        .then((sentinel) => {
          if (cancelled) {
            sentinel.release?.().catch(() => {});
          } else {
            wakeLockRef.current = sentinel;
          }
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
      wakeLockRef.current?.release?.().catch(() => {});
      wakeLockRef.current = null;
    };
  }, [hasActiveTransfer]);

  const runAction = async (action) => {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (actionError) {
      if (actionError.name !== 'AbortError') {
        setError(actionError.message || 'Đã xảy ra lỗi khi thiết lập kết nối.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDeviceName = (event) => {
    event.preventDefault();
    const name = deviceNameInput.trim().slice(0, 32);
    if (!name) {
      setError('Hãy nhập tên thiết bị.');
      return;
    }
    window.localStorage.setItem('windhub-p2p-device-name', name);
    setError('');
    setDeviceName(name);
    setDeviceNameInput(name);
    setEditingDeviceName(false);
  };

  const handleRequestConnection = (peer) => {
    setError('');
    if (
      signalingState !== 'online'
      || !['IDLE', 'REJECTED', 'EXPIRED', 'CANCELLED', 'FAILED', 'INTERRUPTED'].includes(pairingStateRef.current)
    ) return;
    if (sessionRef.current?.pairing.core.state !== 'idle') {
      setError('Hãy tạo phiên mới trước khi bắt đầu ghép nối khác.');
      return;
    }
    const requestId = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    requestIdRef.current = requestId;
    sessionIdRef.current = sessionId;
    activePeerIdRef.current = peer.id;
    pairingStartedAtRef.current = getP2PTimestamp();
    requestSentAtRef.current = pairingStartedAtRef.current;
    timingRef.current = { requestDirection: 'outgoing', requestStartedAt: requestSentAtRef.current };
    setOutgoingRequest({ requestId, peer });
    setPairingStage('REQUESTED', {
      timeoutMs: 90_000,
      onTimeout: () => terminatePairing('EXPIRED', 'Yêu cầu kết nối đã hết hạn.'),
    });
    try {
      signalingRef.current.send({ type: 'request', targetId: peer.id, requestId, sessionId });
    } catch (requestError) {
      terminatePairing('FAILED', requestError.message || 'Không thể gửi yêu cầu kết nối.');
    }
  };

  const handleRespondToRequest = (accepted) => {
    const request = incomingRequestRef.current || incomingRequest;
    if (!request) return;
    try {
      if (accepted) {
        const outgoingRequestId = requestIdRef.current;
        if (
          timingRef.current.requestDirection === 'outgoing'
          && outgoingRequestId
          && outgoingRequestId !== request.requestId
        ) {
          signalingRef.current.send({
            type: 'cancel',
            requestId: outgoingRequestId,
            sessionId: sessionIdRef.current,
          });
        }
        requestIdRef.current = request.requestId;
        sessionIdRef.current = request.sessionId;
        timingRef.current = {
          requestDirection: 'incoming',
          requestReceivedAt: timingRef.current.requestReceivedAt ?? getP2PTimestamp(),
        };
        pairingStartedAtRef.current ??= timingRef.current.requestReceivedAt;
        requestSentAtRef.current = null;
        activePeerIdRef.current = request.from.id;
        setActivePeer(request.from);
        setOutgoingRequest(null);
        if (!setPairingStage('ACCEPTED', {
          timeoutMs: 10_000,
          onTimeout: () => terminatePairing('FAILED', 'Ghép nối không được xác nhận kịp thời.'),
        })) return;
      } else {
        const hasOutgoingRequest = timingRef.current.requestDirection === 'outgoing'
          && requestIdRef.current !== request.requestId;
        if (!hasOutgoingRequest) {
          requestIdRef.current = request.requestId;
          sessionIdRef.current = request.sessionId;
          timingRef.current = { requestDirection: 'incoming' };
        }
      }
      signalingRef.current.send({
        type: 'respond',
        requestId: request.requestId,
        accepted,
        sessionId: request.sessionId,
      });
      incomingRequestRef.current = null;
      setIncomingRequest(null);
      if (!accepted && timingRef.current.requestDirection !== 'outgoing') {
        activePeerIdRef.current = null;
        requestIdRef.current = null;
        sessionIdRef.current = null;
        pairingStartedAtRef.current = null;
        requestSentAtRef.current = null;
        setActivePeer(null);
        setPairingStage('REJECTED');
      }
    } catch (requestError) {
      terminatePairing('FAILED', requestError.message || 'Không thể phản hồi yêu cầu kết nối.');
    }
  };

  const handleCancelPairing = () => {
    terminatePairing('CANCELLED', 'Đã hủy ghép nối.');
  };

  const handleReset = () => {
    terminatePairing('IDLE', '');
    setMessages([]);
    setText('');
    setFileQueue([]);
    setPreviewFileId(null);
    setTransfers([]);
    setReceivedFiles([]);
  };

  const handleSendText = (event) => {
    event.preventDefault();
    setError('');
    try {
      const message = sessionRef.current.textTransfer.sendText(text);
      setMessages((current) => [...current, { ...message, direction: 'sent' }]);
      setText('');
    } catch (sendError) {
      setError(sendError.message);
    }
  };

  const handlePasteClipboardImage = async () => {
    setError('');
    try {
      if (!navigator.clipboard?.read) {
        setError('Trình duyệt không hỗ trợ đọc ảnh trực tiếp. Hãy nhấn Ctrl+V (hoặc dán) vào ô nhập.');
        return;
      }
      const items = await navigator.clipboard.read();
      let sentAny = false;
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (!imgType) continue;
        const blob = await item.getType(imgType);
        const ext = imgType.split('/')[1] || 'png';
        const file = new File([blob], `clipboard-${Date.now()}.${ext}`, { type: imgType });
        const dataUrl = await fileToQuickImageDataUrl(file);
        const sent = sessionRef.current.textTransfer.sendImage(dataUrl, file.name);
        setMessages((current) => [...current, { ...sent, direction: 'sent' }]);
        sentAny = true;
      }
      if (!sentAny) {
        setError('Clipboard hiện không có ảnh nào.');
      }
    } catch (err) {
      setError(err.message || 'Không thể đọc ảnh từ clipboard.');
    }
  };

  const handleCopyImage = async (message) => {
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
        throw new Error('Trình duyệt không hỗ trợ copy ảnh trực tiếp vào clipboard.');
      }
      const res = await fetch(message.imageDataUrl);
      const rawBlob = await res.blob();
      let pngBlob = rawBlob;
      if (rawBlob.type !== 'image/png') {
        const bitmap = await createImageBitmap(rawBlob);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          canvas.getContext('2d').drawImage(bitmap, 0, 0);
          pngBlob = await new Promise((resolve, reject) => {
            canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Không chuyển đổi được ảnh PNG.'))), 'image/png');
          });
        } finally {
          bitmap.close();
        }
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      setCopiedMessageId(message.id);
    } catch (err) {
      setError(err.message || 'Không thể sao chép ảnh vào clipboard.');
    }
  };

  const handleCopyMessage = async (message) => {
    try {
      try {
        await navigator.clipboard.writeText(message.text);
      } catch {
        const textarea = document.createElement('textarea');
        textarea.value = message.text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        let copied;
        try {
          textarea.select();
          copied = document.execCommand('copy');
        } finally {
          textarea.remove();
        }
        if (!copied) throw new Error('Clipboard is unavailable');
      }
      setCopiedMessageId(message.id);
    } catch {
      setError('Không thể sao chép văn bản vào clipboard.');
    }
  };

  const enqueueFiles = (filesLike) => {
    const incoming = Array.from(filesLike || [])
      .map((item) => {
        if (item instanceof File) {
          return { file: item, relativePath: item.webkitRelativePath || '' };
        }
        if (item?.file instanceof File) {
          return { file: item.file, relativePath: item.relativePath || '' };
        }
        return null;
      })
      .filter(Boolean);
    if (incoming.length === 0) return;
    setFileQueue((prev) => [
      ...prev,
      ...incoming.map(({ file, relativePath }) => ({
        id: crypto.randomUUID(),
        file,
        relativePath,
        status: 'pending',
      })),
    ]);
  };

  const handleSendFile = () => {
    const pendingItems = fileQueue.filter((item) => item.status === 'pending' || item.status === 'failed');
    if (pendingItems.length === 0) return;
    runAction(async () => {
      for (const item of pendingItems) {
        setFileQueue((prev) => prev.map((x) => (x.id === item.id ? { ...x, status: 'sending' } : x)));
        try {
          await sessionRef.current.fileTransfer.sendFile(item.file, { relativePath: item.relativePath || '' });
          setFileQueue((prev) => prev.filter((x) => x.id !== item.id));
        } catch (err) {
          setFileQueue((prev) => prev.map((x) => (x.id === item.id ? { ...x, status: 'failed' } : x)));
          throw err;
        }
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (folderInputRef.current) folderInputRef.current.value = '';
    });
  };

  const handleSendAsZip = () => {
    const pendingItems = fileQueue.filter((item) => item.status === 'pending' || item.status === 'failed');
    if (pendingItems.length === 0) return;
    runAction(async () => {
      const zipFile = await buildStoreZipFile(pendingItems);
      await sessionRef.current.fileTransfer.sendFile(zipFile);
      setFileQueue((prev) => prev.filter((item) => item.status === 'sending'));
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (folderInputRef.current) folderInputRef.current.value = '';
    });
  };

  const handleFileDrop = async (event) => {
    event.preventDefault();
    setIsDragging(false);
    if (busy) return;
    const items = Array.from(event.dataTransfer?.items || []);
    const entries = items
      .map((item) => (typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null))
      .filter(Boolean);
    if (entries.some((e) => e.isDirectory)) {
      const nested = await Promise.all(entries.map((entry) => readDirectoryEntryFiles(entry)));
      enqueueFiles(nested.flat());
      return;
    }
    enqueueFiles(event.dataTransfer.files);
  };

  const handleDownloadAll = () => {
    receivedFiles.forEach((file, idx) => {
      setTimeout(() => handleDownload(file), idx * 180);
    });
  };

  const handleClearReceived = () => {
    for (const f of receivedFiles) {
      if (f?.url) URL.revokeObjectURL(f.url);
    }
    setReceivedFiles([]);
    setPreviewFileId(null);
    setPreviewTextMap({});
  };

  const handleTogglePreview = async (file) => {
    if (previewFileId === file.fileId) {
      setPreviewFileId(null);
      return;
    }
    setPreviewFileId(file.fileId);
    if (isTextPreviewable(file.fileName, file.mimeType) && !previewTextMap[file.fileId] && file.blob) {
      try {
        const snippet = await file.blob.slice(0, 128 * 1024).text();
        setPreviewTextMap((prev) => ({
          ...prev,
          [file.fileId]: snippet + (file.blob.size > 128 * 1024 ? '\n\n... (đã cắt bớt để xem nhanh)' : ''),
        }));
      } catch {
        setPreviewTextMap((prev) => ({ ...prev, [file.fileId]: 'Không thể đọc nội dung tệp văn bản.' }));
      }
    }
  };

  const handleApplyRoom = (nextRaw) => {
    const cleaned = cleanRoomCode(nextRaw);
    setRoomInput(cleaned);
    setRoomCode(cleaned);
    setShowQrRoom(Boolean(cleaned));
    try {
      const url = new URL(window.location.href);
      if (cleaned) url.searchParams.set('room', cleaned);
      else url.searchParams.delete('room');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore history errors
    }
  };

  const handleCopyRoomLink = async () => {
    if (!roomCode) return;
    const shareUrl = `${window.location.origin}/p2p?room=${encodeURIComponent(roomCode)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setRoomCopied(true);
      setTimeout(() => setRoomCopied(false), 2000);
    } catch {
      setError('Không thể sao chép liên kết phòng.');
    }
  };

  const handleDownload = (file) => {
    const link = document.createElement('a');
    link.href = file.url;
    link.download = file.fileName;
    link.click();
  };

  const connected = status === 'connected';
  const statusOrbClass = connected
    ? 'bg-emerald-500 shadow-[0_0_16px_rgba(16,185,129,0.45)]'
    : status === 'failed'
      ? 'bg-red-500 shadow-[0_0_16px_rgba(239,68,68,0.45)]'
      : 'bg-amber-500 shadow-[0_0_14px_rgba(245,158,11,0.4)]';

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 pb-6">
      {/* Hero Super-Device Header */}
      <AnimatedContent trigger="mount" distance={28} duration={0.58} scale={0.985} blur={3}>
        <GlassCard className="relative overflow-hidden p-5 sm:p-6">
          <div className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-[var(--os-accent)]/10 blur-3xl" />

          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--os-accent-border)] bg-[var(--os-accent-soft)] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--os-accent)]">
                <Radio size={12} />
                <span>WindDrop // WebRTC Direct</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--os-text-primary)]">
                P2P Share
              </h1>
              <p className="text-sm text-[var(--os-text-secondary)] max-w-xl">
                Truyền tệp tin dung lượng lớn và tin nhắn trực tiếp ngang hàng giữa các thiết bị với mã hóa đầu cuối DTLS.
              </p>
            </div>

            <Button
              variant="secondary"
              size="sm"
              iconLeft={<RefreshCw size={15} />}
              onClick={handleReset}
            >
              Phiên mới
            </Button>
          </div>

          {/* Live Connection Telemetry Strip */}
          <div className="relative mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--os-border)] bg-[var(--os-surface-2)]/75 px-4 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="relative flex size-3.5 shrink-0 items-center justify-center">
                {signalingState === 'online' && !connected && (
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-55" />
                )}
                <span className={`relative inline-flex size-3 rounded-full ${statusOrbClass}`} />
              </span>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-[var(--os-text-primary)]">
                    {connectionLabels[status] || 'Idle'}
                  </p>
                  <span className="rounded-full border border-[var(--os-border)] bg-[var(--os-surface-1)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--os-text-muted)]">
                    {signalingState === 'online' ? 'Radar Online' : signalingState === 'connecting' ? 'Đang kết nối' : 'Radar Offline'}
                  </span>
                </div>

                {connected && (
                  <p className="mt-0.5 text-xs font-medium text-[var(--os-success)]">
                    Đã ghép nối bảo mật với <strong>{activePeer?.name || 'thiết bị đối tác'}</strong>
                  </p>
                )}

                {connected && connectionStats && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-[var(--os-text-secondary)]">
                    <span className="inline-flex items-center gap-1 rounded-md border border-[var(--os-border)] bg-[var(--os-surface-1)] px-2 py-0.5">
                      <Activity size={11} className="text-[var(--os-accent)]" />
                      {connectionStats.path === 'direct' ? 'P2P Trực tiếp' : 'Đang Relay'}
                      {connectionStats.localCandidateType && connectionStats.remoteCandidateType
                        ? ` (${connectionStats.localCandidateType} → ${connectionStats.remoteCandidateType})`
                        : ''}
                    </span>
                    {connectionStats.protocol && (
                      <span className="rounded-md border border-[var(--os-border)] bg-[var(--os-surface-1)] px-2 py-0.5">
                        {connectionStats.protocol.toUpperCase()}
                      </span>
                    )}
                    {connectionStats.roundTripTime ? (
                      <span className="rounded-md border border-[var(--os-border)] bg-[var(--os-surface-1)] px-2 py-0.5">
                        RTT {Math.round(connectionStats.roundTripTime * 1000)} ms
                      </span>
                    ) : null}
                    {connectionStats.availableOutgoingBitrate ? (
                      <span className="rounded-md border border-[var(--os-border)] bg-[var(--os-surface-1)] px-2 py-0.5">
                        Max ~{formatSpeed(connectionStats.availableOutgoingBitrate / 8)}
                      </span>
                    ) : null}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--os-text-muted)]">
              <ShieldCheck size={15} className="shrink-0 text-[var(--os-success)]" />
              <span>Mã hóa DTLS · Server không lưu trữ tệp hay tin nhắn</span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-3.5 flex items-start justify-between gap-3 rounded-[var(--radius-md)] border border-red-500/30 bg-[var(--os-danger-soft)] px-3.5 py-2.5 text-sm font-medium text-[var(--os-danger)]"
            >
              <span>{error}</span>
              <button
                type="button"
                aria-label="Đóng thông báo lỗi"
                onClick={() => setError('')}
                className="os-focus-ring rounded-md p-1 hover:bg-red-500/15 transition-colors"
              >
                <X size={15} />
              </button>
            </div>
          )}
        </GlassCard>
      </AnimatedContent>

      {/* Priority Incoming Request / 1-Tap Room Reconnect Banner (visible immediately on Mobile) */}
      {!connected && incomingRequest && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--os-accent-border)] bg-[var(--os-accent-soft)] p-4 shadow-lg"
        >
          <div className="space-y-0.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--os-accent)]">
              Yêu cầu ghép nối đến
            </p>
            <p className="text-sm text-[var(--os-text-primary)]">
              <strong>{incomingRequest.from.name}</strong> muốn kết nối trực tiếp với thiết bị này.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => handleRespondToRequest(false)}>
              Từ chối
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={() => handleRespondToRequest(true)}>
              Chấp nhận
            </Button>
          </div>
        </div>
      )}

      {!connected && !incomingRequest && !outgoingRequest && roomCode && lastPeerRef.current && (() => {
        const matchedPeer = devices.find((d) => d.id === lastPeerRef.current?.id);
        if (!matchedPeer) return null;
        return (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--os-accent-border)] bg-[var(--os-surface-2)] px-4 py-3">
            <p className="text-xs sm:text-sm text-[var(--os-text-secondary)]">
              Thiết bị cũ <strong className="text-[var(--os-text-primary)]">{matchedPeer.name}</strong> đang trực tuyến trong phòng <strong>{roomCode}</strong>.
            </p>
            <Button
              type="button"
              variant="primary"
              size="xs"
              iconLeft={<RefreshCw size={13} />}
              onClick={() => handleRequestConnection(matchedPeer)}
            >
              Kết nối lại ngay
            </Button>
          </div>
        );
      })()}

      {/* Discovery & Pairing Radar (when not connected) */}
      {!connected && (
        <AnimatedContent
          trigger="mount"
          distance={30}
          duration={0.6}
          scale={0.98}
          stagger={0.07}
          className="grid grid-cols-1 gap-4 lg:grid-cols-12"
        >
          {/* Left Column: Local Device Identity */}
          <Card className="lg:col-span-5 p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5 mb-3">
                <span className="flex size-9 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--os-accent-soft)] text-[var(--os-accent)] border border-[var(--os-accent-border)]">
                  <Laptop size={18} />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[var(--os-text-primary)]">Danh tính thiết bị này</h2>
                  <p className="text-xs text-[var(--os-text-muted)]">Hiển thị trên radar ghép nối nội bộ</p>
                </div>
              </div>

              {editingDeviceName ? (
                <form onSubmit={handleSaveDeviceName} className="space-y-3 mt-4">
                  <input
                    autoFocus
                    maxLength={32}
                    value={deviceNameInput}
                    onChange={(event) => setDeviceNameInput(event.target.value)}
                    placeholder="Ví dụ: MacBook của Phong"
                    aria-label="Tên thiết bị"
                    className="os-focus-ring h-11 w-full rounded-[var(--radius-md)] border border-[var(--os-border)] bg-[var(--os-surface-2)] px-3.5 text-sm font-medium text-[var(--os-text-primary)] placeholder:text-[var(--os-text-muted)] focus:border-[var(--os-accent)]"
                  />
                  <div className="flex items-center justify-end gap-2">
                    {deviceName && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setDeviceNameInput(deviceName);
                          setEditingDeviceName(false);
                        }}
                      >
                        Hủy
                      </Button>
                    )}
                    <Button type="submit" variant="primary" size="sm">
                      Lưu tên thiết bị
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="mt-4 flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--os-border)] bg-[var(--os-surface-2)]/70 px-3.5 py-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--os-text-muted)]">
                      Tên hiển thị
                    </p>
                    <p className="truncate text-base font-bold text-[var(--os-text-primary)]">
                      {deviceName}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    iconLeft={<Edit3 size={14} />}
                    onClick={() => setEditingDeviceName(true)}
                  >
                    Đổi tên
                  </Button>
                </div>
              )}

              {/* Private Room PIN / QR Pairing */}
              <div className="mt-4 rounded-[var(--radius-md)] border border-[var(--os-border)] bg-[var(--os-surface-2)]/50 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--os-text-primary)]">
                    {roomCode ? <Lock size={13} className="text-[var(--os-accent)]" /> : <Globe size={13} className="text-[var(--os-text-muted)]" />}
                    {roomCode ? `Phòng riêng: ${roomCode}` : 'Sảnh chung (Mọi thiết bị)'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => handleApplyRoom(generateRoomPin())}
                    >
                      Tạo mã PIN
                    </Button>
                    {roomCode && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => handleApplyRoom('')}
                      >
                        Sảnh chung
                      </Button>
                    )}
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleApplyRoom(roomInput);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    maxLength={24}
                    value={roomInput}
                    onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                    placeholder="Nhập mã phòng (VD: WIND99)"
                    className="os-focus-ring h-9 flex-1 rounded-[var(--radius-sm)] border border-[var(--os-border)] bg-[var(--os-surface-1)] px-2.5 font-mono text-xs uppercase text-[var(--os-text-primary)] placeholder:text-[var(--os-text-muted)]"
                  />
                  <Button type="submit" variant="secondary" size="xs">
                    Vào phòng
                  </Button>
                </form>

                {roomCode && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      iconLeft={roomCopied ? <Check size={12} /> : <Copy size={12} />}
                      onClick={handleCopyRoomLink}
                    >
                      {roomCopied ? 'Đã copy link phòng' : 'Copy link mời'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      iconLeft={<QrCode size={12} />}
                      onClick={() => setShowQrRoom((v) => !v)}
                    >
                      {showQrRoom ? 'Ẩn mã QR' : 'Hiện mã QR'}
                    </Button>
                  </div>
                )}

                {roomCode && showQrRoom && (
                  <div className="flex items-center gap-3 rounded-[var(--radius-sm)] border border-[var(--os-border)] bg-white p-2.5 text-neutral-900">
                    <img
                      src={generateQrSvgDataUrl(`${window.location.origin}/p2p?room=${roomCode}`)}
                      alt={`QR phòng ${roomCode}`}
                      width={88}
                      height={88}
                      className="shrink-0 rounded"
                    />
                    <div className="min-w-0 text-[11px] leading-snug">
                      <p className="font-bold">Quét trên điện thoại để vào thẳng phòng {roomCode}</p>
                      <p className="mt-1 text-neutral-600">QR tạo nội bộ (không cần mạng ngoài). Chỉ thiết bị cùng mã phòng mới thấy nhau.</p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {signalingState !== 'online' && deviceName && (
              <div
                role="status"
                className="rounded-[var(--radius-md)] border border-amber-500/25 bg-[var(--os-warning-soft)] px-3.5 py-3 text-xs leading-relaxed text-[var(--os-text-secondary)]"
              >
                {signalingState === 'connecting'
                  ? 'Đang đồng bộ danh sách thiết bị trực tuyến…'
                  : 'Chưa kết nối được máy chủ ghép nối. Máy chủ có thể đang khởi động lại từ chế độ ngủ (Render Free Tier).'}
              </div>
            )}
          </Card>

          {/* Right Column: Nearby Online Peers & Active Handshakes */}
          <Card className="lg:col-span-7 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 items-center justify-center rounded-[var(--radius-sm)] bg-sky-500/12 text-sky-500 border border-sky-500/20">
                  <Wifi size={18} />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[var(--os-text-primary)]">
                    Thiết bị đang trực tuyến
                  </h2>
                  <p className="text-xs text-[var(--os-text-muted)]">
                    Chọn một thiết bị để bắt đầu phiên truyền P2P
                  </p>
                </div>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-full border border-[var(--os-border)] bg-[var(--os-surface-2)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--os-text-secondary)]">
                {devices.length} thiết bị
              </span>
            </div>

            {outgoingRequest && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--os-border)] bg-[var(--os-surface-2)] px-4 py-3 text-sm text-[var(--os-text-secondary)]"
              >
                <span className="flex items-center gap-2">
                  <Sparkles size={15} className="text-[var(--os-accent)] animate-pulse" />
                  <span>
                    Đang chờ <strong>{outgoingRequest.peer.name}</strong> chấp nhận yêu cầu…
                  </span>
                </span>
                <Button type="button" variant="outline" size="xs" onClick={handleCancelPairing}>
                  Hủy
                </Button>
              </div>
            )}

            {activePeer && status !== 'connected' && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--os-border)] bg-[var(--os-surface-2)] px-4 py-3 text-sm text-[var(--os-text-secondary)]"
              >
                <span>
                  Đang thiết lập kênh bảo mật với <strong>{activePeer.name}</strong>…
                </span>
                <Button type="button" variant="outline" size="xs" onClick={handleCancelPairing}>
                  Hủy
                </Button>
              </div>
            )}

            {devices.length > 0 ? (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {devices.map((peer) => {
                  const isConnectDisabled =
                    signalingState !== 'online'
                    || busy
                    || Boolean(outgoingRequest)
                    || Boolean(activePeer)
                    || !['IDLE', 'REJECTED', 'EXPIRED', 'CANCELLED', 'FAILED', 'INTERRUPTED'].includes(pairingState);

                  return (
                    <div
                      key={peer.id}
                      className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--os-border)] bg-[var(--os-surface-2)]/65 p-3.5 transition-colors hover:border-[var(--os-border-strong)]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--os-surface-1)] border border-[var(--os-border)] text-[var(--os-accent)]">
                          <Laptop size={18} />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[var(--os-text-primary)]">
                            {peer.name}
                          </p>
                          <p className="text-[11px] text-[var(--os-success)] font-medium">
                            Sẵn sàng nhận
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={isConnectDisabled}
                        onClick={() => handleRequestConnection(peer)}
                      >
                        Kết nối
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                compact
                icon={<Radio size={22} />}
                title={
                  signalingState === 'online'
                    ? 'Chưa phát hiện thiết bị lân cận'
                    : 'Đang khởi động radar tìm thiết bị…'
                }
                description={
                  signalingState === 'online'
                    ? 'Mở mục P2P Share trên điện thoại hoặc máy tính thứ hai để xuất hiện tức thì tại đây.'
                    : 'Đặt tên thiết bị và giữ cửa sổ này mở để sẵn sàng ghép nối.'
                }
              />
            )}
          </Card>
        </AnimatedContent>
      )}

      {/* Active Connected Transfer Workspace */}
      {connected && (
        <AnimatedContent trigger="mount" distance={26} duration={0.55} className="space-y-4">
          {/* Accessible Segmented Tablist */}
          <div
            role="tablist"
            aria-label="Chức năng truyền P2P"
            className="os-sunken inline-flex items-center gap-1 rounded-[var(--radius-lg)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'file'}
              onClick={() => setActiveTab('file')}
              className={`os-focus-ring inline-flex items-center gap-2 rounded-[var(--radius-md)] px-4 py-2 text-sm font-bold transition-all ${
                activeTab === 'file'
                  ? 'bg-[var(--os-surface-1)] text-[var(--os-accent)] shadow-[var(--os-shadow-sm)] border border-[var(--os-border)]'
                  : 'text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)]'
              }`}
            >
              <FileUp size={16} />
              <span>Truyền Tệp</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'text'}
              onClick={() => setActiveTab('text')}
              className={`os-focus-ring inline-flex items-center gap-2 rounded-[var(--radius-md)] px-4 py-2 text-sm font-bold transition-all ${
                activeTab === 'text'
                  ? 'bg-[var(--os-surface-1)] text-[var(--os-accent)] shadow-[var(--os-shadow-sm)] border border-[var(--os-border)]'
                  : 'text-[var(--os-text-secondary)] hover:text-[var(--os-text-primary)]'
              }`}
            >
              <MessageSquare size={16} />
              <span>Văn Bản Nhanh</span>
            </button>
          </div>

          {activeTab === 'text' ? (
            <Card className="p-4 sm:p-5 space-y-4">
              <div className="os-sunken max-h-[46vh] min-h-56 space-y-3 overflow-y-auto custom-scrollbar rounded-[var(--radius-lg)] p-3.5 sm:p-4">
                {messages.length > 0 ? (
                  messages.map((message) => {
                    const isSent = message.direction === 'sent';
                    const isImage = message.kind === 'image' && message.imageDataUrl;
                    const links = !isImage ? extractSafeUrls(message.text) : [];
                    return (
                      <article
                        key={message.id}
                        className={`max-w-[88%] sm:max-w-[78%] rounded-[var(--radius-lg)] px-4 py-2.5 border ${
                          isSent
                            ? 'ml-auto border-[var(--os-accent-border)] bg-[var(--os-accent-soft)] text-[var(--os-text-primary)]'
                            : 'border-[var(--os-border)] bg-[var(--os-surface-1)] text-[var(--os-text-primary)] shadow-[var(--os-shadow-sm)]'
                        }`}
                      >
                        {isImage ? (
                          <div className="space-y-2">
                            <a
                              href={message.imageDataUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block overflow-hidden rounded-[var(--radius-md)] border border-[var(--os-border)] bg-black/40"
                            >
                              <img
                                src={message.imageDataUrl}
                                alt={message.fileName || 'Ảnh clipboard'}
                                className="max-h-72 w-auto rounded object-contain"
                              />
                            </a>
                            {message.text && (
                              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                                {renderTextWithLinks(message.text)}
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                            {renderTextWithLinks(message.text)}
                          </p>
                        )}
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--os-text-muted)]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isImage ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleCopyImage(message)}
                                  className="os-focus-ring inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-[var(--os-text-secondary)] hover:bg-[var(--os-surface-hover)] hover:text-[var(--os-text-primary)] transition-colors"
                                >
                                  {copiedMessageId === message.id ? <Check size={12} /> : <Copy size={12} />}
                                  <span>{copiedMessageId === message.id ? 'Đã copy ảnh' : 'Copy ảnh'}</span>
                                </button>
                                <a
                                  href={message.imageDataUrl}
                                  download={message.fileName || 'clipboard-image.webp'}
                                  className="os-focus-ring inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-[var(--os-text-secondary)] hover:bg-[var(--os-surface-hover)] hover:text-[var(--os-text-primary)] transition-colors"
                                >
                                  <Download size={12} />
                                  <span>Tải ảnh</span>
                                </a>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleCopyMessage(message)}
                                aria-label={copiedMessageId === message.id ? 'Đã sao chép văn bản' : 'Sao chép văn bản'}
                                title={copiedMessageId === message.id ? 'Đã sao chép' : 'Sao chép văn bản'}
                                className="os-focus-ring inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-[var(--os-text-secondary)] hover:bg-[var(--os-surface-hover)] hover:text-[var(--os-text-primary)] transition-colors"
                              >
                                {copiedMessageId === message.id ? <Check size={12} /> : <Copy size={12} />}
                                <span>{copiedMessageId === message.id ? 'Đã sao chép' : 'Sao chép'}</span>
                              </button>
                            )}
                            {links.length > 0 && (
                              <a
                                href={links[0]}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="os-focus-ring inline-flex items-center gap-1 rounded-md border border-[var(--os-accent-border)] bg-[var(--os-accent-soft)] px-2 py-0.5 font-semibold text-[var(--os-accent)] hover:opacity-85 transition-opacity"
                              >
                                <ExternalLink size={11} />
                                <span>Mở link</span>
                              </a>
                            )}
                          </div>
                          <span className="font-mono">
                            {isSent ? 'Đã gửi' : 'Đã nhận'} · {formatTime(message.timestamp)}
                          </span>
                        </div>
                      </article>
                    );
                  })
                ) : (
                  <div className="flex h-44 items-center justify-center text-center text-sm text-[var(--os-text-muted)]">
                    Chưa có tin nhắn nào trong phiên này. Hãy gửi đoạn văn bản, liên kết hoặc dán ảnh (Ctrl+V)!
                  </div>
                )}
              </div>

              <form onSubmit={handleSendText} className="space-y-2.5">
                <textarea
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  placeholder="Dán đoạn mã, liên kết (mở trực tiếp), lời nhắn hoặc ảnh clipboard (Ctrl+V)…"
                  rows={3}
                  className="os-focus-ring w-full resize-y rounded-[var(--radius-md)] border border-[var(--os-border)] bg-[var(--os-surface-2)] p-3.5 text-sm text-[var(--os-text-primary)] placeholder:text-[var(--os-text-muted)] focus:border-[var(--os-accent)]"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs text-[var(--os-text-muted)]">
                    {formatBytes(new TextEncoder().encode(text).byteLength)} / {formatBytes(MAX_TEXT_SIZE)}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      iconLeft={<ImageIcon size={15} />}
                      onClick={handlePasteClipboardImage}
                    >
                      Dán ảnh
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={!text.trim()}
                      iconLeft={<Send size={15} />}
                    >
                      Gửi tin nhắn
                    </Button>
                  </div>
                </div>
              </form>
            </Card>
          ) : (
            <div className="space-y-4">
              {/* File Dropzone */}
              <Card
                onDragOver={(event) => {
                  event.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleFileDrop}
                className={`border-2 border-dashed p-6 sm:p-8 text-center transition-all ${
                  isDragging
                    ? 'border-[var(--os-accent)] bg-[var(--os-accent-soft)]'
                    : 'border-[var(--os-border-strong)]'
                }`}
              >
                <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-[var(--os-accent-soft)] text-[var(--os-accent)] border border-[var(--os-accent-border)]">
                  <FileUp size={26} />
                </div>
                <p className="text-base font-bold text-[var(--os-text-primary)]">
                  Kéo thả tệp/thư mục, chọn từ máy hoặc dán ảnh (Ctrl+V)
                </p>
                <p className="mt-1 text-xs text-[var(--os-text-muted)]">
                  Tối đa {formatBytes(MAX_FILE_SIZE)}/tệp · Ghi đĩa trực tiếp (OPFS) không tràn RAM · PC ↔ Mobile tối ưu.
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  disabled={busy}
                  className="sr-only"
                  onChange={(event) => enqueueFiles(event.target.files)}
                />
                <input
                  ref={folderInputRef}
                  type="file"
                  webkitdirectory=""
                  directory=""
                  multiple
                  disabled={busy}
                  className="sr-only"
                  onChange={(event) => enqueueFiles(event.target.files)}
                />
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    iconLeft={<FileUp size={14} />}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Chọn nhiều tệp
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    iconLeft={<FolderUp size={14} />}
                    onClick={() => folderInputRef.current?.click()}
                  >
                    Chọn thư mục
                  </Button>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--os-border)] bg-[var(--os-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--os-text-secondary)]">
                    <input
                      type="checkbox"
                      checked={enableCompression}
                      onChange={(e) => setEnableCompression(e.target.checked)}
                      className="accent-[var(--os-accent)]"
                    />
                    <span>Nén Gzip tự động (file chữ/code)</span>
                  </label>
                </div>

                {fileQueue.length > 0 && (
                  <div className="mx-auto mt-5 max-w-2xl space-y-2 text-left">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <p className="text-xs font-bold uppercase tracking-wider text-[var(--os-text-secondary)]">
                        Hàng đợi gửi ({fileQueue.length} tệp · {formatBytes(fileQueue.reduce((acc, i) => acc + i.file.size, 0))})
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={busy}
                          loading={busy}
                          iconLeft={<Send size={14} />}
                          onClick={handleSendFile}
                        >
                          {fileQueue.length > 1 ? `Gửi tất cả (${fileQueue.length})` : 'Gửi tệp ngay'}
                        </Button>
                        {fileQueue.length > 1 && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={busy}
                            iconLeft={<Archive size={14} />}
                            onClick={handleSendAsZip}
                          >
                            Gửi 1 gói .zip
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          disabled={busy}
                          onClick={() => {
                            setFileQueue([]);
                            if (fileInputRef.current) fileInputRef.current.value = '';
                            if (folderInputRef.current) folderInputRef.current.value = '';
                          }}
                        >
                          Xóa hết
                        </Button>
                      </div>
                    </div>

                    <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                      {fileQueue.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--os-border)] bg-[var(--os-surface-2)] px-3 py-2"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-[var(--os-text-primary)]">
                              {item.relativePath || item.file.name}
                            </p>
                            <p className="font-mono text-[11px] text-[var(--os-text-muted)]">
                              {formatBytes(item.file.size)}
                              {item.status === 'sending' ? ' · Đang gửi...' : item.status === 'failed' ? ' · Thất bại' : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={busy && item.status === 'sending'}
                            aria-label={`Bỏ ${item.file.name}`}
                            onClick={() => setFileQueue((prev) => prev.filter((x) => x.id !== item.id))}
                            className="os-focus-ring rounded-md p-1 text-[var(--os-text-muted)] hover:bg-[var(--os-surface-hover)] hover:text-red-400 disabled:opacity-40"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </Card>

              {/* Live Transfer Progress Cards */}
              {transfers.map((transfer) => {
                const percentage = transfer.fileSize
                  ? Math.min(100, Math.round((transfer.transferred / transfer.fileSize) * 100))
                  : 100;
                const isActive = ['preparing', 'sending', 'receiving'].includes(transfer.status);

                return (
                  <Card key={transfer.fileId} className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[var(--os-text-primary)]">
                          {transfer.fileName}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--os-text-secondary)]">
                          {transfer.direction === 'send' ? 'Đang gửi đi' : 'Đang nhận về'} ·{' '}
                          <span className="font-mono">
                            {formatBytes(transfer.transferred)} / {formatBytes(transfer.fileSize)}
                          </span>{' '}
                          · {transferStatusLabel(transfer.status)}
                        </p>
                        {isActive && transfer.speed > 0 && (
                          <p className="mt-0.5 font-mono text-xs text-[var(--os-accent)]">
                            {formatSpeed(transfer.speed)}
                            {transfer.fileSize > transfer.transferred
                              ? ` · ${formatRemainingTime((transfer.fileSize - transfer.transferred) / transfer.speed)}`
                              : ''}
                          </p>
                        )}
                      </div>

                      {isActive ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => sessionRef.current.fileTransfer.cancelTransfer(transfer.fileId)}
                        >
                          Hủy truyền
                        </Button>
                      ) : (
                        <span className="font-mono text-xs text-[var(--os-text-muted)]">
                          {formatSpeed(transfer.speed)}
                        </span>
                      )}
                    </div>

                    <div
                      className="mt-3.5 h-2.5 overflow-hidden rounded-full bg-[var(--os-surface-3)]"
                      role="progressbar"
                      aria-label={`Tiến trình ${transfer.fileName}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={percentage}
                    >
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[var(--os-accent)] to-amber-400 transition-[width] duration-200"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>

                    <p className="mt-1.5 text-right font-mono text-xs text-[var(--os-text-muted)]">
                      {percentage}%
                      {isActive && transfer.speed > 0 ? ` · ${formatSpeed(transfer.speed)}` : ''}
                    </p>
                  </Card>
                );
              })}

              {/* Completed Received Files */}
              {receivedFiles.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--os-text-secondary)]">
                    Đã nhận ({receivedFiles.length} tệp)
                  </p>
                  <div className="flex items-center gap-2">
                    {receivedFiles.length > 1 && (
                      <Button
                        type="button"
                        variant="primary"
                        size="xs"
                        iconLeft={<Download size={13} />}
                        onClick={handleDownloadAll}
                      >
                        Tải tất cả ({receivedFiles.length})
                      </Button>
                    )}
                    <Button type="button" variant="ghost" size="xs" onClick={handleClearReceived}>
                      Xóa danh sách
                    </Button>
                  </div>
                </div>
              )}

              {receivedFiles.map((file) => {
                const mime = String(file.mimeType || '');
                const isMedia = mime.startsWith('image/') || mime.startsWith('video/') || mime.startsWith('audio/');
                const isPdf = mime === 'application/pdf' || file.fileName.toLowerCase().endsWith('.pdf');
                const isText = isTextPreviewable(file.fileName, mime);
                const canPreview = isMedia || isPdf || isText;
                const isPreviewOpen = previewFileId === file.fileId;
                return (
                  <Card
                    key={file.fileId}
                    className="space-y-3 border-emerald-500/30 bg-[var(--os-success-soft)] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[var(--os-text-primary)]">
                          {file.fileName}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--os-text-secondary)]">
                          Đã nhận hoàn tất · <span className="font-mono">{formatBytes(file.fileSize)}</span>
                          {file.compressed ? ' · Đã giải nén Gzip' : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {canPreview && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            iconLeft={<Eye size={15} />}
                            onClick={() => handleTogglePreview(file)}
                          >
                            {isPreviewOpen ? 'Ẩn xem trước' : 'Xem trước'}
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          iconLeft={<Download size={15} />}
                          onClick={() => handleDownload(file)}
                        >
                          Tải xuống máy
                        </Button>
                      </div>
                    </div>

                    {canPreview && isPreviewOpen && (
                      <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--os-border)] bg-black/70 p-2">
                        {mime.startsWith('image/') && (
                          <img src={file.url} alt={file.fileName} className="mx-auto max-h-80 rounded object-contain" />
                        )}
                        {mime.startsWith('video/') && (
                          <video src={file.url} controls className="mx-auto max-h-80 w-full rounded" />
                        )}
                        {mime.startsWith('audio/') && (
                          <audio src={file.url} controls className="w-full" />
                        )}
                        {isPdf && (
                          <iframe src={file.url} title={file.fileName} className="h-96 w-full rounded bg-white" />
                        )}
                        {isText && !isPdf && (
                          <pre className="max-h-72 overflow-auto rounded bg-neutral-950 p-3 font-mono text-xs text-neutral-200 whitespace-pre-wrap break-words">
                            {previewTextMap[file.fileId] || 'Đang đọc nội dung...'}
                          </pre>
                        )}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </AnimatedContent>
      )}

      <p className="text-center text-xs leading-relaxed text-[var(--os-text-muted)] px-2">
        Offer/Answer chứa thông tin định tuyến mạng — chỉ ghép nối với thiết bị tin cậy. Kết nối yêu cầu HTTPS (hoặc localhost); STUN hỗ trợ xuyên NAT nhưng một số mạng doanh nghiệp nghiêm ngặt có thể chặn UDP.
      </p>
      {status === 'connected' && (
        <span className="sr-only">
          <Check />
        </span>
      )}
    </div>
  );
}
