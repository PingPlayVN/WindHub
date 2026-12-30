import { decodeControl, encodeControl, MAX_TEXT_SIZE } from './protocol.js';

const IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

export default class TextTransfer {
  constructor(core, { onText = () => {}, onError = () => {} } = {}) {
    this.core = core;
    this.onText = onText;
    this.onError = onError;
    this.unsubscribe = core.onMessage((data) => this.receive(data));
  }

  sendText(text) {
    if (typeof text !== 'string' || !text.trim()) throw new Error('Hãy nhập nội dung cần gửi.');
    const byteLength = new TextEncoder().encode(text).byteLength;
    if (byteLength > MAX_TEXT_SIZE) throw new Error('Tin nhắn vượt quá giới hạn 1 MiB.');

    const message = {
      type: 'TEXT',
      id: crypto.randomUUID(),
      timestamp: Date.now(),
      text,
    };
    this.core.send(encodeControl(message));
    return message;
  }

  sendImage(imageDataUrl, fileName = 'clipboard-image.webp', caption = '') {
    if (typeof imageDataUrl !== 'string' || !IMAGE_DATA_URL_RE.test(imageDataUrl)) {
      throw new Error('Ảnh dán không hợp lệ.');
    }
    const payload = {
      type: 'TEXT',
      kind: 'image',
      id: crypto.randomUUID(),
      timestamp: Date.now(),
      text: typeof caption === 'string' ? caption.slice(0, 500) : '',
      fileName: typeof fileName === 'string' && fileName.trim() ? fileName.slice(0, 120) : 'clipboard-image.webp',
      imageDataUrl,
    };
    const encoded = encodeControl(payload);
    if (new TextEncoder().encode(encoded).byteLength > MAX_TEXT_SIZE + 2048) {
      throw new Error('Ảnh dán vượt quá giới hạn 1 MiB cho văn bản nhanh. Hãy chuyển sang tab Truyền Tệp.');
    }
    this.core.send(encoded);
    return payload;
  }

  receive(data) {
    if (typeof data !== 'string') return;
    try {
      const message = decodeControl(data);
      if (message.type !== 'TEXT') return;
      const isImage = message.kind === 'image';
      if (
        typeof message.id !== 'string'
        || message.id.length > 80
        || !Number.isFinite(message.timestamp)
        || typeof message.text !== 'string'
        || new TextEncoder().encode(message.text).byteLength > MAX_TEXT_SIZE
        || (isImage && (typeof message.imageDataUrl !== 'string' || !IMAGE_DATA_URL_RE.test(message.imageDataUrl)))
      ) {
        throw new Error('Tin nhắn nhận được không hợp lệ.');
      }
      this.onText(message);
    } catch (error) {
      this.onError(error);
    }
  }

  close() {
    this.unsubscribe();
  }
}
