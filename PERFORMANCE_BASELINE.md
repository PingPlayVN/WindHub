# WindHub Pre-Migration Performance Baseline

Measured on `2026-12-07` at commit `ad0b1431334f52adbd4f3c1538a3e671b8ad4555` (`Windows x86_64`, Node `v26.11.1`, Vite `v8.3.5`).

## 1. Frontend Bundle & Startup Baseline (React 19 + Vite 8)

| Metric | Baseline Value (JS/React) | Bottleneck Identified |
| --- | --- | --- |
| Core Entry JS (`index-CQ51aOQr.js`) | `468.74 KB` (`160.29 KB` gzip) | Eager React 19 + Router + Framer Motion + global shell tree |
| Icon Bundle (`lucide-react-DcguAp62.js`) | `609.28 KB` (`155.34 KB` gzip) | Preloaded globally in `index.html` `<link rel="modulepreload">` |
| Global CSS (`index-BBtxjb18.css`) | `250.50 KB` (`33.70 KB` gzip) | Legacy glassmorphism layers + multi-theme overrides |
| Total Eager Preload Payload (HTML + modulepreloads) | `~1,812 KB` uncompressed (`~526 KB` gzip) | 14 synchronous `<link rel="modulepreload">` chunks parsed before first shell paint |
| `ImageArtStudio` Chunk | `44.44 KB` + worker | JS pixel loops allocate 12,800 sub-arrays per Braille frame |
| `CasioSpell` Chunk | `75.12 KB` (`18.28 KB` gzip) | Hex lookup maps + UI bundled in JS |
| `LocketStreakTool` Chunk | `51.16 KB` (`12.15 KB` gzip) | Complex stateful React form + ticket preview |

## 2. Compute & Memory Microbenchmarks (Empirical Node/V8 Baseline)

| Workload | Input Size | Baseline Mean Latency | Memory / Allocation Profile |
| --- | --- | --- | --- |
| `renderArt` — Braille + SoftFocus (`320x320` px -> `160x80` cells) | `102,400` RGBA pixels | **`47.773 ms / frame`** (~20.9 FPS) | Allocates `Float32Array(409600)` + `12,800` JS Arrays + `102,400` 4-element tuples per frame |
| `renderArt` — Floyd–Steinberg Dither (`160x80` cells) | `12,800` RGBA pixels | **`10.539 ms / frame`** | Heap array copies + dynamic neighbor tuple iteration |
| `parseVocabularyText` — Bulk Bilingual Import | `2,500` lines | **`20.360 ms / batch`** | 9 sequential Regex executions + NFD string normalization per line |
| `signaling-server` — Node.js + `ws` Runtime RSS | Idle / Startup | **`116.24 MB` RSS** (`8.60 MB` V8 heap) | High base RSS on Render Free `512 MB` container limit |

## 3. Target Post-Migration Benchmarks (Rust + Leptos WASM + Axum)

1. **`crates/windhub-core` (Rust/WASM `-O3`):**
   - Zero heap sub-array allocation in Braille/ASCII/Floyd–Steinberg/Sobel rendering (target `< 5 ms / frame`, **>8x–10x faster** than `47.773 ms`).
   - Single-pass byte/char slice scanner for Vocabulary bulk parser (target `< 3 ms` for 2,500 lines, **>6x faster**).
   - Zero-copy Casio `0xEA30` / `0xE9E0` hex compiler & Facebook v4.1 URL canonicalizer.
2. **`crates/windhub-web` (Leptos CSR WASM Shell):**
   - Fine-grained signal updates (`RwSignal` / `Memo`) directly mutating target DOM text/attributes with zero Virtual DOM tree diffing.
   - Lazy on-demand loading of the Legacy React Runtime **only** when entering `/entertainment*` or heavy third-party document/WebRTC bridges (`/files`, `/p2p`), eliminating React/Framer-Motion startup cost on `/`, `/tools`, `/extensions`, and `/settings`.
3. **`crates/windhub-server` (Rust + Axum + Tokio WebSocket Signaling):**
   - Native statically-linked/lean binary using **`< 12 MB` RSS** (vs `116.24 MB` Node.js RSS — **~90% memory reduction**) and sub-millisecond WebSocket frame relay.
