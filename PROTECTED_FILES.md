# Protected Entertainment Files Manifest

All files listed below belong to **Category A — Absolute Protected Zone**. They are strictly excluded from modification, refactoring, formatting, renaming, or deletion throughout the Rust/Leptos migration and Premium Commercial UI/UX Redesign.

Automated enforcement: `node scripts/verify-protected.mjs` checks every file's SHA-256 hash against `D:\Project\repo\node\WindHub_Backups\entertainment_immutable\protected_manifest.json` and rejects any `git diff` touching these paths.

## 1. Protected Frontend Game Source (`src/modules/Entertainment/**` — 24 files)

- `src/modules/Entertainment/index.jsx` — Entertainment Hub landing & game launcher cards
- `src/modules/Entertainment/components/GameShareModal.jsx` — Game QR/link sharing modal
- `src/modules/Entertainment/WindTank/index.jsx` — WindTank Trouble full-screen arena host
- `src/modules/Entertainment/WindTank/windtankOfflineSync.js` — Offline PWA cache synchronizer for WindTank
- `src/modules/Entertainment/WindBattleground/index.jsx` — Đấu Trường Khắc Nghiệt (Gun Mayhem Redux) full-screen arena host with orientation-synced exit bridge & fullscreen recommendation banner
- `src/modules/Entertainment/WindBattleground/windbattlegroundOfflineSync.js` — Offline PWA cache synchronizer for WindBattleground (`/windbattleground/*`)
- `src/modules/Entertainment/TaiXiu/index.jsx` — Tài Xỉu Dân Gian main game stage
- `src/modules/Entertainment/TaiXiu/hooks/useTaiXiuSocket.js` — Realtime Durable Object WebSocket & Provably Fair wallet settlement hook
- `src/modules/Entertainment/TaiXiu/utils/provablyFair.js` — SHA-256 Provably Fair dice verification & Bão x3 payout evaluator
- `src/modules/Entertainment/TaiXiu/components/BetBoard.jsx`
- `src/modules/Entertainment/TaiXiu/components/DailyRewardModal.jsx`
- `src/modules/Entertainment/TaiXiu/components/DicePlate.jsx`
- `src/modules/Entertainment/TaiXiu/components/DonateModal.jsx`
- `src/modules/Entertainment/TaiXiu/components/GameInfoModal.jsx`
- `src/modules/Entertainment/TaiXiu/components/GiftCodeModal.jsx`
- `src/modules/Entertainment/TaiXiu/components/GoogleLoginGate.jsx`
- `src/modules/Entertainment/TaiXiu/components/HeritageIcons.jsx`
- `src/modules/Entertainment/TaiXiu/components/MyBetsModal.jsx`
- `src/modules/Entertainment/TaiXiu/components/ProfileWalletModal.jsx`
- `src/modules/Entertainment/TaiXiu/components/RoomSelectorModal.jsx`
- `src/modules/Entertainment/TaiXiu/components/RoomSwitchHeader.jsx`
- `src/modules/Entertainment/TaiXiu/components/SoiCauHistory.jsx`
- `src/modules/Entertainment/TaiXiu/components/SoiCauModal.jsx`
- `src/modules/Entertainment/TaiXiu/components/SoundSettingsModal.jsx`

## 2. Protected Game Static Assets (`public/**` — 6 files)

- `public/games/bau-cua-cover.jpg`
- `public/games/tai-xiu-cover.jpg`
- `public/games/windtank-cover.jpg`
- `public/games/windbattleground-cover.jpg`
- `public/audio/vietnameselofi.mp3`
- `public/hamster.png`

## 3. Protected Game Realtime Durable Object Backend (`cloudflare-worker/**` — 7 files)

- `cloudflare-worker/wrangler.toml`
- `cloudflare-worker/README.md`
- `cloudflare-worker/migrations/0001_taixiu_players.sql`
- `cloudflare-worker/src/auth.js`
- `cloudflare-worker/src/index.js`
- `cloudflare-worker/src/LotteryRoom.js`
- `cloudflare-worker/src/PlayerAccountDO.js`

## 4. Protected Shared Contracts Consumed by Entertainment

The following shared modules are directly imported by `src/modules/Entertainment/**` and MUST preserve their exact public signatures, Zustand store slices, Firebase bindings, and visual behavior:

- `src/store/useAuthStore.js` (`user`, `player`, `isAdmin`, `initPlayerAuth`, `updateBetBalance`, `claimDailyReward`, `redeemGiftCode`, etc.)
- `src/services/firebase.js` (`auth`, `db`)
- `src/services/firebaseWallet.js` (`debitPlayerWallet`, `creditPlayerWallet`, `fetchPlayerTransactionsFromFirestore`, WindTank profile helpers)
- `src/services/playerApi.js` (`fetchPlayerTransactions`, `fetchPlayerLeaderboard`)
- `src/services/donateService.js` & `src/config/donateConfig.js`
- `src/components/ui/AnimatedContent/index.jsx`
- `src/components/ui/UserAvatar.jsx`
- `src/components/ui/OfflineGate/index.jsx`
- `src/components/ui/Loader/index.jsx`
