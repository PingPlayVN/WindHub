// locket-streak-worker/src/index.js
import { decryptJsonPayload, encryptJsonPayload, maskEmail } from './crypto.js';
import { verifyWindHubFirebaseToken } from './firebaseAuth.js';
import {
  deleteLocketAccountDoc,
  getLocketAccountDoc,
  listLocketAccountDocs,
  upsertLocketAccountDoc,
} from './firestore.js';
import {
  buildCanonicalDriveFolderUrl,
  extractDriveFolderId,
  listDriveFolderImages,
} from './googleDrive.js';
import { fetchLocketUserProfile, loginLocketWithEmail, refreshLocketIdToken } from './locketAuth.js';
import {
  executeBlackStreakPostForDoc,
  fetchCurrentLocketStreak,
  runDueStreakPosts,
} from './locketStreak.js';
import { checkCardRendererHealth } from './streakCardRenderer.js';
import {
  encryptCustomTelegramBotToken,
  resolveTelegramBotToken,
  sanitizeTelegramChatId,
  sendTelegramStatusMessage,
} from './telegram.js';
import {
  broadcastWebPushUpdate,
  removePushSubscription,
  resolveOrInitVapidKeys,
  savePushSubscription,
} from './webPush.js';

const DEFAULT_ADMIN_EMAILS = ['trinhgiaphong2k9@gmail.com'];

function isWindHubAdminEmail(email, env = {}) {
  if (!email || typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  const extra = String(env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return DEFAULT_ADMIN_EMAILS.includes(normalized) || extra.includes(normalized);
}

function buildCorsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '*';
  const allowed = (env.ALLOWED_ORIGIN || '*').trim();
  const allowOrigin =
    allowed === '*'
      ? origin === 'null'
        ? '*'
        : origin
      : allowed
            .split(',')
            .map((s) => s.trim())
            .includes(origin)
        ? origin
        : allowed.split(',')[0].trim();

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(data, status, corsHeaders) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
    },
  });
}

function toSafeAccountSummary(doc) {
  if (!doc) return null;
  return {
    locketUid: doc.locketUid || '',
    locketEmailMasked: doc.locketEmailMasked || '',
    username: doc.username || '',
    displayName: doc.displayName || '',
    avatarUrl: doc.avatarUrl || '',
    scheduleTime: doc.scheduleTime || '20:00',
    timezone: doc.timezone || 'Asia/Ho_Chi_Minh',
    streakEnabled: Boolean(doc.streakEnabled),
    isPrivate: doc.isPrivate !== false,
    autoDelete: Boolean(doc.autoDelete),
    showStreakOnImage: doc.showStreakOnImage !== false,
    siteUrl: doc.siteUrl || '',
    photoSource: doc.photoSource === 'drive' ? 'drive' : 'ticket',
    driveFolderId: doc.driveFolderId || '',
    driveFolderUrl: doc.driveFolderUrl || '',
    driveNextIndex: Math.max(0, Number(doc.driveNextIndex || 0)),
    driveCachedTotal: Math.max(0, Number(doc.driveCachedTotal || 0)),
    driveWhenFinished: doc.driveWhenFinished === 'ticket' ? 'ticket' : 'loop',
    lastDriveFileName: doc.lastDriveFileName || '',
    lastDriveFileId: doc.lastDriveFileId || '',
    lastPostSource: doc.lastPostSource || '',
    lastDriveWarning: doc.lastDriveWarning || '',
    lastStreakDateVN: doc.lastStreakDateVN || '',
    lastStreakCount: Number(doc.lastStreakCount || 0),
    lastPostAt: doc.lastPostAt || '',
    lastPostStatus: doc.lastPostStatus || '',
    lastPostError: doc.lastPostError || '',
    lastMomentId: doc.lastMomentId || '',
    lastDeletedAfterPost: Boolean(doc.lastDeletedAfterPost),
    lastDeleteError: doc.lastDeleteError || '',
    telegramEnabled: Boolean(doc.telegramEnabled),
    telegramChatId: doc.telegramChatId || '',
    hasCustomTelegramBotToken: Boolean(doc.encryptedTelegramBotToken),
    hasEncryptedCredentials: Boolean(doc.encryptedCredentials),
    hasStoredPassword: Boolean(doc.hasStoredPassword),
    encryptionAlgorithm: doc.encryptionAlgorithm || 'AES-256-GCM',
    updatedAt: doc.updatedAt || '',
  };
}

