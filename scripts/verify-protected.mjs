#!/usr/bin/env node
// scripts/verify-protected.mjs
// Automated cryptographic guard for WindHub's Protected Entertainment Zone.
// Verifies SHA-256 hashes of all 37 protected files against the immutable baseline manifest
// and ensures `git diff --name-only` against `main` never includes any protected path.

import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const PROJECT_ROOT = process.cwd();
const IMMUTABLE_MANIFEST_PATH =
  process.env.WINDHUB_PROTECTED_MANIFEST ||
  'D:/Project/repo/node/WindHub_Backups/entertainment_immutable/protected_manifest.json';

const PROTECTED_PREFIXES = [
  'src/modules/Entertainment/',
  'public/games/',
  'public/audio/vietnameselofi.mp3',
  'public/hamster.png',
  'cloudflare-worker/',
];

function sha256File(absPath) {
  const buf = readFileSync(absPath);
  return createHash('sha256').update(buf).digest('hex').toUpperCase();
}

function verifyProtectedZone() {
  if (!existsSync(IMMUTABLE_MANIFEST_PATH)) {
    console.error(`[PROTECTED-GUARD] FAIL: Missing immutable manifest at ${IMMUTABLE_MANIFEST_PATH}`);
    process.exit(2);
  }

  const rawManifest = readFileSync(IMMUTABLE_MANIFEST_PATH, 'utf8').replace(/^\uFEFF/, '');
  const entries = JSON.parse(rawManifest);
  const failures = [];

  for (const entry of entries) {
    const absPath = path.resolve(PROJECT_ROOT, entry.path);
    if (!existsSync(absPath)) {
      failures.push(`MISSING: ${entry.path}`);
      continue;
    }
    const currentHash = sha256File(absPath);
    if (currentHash !== String(entry.sha256).toUpperCase()) {
      failures.push(`HASH_MISMATCH: ${entry.path} (expected ${entry.sha256}, got ${currentHash})`);
    }
  }

  // Also check git diff against baseline `main`
  try {
    const diffOut = execSync('git diff --name-only refs/heads/main --', {
      cwd: PROJECT_ROOT,
      encoding: 'utf8',
    });
    const statusOut = execSync('git status --porcelain', {
      cwd: PROJECT_ROOT,
      encoding: 'utf8',
    });

    const changedFiles = new Set([
      ...diffOut
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
      ...statusOut
        .split(/\r?\n/)
        .map((line) => line.slice(3).trim().replace(/^"(.*)"$/, '$1'))
        .filter(Boolean),
    ]);

    for (const file of changedFiles) {
      const normalized = file.replace(/\\/g, '/');
      if (PROTECTED_PREFIXES.some((prefix) => normalized === prefix || normalized.startsWith(prefix))) {
        failures.push(`GIT_DIFF_VIOLATION: Protected path modified: ${normalized}`);
      }
    }
  } catch (err) {
    failures.push(`GIT_CHECK_ERROR: ${err.message}`);
  }

  if (failures.length > 0) {
    console.error('[PROTECTED-GUARD] VIOLATION DETECTED:');
    for (const f of failures) {
      console.error(`  - ${f}`);
    }
    process.exit(1);
  }

  console.log(
    `[PROTECTED-GUARD] PASS: All ${entries.length} protected Entertainment & Durable Object files match original SHA-256 hashes (0 Git diff violations).`,
  );
}

verifyProtectedZone();
