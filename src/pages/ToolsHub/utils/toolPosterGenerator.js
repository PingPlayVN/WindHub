const posterCache = new Map();

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
  const words = String(text || '').split(/\s+/);
  let line = '';
  let lineCount = 0;
  let curY = y;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      lineCount += 1;
      if (lineCount >= maxLines) {
        let truncated = line;
        while (truncated.length > 3 && ctx.measureText(`${truncated}…`).width > maxWidth) {
          truncated = truncated.slice(0, -1);
        }
        ctx.fillText(`${truncated}…`, x, curY);
        return curY + lineHeight;
      }
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

function drawCasioArtwork(ctx, x, y, w, h) {
  // Outer ClassWiz Hardware Bezel
  roundRectPath(ctx, x, y, w, h, 30);
  const bodyGrad = ctx.createLinearGradient(x, y, x + w, y + h);
  bodyGrad.addColorStop(0, '#101827');
  bodyGrad.addColorStop(1, '#090e18');
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.stroke();

  // Top solar + brand strip
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('CASIO · fx-580VN X', x + 28, y + 44);

  roundRectPath(ctx, x + w - 165, y + 20, 137, 32, 9);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.fill();
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText('RAM 0xEA30', x + w - 148, y + 42);

  // Authentic Dot-Matrix LCD Screen
  const lcdX = x + 26;
  const lcdY = y + 68;
  const lcdW = w - 52;
  const lcdH = 198;
  roundRectPath(ctx, lcdX, lcdY, lcdW, lcdH, 20);
  const lcdGrad = ctx.createLinearGradient(lcdX, lcdY, lcdX, lcdY + lcdH);
  lcdGrad.addColorStop(0, '#d3e1d2');
  lcdGrad.addColorStop(1, '#b8cbb7');
  ctx.fillStyle = lcdGrad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#2d3748';
  ctx.stroke();

  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(20, 32, 22, 0.78)';
  ctx.fillText('M · D · Math▲', lcdX + 22, lcdY + 34);
  ctx.fillText('17 CHARS', lcdX + lcdW - 112, lcdY + 34);

  ctx.font = '900 44px "JetBrains Mono", monospace';
  ctx.fillStyle = '#0f1a12';
  ctx.textAlign = 'center';
  ctx.fillText('PASS KỲ THI', lcdX + lcdW / 2, lcdY + 118);
  ctx.textAlign = 'left';

  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(24, 40, 27, 0.72)';
  ctx.fillText('HEX: F4 1E · BASIC OVERFLOW', lcdX + 22, lcdY + 174);

  // Tactile Function Keycaps Row
  const keys = [
    { label: 'SHIFT', color: '#fbbf24' },
    { label: 'ALPHA', color: '#fb7185' },
    { label: 'OPTN', color: '#38bdf8' },
    { label: 'CALC', color: '#94a3b8' },
  ];
  const gap = 14;
  const keyW = (w - 56 - gap * 3) / 4;
  keys.forEach((k, idx) => {
    const kx = x + 28 + idx * (keyW + gap);
    const ky = lcdY + lcdH + 24;
    roundRectPath(ctx, kx, ky, keyW, 46, 12);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.stroke();

    ctx.font = '800 17px "JetBrains Mono", monospace';
    ctx.fillStyle = k.color;
    ctx.textAlign = 'center';
    ctx.fillText(k.label, kx + keyW / 2, ky + 29);
    ctx.textAlign = 'left';
  });
}

