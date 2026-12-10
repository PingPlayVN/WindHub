# WindHub — Mandatory Agent Memory & Repository Topology (`AGENTS.md`)

> **CRITICAL FOR ALL AI AGENTS:** Read this file before modifying Locket extensions, backend workers, Rust/Leptos WASM modules, or Entertainment routes.

## 1. External Backend Repositories (DO NOT FORGET!)

WindHub's backend services are deployed across **separate GitHub repositories** on Render / Cloudflare. Modifying files inside this monorepo alone will **NOT** update live Render services unless synced to their dedicated deployment repo:

| Service | Local Directory in `WindHub` | Live Production Endpoint | Dedicated Deployment GitHub Repo |
| :--- | :--- | :--- | :--- |
| **Locket Auto Streak Worker** (Ticket WebP, Google Drive Watermark Banner, Daily Cron, Firestore AES-256-GCM) | `locket-streak-worker/` | `https://locketwindhub-backend.onrender.com` (`GET /health` -> `version`) | **`https://github.com/PingPlayVN/LocketWindhub_Backend.git`** (`main` branch; repo root maps 1:1 to `locket-streak-worker/*`) |
| **Locket Celebrity Hub Worker** | `locket-celebrity-worker/` | `https://locketwindhub-sendrequest-backend.onrender.com` | Standalone Render service |
| **WindHub Main Web App** (Rust/Leptos WASM + Vite) | `./` (root) | `https://windhub.vercel.app` | `https://github.com/PingPlayVN/WindHub.git` |

### Mandatory Sync Rule for `locket-streak-worker/`
Whenever you modify any file in `locket-streak-worker/**` (`streakCardRenderer.js`, `locketStreak.js`, `googleDrive.js`, `index.js`, etc.):
1. Run `node --test locket-streak-worker/tests/worker.test.js` locally first.
2. Bump or verify the `version` field returned by `GET /health` in `locket-streak-worker/src/index.js`.
3. Remember that `https://locketwindhub-backend.onrender.com` Auto-Deploys from **`https://github.com/PingPlayVN/LocketWindhub_Backend.git`** (`main`), **NOT** from `PingPlayVN/WindHub.git`!
4. With user permission to push, sync `locket-streak-worker/{src,tests,assets,package.json,render.yaml,wrangler.toml}` to `https://github.com/PingPlayVN/LocketWindhub_Backend.git` (`main`) and verify `https://locketwindhub-backend.onrender.com/health` reflects the new `version`.

---

## 2. Absolute Protected Zone — Entertainment Games (`0` Bytes Modified)

- **NEVER** edit, format, move, or delete any file in:
  - `src/modules/Entertainment/**` (22 files)
  - `public/games/**`, `public/audio/vietnameselofi.mp3`, `public/hamster.png` (5 files)
  - `cloudflare-worker/**` (7 files)
- After every phase, run:
  ```bash
  node scripts/verify-protected.mjs
  ```
  All `34/34` SHA-256 hashes must match with `0` violations.

---

## 3. Rust / Leptos 0.7 (`crates/windhub-web`) Rules

1. **Recompile WASM after any Rust edit:** Run `node scripts/build-wasm.mjs` so `src/wasm-pkg/windhub_web_bg.wasm` updates for Vite (`http://localhost:5173/`).
2. **NO `attr:` prefix on `data-*` or `aria-*`:** In Leptos 0.7, write `data-active=...`, `data-checked=...`, `aria-checked=...` directly (`attr:data-foo` creates a literal broken attribute named `attr:data-foo`).
3. **Always brace closures containing `>` or `>=` in `view!` attributes:** Write `when={move || count.get() > 0}` and `disabled={move || page.get() + 1 >= total}` (never `disabled=move || a >= b` without outer `{...}`, or `rstml` parses `>` as closing the HTML tag).
4. **NO ancestor `<div on:click>` wrapping child buttons that unmount views:** Use sibling `<div class="wh-overlay-backdrop" on:click=... />` so `tachys` delegated click walking never hits a dropped closure.
