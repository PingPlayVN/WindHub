// src/modules/P2P/utils/qrSvg.js
// Bộ tạo QR Code (Byte mode, ECC Level L, Version 1..6) thuần JS, không gọi API ngoài.

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function rsGeneratorPoly(ecCount) {
  let poly = [1];
  for (let i = 0; i < ecCount; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data);
  for (let i = 0; i < data.length; i += 1) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.subarray(data.length);
}

// Bảng thông số Level L cho Version 1..6 (hỗ trợ URL tới 134 bytes)
const VERSIONS = [
  null,
  { size: 21, dataBytes: 19, ecBytes: 7, align: [] },
  { size: 25, dataBytes: 34, ecBytes: 10, align: [6, 18] },
  { size: 29, dataBytes: 55, ecBytes: 15, align: [6, 22] },
  { size: 33, dataBytes: 80, ecBytes: 20, align: [6, 26] },
  { size: 37, dataBytes: 108, ecBytes: 26, align: [6, 30] },
  { size: 41, dataBytes: 136, ecBytes: 36, align: [6, 34] }, // 2 blocks in spec, simplified single-block check below
];

// Version 6 Level L thực tế dùng 2 block (68 data + 18 ec mỗi block)
const VERSION_SPECS = {
  1: { size: 21, blocks: [[19, 7]], align: [] },
  2: { size: 25, blocks: [[34, 10]], align: [6, 18] },
  3: { size: 29, blocks: [[55, 15]], align: [6, 22] },
  4: { size: 33, blocks: [[80, 20]], align: [6, 26] },
  5: { size: 37, blocks: [[108, 26]], align: [6, 30] },
  6: { size: 41, blocks: [[68, 18], [68, 18]], align: [6, 34] },
};

function encodeBytesToCodewords(text) {
  const bytes = new TextEncoder().encode(text);
  let version = 1;
  while (version <= 6) {
    const cap = VERSION_SPECS[version].blocks.reduce((s, [d]) => s + d, 0);
    if (bytes.length + 2 <= cap) break;
    version += 1;
  }
  if (version > 6) {
    throw new Error('Nội dung QR vượt quá giới hạn phiên bản 6.');
  }

  const spec = VERSION_SPECS[version];
  const totalData = spec.blocks.reduce((s, [d]) => s + d, 0);
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >>> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = totalData * 8;
  pushBits(0, Math.min(4, maxBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(totalData);
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j += 1) val = (val << 1) | bits[i + j];
    data[i >> 3] = val;
  }
  const padBytes = [0xec, 0x11];
  let idx = bits.length >> 3;
  let padIdx = 0;
  while (idx < totalData) {
    data[idx++] = padBytes[padIdx++ & 1];
  }

  // Split into RS blocks and interleave
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (const [dCount, eCount] of spec.blocks) {
    const slice = data.subarray(offset, offset + dCount);
    offset += dCount;
    dataBlocks.push(slice);
    ecBlocks.push(rsRemainder(slice, eCount));
  }

  const codewords = [];
  const maxD = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxD; i += 1) {
    for (const b of dataBlocks) if (i < b.length) codewords.push(b[i]);
  }
  const maxE = Math.max(...ecBlocks.map((b) => b.length));
  for (let i = 0; i < maxE; i += 1) {
    for (const b of ecBlocks) if (i < b.length) codewords.push(b[i]);
  }

  return { version, size: spec.size, align: spec.align, codewords };
}

function buildQrMatrix(text) {
  const { size, align, codewords } = encodeBytesToCodewords(text);
  const grid = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const reserved = Array.from({ length: size }, () => new Uint8Array(size));

  const setModule = (r, c, v, isReserved = true) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    grid[r][c] = v ? 1 : 0;
    if (isReserved) reserved[r][c] = 1;
  };

  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inBox && (
          dr === 0 || dr === 6 || dc === 0 || dc === 6
          || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
        );
        setModule(r, c, dark);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  if (align.length > 0) {
    for (const r0 of align) {
      for (const c0 of align) {
        if (reserved[r0][c0]) continue;
        for (let dr = -2; dr <= 2; dr += 1) {
          for (let dc = -2; dc <= 2; dc += 1) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setModule(r0 + dr, c0 + dc, dark);
          }
        }
      }
    }
  }

  for (let i = 8; i < size - 8; i += 1) {
    setModule(6, i, i % 2 === 0);
    setModule(i, 6, i % 2 === 0);
  }
  setModule(size - 8, 8, 1);

  // Reserve format info
  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) {
      reserved[8][i] = 1;
      reserved[i][8] = 1;
    }
  }
  for (let i = 0; i < 8; i += 1) {
    reserved[8][size - 1 - i] = 1;
    reserved[size - 1 - i][8] = 1;
  }

  // Place data bits (Mask 0: (r + c) % 2 === 0)
  const bitStream = [];
  for (const cw of codewords) {
    for (let b = 7; b >= 0; b -= 1) bitStream.push((cw >>> b) & 1);
  }
  let bitIdx = 0;
  let dirUp = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let i = 0; i < size; i += 1) {
      const r = dirUp ? size - 1 - i : i;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = col - dc;
        if (reserved[r][c]) continue;
        const bit = bitIdx < bitStream.length ? bitStream[bitIdx++] : 0;
        const masked = ((r + c) % 2 === 0) ? (bit ^ 1) : bit;
        grid[r][c] = masked;
      }
    }
    dirUp = !dirUp;
  }

  // Format info for ECC Level L (01) + Mask 0 (000) -> 0b111011111000100 (0x77C4)
  const formatBits = 0x77c4;
  for (let i = 0; i < 15; i += 1) {
    const bit = (formatBits >>> (14 - i)) & 1;
    if (i < 6) grid[8][i] = bit;
    else if (i < 8) grid[8][i + 1] = bit;
    else grid[8][size - 15 + i] = bit;

    if (i < 8) grid[size - 1 - i][8] = bit;
    else if (i < 9) grid[7][8] = bit;
    else grid[14 - i][8] = bit;
  }

  return { size, grid };
}

export function generateQrMatrix(text) {
  return buildQrMatrix(String(text || ''));
}

export function generateQrSvgDataUrl(text) {
  const { size, grid } = buildQrMatrix(String(text || ''));
  const margin = 2;
  const total = size + margin * 2;
  let d = '';
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (grid[r][c] === 1) {
        d += `M${c + margin},${r + margin}h1v1h-1z`;
      }
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${d}" fill="#111111"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