function drawAsciiArtwork(ctx, x, y, w, h) {
  roundRectPath(ctx, x, y, w, h, 30);
  ctx.save();
  ctx.clip();

  // Left half: Warm Sunset Raster Scene
  const half = w * 0.46;
  const skyGrad = ctx.createLinearGradient(x, y, x, y + h);
  skyGrad.addColorStop(0, '#1e3a5f');
  skyGrad.addColorStop(0.5, '#ea580c');
  skyGrad.addColorStop(1, '#fde68a');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(x, y, half, h);

  // Glowing Sun
  ctx.beginPath();
  ctx.arc(x + half * 0.65, y + h * 0.34, 34, 0, Math.PI * 2);
  ctx.fillStyle = '#fef3c7';
  ctx.fill();

  // Stylized Mountain Silhouette
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + h * 0.68);
  ctx.lineTo(x + half * 0.36, y + h * 0.44);
  ctx.lineTo(x + half * 0.72, y + h * 0.7);
  ctx.lineTo(x + half, y + h * 0.52);
  ctx.lineTo(x + half, y + h);
  ctx.closePath();
  ctx.fillStyle = '#0f172a';
  ctx.fill();

  // Right half: Monospace Glyph Matrix
  ctx.fillStyle = '#090c12';
  ctx.fillRect(x + half, y, w - half, h);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + half, y);
  ctx.lineTo(x + half, y + h);
  ctx.stroke();
  ctx.setLineDash([]);

  const asciiRows = [
    '··░░▒▒▓▓████▓▓▒░',
    '·░▒▓▓█████████▓▒',
    '░▒▓████▓▓▓▓████▓',
    '▒▓███▓▒░░░░▒▓███',
    '▓████▒······▒███',
    '██████▓▓▓▓▓▓████',
    '▓▓██████████████',
  ];
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillStyle = '#fdba74';
  asciiRows.forEach((row, idx) => {
    ctx.fillText(row, x + half + 22, y + 92 + idx * 34);
  });

  roundRectPath(ctx, x + 20, y + 20, 128, 32, 9);
  ctx.fillStyle = 'rgba(9, 12, 18, 0.65)';
  ctx.fill();
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('RASTER IN', x + 36, y + 41);

  ctx.fillStyle = '#fb923c';
  ctx.fillText('ASCII · BRAILLE', x + half + 22, y + 42);

  ctx.restore();

  roundRectPath(ctx, x, y, w, h, 30);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(251, 146, 60, 0.35)';
  ctx.stroke();
}

function drawVocabArtwork(ctx, x, y, w, h) {
  roundRectPath(ctx, x, y, w, h, 30);
  const bg = ctx.createLinearGradient(x, y, x + w, y + h);
  bg.addColorStop(0, '#091f18');
  bg.addColorStop(1, '#071410');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
  ctx.stroke();

  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillStyle = '#34d399';
  ctx.fillText('VIỆT → ANH · ACTIVE RECALL', x + 28, y + 44);

  // Target prompt card
  roundRectPath(ctx, x + 26, y + 68, w - 52, 118, 20);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.stroke();

  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('NGHĨA TIẾNG VIỆT', x + 48, y + 102);

  ctx.font = '800 34px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('chu đáo, ân cần', x + 48, y + 154);

  roundRectPath(ctx, x + w - 166, y + 86, 116, 34, 10);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
  ctx.fill();
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.fillStyle = '#6ee7b7';
  ctx.fillText('Chuỗi +5', x + w - 148, y + 109);

  // Answer choices
  const colW = (w - 68) / 2;
  roundRectPath(ctx, x + 26, y + 206, colW, 66, 16);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
  ctx.stroke();
  ctx.font = '800 24px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = '#6ee7b7';
  ctx.fillText('✓ thoughtful', x + 46, y + 247);

  roundRectPath(ctx, x + 42 + colW, y + 206, colW, 66, 16);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.stroke();
  ctx.font = '600 24px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('considerate', x + 64 + colW, y + 247);

  // Mastery bar
  roundRectPath(ctx, x + 26, y + 298, w - 52, 12, 6);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.fill();
  roundRectPath(ctx, x + 26, y + 298, (w - 52) * 0.78, 12, 6);
  ctx.fillStyle = '#10b981';
  ctx.fill();
}

