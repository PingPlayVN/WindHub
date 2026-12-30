import test from 'node:test';
import assert from 'node:assert/strict';
import { File } from 'node:buffer';

import FileTransfer from '../src/modules/P2P/transfers/FileTransfer.js';
import TextTransfer from '../src/modules/P2P/transfers/TextTransfer.js';
import { ICE_SERVERS } from '../src/modules/P2P/config/iceServers.js';
import { generateQrMatrix, generateQrSvgDataUrl } from '../src/modules/P2P/utils/qrSvg.js';
import { buildStoreZipFile, crc32 } from '../src/modules/P2P/utils/zipStore.js';
import {
  DEFAULT_CHUNK_SIZE,
  OPFS_STREAM_THRESHOLD_BYTES,
  decodeFileChunk,
  encodeFileChunk,
  getTransferProfile,
  isCompressibleFile,
} from '../src/modules/P2P/transfers/protocol.js';
import { decodeSignalToken, encodeSignalToken, parseSignal } from '../src/modules/P2P/core/WebRTCCore.js';
import WebRTCCore from '../src/modules/P2P/core/WebRTCCore.js';

class FakeCore {
  constructor() {
    this.listeners = new Set();
    this.sent = [];
    this.maxPendingAcks = 0;
    this.fileChannel = new EventTarget();
    this.fileChannel.readyState = 'open';
    this.fileChannel.bufferedAmount = 0;
    this.legacyReceiver = false;
  }

