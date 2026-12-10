# WindHub Rust Migration & Premium Commercial Redesign Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task with mandatory SHA-256 protected-zone verification after every task.

**Goal:** Migrate WindHub's frontend application shell, pages, and compute/utility modules to Rust + Leptos + WebAssembly and migrate the P2P WebSocket signaling backend to Rust + Axum + Tokio while delivering a premium Obsidian/Orange commercial UI and keeping all 34 Protected Entertainment files 100% untouched.

**Architecture:** A 3-crate Cargo workspace (`windhub-core`, `windhub-web`, `windhub-server`) powers a Leptos 0.7 CSR WebAssembly frontend bundled cleanly into static assets for Vercel/Cloudflare Pages and an Axum/Tokio WebSocket signaling server for Render Free. Protected Entertainment routes (`/entertainment*`, `/tai-xiu`, `/lottery`, `/windtank-game`) and heavy binary browser SDK views (`/files`, `/p2p`) mount lazily inside an isolated compatibility boundary synchronized with Leptos via a typed `wasm-bindgen` event bridge.

**Tech Stack:** Rust (stable), Leptos 0.7 (CSR), `wasm-bindgen`, `web-sys`, `js-sys`, `serde`, Axum 0.8, Tokio 1.x, HTML5/CSS3 (`--wh-*` scoped tokens), Vite 8 static bundler, Firebase Auth & Cloud Firestore.

**Spec:** `ARCHITECTURE.md`, `PROTECTED_FILES.md`, `DESIGN_SYSTEM.md`, `BACKUP_LOG.md`

## Global Constraints

- **Protected Zone Rule:** Zero edits, renames, formatting, or deletions in `src/modules/Entertainment/**`, `public/games/**`, `public/audio/vietnameselofi.mp3`, `public/hamster.png`, and `cloudflare-worker/**` (enforced by `node scripts/verify-protected.mjs`).
- **Brand Palette:** Obsidian Black `#111214`, Graphite `#1B1D20`, Elevated Surface `#22252A`, Brand Orange `#F07832`, Soft Orange `#FF994F`, Primary Text `#E8E8E5`, Secondary Text `#999DA4`, plus calibrated Light Mode.
- **Data & Auth Continuity:** Preserve Firebase project `windhub1407`, user UIDs, Firestore collections (`files`, `players`, `locket_streak_accounts`, `donate_orders`), and `localStorage` keys (`windhub-appearance-v2`, `windhub_recent_tools_v1`, vocabulary boards).
- **Git & Backup Safety:** Work strictly on `feat/rust-leptos-commercial-migration`; maintain verified external checkpoints in `D:\Project\repo\node\WindHub_Backups\`; never run `git reset --hard`, `git clean -fd`, or `git push --force`; do not push to remote without explicit user authorization.
- **Standalone Locket Streak Backend Repo (CRITICAL):** The production Locket Auto Streak backend (`https://locketwindhub-backend.onrender.com`) is deployed on Render from the **separate GitHub repository `https://github.com/PingPlayVN/LocketWindhub_Backend.git`** (`main` branch, whose root maps 1:1 to `locket-streak-worker/`). Pushing only to `PingPlayVN/WindHub.git` does **NOT** update Render! Whenever `locket-streak-worker/**` changes, sync & push to `https://github.com/PingPlayVN/LocketWindhub_Backend.git` (with user authorization) and verify `GET https://locketwindhub-backend.onrender.com/health` (`version` field).
- **Standalone `WindBattleground` ("Đấu Trường Khắc Nghiệt") & `WindTank` Game Repos (CRITICAL):**
  - **`WindBattleground` ("Đấu Trường Khắc Nghiệt" — Gun Mayhem Redux)** lives in its own **separate Git repository** (`D:\Project\repo\node\WindBattleground` -> **`https://github.com/PingPlayVN/dautruongkhacnghiet.git`**, deployed independently on Vercel at **`https://dautruongkhacnghiet.vercel.app/`**). WindHub integrates it at `/entertainment/windbattleground` via same-origin proxy rewrites (`/windbattleground/*` -> `https://dautruongkhacnghiet.vercel.app/*` in `vercel.json` & `vite.config.js`), Service Worker offline cache (`windhub-windbattleground-v1`), and the isolated stage wrapper `src/modules/Entertainment/WindBattleground/` (which injects `#windhub-exit-bridge` and the WindTank-style `#windhub-fs-recommend-banner` fullscreen request banner into `#game-wrapper`).
  - **`WindTank` ("WindTank Trouble")** likewise lives in its own **separate Git repository** (`D:\Project\repo\node\WindTank` -> deployed at `https://windtank-trouble.vercel.app/`), proxied at `/windtank/*`. Never mix or commit standalone game repo source trees directly inside `PingPlayVN/WindHub.git`.

## Review Focus

1. **Entertainment Route Handoff:** Navigating between Leptos routes (`/`, `/tools`) and full-screen protected games (`/entertainment/tai-xiu`, `/entertainment/windtank`) must cleanly unmount/hide the Leptos shell viewport without intercepting keyboard/pointer events or leaking `--wh-*` styles into game stages.
2. **Vietnamese Diacritics & Unicode Boundaries:** All Rust string truncation, fuzzy search, Vocabulary NFD grading, and Casio 17-character centering must operate on Unicode `char` boundaries (never byte-index slicing that panics on UTF-8 Vietnamese text).
3. **Existing `localStorage` Deserialization:** Rust `serde_json` readers for Vocabulary boards, Recent Tools, and Theme preferences must gracefully tolerate missing fields or legacy JS shapes using `#[serde(default)]` without wiping user data.
4. **Simultaneous P2P Connection Requests:** `windhub-server` (Axum WebSocket) must reproduce exact deterministic `initiatorId` tie-breaking (`peer.id.cmp(&target.id)`), sliding-window rate limits, and `protocolVersion` 1 vs 2 broadcasts expected by `SignalingClient.js`.
5. **Offline & Deep-Link Reloads:** Direct browser navigation to `/entertainment/tai-xiu`, `/tools`, `/extensions?open=locket-streak-auto`, or `/files?share=...` must resolve identically without 404s or infinite redirects.