const PALETTES = {
  sky: {
    bgTop: '#0b192e',
    bgMid: '#0f294a',
    bgBot: '#070d19',
    glow: 'rgba(56, 189, 248, 0.34)',
    accent: '#38bdf8',
    pillBg: 'rgba(56, 189, 248, 0.16)',
    pillBorder: 'rgba(56, 189, 248, 0.42)',
    ctaBg: '#0284c7',
  },
  orange: {
    bgTop: '#241208',
    bgMid: '#3b1909',
    bgBot: '#0e0907',
    glow: 'rgba(249, 115, 22, 0.36)',
    accent: '#fb923c',
    pillBg: 'rgba(249, 115, 22, 0.18)',
    pillBorder: 'rgba(251, 146, 60, 0.45)',
    ctaBg: '#ea580c',
  },
  emerald: {
    bgTop: '#072219',
    bgMid: '#0c3627',
    bgBot: '#06110d',
    glow: 'rgba(16, 185, 129, 0.34)',
    accent: '#34d399',
    pillBg: 'rgba(16, 185, 129, 0.18)',
    pillBorder: 'rgba(52, 211, 153, 0.42)',
    ctaBg: '#059669',
  },
};

export function getToolPosterDataUrl(tool) {
  if (typeof document === 'undefined') return '';
  const cacheKey = `${tool.id}-${tool.title}`;
  if (posterCache.has(cacheKey)) return posterCache.get(cacheKey);

  const W = 780;
  const H = 1000;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const palette = PALETTES[tool.accent] || PALETTES.orange;

  // 1. Rich Studio Card Background
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, palette.bgTop);
  grad.addColorStop(0.48, palette.bgMid);
  grad.addColorStop(1, palette.bgBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Ambient Radial Glow
  const radial = ctx.createRadialGradient(W * 0.82, H * 0.14, 20, W * 0.82, H * 0.14, 420);
  radial.addColorStop(0, palette.glow);
  radial.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, W, H);

  // Inner Specular Frame
  roundRectPath(ctx, 18, 18, W - 36, H - 36, 48);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.stroke();

  // 2. Top Category & Runtime Header
  roundRectPath(ctx, 52, 54, 300, 46, 23);
  ctx.fillStyle = palette.pillBg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = palette.pillBorder;
  ctx.stroke();

  ctx.font = '800 19px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = palette.accent;
  ctx.fillText(String(tool.categoryLabel || 'CÔNG CỤ').toUpperCase(), 76, 84);

  ctx.font = '700 19px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
  ctx.textAlign = 'right';
  ctx.fillText(tool.badge || '100% LOCAL', W - 54, 84);
  ctx.textAlign = 'left';

  // 3. Bespoke Hero Stage Artwork
  const stageX = 52;
  const stageY = 132;
  const stageW = W - 104;
  const stageH = 356;

  if (tool.id === 'Casio580Spell') {
    drawCasioArtwork(ctx, stageX, stageY, stageW, stageH);
  } else if (tool.id === 'ImageArtStudio') {
    drawAsciiArtwork(ctx, stageX, stageY, stageW, stageH);
  } else {
    drawVocabArtwork(ctx, stageX, stageY, stageW, stageH);
  }

  // 4. Title & Commercial Description
  ctx.font = '900 46px "Space Grotesk", "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(tool.title, 52, 566);

  ctx.font = '500 25px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.82)';
  drawWrappedText(ctx, tool.subtitle || '', 52, 622, W - 104, 38, 3);

  // 5. Feature Tag Chips
  const tags = (tool.tags || []).slice(0, 3);
  let tagX = 52;
  const tagY = 774;
  ctx.font = '700 20px "Be Vietnam Pro", sans-serif';
  tags.forEach((rawTag) => {
    const label = String(rawTag).trim();
    const tw = ctx.measureText(label).width + 36;
    if (tagX + tw > W - 52) return;
    roundRectPath(ctx, tagX, tagY, tw, 44, 14);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(label, tagX + 18, tagY + 29);
    tagX += tw + 12;
  });

  // 6. Bottom Interactive Launch Bar
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(52, 858);
  ctx.lineTo(W - 52, 858);
  ctx.stroke();

  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(148, 163, 184, 0.9)';
  ctx.fillText(tool.runtimeNote || '100% Client-Side', 52, 918);

  roundRectPath(ctx, W - 266, 882, 214, 58, 29);
  ctx.fillStyle = palette.ctaBg;
  ctx.fill();
  ctx.font = '800 22px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText('Mở công cụ ↗', W - 159, 919);
  ctx.textAlign = 'left';

  const dataUrl = canvas.toDataURL('image/png');
  posterCache.set(cacheKey, dataUrl);
  return dataUrl;
}
