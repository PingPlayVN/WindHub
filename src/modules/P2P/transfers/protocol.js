export const MIN_CHUNK_SIZE = 16 * 1024;
export const LEGACY_CHUNK_SIZE = 64 * 1024;
export const DEFAULT_CHUNK_SIZE = 128 * 1024;
export const MAX_CHUNK_SIZE = 128 * 1024;
export const HIGH_WATERMARK = 10 * 1024 * 1024;
export const LOW_WATERMARK = 6 * 1024 * 1024;
export const MAX_IN_FLIGHT_BYTES = 20 * 1024 * 1024;
export const ACK_BATCH_CHUNKS = 16;
export const ACK_BATCH_BYTES = 2 * 1024 * 1024;
export const ACK_BATCH_INTERVAL_MS = 40;
export const MAX_FRAME_HEADER_BYTES = 4096;
export const PROGRESS_INTERVAL_MS = 120;
export const MAX_FILE_SIZE = 4 * 1024 * 1024 * 1024; // 4 GiB (OPFS streaming)
export const MAX_TEXT_SIZE = 1024 * 1024;
export const MAX_FILE_NAME_LENGTH = 255;
export const OPFS_STREAM_THRESHOLD_BYTES = 32 * 1024 * 1024; // 32 MiB
export const OPFS_FLUSH_BATCH_BYTES = 2 * 1024 * 1024; // 2 MiB
export const COMPRESS_MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MiB

const COMPRESSIBLE_EXTENSIONS = new Set([
  'txt', 'json', 'csv', 'tsv', 'log', 'md', 'js', 'jsx', 'ts', 'tsx',
  'rs', 'py', 'html', 'css', 'xml', 'svg', 'yaml', 'yml', 'toml', 'sql',
]);

export function isCompressibleFile(fileName = '', fileSize = 0) {
  if (!fileName || fileSize < 4096 || fileSize > COMPRESS_MAX_FILE_SIZE) return false;
  const ext = String(fileName).split('.').pop()?.toLowerCase() || '';
  return COMPRESSIBLE_EXTENSIONS.has(ext);
}

export function getTransferProfile() {
  const isMobile = typeof navigator !== 'undefined'
    && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  const lowMemory = typeof navigator !== 'undefined'
    && Number.isFinite(navigator.deviceMemory)
    && navigator.deviceMemory <= 4;

  // Giữ lowWatermark cao (~60% highWatermark) để SCTP buffer trên Mobile không bị cạn trống khi chờ bufferedamountlow
  if (isMobile || lowMemory) {
    return {
      isMobile: true,
      highWatermark: 8 * 1024 * 1024,
      lowWatermark: 5 * 1024 * 1024,
      maxInFlightBytes: 16 * 1024 * 1024,
      ackBatchChunks: 16,
      ackBatchBytes: 2 * 1024 * 1024,
      prefetchCount: 6,
    };
  }

  return {
    isMobile: false,
    highWatermark: 10 * 1024 * 1024,
    lowWatermark: 6 * 1024 * 1024,
    maxInFlightBytes: 20 * 1024 * 1024,
    ackBatchChunks: 16,
    ackBatchBytes: 2 * 1024 * 1024,
    prefetchCount: 6,
  };
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function encodeControl(message) {
  return JSON.stringify(message);
}

export function decodeControl(message) {
  if (typeof message !== 'string' || message.length > MAX_TEXT_SIZE + 4096) {
    throw new Error('Thông điệp điều khiển không hợp lệ hoặc quá lớn.');
  }

  let value;
  try {
    value = JSON.parse(message);
  } catch {
    throw new Error('Không đọc được thông điệp P2P.');
  }

  if (!value || typeof value !== 'object' || Array.isArray(value) || typeof value.type !== 'string') {
    throw new Error('Sai định dạng thông điệp P2P.');
  }
  return value;
}

export function encodeFileChunk(metadata, data) {
  const header = encoder.encode(JSON.stringify(metadata));
  const prefix = new Uint8Array(4 + header.length);
  new DataView(prefix.buffer).setUint32(0, header.length, false);
  prefix.set(header, 4);

  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    return new Blob([prefix, data]);
  }

  const payload = data instanceof ArrayBuffer
    ? new Uint8Array(data)
    : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  const frame = new Uint8Array(prefix.length + payload.length);
  frame.set(prefix);
  frame.set(payload, prefix.length);
  return frame.buffer;
}

export function decodeFileChunk(frame) {
  const isArrayBuffer = frame instanceof ArrayBuffer;
  const isView = ArrayBuffer.isView(frame);
  if ((!isArrayBuffer && !isView) || frame.byteLength < 5) {
    throw new Error('Gói dữ liệu file không hợp lệ.');
  }

  const buffer = isArrayBuffer ? frame : frame.buffer;
  const byteOffset = isArrayBuffer ? 0 : frame.byteOffset;
  const bytes = new Uint8Array(buffer, byteOffset, frame.byteLength);
  const headerLength = new DataView(buffer, byteOffset, frame.byteLength).getUint32(0, false);
  if (headerLength === 0 || headerLength > MAX_FRAME_HEADER_BYTES || 4 + headerLength >= frame.byteLength) {
    throw new Error('Metadata của chunk không hợp lệ.');
  }

  let metadata;
  try {
    metadata = JSON.parse(decoder.decode(bytes.subarray(4, 4 + headerLength)));
  } catch {
    throw new Error('Không đọc được metadata của chunk.');
  }

  if (
    metadata?.type !== 'FILE_CHUNK'
    || typeof metadata.fileId !== 'string'
    || !Number.isSafeInteger(metadata.chunkIndex)
    || metadata.chunkIndex < 0
  ) {
    throw new Error('Metadata của chunk không hợp lệ.');
  }

  return { metadata, data: bytes.subarray(4 + headerLength) };
}

export function validateFileMetadata(metadata) {
  if (
    typeof metadata?.fileId !== 'string'
    || !/^[\w-]{1,80}$/.test(metadata.fileId)
    || typeof metadata.fileName !== 'string'
    || metadata.fileName.length < 1
    || metadata.fileName.length > MAX_FILE_NAME_LENGTH
    || /[\\/\p{Cc}]/u.test(metadata.fileName)
    || !Number.isSafeInteger(metadata.fileSize)
    || metadata.fileSize < 0
    || metadata.fileSize > MAX_FILE_SIZE
    || typeof metadata.mimeType !== 'string'
    || metadata.mimeType.length > 255
    || !Number.isSafeInteger(metadata.totalChunks)
    || metadata.totalChunks < 0
    || !Number.isSafeInteger(metadata.chunkSize)
    || metadata.chunkSize < MIN_CHUNK_SIZE
    || metadata.chunkSize > MAX_CHUNK_SIZE
    || metadata.totalChunks !== Math.ceil(metadata.fileSize / metadata.chunkSize)
  ) {
    throw new Error('Thông tin file nhận được không hợp lệ hoặc vượt giới hạn 4 GiB.');
  }
}
