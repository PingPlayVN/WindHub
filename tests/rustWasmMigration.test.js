import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import test from 'node:test';

const ROOT = process.cwd();

test('Compiled Leptos WebAssembly binary validates & exports mount_windhub_leptos_app', async () => {
  const wasmPath = path.resolve(ROOT, 'src', 'wasm-pkg', 'windhub_web_bg.wasm');
  assert.equal(existsSync(wasmPath), true, 'src/wasm-pkg/windhub_web_bg.wasm must exist');

  const wasmBytes = readFileSync(wasmPath);
  assert.equal(
    WebAssembly.validate(wasmBytes),
    true,
    'windhub_web_bg.wasm must be a valid WebAssembly binary',
  );

  const mod = await WebAssembly.compile(wasmBytes);
  const exportNames = WebAssembly.Module.exports(mod).map((e) => e.name);
  assert.equal(
    exportNames.includes('mount_windhub_leptos_app'),
    true,
    'WASM module must export mount_windhub_leptos_app entry point',
  );

  const wasmUtf8 = wasmBytes.toString('utf8');
  for (const parityMarker of [
    '0xE9E0', // Casio fx-580VN X Native Snake Game assembly payload
    'windhub-vocabulary-practice', // Original Vocabulary Practice localStorage key
    'windhub-p2p-device-name', // P2P device name persistence key
    'LOCKET_APP_CHECK_DEVICE_TOKEN', // Locket Celebrity Hub AppCheck device token support
    'toolId', // Deep-link query compatibility (?toolId= / ?tool=)
    'wh-inline-workspace-bar', // Inline Tool & Extension Workspace Bar (no floating window)
    'wh-mobile-drawer', // Mobile Slide-Over Navigation Drawer
    '/windhub-192.png', // Authentic WindHub brand logo asset
    'wh-logo-hub-pill', // Authentic Wind[hub] brand wordmark
    'WINDHUB ADMIN CONSOLE', // Admin-only management & interactive web console
    'SỐ CHUỖI HIỆN TẠI', // Current streak count replacing scheduled time on Locket ticket
    'showStreakOnImage', // User toggle controlling streak count visibility on posted image
    '/entertainment/windbattleground', // Full-screen Đấu Trường Khắc Nghiệt route in Leptos WASM
    'Đấu Trường Khắc Nghiệt', // Command palette & Entertainment entry
    'wh-tab-loader-stage', // Orbital loader preventing black screen while lazy tab chunks download
  ]) {
    assert.equal(
      wasmUtf8.includes(parityMarker),
      true,
      `Compiled WASM binary must contain restored feature parity marker: ${parityMarker}`,
    );
  }

  for (const forbiddenAttrPrefix of [
    'attr:data-',
    'attr:aria-',
    'wh-studio-window',
    'KHUNG GIỜ HẸN',
    'Trạng thái Hệ thống',
  ]) {
    assert.equal(
      wasmUtf8.includes(forbiddenAttrPrefix),
      false,
      `Compiled WASM binary must NOT contain legacy prefix or floating window marker: ${forbiddenAttrPrefix}`,
    );
  }
});

test('Host Bridge preserves Auth Wallet Sync, Cloud Files KPI, PWA, Eruda, Share & SVG/HTML ASCII exports', () => {
  const bridgeJs = readFileSync(path.resolve(ROOT, 'src', 'host', 'bridge.js'), 'utf8');

  for (const requiredBridgeSymbol of [
    'export function getFilesStatsJson(',
    'export function getPwaStateJson(',
    'export async function triggerPwaInstall(',
    'export function toggleErudaConsole(',
    'export async function nativeShareUrl(',
    'export async function copyTextSafe(',
    'export async function readClipboardText(',
    'export function exportAsciiSvgOrHtml(',
    'loginWithGoogle(',
    's.betBalance',
    'resetAppearance(',
    '#windhub-files-sdk-slot',
    'export async function adminListUsersJson(',
    'export async function adminExecuteCommandJson(',
    'ensureAdminSession()',
  ]) {
    assert.equal(
      bridgeJs.includes(requiredBridgeSymbol),
      true,
      `src/host/bridge.js must preserve parity feature ${requiredBridgeSymbol}`,
    );
  }

  const devToolsJs = readFileSync(path.resolve(ROOT, 'src', 'utils', 'devTools.js'), 'utf8');
  assert.equal(
    devToolsJs.includes('DevTools ready'),
    false,
    'src/utils/devTools.js must NOT print startup DevTools ready console banner',
  );
  assert.equal(
    devToolsJs.includes('Gõ dev_help() hoặc get_money(50000) để cấp xu.'),
    false,
    'src/utils/devTools.js must NOT print get_money(50000) startup tip',
  );
  assert.equal(
    devToolsJs.includes('hasAdminPrivilege()'),
    true,
    'src/utils/devTools.js must enforce admin privilege checks on global DevTools helpers',
  );
});

