# WindHub Component Inventory & Migration Mapping

| Legacy React Path | Classification | Post-Migration Owner | Status / Notes |
| --- | --- | --- | --- |
| `src/modules/Entertainment/**` (22 files) | **A. Protected** | Untouched React Island | SHA-256 locked (`verify-protected.mjs`) |
| `cloudflare-worker/**` (7 files) | **A. Protected** | Untouched Cloudflare DO | SHA-256 locked (`verify-protected.mjs`) |
| `src/components/layout/**`, `src/components/os/Sidebar.jsx`, `TopBar.jsx`, `BottomNavigation.jsx` | **B. App Shell** | `crates/windhub-web/src/components/shell.rs` | Migrated to Leptos + Obsidian/Orange UI |
| `src/components/os/CommandPalette.jsx` | **B. App Shell** | `crates/windhub-web/src/components/command_palette.rs` + `windhub-core::search` | Migrated to Leptos + Rust fuzzy ranker |
| `src/pages/Home/index.jsx` | **B. Page** | `crates/windhub-web/src/pages/dashboard.rs` | Migrated to Leptos Swiss Grid Dashboard |
| `src/pages/Settings/index.jsx` | **B. Page** | `crates/windhub-web/src/pages/settings.rs` | Migrated to Leptos Settings |
| `src/pages/ToolsHub/**` | **B. Page** | `crates/windhub-web/src/pages/tools_hub.rs` | Migrated to Leptos Tools Hub |
| `src/modules/Tools/CasioSpell/**` | **B/D. Tool** | `crates/windhub-core/src/casio.rs` + `crates/windhub-web/src/tools/casio_view.rs` | 100% Rust/Leptos WASM |
| `src/modules/Tools/ImageArtStudio/**` | **B/D. Tool** | `crates/windhub-core/src/ascii.rs` + `crates/windhub-web/src/tools/ascii_view.rs` | 100% Rust/Leptos WASM (>10x faster pixel engine) |
| `src/modules/Tools/VocabularyPractice/**` | **B/D. Tool** | `crates/windhub-core/src/vocab.rs` + `crates/windhub-web/src/tools/vocab_view.rs` | 100% Rust/Leptos WASM (`localStorage` preserved) |
| `src/pages/Tools/index.jsx` (Extensions) | **B. Page** | `crates/windhub-web/src/pages/extensions.rs` | Migrated to Leptos Extensions Hub |
| `src/modules/Extension/FacebookProfileTool/**` | **B/D. Extension** | `crates/windhub-core/src/fb_osint.rs` + `crates/windhub-web/src/extensions/fb_view.rs` | 100% Rust/Leptos WASM |
| `src/modules/Extension/AnimeTraceTool/**` | **B. Extension** | `crates/windhub-web/src/extensions/anime_view.rs` | 100% Rust/Leptos WASM |
| `src/modules/Extension/LocketStreakTool/**` | **B. Extension** | `crates/windhub-web/src/extensions/locket_streak_view.rs` | 100% Rust/Leptos WASM + Firebase ID-token bridge |
| `src/modules/Extension/LocketCelebrityTool/**` | **B. Extension** | `crates/windhub-web/src/extensions/locket_celeb_view.rs` | 100% Rust/Leptos WASM (Admin gated) |
| `src/modules/FileManager/**` | **F. SDK Bridge** | Hosted inside Leptos Shell (`LegacyIslandView`) | Preserves PDFium, Mammoth DOCX, SheetJS, PPTX, Uploadcare & Firestore realtime sync |
| `src/modules/P2P/**` | **F/D. WebRTC Bridge** | Hosted inside Leptos Shell + `windhub-server` Rust backend | Preserves browser `RTCPeerConnection` / `RTCDataChannel` binary streaming |
| `signaling-server/**` | **C. Backend** | `crates/windhub-server` (Axum + Tokio + WebSocket) | 100% Rust wire-compatible P2P signaling server |
