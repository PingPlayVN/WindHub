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

## 3. Post-Migration Empirical Benchmarks (Rust 1.100.1 + Leptos 0.7 WASM + Axum 0.8)

Measured under identical hardware & workload conditions on `2026-12-07`:

| Metric / Workload | Pre-Migration (JS / React / Node) | Post-Migration (Rust / Leptos WASM / Axum) | Measured Improvement |
| --- | --- | --- | --- |
| **Core Startup JS Entry Chunk** | `468.74 KB` (`160.29 KB` gzip) + `609.28 KB` eager `lucide-react` preload | **`209.08 KB` (`60.32 KB` gzip)** (`lucide-react` & React lazy-isolated!) | **-62.4% Core Entry JS** (zero eager icon/React VDOM preload) |
| **Leptos Full App Shell + All 5 Rust Engines (`.wasm`)** | N/A (spread across 14 preloaded JS chunks `~526 KB` gzip) | **`1,061.39 KB` raw · `317.75 KB` gzip · `246.60 KB` Brotli** | Single streaming-compiled WASM binary, zero VDOM diffing |
| **`renderArt` Braille + SoftFocus (`320x320` px -> `160x80`)** | `47.773 ms / frame` (~20.9 FPS) | **`7.935 ms / frame`** (~126.0 FPS) | **6.02x Faster CPU** (`-83.4%` frame time, zero sub-array allocations) |
| **`renderArt` Floyd–Steinberg Dither (`160x80` cells)** | `10.539 ms / frame` (~94.9 FPS) | **`2.643 ms / frame`** (~378.4 FPS) | **3.99x Faster CPU** (`-74.9%` frame time) |
| **`parseVocabularyText` Bulk Import (`2,500` lines)** | `20.360 ms / batch` | **`8.494 ms / batch`** | **2.40x Faster CPU** (`-58.3%` parse latency) |
| **P2P WebRTC Signaling Server Idle RAM (RSS)** | `116.24 MB` RSS (Node.js + `ws`) | **`5.05 MB` RSS** (`1.39 MB` native Axum/Tokio binary) | **23.0x Less RAM (`-95.66%` memory footprint on Render Free)** |