  onMessage(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  send(data) {
    this.sent.push(data);
    let message;
    try {
      message = JSON.parse(data);
    } catch {
      return;
    }
    if (message.type === 'FILE_START' && this.transfer) {
      setTimeout(() => {
        for (const listener of this.listeners) {
          const response = { type: 'FILE_READY', fileId: message.fileId };
          if (!this.legacyReceiver) response.maxChunkSize = DEFAULT_CHUNK_SIZE;
          listener(JSON.stringify(response), 'windhub-control');
        }
      }, 0);
    }
    if (message.type === 'FILE_CONFIG' && this.transfer) {
      setTimeout(() => {
        for (const listener of this.listeners) {
          listener(JSON.stringify({
            type: 'FILE_CONFIG_ACK',
            fileId: message.fileId,
            chunkSize: message.chunkSize,
          }), 'windhub-control');
        }
      }, 0);
    }
  }

  getMaxFileChunkSize() {
    return DEFAULT_CHUNK_SIZE;
  }

  sendFile(data) {
    this.sent.push(data);
    this.maxPendingAcks = Math.max(this.maxPendingAcks, this.transfer?.outgoing?.pendingAcks.size || 0);
    const readFrame = data instanceof ArrayBuffer
      ? Promise.resolve(data)
      : ArrayBuffer.isView(data)
        ? Promise.resolve(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
        : data.arrayBuffer();
    readFrame.then((frame) => {
      const { metadata } = decodeFileChunk(frame);
      if ((metadata.chunkIndex + 1) % 4 !== 0 && metadata.chunkIndex + 1 !== this.transfer.outgoing.metadata.totalChunks) return;
      const receivedBytes = Math.min(
        (metadata.chunkIndex + 1) * metadata.chunkSize,
        this.transfer.outgoing.metadata.fileSize,
      );
      setTimeout(() => {
        for (const listener of this.listeners) {
          listener(JSON.stringify({
            type: 'ACK',
            fileId: metadata.fileId,
            chunkIndex: metadata.chunkIndex,
            receivedBytes,
          }), 'windhub-control');
        }
      });
    });
  }
}

test('receiver acknowledges a valid file chunk', () => {
  const core = new FakeCore();
  const transfer = new FileTransfer(core);
  transfer.startReceive({
    type: 'FILE_START',
    fileId: 'file-1',
    fileName: 'demo.txt',
    fileSize: 10,
    mimeType: 'text/plain',
    totalChunks: 1,
    chunkSize: 16 * 1024,
    createdAt: Date.now(),
  });
  const chunk = encodeFileChunk({
    type: 'FILE_CHUNK',
    fileId: 'file-1',
    chunkIndex: 0,
    chunkSize: 16 * 1024,
  }, new Uint8Array(10));

  transfer.receiveChunk(chunk);

  assert.deepEqual(JSON.parse(core.sent.at(-1)), {
    type: 'ACK',
    fileId: 'file-1',
    chunkIndex: 0,
    receivedBytes: 10,
  });
});

test('file chunk decoding returns a payload view without an extra copy', () => {
  const payload = new Uint8Array([3, 1, 4, 1, 5]);
  const frame = encodeFileChunk({
    type: 'FILE_CHUNK',
    fileId: 'view-test',
    chunkIndex: 0,
    chunkSize: 16 * 1024,
  }, payload);
  const decoded = decodeFileChunk(new Uint8Array(frame));

  assert.equal(decoded.data.buffer, frame);
  assert.deepEqual(Array.from(decoded.data), Array.from(payload));
});

test('file sender negotiates 256 KiB chunks and pipelines by an 8 MiB ACK window', async () => {
  const core = new FakeCore();
  const progress = [];
  const transfer = new FileTransfer(core, { onProgress: (value) => progress.push(value) });
  core.transfer = transfer;
  const fileSize = 10 * 1024 * 1024;
  await transfer.sendFile(new File(['a'.repeat(fileSize)], 'sample.bin'));

  assert.equal(core.sent.length, 83);
  assert.equal(JSON.parse(core.sent[0]).type, 'FILE_START');
  assert.equal(JSON.parse(core.sent[0]).chunkSize, 64 * 1024);
  assert.equal(JSON.parse(core.sent[1]).type, 'FILE_CONFIG');
  assert.equal(JSON.parse(core.sent[1]).chunkSize, DEFAULT_CHUNK_SIZE);
  assert.equal(JSON.parse(core.sent.at(-1)).type, 'FILE_END');
  assert.equal(core.sent[2] instanceof ArrayBuffer, true);
  assert.ok(core.maxPendingAcks >= 32);
  assert.equal(progress.at(-1).status, 'sent');
  assert.equal(progress.at(-1).transferred, fileSize);
  assert.equal(transfer.outgoing, null);
});

test('sender falls back to 64 KiB for older peers without chunk capability negotiation', async () => {
  const core = new FakeCore();
  core.legacyReceiver = true;
  const transfer = new FileTransfer(core);
  core.transfer = transfer;
  await transfer.sendFile(new File(['x'.repeat(100_000)], 'older-peer.bin'));

  assert.equal(core.sent.some((message) => typeof message === 'string' && JSON.parse(message).type === 'FILE_CONFIG'), false);
  assert.equal(core.sent.filter((message) => message instanceof ArrayBuffer).length, 2);
});

test('zero-byte files complete without producing a chunk', async () => {
  const core = new FakeCore();
  const progress = [];
  const received = [];
  const sender = new FileTransfer(core, { onProgress: (value) => progress.push(value) });
  core.transfer = sender;
  await sender.sendFile(new File([], 'empty.txt', { type: 'text/plain' }));

  assert.equal(core.sent.length, 3);
  assert.equal(JSON.parse(core.sent[0]).totalChunks, 0);
  assert.equal(JSON.parse(core.sent[1]).type, 'FILE_CONFIG');
  assert.equal(JSON.parse(core.sent[2]).type, 'FILE_END');
  assert.equal(progress.at(-1).status, 'sent');

  const receiver = new FileTransfer(new FakeCore(), { onReceived: (file) => received.push(file) });
  receiver.receive(core.sent[0], 'windhub-control');
  receiver.receive(core.sent[1], 'windhub-control');
  receiver.receive(core.sent[2], 'windhub-control');
  assert.equal(received.length, 1);
  assert.equal(received[0].blob.size, 0);
});

test('cancelling while waiting for buffer space wakes the sender', async () => {
  const core = new FakeCore();
  core.fileChannel.bufferedAmount = 600 * 1024;
  const progress = [];
  const transfer = new FileTransfer(core, { onProgress: (value) => progress.push(value) });
  const sending = transfer.sendFile(new File(['pending'], 'pending.bin'));

  await new Promise((resolve) => setTimeout(resolve, 0));
  const fileId = transfer.outgoing.metadata.fileId;
  transfer.cancelTransfer(fileId);

  await assert.rejects(sending, { name: 'AbortError' });
  assert.equal(progress.at(-1).status, 'cancelled');
  assert.equal(transfer.outgoing, null);
});

test('cancelling while waiting for a receiver ACK does not leave the send pending', async () => {
  const core = new FakeCore();
  const progress = [];
  const transfer = new FileTransfer(core, { onProgress: (value) => progress.push(value) });
  core.transfer = transfer;
  core.sendFile = (frame) => core.sent.push(frame);
  const sending = transfer.sendFile(new File(['pending ack'], 'waiting.bin'));

  for (let attempt = 0; attempt < 20 && !transfer.outgoing?.pendingAcks.size; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  assert.equal(transfer.outgoing.pendingAcks.size, 1);
  assert.equal(progress.at(-1).transferred, 0);
  assert.equal(core.sent.some((message) => typeof message === 'string' && JSON.parse(message).type === 'FILE_END'), false);

  transfer.cancelTransfer(transfer.outgoing.metadata.fileId);
  await assert.rejects(sending, { name: 'AbortError' });
  assert.equal(progress.at(-1).status, 'cancelled');
});

test('pairing token remains compact and reversible', () => {
  const sdp = 'v=0\r\n' + 'a=ice-ufrag:abc\r\n'.repeat(220);
  const description = { version: 1, type: 'offer', sdp };
  const token = encodeSignalToken(description);

  assert.match(token, /^v1\./);
  assert.ok(token.length < JSON.stringify(description).length, `expected compact token: ${token.length} >= ${JSON.stringify(description).length}`);
  assert.deepEqual(decodeSignalToken(token), description);
  assert.deepEqual(parseSignal(token, 'offer'), { type: 'offer', sdp });
});

test('answerer reuses offered data channels and returns SDP without waiting for ICE gathering', async () => {
  const previousPeerConnection = globalThis.RTCPeerConnection;
  const listeners = new Map();
  let createdChannels = 0;

  class FakePeerConnection {
    constructor() {
      this.iceGatheringState = 'gathering';
      this.connectionState = 'new';
      this.iceConnectionState = 'new';
      this.signalingState = 'stable';
      this.localDescription = null;
    }

    addEventListener(type, listener) {
      listeners.set(type, listener);
    }

    removeEventListener() {}

    createDataChannel() {
      createdChannels += 1;
      throw new Error('Answerer must reuse channels created by offerer.');
    }

    async setRemoteDescription(description) {
      this.remoteDescription = description;
    }

    async createAnswer() {
      return { type: 'answer', sdp: 'answer-sdp' };
    }

    async setLocalDescription(description) {
      this.localDescription = description;
    }

    close() {}
  }

  globalThis.RTCPeerConnection = FakePeerConnection;
  try {
    const core = new WebRTCCore();
    const answerToken = await core.createAnswer(encodeSignalToken({
      version: 1,
      type: 'offer',
      sdp: 'offer-sdp',
    }));

    assert.equal(createdChannels, 0);
    assert.deepEqual(parseSignal(answerToken, 'answer'), {
      type: 'answer',
      sdp: 'answer-sdp',
    });
    core.close();
  } finally {
    if (previousPeerConnection === undefined) delete globalThis.RTCPeerConnection;
    else globalThis.RTCPeerConnection = previousPeerConnection;
  }
});

test('ICE candidates queue before the remote description and are added sequentially', async () => {
  const previousPeerConnection = globalThis.RTCPeerConnection;

  class FakePeerConnection extends EventTarget {
    constructor() {
      super();
      this.connectionState = 'new';
      this.iceConnectionState = 'new';
      this.signalingState = 'stable';
      this.addedCandidates = [];
    }

    async setRemoteDescription(description) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      this.remoteDescription = description;
    }

    async createAnswer() {
      return { type: 'answer', sdp: 'answer-sdp' };
    }

    async setLocalDescription(description) {
      this.localDescription = description;
    }

    async addIceCandidate(candidate) {
      await Promise.resolve();
      this.addedCandidates.push(candidate);
    }

    close() {}
  }

  globalThis.RTCPeerConnection = FakePeerConnection;
  try {
    const core = new WebRTCCore();
    const candidates = [1, 2, 3].map((id) => ({ candidate: `candidate:${id}` }));
    const queueing = candidates.map((candidate) => core.addIceCandidate(candidate));
    await core.createAnswer(encodeSignalToken({
      version: 1,
      type: 'offer',
      sdp: 'offer-sdp',
    }));
    await Promise.all(queueing);
    await core.candidateQueue;
    assert.deepEqual(core.peerConnection.addedCandidates, candidates);

    await core.addIceCandidate({ candidate: 'candidate:4' });
    await core.addIceCandidate(null);
    assert.deepEqual(core.peerConnection.addedCandidates, [...candidates, { candidate: 'candidate:4' }, null]);
    core.close();
    await core.addIceCandidate({ candidate: 'candidate:5' });
    assert.equal(core.peerConnection.addedCandidates.length, 5);
  } finally {
    if (previousPeerConnection === undefined) delete globalThis.RTCPeerConnection;
    else globalThis.RTCPeerConnection = previousPeerConnection;
  }
});

test('offer is returned after setLocalDescription and ICE candidate is emitted separately', async () => {
  const previousPeerConnection = globalThis.RTCPeerConnection;
  let peerConnection;
  const signals = [];

  class FakeDataChannel extends EventTarget {
    constructor(label) {
      super();
      this.label = label;
      this.readyState = 'connecting';
    }

    close() {}
  }

  class FakePeerConnection extends EventTarget {
    constructor() {
      super();
      peerConnection = this;
      this.iceGatheringState = 'gathering';
      this.connectionState = 'new';
      this.iceConnectionState = 'new';
      this.signalingState = 'stable';
    }

    createDataChannel(label) {
      return new FakeDataChannel(label);
    }

    async createOffer() {
      return { type: 'offer', sdp: 'offer-sdp' };
    }

    async setLocalDescription(description) {
      this.localDescription = description;
      this.signalingState = 'have-local-offer';
    }

    close() {}
  }

  globalThis.RTCPeerConnection = FakePeerConnection;
  try {
    const core = new WebRTCCore({ onSignal: (candidate) => signals.push(candidate) });
    const token = await core.createOffer();
    assert.deepEqual(parseSignal(token, 'offer'), {
      type: 'offer',
      sdp: 'offer-sdp',
    });

    const candidate = { candidate: 'candidate:1', toJSON: () => ({ candidate: 'candidate:1' }) };
    const event = new Event('icecandidate');
    Object.defineProperty(event, 'candidate', { value: candidate });
    peerConnection.dispatchEvent(event);
    const endOfCandidates = new Event('icecandidate');
    Object.defineProperty(endOfCandidates, 'candidate', { value: null });
    peerConnection.dispatchEvent(endOfCandidates);
    assert.deepEqual(signals, [{ candidate: 'candidate:1' }, null]);
    core.close();
  } finally {
    if (previousPeerConnection === undefined) delete globalThis.RTCPeerConnection;
    else globalThis.RTCPeerConnection = previousPeerConnection;
  }
});

test('offerer creates reliable ordered data channels', async () => {
  const previousPeerConnection = globalThis.RTCPeerConnection;
  const optionsByLabel = new Map();

  class FakeDataChannel extends EventTarget {
    constructor(label) {
      super();
      this.label = label;
      this.readyState = 'connecting';
      this.bufferedAmount = 0;
    }

    close() {
      this.readyState = 'closed';
    }
  }

  class FakePeerConnection extends EventTarget {
    constructor() {
      super();
      this.iceGatheringState = 'complete';
      this.connectionState = 'new';
      this.iceConnectionState = 'new';
      this.signalingState = 'stable';
    }

    createDataChannel(label, options) {
      optionsByLabel.set(label, options);
      return new FakeDataChannel(label);
    }

    async createOffer() {
      return { type: 'offer', sdp: 'offer-sdp' };
    }

    async setLocalDescription(description) {
      this.localDescription = description;
      this.signalingState = 'have-local-offer';
    }

    close() {}
  }

  globalThis.RTCPeerConnection = FakePeerConnection;
  try {
    const core = new WebRTCCore();
    await core.createOffer();

    for (const label of ['windhub-control', 'windhub-file']) {
      assert.deepEqual(optionsByLabel.get(label), { ordered: true });
      assert.equal('maxRetransmits' in optionsByLabel.get(label), false);
    }
    core.close();
  } finally {
    if (previousPeerConnection === undefined) delete globalThis.RTCPeerConnection;
    else globalThis.RTCPeerConnection = previousPeerConnection;
  }
});

test('connection stats report the selected direct candidate pair and transport metrics', async () => {
  const previousPeerConnection = globalThis.RTCPeerConnection;

  class FakePeerConnection extends EventTarget {
    constructor() {
      super();
      this.stats = new Map([
        ['transport-1', { type: 'transport', selectedCandidatePairId: 'pair-1' }],
        ['pair-1', {
          type: 'candidate-pair',
          state: 'succeeded',
          nominated: true,
          localCandidateId: 'local-1',
          remoteCandidateId: 'remote-1',
          bytesSent: 1234,
          bytesReceived: 5678,
          packetsSent: 12,
          packetsReceived: 34,
          retransmittedPacketsSent: 2,
          currentRoundTripTime: 0.025,
          availableOutgoingBitrate: 800_000,
        }],
        ['local-1', { candidateType: 'host', protocol: 'udp' }],
        ['remote-1', { candidateType: 'srflx', protocol: 'udp' }],
      ]);
    }

    addEventListener() {}

    async getStats() {
      return this.stats;
    }

    close() {}
  }

  globalThis.RTCPeerConnection = FakePeerConnection;
  try {
    const core = new WebRTCCore();
    assert.deepEqual(await core.getConnectionStats(), {
      path: 'direct',
      protocol: 'udp',
      localCandidateType: 'host',
      remoteCandidateType: 'srflx',
      bytesSent: 1234,
      bytesReceived: 5678,
      packetsSent: 12,
      packetsReceived: 34,
      retransmittedPacketsSent: 2,
      roundTripTime: 0.025,
      availableOutgoingBitrate: 800_000,
    });
    core.close();
  } finally {
    if (previousPeerConnection === undefined) delete globalThis.RTCPeerConnection;
    else globalThis.RTCPeerConnection = previousPeerConnection;
  }
});

test('smart gzip compression shrinks compressible text files and skips already-compressed media', async () => {
  const senderCore = new FakeCore();
  const receiverCore = new FakeCore();
  const received = [];

  const sender = new FileTransfer(senderCore, { enableCompression: true });
  const receiver = new FileTransfer(receiverCore, {
    onReceived: (file) => received.push(file),
  });
  senderCore.transfer = sender;
  receiverCore.transfer = receiver;

  senderCore.send = (data) => {
    senderCore.sent.push(data);
    receiver.receive(data, 'windhub-control');
  };
  senderCore.sendFile = (data) => {
    senderCore.sent.push(data);
    receiver.receive(data, 'windhub-file');
  };
  receiverCore.send = (data) => {
    receiverCore.sent.push(data);
    sender.receive(data, 'windhub-control');
  };

  const rawText = 'WindHub P2P Gzip Compression Test Line!\n'.repeat(500);
  const textFile = new File([rawText], 'notes.txt', { type: 'text/plain' });
  await sender.sendFile(textFile);

  const startMsg = JSON.parse(senderCore.sent[0]);
  assert.equal(startMsg.compressed, true);
  assert.ok(startMsg.fileSize < textFile.size * 0.2);

  await new Promise((r) => setTimeout(r, 20));
  assert.equal(received.length, 1);
  assert.equal(await received[0].blob.text(), rawText);
});

test('isCompressibleFile and getTransferProfile adapt correctly for PC vs Mobile', () => {
  assert.equal(isCompressibleFile('app.js', 16 * 1024), true);
  assert.equal(isCompressibleFile('logs.json', 100 * 1024), true);
  assert.equal(isCompressibleFile('tiny.txt', 1024), false);
  assert.equal(isCompressibleFile('video.mp4', 10 * 1024 * 1024), false);
  assert.equal(isCompressibleFile('photo.webp', 10 * 1024 * 1024), false);
  assert.equal(isCompressibleFile('archive.zip', 10 * 1024 * 1024), false);
  assert.equal(isCompressibleFile('huge.log', 60 * 1024 * 1024), false);

  const prevNav = globalThis.navigator;
  try {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', deviceMemory: 4 },
    });
    const mobileProfile = getTransferProfile();
    assert.equal(mobileProfile.isMobile, true);
    assert.equal(mobileProfile.highWatermark, 8 * 1024 * 1024);
    assert.equal(mobileProfile.lowWatermark, 5 * 1024 * 1024);
    assert.equal(mobileProfile.maxInFlightBytes, 16 * 1024 * 1024);

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', deviceMemory: 16 },
    });
    const pcProfile = getTransferProfile();
    assert.equal(pcProfile.isMobile, false);
    assert.equal(pcProfile.highWatermark, 10 * 1024 * 1024);
    assert.equal(pcProfile.lowWatermark, 6 * 1024 * 1024);
    assert.equal(pcProfile.maxInFlightBytes, 20 * 1024 * 1024);
  } finally {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNav });
  }
});

