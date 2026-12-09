# WindHub Mandatory Backup & Rollback Log

This log tracks every verified external backup and phase checkpoint created outside the active workspace under `D:\Project\repo\node\WindHub_Backups\`.

## Backup Directory Layout

```text
D:\Project\repo\node\WindHub_Backups\
├── local_secrets_vault\           # Isolated local-only .env & OAuth client configs (never committed)
├── entertainment_immutable\       # Immutable copy + SHA-256 manifest of all 34 Protected Entertainment files
│   └── protected_manifest.json
├── original\                      # Complete pre-migration snapshot of commit ad0b143 (330 files)
│   └── backup_manifest.json
└── checkpoints\
    ├── phase-01-audit\
    ├── phase-02-rust-foundation\
    ├── phase-03-design-system\
    ├── phase-04-application-shell\
    ├── phase-05-module-migration\
    ├── phase-06-backend\
    ├── phase-07-integration\
    └── phase-08-final\
```

## Recorded Checkpoints

### 1. `BK-ORIGINAL-20261207` & `CP-01-AUDIT`
- **Timestamp:** `2026-12-07T22:45:00+07:00`
- **Migration Phase:** Initial Pre-Modification Snapshot & Phase 1 Repository Audit
- **Source Branch / Commit:** `main` @ `ad0b1431334f52adbd4f3c1538a3e671b8ad4555`
- **Active Migration Branch:** `feat/rust-leptos-commercial-migration` (branched cleanly from `ad0b1431334f52adbd4f3c1538a3e671b8ad4555`)
- **Files Included:** 330 source, asset, test, manifest, worker, and untracked user files (`Client-Locket-Dio-Phan-Tich-Chi-Tiet.txt`, `src/pages/ToolsHub/components/ToolShareDialog/shareUtils.js`, `tests/toolShare.test.js`).
- **Files Excluded:** `node_modules/`, `dist/`, `target/`, `.vite_cache/`, `.git/`, `.wrangler/`, and local secrets (stored separately in `local_secrets_vault/`).
- **Protected Entertainment Verification:** `34/34` files SHA-256 verified against `entertainment_immutable/protected_manifest.json`.
- **Verification Status:** `PASS` (`node scripts/verify-protected.mjs`)

### 2. `CP-04-APPLICATION-SHELL`
- **Timestamp:** `2026-12-07T23:06:00+07:00`
- **Migration Phase:** Pre-Entry-Point Cutover (`src/main.jsx`, `vite.config.js`, `package.json`)
- **Active Migration Branch:** `feat/rust-leptos-commercial-migration` @ `e80caa0`
- **Protected Entertainment Verification:** `34/34` files SHA-256 verified (`0` diffs).
- **Verification Status:** `PASS`

### 3. `CP-08-FINAL`
- **Timestamp:** `2026-12-07T23:33:00+07:00`
- **Migration Phase:** Final Verified Full-Stack Rust/Leptos WASM + Axum WebSocket + Obsidian/Orange Commercial UI Release
- **Active Migration Branch:** `feat/rust-leptos-commercial-migration` (original `main` branch preserved untouched at `ad0b1431334f52adbd4f3c1538a3e671b8ad4555`)
- **Protected Entertainment Verification:** `34/34` files SHA-256 verified (`0` diffs against `entertainment_immutable/protected_manifest.json`).
- **Verification Status:** `PASS` (`119/119` Node + WASM validation tests, `6/6` Rust workspace tests, `0` lint warnings/errors, production Vite + WASM build verified)

### 4. `BK-V2-PRE-REDESIGN-20261209`
- **Timestamp:** `2026-12-09T21:10:00+07:00`
- **Migration Phase:** Pre-V2 Pure Black × Vibrant Orange × Playful Motion UI Refinement Snapshot (`checkpoints/v2-pre-playful-redesign`)
- **Source Branch / Commit:** `feat/rust-leptos-commercial-migration` @ `a68a265`
- **Files Included:** 371 workspace files (including Rust crates, `src/wasm-pkg/`, configs, tests, and preserved untracked user files).
- **Protected Entertainment Verification:** `34/34` files SHA-256 verified (`0` diffs).
- **Verification Status:** `PASS` (`backup_manifest.json` hash-verified)

### 5. `CP-V2-FINAL-PLAYFUL-REDESIGN`
- **Timestamp:** `2026-12-09T21:35:00+07:00`
- **Migration Phase:** Completed WindHub UI Redesign V2 — Pure Black `#000000` × Vibrant Orange `#FF6A00` × Playful Spring Motion (`checkpoints/v2-final-playful-redesign`)
- **Active Migration Branch:** `feat/rust-leptos-commercial-migration` (original `main` branch preserved untouched at `ad0b1431334f52adbd4f3c1538a3e671b8ad4555`)
- **Protected Entertainment Verification:** `34/34` files SHA-256 verified (`0` diffs).
- **Verification Status:** `PASS` (`119/119` Node + WASM validation tests, `6/6` Rust workspace tests, `0` lint warnings/errors, production WASM `349 KB` gzip + Vite build verified)