test('V2 Pure Black x Vibrant Orange Design System & Playful Motion tokens are present', () => {
  const themeCss = readFileSync(
    path.resolve(ROOT, 'src', 'styles', 'commercial-theme.css'),
    'utf8',
  ).toLowerCase();

  for (const requiredColor of [
    '#000000', // Pure Black dominant background
    '#080808', // Deep Black
    '#101010', // Elevated Black
    '#171717', // Card Surface
    '#202020', // Elevated Surface
    '#ff6a00', // Primary Vibrant Orange
    '#ff8a24', // Secondary Orange
    '#ffab66', // Light Orange
    '#ffffff', // Primary Text
    '#a3a3a3', // Secondary Text
  ]) {
    assert.equal(
      themeCss.includes(requiredColor),
      true,
      `commercial-theme.css must define V2 brand color ${requiredColor}`,
    );
  }

  for (const requiredMotionToken of [
    '--wh-ease-spring',
    '--wh-dur-press',
    '--wh-dur-hover',
    '--wh-dur-card',
    '--wh-dur-modal',
    '--wh-dur-toast',
    '@media (prefers-reduced-motion: reduce)',
    '.wh-switch',
    '.wh-bento-grid',
    '.wh-mobile-drawer',
    '.wh-inline-workspace-bar',
    '.wh-overlay-backdrop',
    '.wh-ascii-layout',
    '#windhub-files-sdk-slot',
    '#windhub-p2p-sdk-slot',
  ]) {
    assert.equal(
      themeCss.includes(requiredMotionToken),
      true,
      `commercial-theme.css must define V2 motion/component primitive ${requiredMotionToken}`,
    );
  }

  const swPath = path.resolve(ROOT, 'dist', 'sw.js');
  if (existsSync(swPath)) {
    const swText = readFileSync(swPath, 'utf8');
    assert.equal(swText.includes('windhub-shell-v13'), true);
    assert.equal(swText.includes('windhub-windbattleground-v1'), true);
    assert.equal(swText.includes('ignoreVary: true'), true);
    assert.equal(swText.includes('response.status !== 200'), true);
    assert.equal(swText.includes('/games/windbattleground-cover.jpg'), true);
    assert.equal(swText.includes('/guides/telegram-step-1.png'), true);
    assert.equal(swText.includes('/guides/telegram-step-2.png'), true);
    assert.equal(swText.includes('/guides/telegram-step-3.png'), true);
    assert.equal(swText.includes('wasm'), true, 'Service Worker must cache .wasm assets');
    const distAssets = readdirSync(path.resolve(ROOT, 'dist', 'assets'));
    assert.equal(
      distAssets.some((f) => f.startsWith('windhub_web_bg-') && f.endsWith('.wasm')),
      true,
      'Production dist/assets must include hashed windhub_web_bg-*.wasm',
    );
  }
});

test('Rust Leptos view! attributes contain zero unbraced > or >= inside =move || closures', () => {
  const rustSrcDir = path.resolve(ROOT, 'crates', 'windhub-web', 'src');
  const violations = [];
  function walk(dir) {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full);
      } else if (ent.name.endsWith('.rs')) {
        const lines = readFileSync(full, 'utf8').split(/\r?\n/);
        lines.forEach((line, idx) => {
          if (
            /(disabled|when|style|class|data-[a-z-]+|aria-[a-z-]+|prop:[a-z-]+)\s*=\s*move\s*\|\|/.test(line) &&
            (line.includes('>=') || line.includes(' > '))
          ) {
            violations.push(`${path.relative(ROOT, full)}:${idx + 1}: ${line.trim()}`);
          }
        });
      }
    }
  }
  walk(rustSrcDir);
  assert.deepEqual(
    violations,
    [],
    `Found unbraced > or >= in Leptos view! =move || attribute(s): ${violations.join('; ')}`,
  );
});