test('OPFS streaming writes large >= 32 MiB files to disk and cleans up on cancel', async () => {
  const writtenBlobs = [];
  let closed = false;
  let aborted = false;
  let removedEntry = '';
  const fakeOpfsFile = new File(['ok'], 'large.bin', { type: 'application/octet-stream' });

  const prevNav = globalThis.navigator;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      userAgent: 'Windows',
      storage: {
        async getDirectory() {
          return {
            async getFileHandle(name) {
              return {
                name,
                async createWritable() {
                  return {
                    async write(blob) { writtenBlobs.push(blob); },
                    async close() { closed = true; },
                    async abort() { aborted = true; },
                  };
                },
                async getFile() { return fakeOpfsFile; },
              };
            },
            async removeEntry(name) { removedEntry = name; },
          };
        },
      },
    },
  });

  try {
    const core = new FakeCore();
    const received = [];
    const receiver = new FileTransfer(core, { onReceived: (f) => received.push(f) });

    const chunkSize = DEFAULT_CHUNK_SIZE;
    const totalSize = OPFS_STREAM_THRESHOLD_BYTES;
    const totalChunks = totalSize / chunkSize;
    receiver.startReceive({
      type: 'FILE_START',
      fileId: 'opfs-file-1',
      fileName: 'large.bin',
      fileSize: totalSize,
      mimeType: 'application/octet-stream',
      totalChunks,
      chunkSize,
      createdAt: Date.now(),
    });
    await receiver.incoming.opfsInitPromise;
    assert.ok(receiver.incoming.opfs);

    // Feed 1 chunk and verify batching + finishReceive/cancel cleanup
    receiver.receiveChunk(encodeFileChunk({
      type: 'FILE_CHUNK',
      fileId: 'opfs-file-1',
      chunkIndex: 0,
      chunkSize,
    }, new Uint8Array(chunkSize)));
    await receiver.flushOpfsBatch(receiver.incoming, true);
    assert.equal(writtenBlobs.length, 1);
    assert.equal(writtenBlobs[0].size, chunkSize);

    // Cancel verifies abort + removeEntry cleanup
    receiver.cancelTransfer('opfs-file-1');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(aborted, true);
    assert.equal(removedEntry, 'wh_p2p_opfs-file-1.part');
    assert.equal(closed, false);
  } finally {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNav });
  }
});