---

### Task 1: Verified External Backup, Protected Baseline & Documentation
- [x] Create `D:\Project\repo\node\WindHub_Backups\original`, `entertainment_immutable\protected_manifest.json`, and `local_secrets_vault`.
- [x] Branch `feat/rust-leptos-commercial-migration` from `main` (`ad0b143`).
- [x] Author `scripts/verify-protected.mjs` and baseline architecture/design docs.

### Task 2: Portable Rust + WASM Toolchain & Cargo Workspace Foundation
- [ ] Install official `rustup` (`stable-x86_64-pc-windows-gnu` + `wasm32-unknown-unknown`), `llvm-mingw` linker, and `wasm-bindgen-cli` on `D:\Rust`.
- [ ] Initialize root `Cargo.toml` workspace with `crates/windhub-core`, `crates/windhub-web`, and `crates/windhub-server`.
- [ ] Verify `cargo test --workspace` and `cargo check -p windhub-web --target wasm32-unknown-unknown`.

### Task 3: `windhub-core` Pure Rust Compute Engines & Unit Tests
- [ ] Implement `ascii.rs` (9 render modes: Classic, Dense, Unicode, Block, Half-Block, Braille, Sobel Edge, Ordered Bayer 4x4, Floyd–Steinberg & Atkinson Dither).
- [ ] Implement `casio.rs` (Casio fx-580VN X 17-char centering, `A/B/C` Basic Overflow solver, `EA30` 4-line & `E9E0` 8-line `QuickCPY++` hex generator, key badge mapper).
- [ ] Implement `fb_osint.rs` (Facebook v4.1 canonical URL & UID extractor across all desktop/mobile/share formats).
- [ ] Implement `vocab.rs` (bilingual bulk text parser, header detector, parenthesis-aware multi-answer active-recall grader) and `search.rs` (command palette fuzzy matcher).
- [ ] Pass comprehensive `cargo test -p windhub-core` including UTF-8 Vietnamese edge cases and run Rust release benchmark vs JS baseline.

### Task 4: Premium Commercial Design System (`--wh-*`) & Leptos WASM Shell
- [ ] Create `src/styles/commercial-theme.css` implementing Obsidian `#111214` / Graphite `#1B1D20` / Elevated `#22252A` / Brand Orange `#F07832` dark & light tokens with Swiss Grid layout rules and zero global leakage into Entertainment.
- [ ] Implement `src/host/bridge.js` exposing Firebase Auth, Firestore/Worker fetch helpers, and lazy React Island mounting (`mountLegacyRoute` / `unmountLegacyRoute`) to `wasm-bindgen`.
- [ ] Implement Leptos Application Shell in `crates/windhub-web`: Sidebar, Compact Header, Breadcrumbs, `Ctrl+K` Command Search Modal, Theme/Motion Controls, User Menu, Toast System, and Mobile Safe-Area Navigation.

### Task 5: Leptos Pages & Native Rust/WASM Tools Migration
- [ ] Implement Executive Dashboard (`/`) and System Settings (`/settings`) in Leptos.
- [ ] Implement Tools Hub (`/tools`) + full Leptos/WASM workspaces for **Casio fx-580VN X Spell**, **Image → ASCII Studio** (Canvas pixel extraction -> Rust WASM renderer -> TXT/HTML/SVG/PNG export), and **Vocabulary Practice** (`localStorage`-compatible boards & 3-attempt trainer).
- [ ] Implement Extensions Hub (`/extensions`, supporting `?open=` deep links) + full Leptos/WASM workspaces for **Locket Auto Streak** (Display Name ticket, Firestore Drive folder queue, corner watermark preview, 8-thumb `160px` pager), **Locket Celebrity Hub**, **Facebook Analyzer v4.1**, and **Anime Frame Finder**.

### Task 6: Rust Backend Migration (`crates/windhub-server` — Axum + Tokio + WebSocket)
- [ ] Implement full WindHub P2P WebRTC Signaling Server in `crates/windhub-server` (`GET /`, `GET /health`, `WS /p2p`, rate limiting, TTL expiry, ping/pong heartbeat, simultaneous request resolution).
- [ ] Write Rust integration tests (`cargo test -p windhub-server`) + verify wire compatibility against existing `signaling-server` protocol tests and include Render Free `Dockerfile` + `render.yaml`.

### Task 7: Protected Entertainment & SDK Island Integration + Commercial Polish
- [ ] Wire `/entertainment`, `/entertainment/tai-xiu` (`/tai-xiu`, `/lottery`), and `/entertainment/windtank` (`/windtank-game`) through the isolated React island host with 100% untouched Entertainment files.
- [ ] Wire `/files` (FileManager + document viewers) and `/p2p` (WebRTC DataChannel transfer) inside the commercial shell host while keeping every upload, preview, share, and P2P transfer feature working seamlessly.

### Task 8: Release WASM Optimization, Benchmarks, Browser/Test Validation & Final Checkpoint
- [ ] Compile `windhub-web` in `--release` (`opt-level = "z"` / `lto = true`), build production bundle (`npm run build`), run all Node + Rust test suites, record before/after benchmarks in `PERFORMANCE_BASELINE.md`, verify `node scripts/verify-protected.mjs` (`0` protected diffs), and save final backup checkpoint.
