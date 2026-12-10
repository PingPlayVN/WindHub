# Locket Streak Worker (`locket-streak-worker`)

> **QUAN TRỌNG (DEPLOYMENT REPO RIÊNG TRÊN RENDER):**
> Dịch vụ Render thực tế (`https://locketwindhub-backend.onrender.com`) được deploy từ **repo GitHub độc lập**:
> **`https://github.com/PingPlayVN/LocketWindhub_Backend.git`** (nhánh `main`, thư mục gốc của repo đó tương ứng 1:1 với bên trong `locket-streak-worker/`).
> Mọi chỉnh sửa ảnh giữ chuỗi / Google Drive banner / API trong thư mục `locket-streak-worker/` cần được đồng bộ sang `https://github.com/PingPlayVN/LocketWindhub_Backend.git` để Render tự động build lại (kiểm tra trường `version` tại `https://locketwindhub-backend.onrender.com/health`).

Backend Render / Cloudflare Worker độc lập cho tiện ích **Giữ Chuỗi Locket** trong tab **Tiện ích mở rộng (`/extensions`)** của WindHub.

## Chức năng hiện tại (Phase 1 — Đăng nhập & Lưu mã hóa trên Firebase)
- `GET /health` — Kiểm tra trạng thái Worker và cấu hình secret.
- `POST /api/locket/login` — Xác thực người dùng WindHub qua Firebase Auth ID Token, gọi Firebase Identity Toolkit (`verifyPassword`) của Locket với header iOS, lấy hồ sơ Locket (`username`, `displayName`, `avatarUrl`), mã hóa `refreshToken` + `email` (+ `password` nếu người dùng chọn) bằng **AES-256-GCM** rồi lưu vào Firestore `windhub1407` tại collection `locket_streak_accounts/{windhubUid}`.
- `GET /api/locket/status` — Kiểm tra tài khoản Locket đã liên kết của user (chỉ trả về metadata an toàn, **không bao giờ trả về mật khẩu hay token giải mã**).
- `POST /api/locket/logout` — Ngắt liên kết và xóa bản ghi `locket_streak_accounts/{windhubUid}` trên Firestore.

## Chạy Local
1. Tạo `.dev.vars` từ `.dev.vars.example` và điền `ENCRYPTION_SECRET`, `LOCKET_FIREBASE_API_KEY`.
2. Cài `wrangler` (hoặc dùng `npx wrangler dev`):
   ```bash
   cd locket-streak-worker
   npm install
   npm run dev
   ```
3. Chạy unit test:
   ```bash
   npm test
   ```

## Deploy lên Cloudflare Workers Free
```bash
npx wrangler secret put ENCRYPTION_SECRET --config locket-streak-worker/wrangler.toml
npx wrangler secret put LOCKET_FIREBASE_API_KEY --config locket-streak-worker/wrangler.toml
# Khuyến nghị cho production:
npx wrangler secret put FIREBASE_SERVICE_ACCOUNT_JSON --config locket-streak-worker/wrangler.toml
npx wrangler deploy --config locket-streak-worker/wrangler.toml
```