test('receiver rejects out-of-order chunks and corrupted chunk sizes', () => {
  const core = new FakeCore();
  const receiver = new FileTransfer(core);
  const chunkSize = 16 * 1024;
  receiver.startReceive({
    type: 'FILE_START',
    fileId: 'order-1',
    fileName: 'order.bin',
    fileSize: chunkSize * 2,
    mimeType: 'application/octet-stream',
    totalChunks: 2,
    chunkSize,
    createdAt: Date.now(),
  });

  assert.throws(() => {
    receiver.receiveChunk(encodeFileChunk({
      type: 'FILE_CHUNK',
      fileId: 'order-1',
      chunkIndex: 1,
      chunkSize,
    }, new Uint8Array(chunkSize)));
  }, /Thứ tự/);

  assert.throws(() => {
    receiver.receiveChunk(encodeFileChunk({
      type: 'FILE_CHUNK',
      fileId: 'order-1',
      chunkIndex: 0,
      chunkSize,
    }, new Uint8Array(5)));
  }, /Kích thước/);
});

test('TextTransfer validates outgoing and incoming messages and ICE_SERVERS has multi-STUN', () => {
  assert.ok(ICE_SERVERS.length >= 3);
  assert.ok(ICE_SERVERS.some((s) => String(s.urls).includes('cloudflare')));

  const core = new FakeCore();
  const received = [];
  const errors = [];
  const textTransfer = new TextTransfer(core, {
    onText: (m) => received.push(m),
    onError: (e) => errors.push(e),
  });

  assert.throws(() => textTransfer.sendText('   '), /nhập nội dung/);
  assert.throws(() => textTransfer.sendText('a'.repeat(1024 * 1024 + 10)), /vượt quá giới hạn/);

  const sent = textTransfer.sendText('Xin chào P2P!');
  assert.equal(sent.type, 'TEXT');
  textTransfer.receive(JSON.stringify(sent));
  assert.equal(received.length, 1);
  assert.equal(received[0].text, 'Xin chào P2P!');

  textTransfer.receive(JSON.stringify({ type: 'TEXT', id: 'bad', timestamp: 'NaN', text: 123 }));
  assert.equal(errors.length, 1);

  const imgUrl = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
  const imgMsg = textTransfer.sendImage(imgUrl, 'shot.webp');
  assert.equal(imgMsg.kind, 'image');
  textTransfer.receive(JSON.stringify(imgMsg));
  assert.equal(received.length, 2);
  assert.equal(received[1].imageDataUrl, imgUrl);

  assert.throws(() => textTransfer.sendImage('javascript:alert(1)'), /không hợp lệ/);
});

