# WindHub Rust-First Full-Stack Architecture

## 1. System Overview & Module Classification

Every module in WindHub has been audited and classified into Categories A–F:

### Category A — Absolute Protected Entertainment Zone (0 Bytes Modified)
- `src/modules/Entertainment/**` (24 files: Entertainment Hub, Tài Xỉu Dân Gian, WindTank Trouble, Đấu Trường Khắc Nghiệt / WindBattleground)
- `public/games/**`, `public/audio/vietnameselofi.mp3`, `public/hamster.png` (6 assets)
- `cloudflare-worker/**` (7 files: `LotteryRoom` & `PlayerAccountDO` SQLite Durable Objects)
- **Standalone Game Repositories (External to `WindHub` monorepo):**
  - **`WindBattleground` ("Đấu Trường Khắc Nghiệt"):** Separate repository at `../WindBattleground` (`https://github.com/PingPlayVN/dautruongkhacnghiet.git`), deployed to `https://dautruongkhacnghiet.vercel.app/` and proxied same-origin under `/windbattleground/*` (`windhub-windbattleground-v1` offline cache).
  - **`WindTank` ("WindTank Trouble"):** Separate repository at `../WindTank`, deployed to `https://windtank-trouble.vercel.app/` and proxied same-origin under `/windtank/*` (`windhub-windtank-v1` offline cache).

### Category B — Migrated Rust/Leptos Frontend Application & Modules (`crates/windhub-web`)
- **Application Entry & Commercial Shell:** Leptos 0.7 CSR (`wasm32-unknown-unknown` + `wasm-bindgen`) owning routing, Obsidian/Orange theme synchronization, collapsible industrial sidebar, top command header, breadcrumbs, `Ctrl+K` fuzzy command palette, toast notifications, modal/drawer host, and mobile bottom navigation.
- **Executive Dashboard (`/`):** Pure Leptos view with real GMT+7 clock, WASM/network status, Quick Access grid, Favorites & Recent Tools (`windhub_recent_tools_v1` compatible), and Tool Ecosystem matrix.
- **Tools Hub (`/tools`) & Native Rust/WASM Tools:**
  - `Casio fx-580VN X Spell` (Leptos UI + `windhub-core::casio` engine: Basic Overflow `A/B/C` variables, `QuickCPY++` `EA30`/`E9E0` 4/8-line injector, Hex Breakdown, Key Badges, Snake ClassWiz guide).
  - `Image → ASCII Studio` (Leptos UI + `windhub-core::ascii` pixel engine: Classic, Dense, Unicode, Block, Half-Block, Braille, Sobel Edge, Ordered Bayer 4x4, Floyd–Steinberg & Atkinson Dither + TXT/HTML/SVG/PNG export).
  - `Vocabulary Practice` (Leptos UI + `windhub-core::vocab` active-recall engine: multi-board `localStorage` persistence compatible with existing user data, bulk parser, 3-attempt recall trainer).
- **Extensions Hub (`/extensions`) & Native Rust/WASM Extensions:**
  - `Locket Auto Streak` (Leptos UI + JS Firebase ID-token bridge -> Render Worker API: Locket Display Name ticket preview, Google Drive sequential folder queue saved to Firestore, burned-in bottom-right banner preview, 8-item `160px` paginated thumbnail grid).
  - `Locket Celebrity Hub` (Admin-gated Leptos workspace connected to Celebrity Worker API).
  - `Facebook Analyzer v4.1` (Leptos UI + `windhub-core::fb_osint` URL/UID analyzer + optional Cloudflare Worker metadata fetch + JSON report export).
  - `Anime Frame Finder` (Leptos UI + `trace.moe` visual search, `Ctrl+V` paste & drag-drop image upload, episode/timestamp match cards).
- **System Settings (`/settings`):** Leptos UI managing Dark/Light/System theme, Subtle Glass, Motion (`full`/`reduced`), PWA cache controls, and Firebase Google Auth session.

### Category C — Backend Services (`crates/windhub-server` + Existing Workers)
- **`crates/windhub-server` (Migrated to Rust + Axum + Tokio + WebSocket + Serde):**
  - 100% wire-compatible drop-in replacement for `signaling-server/src/index.js` (`GET /`, `GET /health`, `WS /p2p`).
  - Preserves protocol v1 & v2 (`register`, `devices`, `device-upsert`, `device-left`, `request`, simultaneous request tie-breaking, `respond`, `cancel`, `offer`, `answer`, `ice-candidate`, `ice-restart-request`, `disconnect`, sliding-window rate limits, 90s request TTL, 30m session TTL, 30s heartbeat).
  - Deployable directly on Render Free Tier via Docker/Rust runtime (`crates/windhub-server/Dockerfile` & `render.yaml`).
