// locket-streak-worker/src/telegram.js
// Gửi thông báo trạng thái giữ chuỗi Locket qua Telegram Bot API (cá nhân hoặc group).

import { decryptJsonPayload, encryptJsonPayload } from './crypto.js';

export function escapeTelegramHtml(str) {
  return String(str || '').replace(/[&<>]/g, (ch) =>
    ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : '&gt;',
  );
}

/**
 * Chuẩn hóa Telegram Chat ID / Group ID (`123456789`, `-1001234567890`, hoặc `@group_username`).
 */
export function sanitizeTelegramChatId(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^-?\d{5,20}$/.test(s)) return s;
  if (/^@[a-zA-Z0-9_]{4,32}$/.test(s)) return s;
  return '';
}

export async function encryptCustomTelegramBotToken(rawToken, secret) {
  const token = String(rawToken || '').trim();
  if (!token) return '';
  return encryptJsonPayload({ botToken: token }, secret);
}

export async function resolveTelegramBotToken({ doc, overrideBotToken = '', env }) {
  const directOverride = String(overrideBotToken || '').trim();
  if (directOverride) return directOverride;

  if (doc?.encryptedTelegramBotToken && env?.ENCRYPTION_SECRET) {
    try {
      const dec = await decryptJsonPayload(doc.encryptedTelegramBotToken, env.ENCRYPTION_SECRET);
      if (dec?.botToken) return String(dec.botToken).trim();
    } catch {
      return '';
    }
  }

  return '';
}

function formatViDateTime(date = new Date(), timeZone = 'Asia/Ho_Chi_Minh') {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour12: false,
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export function formatLocketStreakTelegramMessage({
  status = 'posted',
  displayName = '',
  username = '',
  streakCount = 0,
  postedSource = 'ticket',
  driveFile = null,
  isPrivate = true,
  autoDelete = false,
  deletedAfterPost = false,
  deleteError = '',
  errorMessage = '',
  triggerMode = 'cron',
  now = new Date(),
  timeZone = 'Asia/Ho_Chi_Minh',
} = {}) {
  const safeName = escapeTelegramHtml(displayName || username || 'Người dùng Locket');
  const safeUser = username ? ` (@${escapeTelegramHtml(String(username).replace(/^@/, ''))})` : '';
  const modeLabel = triggerMode === 'manual' ? 'Thủ công' : 'Tự động theo lịch';
  const timeLabel = escapeTelegramHtml(formatViDateTime(now, timeZone));

  if (status === 'skipped_already_streaked') {
    return [
      '🔥 <b>WindHub • Locket Auto Streak</b>',
      `⏭️ <b>Bỏ qua đăng (${escapeTelegramHtml(modeLabel)})</b>`,
      `👤 Tài khoản: <b>${safeName}</b>${safeUser}`,
      `✨ Lý do: Hôm nay tài khoản đã đạt chuỗi <b>${Math.max(1, Number(streakCount) || 1)} ngày</b> trên Locket.`,
      `🕒 Kiểm tra lúc: <code>${timeLabel} (GMT+7)</code>`,
    ].join('\n');
  }

  if (status === 'error') {
    return [
      '🔥 <b>WindHub • Locket Auto Streak</b>',
      `❌ <b>Đăng giữ chuỗi thất bại (${escapeTelegramHtml(modeLabel)})</b>`,
      `👤 Tài khoản: <b>${safeName}</b>${safeUser}`,
      `⚠️ Lỗi: <code>${escapeTelegramHtml(errorMessage || 'Lỗi không xác định')}</code>`,
      `🕒 Thời gian: <code>${timeLabel} (GMT+7)</code>`,
    ].join('\n');
  }

  const sourceLine =
    postedSource === 'drive' && driveFile?.name
      ? `🖼️ Nguồn ảnh: Google Drive (<code>${escapeTelegramHtml(driveFile.name)}</code> • #${Number(driveFile.index || 0) + 1}/${Number(driveFile.total || 1)})`
      : '🎫 Nguồn ảnh: Thẻ xác nhận WindHub';

  const privacyLine = isPrivate ? '🔒 Chế độ: Chỉ mình tôi' : '🌍 Chế độ: Công khai';

  const lines = [
    '🔥 <b>WindHub • Locket Auto Streak</b>',
    `✅ <b>Đăng giữ chuỗi thành công (${escapeTelegramHtml(modeLabel)})</b>`,
    `👤 Tài khoản: <b>${safeName}</b>${safeUser}`,
    `🔥 Chuỗi hiện tại: <b>${Math.max(1, Number(streakCount) || 1)} ngày</b>`,
    sourceLine,
    privacyLine,
  ];

  if (autoDelete) {
    if (deletedAfterPost) {
      lines.push('🗑️ Tự xóa ảnh: <b>Đã xóa khỏi Locket</b>');
    } else {
      lines.push(
        `⚠️ Tự xóa ảnh: Chưa xóa được (<code>${escapeTelegramHtml(deleteError || 'Lỗi xóa')}</code>)`,
      );
    }
  }

  lines.push(`🕒 Thời gian: <code>${timeLabel} (GMT+7)</code>`);
  return lines.join('\n');
}

export async function sendTelegramStatusMessage(
  { chatId, botToken, text },
  fetchFn = fetch,
) {
  const targetChatId = sanitizeTelegramChatId(chatId);
  const token = String(botToken || '').trim();
  if (!targetChatId) {
    return { ok: false, error: 'Telegram Chat ID / Group ID không hợp lệ.' };
  }
  if (!token) {
    return {
      ok: false,
      error: 'Chưa có Bot Token riêng. Hãy tạo bot trên @BotFather rồi dán Bot Token vào ô cấu hình.',
    };
  }

  try {
    const res = await fetchFn(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: targetChatId,
        text: String(text || ''),
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body?.ok === false) {
      return {
        ok: false,
        error: body?.description || `Telegram HTTP ${res.status}`,
      };
    }
    return { ok: true, messageId: body?.result?.message_id || null, error: '' };
  } catch (err) {
    return { ok: false, error: err?.message || 'Không kết nối được Telegram API.' };
  }
}

export async function notifyLocketStreakTelegram(
  {
    doc,
    env,
    overrideBotToken = '',
    status,
    streakCount,
    postedSource,
    driveFile,
    isPrivate,
    autoDelete,
    deletedAfterPost,
    deleteError,
    errorMessage,
    triggerMode,
    now,
  },
  fetchFn = fetch,
) {
  if (!doc?.telegramEnabled) {
    return { ok: false, skipped: true };
  }
  const chatId = sanitizeTelegramChatId(doc.telegramChatId);
  if (!chatId) {
    return { ok: false, skipped: true };
  }
  const botToken = await resolveTelegramBotToken({ doc, overrideBotToken, env });
  if (!botToken) {
    return { ok: false, error: 'Missing personal Telegram bot token' };
  }

  const text = formatLocketStreakTelegramMessage({
    status,
    displayName: doc.displayName || '',
    username: doc.username || '',
    streakCount,
    postedSource,
    driveFile,
    isPrivate,
    autoDelete,
    deletedAfterPost,
    deleteError,
    errorMessage,
    triggerMode,
    now,
    timeZone: doc.timezone || 'Asia/Ho_Chi_Minh',
  });

  return sendTelegramStatusMessage({ chatId, botToken, text }, fetchFn);
}
