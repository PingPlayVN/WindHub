# Protected UI Areas & Visual Isolation Rules

## 1. Protected Routes (Zero Visual or Layout Modification)

| Route | Target Component | Display Mode | Protection Rule |
| --- | --- | --- | --- |
| `/entertainment` | `src/modules/Entertainment/index.jsx` | Embedded inside isolated mount node | Game cards, badges, copy, animations, and `GameShareModal` remain 100% original |
| `/entertainment/tai-xiu` | `src/modules/Entertainment/TaiXiu/index.jsx` | Full-screen takeover (`fixed inset-0 z-50`) | Original `#1a0f07 -> #24140b -> #0d0704` Đông Sơn heritage stage, `Toaster`, `OfflineGate`, `MotionConfig` preserved 1:1 |
| `/tai-xiu`, `/lottery` | Redirect -> `/entertainment/tai-xiu` | Full-screen takeover | Exact route & query parameter preservation |
| `/entertainment/windtank` | `src/modules/Entertainment/WindTank/index.jsx` | Full-screen takeover | 100% offline-capable iframe/proxy arena + wallet sync preserved 1:1 |
| `/windtank-game` | Redirect -> `/entertainment/windtank` | Full-screen takeover | Exact route & offline Service Worker `/windtank/*` cache rule preserved |

## 2. CSS & Token Scoping Boundary

To ensure the new **WindHub Premium Commercial UI/UX** (`#111214` Obsidian Black / `#F07832` Brand Orange) cannot regress Entertainment layouts, typography, or colors:

1. **Legacy Tokens Preserved:** Existing `src/index.css` and `src/styles/tokens.css` variables (`--os-*`) remain intact so any protected component referencing Tailwind utilities or legacy variables renders identically.
2. **Scoped Commercial Design Tokens (`--wh-*`):** All new Leptos commercial shell, dashboard, settings, tools, and extensions styles use dedicated `--wh-*` custom properties and `.wh-*` scoped classes inside `src/styles/commercial-theme.css`.
3. **Isolated Mount Host:** The Leptos WASM shell mounts `#windhub-leptos-root` while the lazy React Entertainment island mounts inside `#windhub-entertainment-island` (for `/entertainment`) or `#windhub-fullscreen-game-root` (for `/entertainment/tai-xiu` and `/entertainment/windtank`), preventing DOM ownership collisions between Leptos reactive nodes and React Fiber.