- **`cloudflare-worker/`:** Protected Entertainment Durable Object backend (Category A — untouched).
- **`locket-streak-worker/` & `locket-celebrity-worker/`:** Kept intact on Render Free Tier (relying on native `sharp` + `@resvg/resvg-js` + Firebase Service Account pipelines) and consumed seamlessly by the Leptos frontend.
  - **IMPORTANT DEPLOYMENT REPO NOTE:** Production `locket-streak-worker` (`https://locketwindhub-backend.onrender.com`) deploys from the **standalone GitHub repository `https://github.com/PingPlayVN/LocketWindhub_Backend.git`** (`main` branch, root = contents of `locket-streak-worker/`), **NOT** from `PingPlayVN/WindHub.git`. Always sync `locket-streak-worker/` changes to `PingPlayVN/LocketWindhub_Backend.git` so Render redeploys.

### Category D — Shared Core Compute (`crates/windhub-core`)
- Platform-agnostic pure Rust crate compiled to both native targets (`cargo test` / benchmarks / `windhub-server`) and `wasm32-unknown-unknown` (`windhub-web`).

### Category E & F — Infrastructure, Hosting & Third-Party Compatibility Bridges
- **Static Deployment Compatibility (Vercel Free & Cloudflare Pages Free):**
  - `crates/windhub-web` compiles to optimized WASM (`wasm-bindgen`) inside `src/wasm-pkg/` and integrates directly into the static Vite build (`dist/`), preserving `vercel.json` (`/windtank/*` & `/windbattleground/*` proxies + SPA fallback) and offline `sw.js` caching at $0 cost.
- **Isolated React Compatibility Bridge (`src/legacy-bridge/`):**
  - Lazily loaded **only** when the user navigates to:
    1. **Protected Entertainment Routes** (`/entertainment`, `/entertainment/tai-xiu`, `/tai-xiu`, `/lottery`, `/entertainment/windtank`, `/windtank-game`, `/entertainment/windbattleground`, `/windbattleground-game`, `/dau-truong-khac-nghiet`) — mounts the 100% untouched `src/modules/Entertainment/**` components.
    2. **Heavy Browser SDK Routes** (`/files` using PDFium/@embedpdf, Mammoth DOCX, SheetJS XLSX, PPTX renderer, Uploadcare, and Firestore realtime snapshots; `/p2p` using browser `RTCPeerConnection` + `RTCDataChannel` streaming) — wrapped inside the Leptos Commercial Shell via a clean custom-element/DOM mount boundary and styled consistently without breaking any file upload/download/preview or WebRTC DataChannel workflow.
  - **Shared Auth & Theme Bridge (`window.__WINDHUB_BRIDGE__`):** Bidirectional event bus keeping Firebase Auth (`useAuthStore` / `firebase/auth`) and Theme Preferences (`windhub-appearance-v2`) 100% synchronized between Leptos signals and the lazy React island.

## 2. Target Directory Structure

```text
WindHub/
├── Cargo.toml                         # Rust Workspace (windhub-core, windhub-web, windhub-server)
├── crates/
│   ├── windhub-core/                  # Pure Rust engines: ascii, casio, fb_osint, vocab, p2p_protocol, search
│   ├── windhub-web/                   # Leptos 0.7 CSR WebAssembly frontend & Commercial UI components
│   └── windhub-server/                # Axum + Tokio + WebSocket P2P signaling backend
├── scripts/
│   ├── build-wasm.mjs                 # Compiles windhub-web -> src/wasm-pkg with release optimizations
│   └── verify-protected.mjs           # SHA-256 & git-diff guard for all 34 protected Entertainment files
├── src/
│   ├── wasm-pkg/                      # Generated wasm-bindgen JS/WASM glue for windhub-web
│   ├── host/                          # Thin JS bootstrap initializing Leptos WASM + Firebase/Legacy bridge
│   ├── styles/
│   │   ├── commercial-theme.css       # Scoped Obsidian/Orange design tokens (--wh-*)
│   │   └── tokens.css                 # Preserved legacy tokens (--os-*) for Entertainment safety
│   └── modules/
│       └── Entertainment/             # STRICTLY UNTOUCHED PROTECTED ZONE (22 files)
└── cloudflare-worker/                 # STRICTLY UNTOUCHED PROTECTED ZONE (7 files)
```
