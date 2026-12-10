# WindHub V2 Playful Premium Design System (Pure Black × Vibrant Orange)

## 1. Brand Personality & Visual Direction

WindHub V2 combines **High-Contrast Pure Black × Vibrant Orange SaaS Precision** with **Duolingo-Inspired Tactile Spring Feedback** ("Playful Premium"):
- **Dominant Canvas:** Pure Black (`#000000`) with layered depth (`#080808` → `#101010` → `#171717` → `#202020`).
- **Unmistakable Brand Accent:** Vibrant Orange (`#FF6A00`, hover `#FF8A24`, highlight `#FFAB66`, tactile lip `#C44F00`) — zero muddy brown/bronze/gold tones.
- **Tactile Physics:** Buttons carry a crisp `3px–3.5px` bottom lip that physically compresses on `:active` (`115ms`) and rebounds with a controlled spring (`cubic-bezier(0.34, 1.56, 0.64, 1)`).
- **Strict Isolation:** All rules are scoped to `.wh-shell`, `.wh-overlay`, `.wh-toast-stack`, and non-Entertainment SDK slots (`#windhub-files-sdk-slot`, `#windhub-p2p-sdk-slot`). Protected Entertainment routes (`/entertainment*`) remain 100% untouched.

## 2. Role-Based Color Tokens (`--wh-*`)

### Dark Theme (Default — Pure Black × Vibrant Orange)
| Token | Value | Role |
| --- | --- | --- |
| `--wh-pure-black` (`--wh-bg-canvas`) | `#000000` | Dominant application background |
| `--wh-deep-black` | `#080808` | Sidebar, sticky top header, mobile bottom dock |
| `--wh-elevated-black` | `#101010` | Recessed inset wells, inputs, segmented tab tracks |
| `--wh-card-surface` (`--wh-bg-surface`) | `#171717` | Bento cards, tool panels, modal dialogs |
| `--wh-elevated-surface` (`--wh-bg-elevated`) | `#202020` | Tactile dark buttons, hover cards, toast notifications |
| `--wh-orange` (`--wh-accent`) | `#FF6A00` | Primary brand actions, active indicators, focus rings |
| `--wh-orange-secondary` (`--wh-accent-hover`) | `#FF8A24` | Hover states, secondary accents |
| `--wh-orange-light` | `#FFAB66` | Active borders & subtle highlights |
| `--wh-orange-lip` | `#C44F00` | 3D physical press lip on primary orange buttons |
| `--wh-text-primary` | `#FFFFFF` | High-contrast pure white primary text |
| `--wh-text-secondary` | `#A3A3A3` | Balanced neutral secondary copy |
| `--wh-success` / `--wh-danger` | `#22C55E` / `#FF4D4D` | Celebratory success & validation feedback |

### Light Theme (Crisp Architectural Light × Vibrant Orange)
- Preserves the `#FF6A00` × `#080808` black/orange identity on `#FAFAFA` / `#FFFFFF` surfaces.

## 3. Centralized Global Motion System

All animations animate GPU-friendly `transform` and `opacity` (plus lightweight border/background color transitions) with zero heavy JS animation libraries:

| Token | Value | Usage |
| --- | --- | --- |
| `--wh-dur-press` | `115ms` | Physical button/switch compression (`100–180ms` spec) |
| `--wh-dur-hover` | `175ms` | Button, nav, and icon hover lift (`140–220ms` spec) |
| `--wh-dur-nav` / `--wh-dur-page` | `220ms` / `230ms` | Sidebar & route transitions (`.wh-page-enter`, `180–300ms` spec) |
| `--wh-dur-modal` | `280ms` | Dialog scale + opacity entrance (`250–350ms` spec) |
| `--wh-dur-toast` | `320ms` | Spring toast entrance (`250–400ms` spec) |
| `--wh-dur-card` | `340ms` | Staggered card entrance (`.wh-stagger`, `42ms` step capped at 7 items) |
| `--wh-ease-spring` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Playful overshoot rebound |
| `--wh-ease-pop` | `cubic-bezier(0.22, 1.28, 0.36, 1)` | Controlled card/modal arrival |

- **Accessibility:** Full `@media (prefers-reduced-motion: reduce)` and `html[data-motion='reduced']` overrides neutralize transforms and shorten durations immediately.

## 4. Reusable Component Primitives (`src/styles/commercial-theme.css` & `crates/windhub-web`)

- **Tactile Buttons:** `.wh-btn`, `.wh-btn-primary`, `.wh-btn-ghost`, `.wh-btn-danger`, `.wh-btn-sm` (disabled buttons never bounce).
- **Sliding Pill Switches:** `.wh-switch` + `.wh-switch-thumb` (`role="switch"`, `aria-checked`, smooth `20px` spring thumb translation).
- **Segmented Pill Tabs:** `.wh-tabs` + `.wh-tab` (`data-active="true"` orange tactile pill).
- **Bento & Interactive Cards:** `.wh-bento-grid` (`wh-bento-span-8`, `wh-bento-span-6`, `wh-bento-span-4`), `.wh-card-interactive`, `.wh-icon-emblem` (rotates/scales into `#FF6A00` on card hover), `.wh-arrow-hint`.
- **Feedback Micro-Interactions:** `.wh-input-error` horizontal validation shake, `.wh-celebrate` pop on copy/pin/correct recall, `.wh-toast` + `.wh-toast-icon`, `.wh-spinner`.
