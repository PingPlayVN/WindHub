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
    assert.equal(swText.includes('windhub-shell-v8'), true);
    assert.equal(swText.includes('wasm'), true, 'Service Worker must cache .wasm assets');
    const distAssets = readdirSync(path.resolve(ROOT, 'dist', 'assets'));
    assert.equal(
      distAssets.some((f) => f.startsWith('windhub_web_bg-') && f.endsWith('.wasm')),
      true,
      'Production dist/assets must include hashed windhub_web_bg-*.wasm',
    );
  }
});

test('Protected Entertainment Zone SHA-256 guard passes with 0 modifications', () => {
  const out = execFileSync(process.execPath, [path.resolve(ROOT, 'scripts', 'verify-protected.mjs')], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.equal(out.includes('[PROTECTED-GUARD] PASS'), true);
});