test('FileManager (/files) preserves native mobile touch scrolling without overscroll-contain or coarse-pointer HTML5 drag traps', () => {
  const fileGridJsx = readFileSync(
    path.resolve(ROOT, 'src', 'modules', 'FileManager', 'components', 'FileGrid.jsx'),
    'utf8',
  );
  const fileItemJsx = readFileSync(
    path.resolve(ROOT, 'src', 'modules', 'FileManager', 'components', 'FileItem.jsx'),
    'utf8',
  );
  const fileManagerJsx = readFileSync(
    path.resolve(ROOT, 'src', 'modules', 'FileManager', 'index.jsx'),
    'utf8',
  );

  assert.equal(
    fileGridJsx.includes('overscroll-contain'),
    false,
    'FileGrid.jsx must NOT trap mobile touch scroll with overscroll-contain inside document-scrolled workspace',
  );
  assert.equal(
    fileGridJsx.includes('touch-pan-y'),
    true,
    'FileGrid.jsx must enable touch-pan-y for vertical mobile scrolling',
  );
  assert.equal(
    fileItemJsx.includes('canUseDesktopHtml5Drag'),
    true,
    'FileItem.jsx must restrict HTML5 draggable to fine-pointer desktop devices so mobile swipes scroll cleanly',
  );
  assert.equal(
    fileItemJsx.includes('touch-pan-y'),
    true,
    'FileItem.jsx must allow native vertical touch panning on cards',
  );
  assert.equal(
    fileManagerJsx.includes('touch-pan-y'),
    true,
    'FileManager/index.jsx must allow native vertical touch panning',
  );
});

test('Google Drive video preview clears parent transform, scales virtual desktop viewport & guards screen taps from accidental pause', () => {
  const previewModalJsx = readFileSync(
    path.resolve(ROOT, 'src', 'modules', 'FileManager', 'components', 'FileModals', 'PreviewModal.jsx'),
    'utf8',
  );
  const previewContentJsx = readFileSync(
    path.resolve(ROOT, 'src', 'modules', 'FileManager', 'components', 'Preview', 'PreviewContent.jsx'),
    'utf8',
  );

  assert.equal(
    previewModalJsx.includes("transitionEnd: { transform: 'none' }"),
    true,
    'PreviewModal.jsx must clear CSS transform after entrance so cross-origin iframe Fullscreen Top-Layer is not trapped',
  );
  assert.equal(
    previewModalJsx.includes('checkMobileLandscapeViewport'),
    true,
    'PreviewModal.jsx must expand edge-to-edge on mobile landscape video playback',
  );
  assert.equal(
    previewContentJsx.includes('GDRIVE_MIN_LANDSCAPE_W'),
    true,
    'GoogleDriveFrame must apply virtual desktop scaling on mobile landscape so Google Drive Material 3 controls stay in single-row desktop layout',
  );
  assert.equal(
    previewContentJsx.includes('ResizeObserver'),
    true,
    'GoogleDriveFrame must observe stage dimensions to scale Drive iframe cleanly across orientation changes',
  );
  assert.equal(
    previewContentJsx.includes('wh-video-touch-guard'),
    true,
    'GoogleDriveFrame must shield the main video canvas from accidental pause taps while leaving the bottom Play/Pause bar active',
  );
});

