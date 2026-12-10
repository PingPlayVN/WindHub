#!/usr/bin/env node
// scripts/build-wasm.mjs
// Compiles `crates/windhub-web` (Leptos 0.7 CSR) to `wasm32-unknown-unknown` in release mode
// and generates ES module bindings in `src/wasm-pkg` via `wasm-bindgen`.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = process.cwd();
const OUT_DIR = path.resolve(ROOT, 'src', 'wasm-pkg');

const rustRoot = process.env.WINDHUB_RUST_ROOT || 'D:\\Rust';
const rustupHome = process.env.RUSTUP_HOME || path.join(rustRoot, '.rustup');
const cargoHome = process.env.CARGO_HOME || path.join(rustRoot, '.cargo');
const targetDir = process.env.CARGO_TARGET_DIR || path.join(rustRoot, 'windhub-target');
const tcBin = path.join(rustupHome, 'toolchains', 'stable-x86_64-pc-windows-gnullvm', 'bin');
const mingwBin = path.join(rustRoot, 'llvm-mingw-20261202-ucrt-x86_64', 'bin');
const cargoBin = path.join(cargoHome, 'bin');

const cargoExe = existsSync(path.join(cargoBin, 'cargo.exe'))
  ? path.join(cargoBin, 'cargo.exe')
  : 'cargo';
const wasmBindgenExe = existsSync(path.join(cargoBin, 'wasm-bindgen.exe'))
  ? path.join(cargoBin, 'wasm-bindgen.exe')
  : 'wasm-bindgen';

const env = {
  ...process.env,
  RUSTUP_HOME: rustupHome,
  CARGO_HOME: cargoHome,
  CARGO_TARGET_DIR: targetDir,
  PATH: [cargoBin, tcBin, mingwBin, process.env.PATH || ''].filter(Boolean).join(path.delimiter),
};

console.log('[WASM-BUILD] Compiling crates/windhub-web -> wasm32-unknown-unknown (--profile wasm-release)...');
execFileSync(
  cargoExe,
  ['build', '-p', 'windhub-web', '--target', 'wasm32-unknown-unknown', '--profile', 'wasm-release'],
  { cwd: ROOT, env, stdio: 'inherit' },
);

const wasmPath = path.join(targetDir, 'wasm32-unknown-unknown', 'wasm-release', 'windhub_web.wasm');
if (!existsSync(wasmPath)) {
  throw new Error(`Expected WASM output not found at ${wasmPath}`);
}

mkdirSync(OUT_DIR, { recursive: true });
console.log('[WASM-BUILD] Running wasm-bindgen -> src/wasm-pkg ...');
execFileSync(
  wasmBindgenExe,
  [
    '--target',
    'web',
    '--no-typescript',
    '--remove-name-section',
    '--remove-producers-section',
    '--out-dir',
    OUT_DIR,
    wasmPath,
  ],
  { cwd: ROOT, env, stdio: 'inherit' },
);

const generatedWasm = path.join(OUT_DIR, 'windhub_web_bg.wasm');
const sizeKb = (statSync(generatedWasm).size / 1024).toFixed(2);
console.log(`[WASM-BUILD] SUCCESS: src/wasm-pkg/windhub_web_bg.wasm (${sizeKb} KB)`);
