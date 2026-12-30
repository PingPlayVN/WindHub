/**
 * WindHub Liquid Glass Engine (Performance-Optimized)
 * Adapted from Sasivisvan/Glass-Morphism (MIT) — Snell's-law SVG refraction,
 * squircle bezel profile, dynamic specular rim light & pointer/tilt tracking.
 *
 * Optimizations:
 * - Split geometry displacement cache (light-invariant) from specular rim cache.
 * - Downsample displacement/specular canvases 0.5x on surfaces > 240px (GPU bilinear scales feImage cleanly).
 * - Fast-path flat interior when magnify === 0 (skips 4x SDF gradient calls on 80%+ of pixels).
 * - CSS `--lg-light` updates at 60fps; SVG filter relight is quantized to 15deg & debounced 260ms.
 * - Debounced MutationObserver (140ms) and zero overhead when `data-glass="false"`.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const LIGHT_DEFAULT = -135;

const PRESETS = {
  dock: { bezel: 22, thickness: 28, ior: 1.54, blur: 1.1, saturate: 1.75, brightness: 1.0, specular: 0.86, chromatic: 0.05 },
  surface: { bezel: 20, thickness: 26, ior: 1.52, blur: 1.4, saturate: 1.65, brightness: 1.0, specular: 0.78, chromatic: 0 },
  modal: { bezel: 24, thickness: 28, ior: 1.54, blur: 1.8, saturate: 1.7, brightness: 1.0, specular: 0.8, chromatic: 0.04 },
};

const TARGET_SELECTORS = [
  ['.wh-topbar', 'surface'],
  ['.wh-sidebar', 'surface'],
  ['.wh-mobile-dock', 'dock'],
  ['.wh-dialog', 'modal'],
  ['.wh-dropdown-menu', 'modal'],
  ['.wh-mobile-drawer', 'surface'],
  ['.wh-toast', 'dock'],
  ['.wh-inline-workspace-bar', 'surface'],
  ['.wh-tab-loader-card', 'modal'],
];

let svgDefs = null;
let uid = 0;
let active = false;
let currentLight = LIGHT_DEFAULT;
let relightTimer = 0;
let scanTimer = 0;
let lightRaf = 0;
let pendingLight = LIGHT_DEFAULT;
let mutationObserver = null;

const dispCache = new Map();
const specCache = new Map();
const handles = new Map(); // Element -> GlassHandle

function isChromiumSupported() {
  if (typeof navigator === 'undefined') return false;
  const brands = navigator.userAgentData?.brands || [];
  if (brands.some((b) => /Chromium|Chrome|Edge|Opera|Brave/i.test(b.brand))) {
    return true;
  }
  return /Chrome\/|Edg\//.test(navigator.userAgent) && !/Firefox\//.test(navigator.userAgent);
}

function prefersReducedTransparency() {
  return typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-transparency: reduce)').matches;
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

function getDefs() {
  if (!svgDefs && document.body) {
    const svg = svgEl('svg', { width: 0, height: 0, 'aria-hidden': 'true' });
    svg.id = 'wh-liquid-glass-defs';
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;';
    svgDefs = svgEl('defs');
    svg.appendChild(svgDefs);
    document.body.appendChild(svg);
  }
  return svgDefs;
}

function squircleProfile(x) {
  return Math.pow(1 - Math.pow(1 - x, 4), 0.25);
}

function sdRoundRect(px, py, hw, hh, r) {
  const qx = Math.abs(px) - hw + r;
  const qy = Math.abs(py) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function refractShift(slope, height, ior) {
  const t1 = Math.atan(slope);
  const t2 = Math.asin(Math.min(1, Math.sin(t1) / ior));
  return Math.tan(t1 - t2) * height;
}

function computeDownsampleScale(w, h) {
  const maxDim = Math.max(w, h);
  if (maxDim > 720) return 0.35;
  if (maxDim > 240) return 0.5;
  return 1;
}

function getDispersionAndGeometry(W, H, r, opts) {
  const ds = computeDownsampleScale(W, H);
  const cW = Math.max(2, Math.round(W * ds));
  const cH = Math.max(2, Math.round(H * ds));
  const rad = Math.min(r * ds, cW / 2, cH / 2);
  const bezel = Math.max(1, Math.min(opts.bezel * ds, cW / 2, cH / 2));
  const thickness = opts.thickness * ds;

  const gKey = `${cW}x${cH}|${Math.round(rad)}|${Math.round(bezel)}|${Math.round(thickness)}|${opts.ior}`;
  if (dispCache.has(gKey)) return dispCache.get(gKey);

  const hw = cW / 2;
  const hh = cH / 2;
  const N = 96;
  const magLut = new Float32Array(N + 1);
  const slopeLut = new Float32Array(N + 1);
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const e = 1 / N;
    const d = (squircleProfile(Math.min(1, t + e)) - squircleProfile(Math.max(0, t - e))) /
      ((Math.min(1, t + e) - Math.max(0, t - e)) || e);
    const slope = Math.min(40, (d * thickness) / bezel);
    slopeLut[i] = slope;
    magLut[i] = refractShift(slope, thickness * squircleProfile(t), opts.ior);
  }

  const total = cW * cH;
  const vx = new Float32Array(total);
  const vy = new Float32Array(total);
  // Store rim pixel indices & outward normals so specular map updates never re-run SDF
  const rimIndices = [];
  const rimGx = [];
  const rimGy = [];
  const rimFactor = [];
  let max = 0.0001;

  for (let y = 0; y < cH; y++) {
    const py = y + 0.5 - hh;
    for (let x = 0; x < cW; x++) {
      const px = x + 0.5 - hw;
      const d = sdRoundRect(px, py, hw, hh, rad);
      if (d > 0) continue;
      const depth = -d;
      if (depth >= bezel) continue; // Flat interior fast-path: dx = 0, dy = 0

      let gx = sdRoundRect(px + 0.5, py, hw, hh, rad) - sdRoundRect(px - 0.5, py, hw, hh, rad);
      let gy = sdRoundRect(px, py + 0.5, hw, hh, rad) - sdRoundRect(px, py - 0.5, hw, hh, rad);
      const gl = Math.hypot(gx, gy) || 1;
      gx /= gl;
      gy /= gl;
      const li = Math.min(N, Math.floor((depth / bezel) * N));
      const m = magLut[li];
      const dx = -gx * m;
      const dy = -gy * m;
      const idx = y * cW + x;
      vx[idx] = dx;
      vy[idx] = dy;

      const mm = Math.max(Math.abs(dx), Math.abs(dy));
      if (mm > max) max = mm;

      const rim = Math.pow(1 - depth / bezel, 2.2);
      const fres = Math.min(1, slopeLut[li] / 6);
      rimIndices.push(idx);
      rimGx.push(gx);
      rimGy.push(gy);
      rimFactor.push(rim * (0.35 + 0.65 * fres) * 1.45);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = cW;
  canvas.height = cH;
  const ctx = canvas.getContext('2d');
  const dImg = ctx.createImageData(cW, cH);
  const dd = dImg.data;
  for (let i = 0, j = 0; i < total; i++, j += 4) {
    dd[j] = 128 + Math.round((vx[i] / max) * 127);
    dd[j + 1] = 128 + Math.round((vy[i] / max) * 127);
    dd[j + 2] = 128;
    dd[j + 3] = 255;
  }
  ctx.putImageData(dImg, 0, 0);

  const geom = {
    disp: canvas.toDataURL(),
    // Compensate feDisplacementMap scale back from downsampled coords to element px
    scale: ((max / ds) * 2 * 255) / 254,
    cW,
    cH,
    rimIndices: new Uint32Array(rimIndices),
    rimGx: new Float32Array(rimGx),
    rimGy: new Float32Array(rimGy),
    rimFactor: new Float32Array(rimFactor),
  };
  dispCache.set(gKey, geom);
  if (dispCache.size > 50) {
    dispCache.delete(dispCache.keys().next().value);
  }
  return geom;
}

function getSpecularUrl(geom, opts) {
  const qLight = Math.round((opts.lightAngle ?? LIGHT_DEFAULT) / 15) * 15;
  const sKey = `${geom.cW}x${geom.cH}|${geom.rimIndices.length}|${opts.specular}|${qLight}`;
  if (specCache.has(sKey)) return specCache.get(sKey);

  const { cW, cH, rimIndices, rimGx, rimGy, rimFactor } = geom;
  const canvas = document.createElement('canvas');
  canvas.width = cW;
  canvas.height = cH;
  const ctx = canvas.getContext('2d');
  const sImg = ctx.createImageData(cW, cH);
  const sd = sImg.data;

  const la = (qLight * Math.PI) / 180;
  const lx = Math.cos(la);
  const ly = Math.sin(la);

  for (let k = 0; k < rimIndices.length; k++) {
    const j = rimIndices[k] * 4;
    const facing = rimGx[k] * lx + rimGy[k] * ly;
    const lit = Math.max(facing, 0) + Math.max(-facing, 0) * 0.5;
    const alpha = Math.min(1, opts.specular * lit * lit * rimFactor[k]);
    sd[j] = sd[j + 1] = sd[j + 2] = 255;
    sd[j + 3] = Math.round(alpha * 255);
  }

  ctx.putImageData(sImg, 0, 0);
  const url = canvas.toDataURL();
  specCache.set(sKey, url);
  if (specCache.size > 80) {
    specCache.delete(specCache.keys().next().value);
  }
  return url;
}

function buildFilter(id, W, H, geom, specUrl, opts) {
  const f = svgEl('filter', {
    id,
    x: 0,
    y: 0,
    width: W,
    height: H,
    filterUnits: 'userSpaceOnUse',
    primitiveUnits: 'userSpaceOnUse',
    'color-interpolation-filters': 'sRGB',
  });
  const feImg = (href, result) =>
    svgEl('feImage', { href, x: 0, y: 0, width: W, height: H, preserveAspectRatio: 'none', result });

  f.appendChild(feImg(geom.disp, 'map'));
  const scale = geom.scale;
  if (opts.chromatic > 0) {
    const channels = [
      ['R', 1 + opts.chromatic, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'],
      ['G', 1, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'],
      ['B', 1 - opts.chromatic, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'],
    ];
    channels.forEach(([c, k, matrix]) => {
      f.appendChild(
        svgEl('feDisplacementMap', {
          in: 'SourceGraphic',
          in2: 'map',
          scale: scale * k,
          xChannelSelector: 'R',
          yChannelSelector: 'G',
          result: 'd' + c,
        })
      );
      f.appendChild(svgEl('feColorMatrix', { in: 'd' + c, type: 'matrix', values: matrix, result: 'c' + c }));
    });
    f.appendChild(svgEl('feComposite', { in: 'cR', in2: 'cG', operator: 'arithmetic', k1: 0, k2: 1, k3: 1, k4: 0, result: 'rg' }));
    f.appendChild(svgEl('feComposite', { in: 'rg', in2: 'cB', operator: 'arithmetic', k1: 0, k2: 1, k3: 1, k4: 0, result: 'disp' }));
  } else {
    f.appendChild(
      svgEl('feDisplacementMap', {
        in: 'SourceGraphic',
        in2: 'map',
        scale,
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        result: 'disp',
      })
    );
  }

  let refracted = 'disp';
  if (opts.blur > 0) {
    f.appendChild(svgEl('feGaussianBlur', { in: 'disp', stdDeviation: opts.blur, edgeMode: 'duplicate', result: 'frost' }));
    refracted = 'frost';
  }
  f.appendChild(svgEl('feColorMatrix', { in: refracted, type: 'saturate', values: opts.saturate, result: 'sat' }));
  let last = 'sat';
  if (opts.brightness !== 1) {
    const ct = svgEl('feComponentTransfer', { in: 'sat', result: 'bright' });
    ['R', 'G', 'B'].forEach((c) => ct.appendChild(svgEl('feFunc' + c, { type: 'linear', slope: opts.brightness })));
    f.appendChild(ct);
    last = 'bright';
  }
  if (opts.specular > 0 && specUrl) {
    f.appendChild(feImg(specUrl, 'spec'));
    f.appendChild(svgEl('feComposite', { in: 'spec', in2: last, operator: 'over' }));
  }
  return f;
}

class GlassHandle {
  constructor(el, presetName) {
    this.el = el;
    this.id = 'whlg_' + (++uid);
    this.opts = Object.assign({ lightAngle: currentLight }, PRESETS[presetName] || PRESETS.surface);
    this.raf = 0;
    this.gen = 0;
    this.filter = null;
    this.lastSig = '';
    this.ro = new ResizeObserver(() => this.schedule());
    this.ro.observe(el);
    this.render();
  }

  schedule() {
    if (this.raf || !active) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.render();
    });
  }

  updateLight(deg) {
    const prevQ = Math.round(this.opts.lightAngle / 15) * 15;
    const nextQ = Math.round(deg / 15) * 15;
    this.opts.lightAngle = deg;
    if (prevQ === nextQ && this.filter) return;
    this.lastSig = '';
    this.schedule();
  }

  render() {
    if (!active || !this.el.isConnected) return;
    if (!isChromiumSupported() || prefersReducedTransparency()) return;

    const w = this.el.offsetWidth;
    const h = this.el.offsetHeight;
    if (!w || !h || w > 1400 || h > 1400) return;

    const cs = getComputedStyle(this.el);
    const rawR = cs.borderTopLeftRadius || '14px';
    let r = parseFloat(rawR) || 0;
    if (rawR.includes('%')) r = (r / 100) * Math.min(w, h);
    r = Math.min(r, w / 2, h / 2);

    const qLight = Math.round(this.opts.lightAngle / 15) * 15;
    const sig = `${w}x${h}x${Math.round(r)}x${qLight}`;
    if (sig === this.lastSig && this.filter) return;
    this.lastSig = sig;

    const geom = getDispersionAndGeometry(w, h, r, this.opts);
    const specUrl = this.opts.specular > 0 ? getSpecularUrl(geom, this.opts) : '';
    const filterId = `${this.id}_${++this.gen}`;
    const nextFilter = buildFilter(filterId, w, h, geom, specUrl, this.opts);
    const defs = getDefs();
    if (!defs) return;
    if (this.filter) this.filter.replaceWith(nextFilter);
    else defs.appendChild(nextFilter);
    this.filter = nextFilter;

    // Leading blur(0px) prevents Chromium from dropping dark pixels behind SVG backdrop-filter
    this.el.style.backdropFilter = `blur(0px) url(#${filterId})`;
    this.el.style.webkitBackdropFilter = `blur(0px) url(#${filterId})`;
  }

  destroy() {
    this.ro.disconnect();
    cancelAnimationFrame(this.raf);
    if (this.filter) this.filter.remove();
    this.filter = null;
    this.el.style.backdropFilter = '';
    this.el.style.webkitBackdropFilter = '';
  }
}

function lightToCssDeg(deg) {
  const rad = (deg * Math.PI) / 180;
  return (Math.atan2(-Math.cos(rad), Math.sin(rad)) * 180) / Math.PI;
}

function applyLightAngle(deg) {
  currentLight = deg;
  document.documentElement.style.setProperty('--lg-light', `${lightToCssDeg(deg).toFixed(1)}deg`);
  clearTimeout(relightTimer);
  relightTimer = setTimeout(() => {
    if (!active) return;
    handles.forEach((h) => h.updateLight(deg));
  }, 260);
}

function onPointerMove(e) {
  if (!active || prefersReducedMotion()) return;
  const nx = e.clientX / (window.innerWidth || 1) - 0.5;
  const ny = e.clientY / (window.innerHeight || 1) - 0.5;
  pendingLight = LIGHT_DEFAULT + nx * 64 + ny * 32;
  if (!lightRaf) {
    lightRaf = requestAnimationFrame(() => {
      lightRaf = 0;
      applyLightAngle(pendingLight);
    });
  }

  const btn = e.target?.closest?.('.wh-btn, .wh-mobile-dock-btn');
  if (btn) {
    const rect = btn.getBoundingClientRect();
    btn.style.setProperty('--lg-px', `${Math.round(e.clientX - rect.left)}px`);
    btn.style.setProperty('--lg-py', `${Math.round(e.clientY - rect.top)}px`);
  }
}

function onPointerDown(e) {
  if (!active) return;
  const btn = e.target?.closest?.('.wh-btn, .wh-mobile-dock-btn');
  if (btn) {
    const rect = btn.getBoundingClientRect();
    const x = e.touches ? e.touches[0]?.clientX : e.clientX;
    const y = e.touches ? e.touches[0]?.clientY : e.clientY;
    if (typeof x === 'number' && typeof y === 'number') {
      btn.style.setProperty('--lg-px', `${Math.round(x - rect.left)}px`);
      btn.style.setProperty('--lg-py', `${Math.round(y - rect.top)}px`);
    }
  }
}

function onDeviceOrientation(e) {
  if (!active || prefersReducedMotion() || e.gamma == null) return;
  const deg = LIGHT_DEFAULT + e.gamma * 1.1 + ((e.beta || 45) - 45) * 0.45;
  if (Math.abs(deg - currentLight) < 8) return;
  applyLightAngle(deg);
}

function scanTargets() {
  if (!active) return;
  const seen = new Set();
  for (const [selector, preset] of TARGET_SELECTORS) {
    document.querySelectorAll(selector).forEach((el) => {
      seen.add(el);
      if (!handles.has(el)) {
        handles.set(el, new GlassHandle(el, preset));
      }
    });
  }
  for (const [el, handle] of handles.entries()) {
    if (!el.isConnected || !seen.has(el)) {
      handle.destroy();
      handles.delete(el);
    }
  }
}

function scheduleScan() {
  if (!active || scanTimer) return;
  scanTimer = setTimeout(() => {
    scanTimer = 0;
    scanTargets();
  }, 140);
}

export function syncLiquidGlassEngine(enabled) {
  if (typeof document === 'undefined') return;
  const shouldRun = Boolean(enabled) && !prefersReducedTransparency();
  if (shouldRun === active) return;
  active = shouldRun;

  if (active) {
    document.documentElement.style.setProperty('--lg-light', `${lightToCssDeg(LIGHT_DEFAULT).toFixed(1)}deg`);
    scanTargets();
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('deviceorientation', onDeviceOrientation, { passive: true });
    mutationObserver = new MutationObserver(() => scheduleScan());
    if (document.body) {
      mutationObserver.observe(document.body, { childList: true, subtree: true });
    }
  } else {
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('deviceorientation', onDeviceOrientation);
    mutationObserver?.disconnect();
    mutationObserver = null;
    clearTimeout(relightTimer);
    clearTimeout(scanTimer);
    cancelAnimationFrame(lightRaf);
    scanTimer = 0;
    lightRaf = 0;
    handles.forEach((h) => h.destroy());
    handles.clear();
    if (svgDefs?.parentNode) {
      svgDefs.parentNode.remove();
    }
    svgDefs = null;
  }
}