function mergeDriveConfigPatch(existing = {}, body = {}) {
  const next = { ...existing };

  if (body?.photoSource === 'drive' || body?.photoSource === 'ticket') {
    next.photoSource = body.photoSource;
  } else if (!next.photoSource) {
    next.photoSource = 'ticket';
  }

  if (typeof body?.driveFolderUrl === 'string') {
    const rawTrimmed = body.driveFolderUrl.trim();
    if (!rawTrimmed) {
      next.driveFolderId = '';
      next.driveFolderUrl = '';
      next.driveNextIndex = 0;
      next.driveCachedTotal = 0;
    } else {
      const folderId = extractDriveFolderId(rawTrimmed);
      if (!folderId) {
        const err = new Error(
          'Link thư mục Google Drive không hợp lệ. Vui lòng dán link dạng https://drive.google.com/drive/folders/...',
        );
        err.status = 400;
        throw err;
      }
      const folderChanged = folderId !== existing.driveFolderId;
      next.driveFolderId = folderId;
      next.driveFolderUrl = buildCanonicalDriveFolderUrl(folderId);
      if (folderChanged && typeof body?.driveNextIndex !== 'number') {
        next.driveNextIndex = 0;
      }
    }
  }

  if (typeof body?.driveNextIndex === 'number' && Number.isFinite(body.driveNextIndex)) {
    next.driveNextIndex = Math.max(0, Math.floor(body.driveNextIndex));
  }

  if (typeof body?.driveCachedTotal === 'number' && Number.isFinite(body.driveCachedTotal)) {
    next.driveCachedTotal = Math.max(0, Math.floor(body.driveCachedTotal));
  }

  if (body?.driveWhenFinished === 'loop' || body?.driveWhenFinished === 'ticket') {
    next.driveWhenFinished = body.driveWhenFinished;
  } else if (!next.driveWhenFinished) {
    next.driveWhenFinished = 'loop';
  }

  // Khóa caption người dùng: ảnh Drive dùng banner góc dưới phải ép trực tiếp vào ảnh
  next.driveOverlayMode = 'none';
  next.driveCaptionText = '';

  return next;
}

function extractBearerToken(request) {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice(7).trim();
}

function validateScheduleTime(rawTime) {
  if (typeof rawTime !== 'string') return '20:00';
  const trimmed = rawTime.trim();
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed) ? trimmed : '20:00';
}

function sanitizeSiteUrl(rawUrl, fallback = '') {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return fallback;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Fallback URL
  }
  return fallback;
}

