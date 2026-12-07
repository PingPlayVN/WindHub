# WindHub Premium Commercial Design System

## 1. Brand Philosophy & Visual Direction

WindHub combines **Industrial Minimalism**, **Swiss Grid Precision**, **Dark Luxury**, and **Editorial Vietnamese Typography** (inspired by Linear, Raycast, and Vercel). Every pixel prioritizes clarity, high information density without clutter, crisp `1px` structural borders, and instantaneous feedback.

## 2. Role-Based Color Tokens (`--wh-*`)

### Dark Theme (Default — Obsidian & Brand Orange)
| Token | Value | Role |
| --- | --- | --- |
| `--wh-bg-canvas` | `#111214` | Obsidian Black primary application background |
| `--wh-bg-surface` | `#1B1D20` | Graphite primary container & sidebar surface |
| `--wh-bg-elevated` | `#22252A` | Elevated cards, modals, command palette, active inputs |
| `--wh-bg-hover` | `#282C33` | Subtle interactive hover surface |
| `--wh-border-subtle` | `rgba(255, 255, 255, 0.06)` | Swiss grid hairlines & section dividers |
| `--wh-border-default` | `rgba(255, 255, 255, 0.10)` | Card, input, and button borders |
| `--wh-border-strong` | `rgba(255, 255, 255, 0.18)` | Hover/focused structural borders |
| `--wh-text-primary` | `#E8E8E5` | Warm off-white primary editorial text |
| `--wh-text-secondary` | `#999DA4` | Balanced neutral secondary copy & metadata |
| `--wh-text-muted` | `#686D76` | Subtle labels, shortcuts, and disabled states |
| `--wh-accent` | `#F07832` | Brand Orange primary actions, active nav indicator, focus rings |
| `--wh-accent-hover` | `#FF994F` | Soft Orange hover highlight & fine accents |
| `--wh-accent-subtle` | `rgba(240, 120, 50, 0.12)` | Selected nav pill & badge fill |
| `--wh-accent-border` | `rgba(240, 120, 50, 0.34)` | Selected card/badge border |
| `--wh-success` | `#22C55E` | Verified status & completed operations |
| `--wh-warning` | `#F59E0B` | Caution notices & pending cron states |
| `--wh-danger` | `#EF4444` | Destructive actions & validation errors |

### Light Theme (Warm Architectural Paper & Obsidian Ink)
| Token | Value | Role |
| --- | --- | --- |
| `--wh-bg-canvas` | `#F5F5F3` | Architectural warm off-white canvas |
| `--wh-bg-surface` | `#FFFFFF` | Crisp pure white workspace panels |
| `--wh-bg-elevated` | `#ECECE8` | Secondary recessed/elevated controls |
| `--wh-bg-hover` | `#E4E4DF` | Hover control surface |
| `--wh-border-subtle` | `rgba(17, 18, 20, 0.06)` | Hairline structural grid |
| `--wh-border-default` | `rgba(17, 18, 20, 0.11)` | Standard component border |
| `--wh-border-strong` | `rgba(17, 18, 20, 0.22)` | Emphasized border |
| `--wh-text-primary` | `#111214` | Obsidian Black primary ink |
| `--wh-text-secondary` | `#555961` | Secondary slate ink |
| `--wh-text-muted` | `#7E838C` | Muted caption & shortcut hint |
| `--wh-accent` | `#DF641E` | Contrast-calibrated Brand Orange (`>= 4.6:1` on light surfaces) |
| `--wh-accent-hover` | `#F07832` | Brand Orange hover state |

## 3. Typography System (Full Vietnamese Support)

- **UI & Editorial Sans:** `'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif`
- **Technical & Monospace:** `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace`
- **Scale:**
  - `Display / Page Title`: `20px` (`1.25rem`), `font-weight: 700`, `letter-spacing: -0.02em`, `line-height: 1.3`
  - `Section Heading`: `15px` (`0.9375rem`), `font-weight: 600`, `letter-spacing: -0.01em`, `line-height: 1.4`
  - `Body Default`: `13.5px` (`0.84375rem`), `font-weight: 400`, `line-height: 1.55`
  - `Control / Button`: `13px` (`0.8125rem`), `font-weight: 600`, `line-height: 1.2`
  - `Micro / Technical Label`: `11px` (`0.6875rem`), `font-weight: 600`, `letter-spacing: 0.06em`, uppercase monospace

## 4. Spacing, Radii, Elevation & Motion

- **Spacing Grid:** `4px` base unit (`4, 8, 12, 16, 20, 24, 32, 48px`).
- **Radii (Restrained Industrial Geometry):**
  - `--wh-radius-sm`: `6px` (buttons, inputs, badges, kbd tags)
  - `--wh-radius-md`: `10px` (cards, tool panels, dropdowns)
  - `--wh-radius-lg`: `14px` (dialogs, command palette, studio workspaces)
- **Motion Rules:**
  - `120ms–180ms` `cubic-bezier(0.16, 1, 0.3, 1)` on `opacity`, `transform`, `background-color`, and `border-color` only.
  - Strict `@media (prefers-reduced-motion: reduce)` compliance disabling transforms.

## 5. UI Architecture & Component Inventory

### Shell & Navigation Components (`crates/windhub-web/src/components/`)
1. `AppShell`: Desktop `232px` (collapsible to `64px`) industrial sidebar + `52px` top command bar + bounded `1360px` Swiss Grid workspace container + mobile `60px` safe-area dock.
2. `CommandPalette`: `Ctrl+K` / `Cmd+K` instant modal powered by `windhub-core::search` Rust fuzzy ranker.
3. `LucideIcon`: Unified inline SVG Lucide icon primitive (`stroke-width="1.75"`, `stroke-linecap="round"`, `stroke-linejoin="round"`) — zero `609 KB` JS icon bundle required in Leptos!
4. `ToastHost`: Non-blocking bottom-right commercial toast notifications with auto-dismiss and ARIA `role="status"`.
5. `StudioModal`: Accessible dialog/workspace sheet with `Esc` close, backdrop click, and clean header hierarchy.
6. Form & Surface Primitives: `.wh-btn` (`primary`, `secondary`, `ghost`, `danger`), `.wh-input`, `.wh-select`, `.wh-card`, `.wh-badge`, `.wh-tabs`, `.wh-kbd`, `.wh-empty-state`.