test('offline QR SVG generator produces valid finder patterns and SVG data URL', () => {
  const url = 'https://windhub.vercel.app/p2p?room=WIND99';
  const { size, grid } = generateQrMatrix(url);
  assert.ok(size >= 25 && size <= 41);
  // Top-left finder pattern corner must be dark (1) and separator (7,0..7) must be light (0)
  assert.equal(grid[0][0], 1);
  assert.equal(grid[6][6], 1);
  assert.equal(grid[7][0], 0);
  const dataUrl = generateQrSvgDataUrl(url);
  assert.ok(dataUrl.startsWith('data:image/svg+xml;utf8,'));
  assert.ok(decodeURIComponent(dataUrl).includes('<svg'));
});

test('buildStoreZipFile packages multiple folder entries into a valid ZIP archive', async () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const f1 = new File(['hello'], 'a.txt', { type: 'text/plain' });
  const f2 = new File(['world'], 'b.txt', { type: 'text/plain' });
  const zipFile = await buildStoreZipFile([
    { file: f1, relativePath: 'docs/a.txt' },
    { file: f2, relativePath: 'docs/sub/b.txt' },
  ], 'bundle.zip');

  assert.equal(zipFile.name, 'bundle.zip');
  assert.equal(zipFile.type, 'application/zip');
  const bytes = new Uint8Array(await zipFile.arrayBuffer());
  // Local file header signature PK\x03\x04 at 0
  assert.deepEqual(Array.from(bytes.subarray(0, 4)), [0x50, 0x4b, 0x03, 0x04]);
  // End of central directory signature PK\x05\x06 near end
  const eocdOffset = bytes.length - 22;
  assert.deepEqual(Array.from(bytes.subarray(eocdOffset, eocdOffset + 4)), [0x50, 0x4b, 0x05, 0x06]);
});