export function createWorkerHandler(fetchFn = fetch) {
  return async function handleRequest(request, env = {}) {
    const corsHeaders = buildCorsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    try {
      if ((request.method === 'GET' || request.method === 'HEAD') && (path === '/' || path === '/health')) {
        if (request.method === 'HEAD') {
          return new Response(null, {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              ...corsHeaders,
            },
          });
        }
        const renderer = await checkCardRendererHealth();
        return jsonResponse(
          {
            ok: true,
            service: 'locket-streak-worker',
            version: '2026.12.27-v3',
            configured: {
              encryptionSecret: Boolean(env.ENCRYPTION_SECRET),
              locketApiKey: true,
              serviceAccount: Boolean(env.FIREBASE_SERVICE_ACCOUNT_JSON),
              cronSecret: Boolean(env.CRON_SECRET),
              schedulerActive: Boolean(env.FIREBASE_SERVICE_ACCOUNT_JSON),
              rendererReady: renderer.ready,
              rendererError: renderer.error,
            },
          },
          200,
          corsHeaders,
        );
      }

      if (request.method === 'GET' && path === '/api/push/vapid-public-key') {
        const vapidKeys = await resolveOrInitVapidKeys(env, fetchFn);
        return jsonResponse({ ok: true, publicKey: vapidKeys.publicKey }, 200, corsHeaders);
      }

      if (request.method === 'POST' && path === '/api/push/subscribe') {
        const body = await request.json().catch(() => null);
        const token = extractBearerToken(request);
        let userMeta = {};
        if (token) {
          try {
            const u = await verifyWindHubFirebaseToken(token, env, fetchFn);
            userMeta = { uid: u.uid, email: u.email };
          } catch {
            // Cho phép thiết bị chưa đăng nhập vẫn nhận thông báo cập nhật hệ thống
          }
        }
        const saved = await savePushSubscription(
          body?.subscription,
          {
            ...userMeta,
            userAgent: request.headers.get('User-Agent') || '',
          },
          env,
          fetchFn,
        );
        return jsonResponse({ ok: true, ...saved }, 200, corsHeaders);
      }

      if (request.method === 'POST' && path === '/api/push/unsubscribe') {
        const body = await request.json().catch(() => null);
        await removePushSubscription(body?.endpoint, env, fetchFn);
        return jsonResponse({ ok: true }, 200, corsHeaders);
      }

      if (request.method === 'POST' && path === '/api/push/broadcast') {
        const expectedCron = (env.CRON_SECRET || '').trim();
        const cronKey = request.headers.get('x-cron-key')?.trim() || '';
        const bearer = extractBearerToken(request);
        let authorized = Boolean(expectedCron && (cronKey === expectedCron || bearer === expectedCron));

        if (!authorized && bearer) {
          try {
            const user = await verifyWindHubFirebaseToken(bearer, env, fetchFn);
            authorized = isWindHubAdminEmail(user?.email, env);
          } catch {
            authorized = false;
          }
        }

        if (!authorized) {
          return jsonResponse(
            { ok: false, error: 'Chỉ Admin WindHub mới có quyền gửi thông báo cập nhật.' },
            403,
            corsHeaders,
          );
        }

        const body = await request.json().catch(() => ({}));
        const title = String(body?.title || 'WindHub vừa có bản cập nhật mới!').trim();
        const message = String(
          body?.body || 'Mở WindHub ngay để trải nghiệm các tính năng & trò chơi mới nhất.',
        ).trim();
        const targetUrl = String(body?.url || '/').trim() || '/';
        const tag = String(body?.tag || 'windhub-update').trim() || 'windhub-update';

        const summary = await broadcastWebPushUpdate(
          {
            title,
            body: message,
            url: targetUrl,
            icon: '/windhub-192.png',
            badge: '/windhub-192.png',
            tag,
          },
          env,
          fetchFn,
        );
        return jsonResponse({ ok: true, ...summary }, 200, corsHeaders);
      }

      if (request.method === 'GET' && path === '/api/admin/locket-accounts') {
        const bearer = extractBearerToken(request);
        let authorized = false;
        if (bearer) {
          try {
            const user = await verifyWindHubFirebaseToken(bearer, env, fetchFn);
            authorized = isWindHubAdminEmail(user?.email, env);
          } catch {
            authorized = false;
          }
        }
        if (!authorized) {
          return jsonResponse(
            { ok: false, error: 'Chỉ Admin WindHub mới có quyền xem danh sách tài khoản Locket.' },
            403,
            corsHeaders,
          );
        }

        const docs = await listLocketAccountDocs(env, fetchFn);
        const accounts = docs.map(({ uid, data }) => {
          const streakVal = Math.max(0, Number(data?.lastStreakCount ?? data?.streakCount) || 0);
          return {
            uid: String(uid || data?.windhubUid || ''),
            windhubUid: String(data?.windhubUid || uid || ''),
            windhubEmail: String(data?.windhubEmail || ''),
            locketEmail: String(data?.locketEmail || ''),
            displayName: String(data?.displayName || ''),
            username: String(data?.username || ''),
            avatarUrl: String(data?.avatarUrl || ''),
            connected: data?.connected !== false,
            streakEnabled: Boolean(data?.streakEnabled),
            streakCount: streakVal,
            lastStreakCount: streakVal,
            scheduleTime: String(data?.scheduleTime || '').trim(),
            lastStreakStatus: String(data?.lastStreakStatus || ''),
            lastStreakDate: String(data?.lastStreakDate || ''),
            updatedAt: String(data?.updatedAt || ''),
          };
        });
        return jsonResponse({ ok: true, count: accounts.length, accounts }, 200, corsHeaders);
      }

      if ((request.method === 'GET' || request.method === 'POST') && path === '/api/locket/streak/cron') {
        const expectedCron = (env.CRON_SECRET || '').trim();
        const queryKey = (url.searchParams.get('key') || '').trim();
        const providedCron =
          queryKey || request.headers.get('x-cron-key')?.trim() || extractBearerToken(request);
        if (!expectedCron || providedCron !== expectedCron) {
          return jsonResponse({ ok: false, error: 'Cron key không hợp lệ.' }, 401, corsHeaders);
        }
        const summary = await runDueStreakPosts(env, fetchFn);
        return jsonResponse({ ok: true, ...summary }, 200, corsHeaders);
      }

      if (
        path !== '/api/locket/login' &&
        path !== '/api/locket/status' &&
        path !== '/api/locket/logout' &&
        path !== '/api/locket/streak/config' &&
        path !== '/api/locket/streak/post-now' &&
        path !== '/api/locket/drive/inspect' &&
        path !== '/api/locket/telegram/test'
      ) {
        return jsonResponse({ ok: false, error: 'Endpoint không tồn tại.' }, 404, corsHeaders);
      }

      const windhubIdToken = extractBearerToken(request);
      let windhubUser;
      try {
        windhubUser = await verifyWindHubFirebaseToken(windhubIdToken, env, fetchFn);
      } catch (authErr) {
        return jsonResponse(
          { ok: false, error: authErr.message || 'Xác thực WindHub thất bại.' },
          401,
          corsHeaders,
        );
      }

      if (request.method === 'POST' && path === '/api/locket/drive/inspect') {
        const body = await request.json().catch(() => ({}));
        const rawUrl = typeof body?.driveFolderUrl === 'string' ? body.driveFolderUrl : '';
        let inspected;
        try {
          inspected = await listDriveFolderImages(rawUrl, env, fetchFn);
        } catch (driveErr) {
          return jsonResponse(
            { ok: false, error: driveErr?.message || 'Không kiểm tra được thư mục Google Drive.' },
            400,
            corsHeaders,
          );
        }

        let savedAccount = null;
        let savedToFirestore = false;
        if (body?.autoSave !== false) {
          try {
            const existing = await getLocketAccountDoc(
              windhubUser.uid,
              windhubIdToken,
              env,
              fetchFn,
            );
            if (existing && existing.encryptedCredentials) {
              const folderChanged = existing.driveFolderId !== inspected.folderId;
              const nextDoc = {
                ...existing,
                photoSource: 'drive',
                driveFolderId: inspected.folderId,
                driveFolderUrl: inspected.folderUrl,
                driveCachedTotal: inspected.totalImages,
                driveNextIndex: folderChanged
                  ? 0
                  : Math.max(0, Number(existing.driveNextIndex || 0)),
                driveWhenFinished: existing.driveWhenFinished === 'ticket' ? 'ticket' : 'loop',
                driveOverlayMode: 'none',
                driveCaptionText: '',
                streakEnabled: true,
                siteUrl: sanitizeSiteUrl(body?.siteUrl, existing.siteUrl || ''),
                updatedAt: new Date().toISOString(),
              };
              const saved = await upsertLocketAccountDoc(
                windhubUser.uid,
                nextDoc,
                windhubIdToken,
                env,
                fetchFn,
              );
              savedAccount = toSafeAccountSummary(saved);
              savedToFirestore = true;
            }
          } catch (saveErr) {
            console.warn('[locket-streak] autoSave drive folder warn:', saveErr?.message || saveErr);
          }
        }

        return jsonResponse(
          {
            ok: true,
            folderId: inspected.folderId,
            folderUrl: inspected.folderUrl,
            source: inspected.source,
            totalImages: inspected.totalImages,
            files: inspected.files.map((f) => ({
              id: f.id,
              name: f.name,
              index: f.index,
              thumbUrl: f.thumbUrl,
              previewUrl: f.previewUrl,
            })),
            savedToFirestore,
            account: savedAccount,
          },
          200,
          corsHeaders,
        );
      }

      if (request.method === 'GET' && path === '/api/locket/status') {
        let doc = await getLocketAccountDoc(windhubUser.uid, windhubIdToken, env, fetchFn);
        if (
          doc &&
          doc.encryptedCredentials &&
          (!doc.lastStreakCount || Number(doc.lastStreakCount) <= 0) &&
          env.ENCRYPTION_SECRET
        ) {
          try {
            const creds = await decryptJsonPayload(doc.encryptedCredentials, env.ENCRYPTION_SECRET);
            const refreshed = await refreshLocketIdToken(
              {
                refreshToken: creds.refreshToken,
                locketApiKey: env.LOCKET_FIREBASE_API_KEY,
                secureTokenBase: env.LOCKET_SECURETOKEN_BASE,
              },
              fetchFn,
            );
            const liveStreak = await fetchCurrentLocketStreak(
              { idToken: refreshed.idToken, locketApiBase: env.LOCKET_API_BASE },
              fetchFn,
            );
            if (liveStreak && typeof liveStreak.count === 'number' && liveStreak.count > 0) {
              doc = await upsertLocketAccountDoc(
                windhubUser.uid,
                {
                  ...doc,
                  lastStreakCount: liveStreak.count,
                  ...(liveStreak.lastUpdated && !doc.lastStreakDateVN
                    ? { lastStreakDateVN: liveStreak.lastUpdated }
                    : {}),
                },
                windhubIdToken,
                env,
                fetchFn,
              );
            }
          } catch {
            // Giữ nguyên doc đã lưu nếu Locket API tạm thời không phản hồi
          }
        }
        return jsonResponse(
          {
            ok: true,
            connected: Boolean(doc && doc.encryptedCredentials),
            account: toSafeAccountSummary(doc),
          },
          200,
          corsHeaders,
        );
      }

      if (request.method === 'POST' && path === '/api/locket/logout') {
        await deleteLocketAccountDoc(windhubUser.uid, windhubIdToken, env, fetchFn);
        return jsonResponse({ ok: true, disconnected: true }, 200, corsHeaders);
      }

        if (request.method === 'POST' && path === '/api/locket/telegram/test') {
          const existing = await getLocketAccountDoc(windhubUser.uid, windhubIdToken, env, fetchFn);
          const body = await request.json().catch(() => ({}));
          const rawChatId =
            typeof body?.telegramChatId === 'string'
              ? body.telegramChatId
              : existing?.telegramChatId || '';
          const chatId = sanitizeTelegramChatId(rawChatId);
          if (!chatId) {
            return jsonResponse(
              {
                ok: false,
                error:
                  'Telegram Chat ID / Group ID không hợp lệ (ví dụ cá nhân: 123456789, group: -1001234567890).',
              },
              400,
              corsHeaders,
            );
          }

          const customTokenInput =
            typeof body?.telegramBotToken === 'string' ? body.telegramBotToken.trim() : '';
          const botToken = await resolveTelegramBotToken({
            doc: existing,
            overrideBotToken: customTokenInput,
            env,
          });
          const testText = [
            '🔔 <b>WindHub • Kiểm tra thông báo Telegram</b>',
            `✅ Kết nối thành công tới Chat ID <code>${chatId}</code>!`,
            '🔥 Hệ thống sẽ tự động gửi trạng thái giữ chuỗi Locket về đây mỗi lần đăng bài.',
          ].join('\n');

          const sent = await sendTelegramStatusMessage({ chatId, botToken, text: testText }, fetchFn);
          if (!sent.ok) {
            return jsonResponse({ ok: false, error: sent.error }, 400, corsHeaders);
          }
          return jsonResponse({ ok: true, messageId: sent.messageId }, 200, corsHeaders);
        }

        if (request.method === 'POST' && path === '/api/locket/streak/config') {
        const existing = await getLocketAccountDoc(windhubUser.uid, windhubIdToken, env, fetchFn);
        if (!existing || !existing.encryptedCredentials) {
          return jsonResponse(
            { ok: false, error: 'Bạn chưa liên kết tài khoản Locket.' },
            404,
            corsHeaders,
          );
        }
        const body = await request.json().catch(() => ({}));
        const withDrive = mergeDriveConfigPatch(existing, body);
        let encryptedTelegramBotToken = existing.encryptedTelegramBotToken || '';
        if (body?.clearTelegramBotToken === true) {
          encryptedTelegramBotToken = '';
        } else if (typeof body?.telegramBotToken === 'string' && body.telegramBotToken.trim()) {
          encryptedTelegramBotToken = await encryptCustomTelegramBotToken(
            body.telegramBotToken.trim(),
            env.ENCRYPTION_SECRET,
          );
        }

        const parsedChatId =
          typeof body?.telegramChatId === 'string'
            ? sanitizeTelegramChatId(body.telegramChatId)
            : sanitizeTelegramChatId(existing.telegramChatId || '');

        if (
          typeof body?.telegramChatId === 'string' &&
          body.telegramChatId.trim() !== '' &&
          !parsedChatId
        ) {
          return jsonResponse(
            {
              ok: false,
              error:
                'Telegram Chat ID / Group ID không hợp lệ (ví dụ: 123456789 hoặc -1001234567890).',
            },
            400,
            corsHeaders,
          );
        }

          const parsedTelegramEnabled =
            typeof body?.telegramEnabled === 'boolean'
              ? body.telegramEnabled
              : Boolean(existing.telegramEnabled);

          if (parsedTelegramEnabled && !parsedChatId) {
            return jsonResponse(
              {
                ok: false,
                error: 'Vui lòng nhập Telegram Chat ID / Group ID hợp lệ trước khi bật thông báo.',
              },
              400,
              corsHeaders,
            );
          }

          if (parsedTelegramEnabled && !encryptedTelegramBotToken) {
            return jsonResponse(
              {
                ok: false,
                error: 'Vui lòng nhập Bot Token riêng từ @BotFather trước khi bật thông báo Telegram.',
              },
              400,
              corsHeaders,
            );
          }

          const nextDoc = {
            ...withDrive,
            streakEnabled:
              typeof body?.streakEnabled === 'boolean'
                ? body.streakEnabled
                : Boolean(existing.streakEnabled),
            scheduleTime:
              typeof body?.scheduleTime === 'string'
                ? validateScheduleTime(body.scheduleTime)
                : existing.scheduleTime || '20:00',
            isPrivate:
              typeof body?.isPrivate === 'boolean'
                ? body.isPrivate
                : existing.isPrivate !== false,
            autoDelete:
              typeof body?.autoDelete === 'boolean'
                ? body.autoDelete
                : Boolean(existing.autoDelete),
            showStreakOnImage:
              typeof body?.showStreakOnImage === 'boolean'
                ? body.showStreakOnImage
                : existing.showStreakOnImage !== false,
            telegramEnabled: parsedTelegramEnabled,
            telegramChatId: parsedChatId,
            encryptedTelegramBotToken,
            siteUrl: sanitizeSiteUrl(body?.siteUrl, existing.siteUrl || ''),
            updatedAt: new Date().toISOString(),
          };
        const saved = await upsertLocketAccountDoc(
          windhubUser.uid,
          nextDoc,
          windhubIdToken,
          env,
          fetchFn,
        );
        return jsonResponse({ ok: true, account: toSafeAccountSummary(saved) }, 200, corsHeaders);
      }

      if (request.method === 'POST' && path === '/api/locket/streak/post-now') {
        const existing = await getLocketAccountDoc(windhubUser.uid, windhubIdToken, env, fetchFn);
        if (!existing || !existing.encryptedCredentials) {
          return jsonResponse(
            { ok: false, error: 'Bạn chưa liên kết tài khoản Locket.' },
            404,
            corsHeaders,
          );
        }
        const body = await request.json().catch(() => ({}));
        const withDrive = mergeDriveConfigPatch(existing, body);
        let postNowEncryptedBotToken = existing.encryptedTelegramBotToken || '';
        if (typeof body?.telegramBotToken === 'string' && body.telegramBotToken.trim()) {
          postNowEncryptedBotToken = await encryptCustomTelegramBotToken(
            body.telegramBotToken.trim(),
            env.ENCRYPTION_SECRET,
          );
        }
        const docWithSite = {
          ...withDrive,
          ...(typeof body?.isPrivate === 'boolean' ? { isPrivate: body.isPrivate } : {}),
          ...(typeof body?.autoDelete === 'boolean' ? { autoDelete: body.autoDelete } : {}),
          ...(typeof body?.showStreakOnImage === 'boolean'
            ? { showStreakOnImage: body.showStreakOnImage }
            : {}),
          ...(typeof body?.telegramEnabled === 'boolean'
            ? { telegramEnabled: body.telegramEnabled }
            : {}),
          ...(typeof body?.telegramChatId === 'string'
            ? { telegramChatId: sanitizeTelegramChatId(body.telegramChatId) }
            : {}),
          encryptedTelegramBotToken: postNowEncryptedBotToken,
          siteUrl: sanitizeSiteUrl(body?.siteUrl, existing.siteUrl || ''),
        };
        const posted = await executeBlackStreakPostForDoc(
          {
            uid: windhubUser.uid,
            doc: docWithSite,
            windhubIdToken,
            env,
          },
          fetchFn,
        );
        return jsonResponse(
          {
            ok: true,
            momentId: posted.momentId,
            yyyymmdd: posted.yyyymmdd,
            deletedAfterPost: posted.deletedAfterPost,
            deleteError: posted.deleteError || '',
            usedFallbackBlackImage: posted.usedFallbackBlackImage,
            renderError: posted.renderError,
            postedSource: posted.postedSource,
            postedDriveFile: posted.postedDriveFile,
            driveWarning: posted.driveWarning,
            account: toSafeAccountSummary(posted.saved),
          },
          200,
          corsHeaders,
        );
      }

      if (request.method === 'POST' && path === '/api/locket/login') {
        const body = await request.json().catch(() => null);
        const email = typeof body?.email === 'string' ? body.email.trim() : '';
        const password = typeof body?.password === 'string' ? body.password : '';
        const savePassword = Boolean(body?.savePassword);
        const scheduleTime = validateScheduleTime(body?.scheduleTime);
        const timezone =
          typeof body?.timezone === 'string' && body.timezone.trim()
            ? body.timezone.trim()
            : 'Asia/Ho_Chi_Minh';

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return jsonResponse({ ok: false, error: 'Email Locket không hợp lệ.' }, 400, corsHeaders);
        }
        if (!password || password.length < 4) {
          return jsonResponse(
            { ok: false, error: 'Vui lòng nhập mật khẩu Locket hợp lệ.' },
            400,
            corsHeaders,
          );
        }

        const authRes = await loginLocketWithEmail(
          {
            email,
            password,
            locketApiKey: env.LOCKET_FIREBASE_API_KEY,
            authApiBase: env.LOCKET_AUTH_API_BASE,
          },
          fetchFn,
        );

        const [profile, liveStreak] = await Promise.all([
          fetchLocketUserProfile(
            {
              localId: authRes.localId,
              idToken: authRes.idToken,
              firestoreBase: env.LOCKET_FIRESTORE_BASE,
              locketApiBase: env.LOCKET_API_BASE,
            },
            fetchFn,
          ),
          fetchCurrentLocketStreak(
            {
              idToken: authRes.idToken,
              locketApiBase: env.LOCKET_API_BASE,
            },
            fetchFn,
          ),
        ]);

        const secretPayload = {
          email: authRes.email,
          localId: authRes.localId,
          refreshToken: authRes.refreshToken,
          ...(savePassword ? { password } : {}),
          savedAt: new Date().toISOString(),
        };

        const encryptedCredentials = await encryptJsonPayload(secretPayload, env.ENCRYPTION_SECRET);
        const nowIso = new Date().toISOString();

        const firestoreDoc = {
          windhubUid: windhubUser.uid,
          windhubEmail: windhubUser.email || '',
          locketUid: authRes.localId,
          locketEmailMasked: maskEmail(authRes.email),
          username: profile?.username || '',
          displayName: profile?.displayName || authRes.displayName || authRes.email.split('@')[0],
          avatarUrl: profile?.avatarUrl || '',
          encryptedCredentials,
          encryptionAlgorithm: 'AES-256-GCM',
          hasStoredPassword: savePassword,
          scheduleTime,
          timezone,
          streakEnabled: true,
          isPrivate: body?.isPrivate !== false,
          autoDelete: Boolean(body?.autoDelete),
          showStreakOnImage: body?.showStreakOnImage !== false,
          ...(liveStreak && typeof liveStreak.count === 'number'
            ? { lastStreakCount: Math.max(0, liveStreak.count) }
            : {}),
          siteUrl: sanitizeSiteUrl(body?.siteUrl, ''),
          updatedAt: nowIso,
        };

        const saved = await upsertLocketAccountDoc(
          windhubUser.uid,
          firestoreDoc,
          windhubIdToken,
          env,
          fetchFn,
        );

        return jsonResponse(
          {
            ok: true,
            connected: true,
            account: toSafeAccountSummary(saved),
          },
          200,
          corsHeaders,
        );
      }

      return jsonResponse({ ok: false, error: 'Method không được hỗ trợ.' }, 405, corsHeaders);
    } catch (err) {
      const status = typeof err?.status === 'number' ? err.status : 500;
      if (status >= 500) {
        console.error('[locket-streak-worker] Unhandled error:', err);
      }
      return jsonResponse(
        { ok: false, error: err?.message || 'Lỗi máy chủ nội bộ.' },
        status,
        corsHeaders,
      );
    }
  };
}

export default {
  fetch: createWorkerHandler(fetch),
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runDueStreakPosts(env, fetch));
  },
};