test('WindBattleground (Đấu Trường Khắc Nghiệt) proxy rewrites, offline sync, 16:9 cover & fullscreen recommendation banner are wired', async () => {
  const vercelCfg = JSON.parse(readFileSync(path.resolve(ROOT, 'vercel.json'), 'utf8'));
  assert.equal(
    vercelCfg.redirects.some(
      (r) => r.source === '/windbattleground' && r.destination === '/windbattleground/',
    ),
    true,
    'vercel.json must redirect /windbattleground to /windbattleground/',
  );
  const idxRewritePos = vercelCfg.rewrites.findIndex(
    (r) =>
      r.source === '/windbattleground/' &&
      r.destination === 'https://dautruongkhacnghiet.vercel.app/index.html',
  );
  const wildcardRewritePos = vercelCfg.rewrites.findIndex(
    (r) =>
      r.source === '/windbattleground/:path*' &&
      r.destination === 'https://dautruongkhacnghiet.vercel.app/:path*',
  );
  const spaFallbackPos = vercelCfg.rewrites.findIndex((r) => r.source === '/(.*)');
  assert.equal(idxRewritePos >= 0 && idxRewritePos < spaFallbackPos, true);
  assert.equal(wildcardRewritePos >= 0 && wildcardRewritePos < spaFallbackPos, true);

  const coverPath = path.resolve(ROOT, 'public', 'games', 'windbattleground-cover.jpg');
  assert.equal(existsSync(coverPath), true, 'public/games/windbattleground-cover.jpg must exist');
  assert.equal(
    readFileSync(coverPath).length > 15000,
    true,
    'windbattleground-cover.jpg must be a non-empty high-res JPEG',
  );

  const {
    WINDBATTLEGROUND_READY_STAMP_PATH,
    extractAssetUrlsFromJsBundle,
    extractWindBattlegroundAssetUrls,
    extractManifestAssetUrls,
    isGenuineWindBattlegroundHtml,
  } = await import('../src/modules/Entertainment/WindBattleground/windbattlegroundOfflineSync.js');

  assert.equal(WINDBATTLEGROUND_READY_STAMP_PATH, '/windbattleground/__offline_bundle_ready_v2__');
  const jsAssets = extractAssetUrlsFromJsBundle(
    'const a = {"url":"assets/sheets/sp_46.png?v=71455ae2f4","b":"assets/sounds/snd_2.mp3?v=5ad7bd1380"};',
  );
  assert.equal(jsAssets.includes('/windbattleground/assets/sheets/sp_46.png?v=71455ae2f4'), true);
  assert.equal(jsAssets.includes('/windbattleground/assets/sounds/snd_2.mp3?v=5ad7bd1380'), true);

  const sampleHtml = `<!DOCTYPE html><html><head><link rel="stylesheet" href="./assets/fonts/fonts.css"/><script type="module" src="./assets/index-DFRD-yol.js"></script></head><body><div id="game-wrapper"></div></body></html>`;
  assert.equal(isGenuineWindBattlegroundHtml(sampleHtml), true);
  assert.equal(isGenuineWindBattlegroundHtml('<html><body>404</body></html>'), false);

  const extracted = extractWindBattlegroundAssetUrls(sampleHtml);
  assert.equal(extracted.includes('/windbattleground/index.html'), true);
  assert.equal(extracted.includes('/windbattleground/assets/fonts/fonts.css'), true);
  assert.equal(extracted.includes('/windbattleground/assets/index-DFRD-yol.js'), true);
  assert.equal(extracted.includes('/windbattleground/assets/manifest.json'), true);

  const manifestAssets = extractManifestAssetUrls({
    sheets: { 46: { url: 'assets/sheets/sp_46.png?v=71455ae2f4' } },
    sounds: { s1: { url: 'assets/sounds/bgm.mp3' } },
  });
  assert.equal(manifestAssets.includes('/windbattleground/assets/sheets/sp_46.png?v=71455ae2f4'), true);
  assert.equal(manifestAssets.includes('/windbattleground/assets/sounds/bgm.mp3'), true);

  const stageJsx = readFileSync(
    path.resolve(ROOT, 'src', 'modules', 'Entertainment', 'WindBattleground', 'index.jsx'),
    'utf8',
  );
  assert.equal(
    stageJsx.includes('windhub-fs-recommend-banner'),
    true,
    'WindBattleground stage must render the bespoke Gun Mayhem tactical fullscreen command banner',
  );
  assert.equal(
    stageJsx.includes('ARENA HUD') && stageJsx.includes('wh-gm-exit-btn'),
    true,
    'WindBattleground exit button & fullscreen banner must use bespoke Gun Mayhem gunmetal tactical styling',
  );
  assert.equal(
    stageJsx.includes('TOÀN MÀN HÌNH'),
    true,
    'WindBattleground fullscreen banner must expose the TOÀN MÀN HÌNH action',
  );
  assert.equal(
    stageJsx.includes('windhub-exit-bridge'),
    true,
    'WindBattleground stage must inject the orientation-synced WindHub exit bridge inside #game-wrapper',
  );
});

test('Dynamic OG share-meta resolver & Web Push Service Worker handlers are wired', async () => {
  const { resolveShareMeta } = await import('../api/share-meta.js');

  const tankMeta = resolveShareMeta('/entertainment/windtank', 'https://windhub.vercel.app');
  assert.equal(tankMeta.imageUrl, 'https://windhub.vercel.app/games/windtank-cover.jpg');
  assert.ok(tankMeta.title.includes('WindTank'));

  const bgMeta = resolveShareMeta('/entertainment/windbattleground', 'https://windhub.vercel.app');
  assert.equal(bgMeta.imageUrl, 'https://windhub.vercel.app/games/windbattleground-cover.jpg');

  const txMeta = resolveShareMeta('/entertainment/tai-xiu', 'https://windhub.vercel.app');
  assert.equal(txMeta.imageUrl, 'https://windhub.vercel.app/games/tai-xiu-cover.jpg');

  const bcMeta = resolveShareMeta('/entertainment/lottery', 'https://windhub.vercel.app');
  assert.equal(bcMeta.imageUrl, 'https://windhub.vercel.app/games/bau-cua-cover.jpg');

  const swPath = path.resolve(ROOT, 'dist', 'sw.js');
  if (existsSync(swPath)) {
    const swText = readFileSync(swPath, 'utf8');
    assert.equal(swText.includes('addEventListener("push"'), true);
    assert.equal(swText.includes('addEventListener("notificationclick"'), true);
  }
});

test('Protected Entertainment Zone SHA-256 guard passes with 0 modifications', () => {
  const out = execFileSync(process.execPath, [path.resolve(ROOT, 'scripts', 'verify-protected.mjs')], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.equal(out.includes('[PROTECTED-GUARD] PASS'), true);
});