### 6. `BK-V2-PRE-PARITY-FIX` & `CP-V2-FULL-PARITY`
- **Timestamp:** `2026-12-09T22:20:00+07:00`
- **Migration Phase:** Complete Pre-Rust Feature Parity Restoration + PC/Mobile UI & Logic Bug Fixes (`checkpoints/v2-pre-parity-fix` & `checkpoints/v2-full-parity`)
- **Active Migration Branch:** `feat/rust-leptos-commercial-migration` (original `main` branch preserved untouched at `ad0b1431334f52adbd4f3c1538a3e671b8ad4555`)
- **Protected Entertainment Verification:** `34/34` files SHA-256 verified (`0` diffs).
- **Verification Status:** `PASS` (`120/120` Node + WASM parity validation tests, `6/6` Rust workspace tests, `0` lint warnings/errors, live `http://localhost:5173/` 15/15 endpoints & WASM validation verified)

### 7. `CP-V2-INLINE-TOGGLE-FIX`
- **Timestamp:** `2026-12-09T22:38:00+07:00`
- **Migration Phase:** Eliminated `tachys` Delegated Event Closure-Drop Crash (`HTMLDivElement.real`), Fixed Leptos 0.7 `data-*` / `aria-*` Toggle & Tab Attributes, Restored Inline Tool/Extension Workspaces (`checkpoints/v2-inline-toggle-fix`)
- **Active Migration Branch:** `feat/rust-leptos-commercial-migration` (original `main` branch preserved untouched at `ad0b1431334f52adbd4f3c1538a3e671b8ad4555`)
- **Protected Entertainment Verification:** `34/34` files SHA-256 verified (`0` diffs).
- **Verification Status:** `PASS` (`120/120` Node + WASM validation tests, `0` lint warnings/errors, live `http://localhost:5173/` WASM binary verified)

### 8. `CP-V2-LOGO-ICONS-MOBILE-POLISH`
- **Timestamp:** `2026-12-09T22:58:00+07:00`
- **Migration Phase:** Authentic WindHub Brand Logo + Zero-Overlap Collapsed Sidebar Rail, Bespoke Layered `WindFolderGlyph` & `WindFileGlyph` FileManager Icons, Removed Scheduled Time Box on Locket Ticket & WebP Renderer, Full UI Transitions & Mobile Zero-Overflow Fix (`checkpoints/v2-logo-icons-mobile-polish`)
- **Active Migration Branch:** `feat/rust-leptos-commercial-migration` (original `main` branch preserved untouched at `ad0b1431334f52adbd4f3c1538a3e671b8ad4555`)
- **Protected Entertainment Verification:** `34/34` files SHA-256 verified (`0` diffs).
- **Verification Status:** `PASS` (`120/120` root tests, `7/7` Locket Worker WebP tests, `0` lint warnings/errors, live `http://localhost:5173/` verified)

### 9. `CP-V2-ADMIN-CONSOLE-STREAK-TOGGLE`
- **Timestamp:** `2026-12-10T06:24:00+07:00`
- **Migration Phase:** Removed Startup DevTools Console Log + Admin-Gated DevTools, Built Admin-Only Management Suite (`/admin`: Firestore User Directory + Search/Filter/Sort + Interactive Web Console + 16 Web Admin Commands Catalog), Replaced Scheduled Time on Locket Streak Ticket with Current Streak Day Count (`SỐ CHUỖI HIỆN TẠI`) + User Toggle (`showStreakOnImage`) (`checkpoints/v2-pre-admin-console-and-streak-toggle` & `checkpoints/v2-admin-console-streak-toggle`)
- **Active Migration Branch:** `feat/rust-leptos-commercial-migration` (original `main` branch preserved untouched at `ad0b1431334f52adbd4f3c1538a3e671b8ad4555`)
- **Protected Entertainment Verification:** `34/34` files SHA-256 verified (`0` diffs).
- **Verification Status:** `PASS` (`120/120` root tests, `7/7` Locket Worker WebP & toggle tests, `0` lint warnings/errors, production WASM + Vite build verified)

## Safe Rollback Procedure (Zero Destructive Git Commands)

Never execute `git reset --hard`, `git clean -fd`, or `git push --force`.
To roll back any file or subsystem to a verified checkpoint:

1. Identify target checkpoint directory in `D:\Project\repo\node\WindHub_Backups\checkpoints\<phase>\` (or `original\`).
2. Copy specific affected paths back into `D:\Project\repo\node\WindHub\` while preserving untracked user files:
   ```powershell
   Copy-Item -Path "D:\Project\repo\node\WindHub_Backups\original\src\<target>" -Destination "D:\Project\repo\node\WindHub\src\<target>" -Recurse -Force
   ```
3. Run `node scripts/verify-protected.mjs` to confirm all 34 protected Entertainment files match their original SHA-256 hashes.
4. Run `npm test`, `cargo test --workspace`, and `npm run build` to verify system health.
