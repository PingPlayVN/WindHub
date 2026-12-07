# WindHub UI Architecture & Component Inventory

See `DESIGN_SYSTEM.md` for tokens and visual rules, and `PROTECTED_UI_AREAS.md` for Entertainment isolation boundaries.

## 1. Layout Hierarchy

- **Root Mount (`index.html`):**
  - `#windhub-leptos-root`: Owned exclusively by Leptos 0.7 CSR WebAssembly (`crates/windhub-web`). Renders the entire application chrome, navigation, modals, command palette, dashboard, settings, tools hub, extensions hub, and native WASM tools.
  - `#windhub-island-slot`: Rendered inside the Leptos `<main>` workspace **only** when an isolated compatibility route (`/entertainment`, `/files`, `/p2p`) is active.
  - `#windhub-fullscreen-game-root`: Dedicated top-level mount activated **only** on full-screen protected game routes (`/entertainment/tai-xiu`, `/tai-xiu`, `/lottery`, `/entertainment/windtank`, `/windtank-game`), hiding `#windhub-leptos-root` so protected games own `100vw x 100dvh` identically to the pre-migration build.

## 2. Component Inventory

| Component | Location | Responsibility |
| --- | --- | --- |
| `App` | `crates/windhub-web/src/app.rs` | Reactive router, global keyboard shortcuts (`Ctrl+K`), theme/auth signals, full-screen game handoff |
| `Sidebar` | `crates/windhub-web/src/components/shell.rs` | Collapsible desktop rail with 2px Brand Orange active indicator, route grouping, runtime status badge |
| `TopHeader` | `crates/windhub-web/src/components/shell.rs` | Breadcrumb trail, quick `Ctrl+K` trigger, theme toggle, Firebase user profile menu |
| `MobileNav` | `crates/windhub-web/src/components/shell.rs` | 5-item touch-friendly bottom bar (`min-height: 48px` hit targets, `env(safe-area-inset-bottom)`) |
| `CommandPalette` | `crates/windhub-web/src/components/command_palette.rs` | Instant Rust fuzzy search across pages, tools, extensions, and theme actions |
| `ToastStack` | `crates/windhub-web/src/components/toast.rs` | Reactive toast queue (`success`, `error`, `info`) |
| `Icon` | `crates/windhub-web/src/components/icons.rs` | Pure Rust SVG Lucide icon set (1.75px stroke, zero JS icon runtime) |
| `DashboardPage` | `crates/windhub-web/src/pages/dashboard.rs` | Swiss Grid overview: real recent tools, favorites, quick launch matrix, system status |
| `ToolsHubPage` | `crates/windhub-web/src/pages/tools_hub.rs` | Filterable commercial catalog + native WASM workspaces (`CasioSpell`, `ImageArtStudio`, `VocabularyPractice`) |
| `ExtensionsPage` | `crates/windhub-web/src/pages/extensions.rs` | Filterable catalog + `?open=` deep-link launcher + native WASM workspaces (`LocketStreak`, `LocketCelebrity`, `FacebookAnalyzer`, `AnimeFinder`) |
| `SettingsPage` | `crates/windhub-web/src/pages/settings.rs` | Theme, Subtle Glass, Motion preference, Offline Service Worker & Storage diagnostics, Account control |
| `LegacyIslandView` | `crates/windhub-web/src/components/legacy_island.rs` | Lifecycle-safe WASM-to-JS mount wrapper for `/entertainment`, `/files`, and `/p2p` |
