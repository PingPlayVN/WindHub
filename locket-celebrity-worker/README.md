# WindHub Locket Celebrity & Friends Worker (Render Free Tier #2)

Dịch vụ backend độc lập chuyên trách **Quét Celebrity, Kho Celebrity Firestore (`windhub1407`), Gửi kết bạn (`sendFollowRequest` / `sendFriendRequest` kèm Firebase AppCheck) & Quản lý Lời mời kết bạn**, tách biệt hoàn toàn khỏi Render Giữ Chuỗi (`locket-streak-worker`).

## Triển khai trên Render Free Tier mới (từ tài khoản Render thứ 2 hoặc Web Service riêng)

1. Chọn **New + → Web Service** trên Render và kết nối repo `PingPlayVN/WindHub` (hoặc repo riêng chứa thư mục này).
2. Cấu hình:
   - **Root Directory**: `locket-celebrity-worker`
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: `Free`
3. Thêm các biến môi trường (Environment Variables):
   - `FIREBASE_SERVICE_ACCOUNT_JSON`: JSON Service Account của Firebase `windhub1407` (giống bên Render Giữ Chuỗi)
   - `ENCRYPTION_SECRET`: Khóa AES-256-GCM (giống bên Render Giữ Chuỗi để dùng chung tài khoản Locket đã liên kết trên WindHub)
   - `FIREBASE_APPCHECK_API_BASE`: `https://firebaseappcheck.googleapis.com`
   - `LOCKET_APP_CHECK_DEVICE_ID`: `1:641029076083:ios:cc8eb46290d69b234fa606`
   - `LOCKET_APP_CHECK_DEVICE_TOKEN`: Chuỗi Base64 Apple DeviceCheck lấy từ iOS (hoặc có thể dán trực tiếp trong phần Cài đặt của tiện ích trên WindHub / gọi `POST /api/appcheck/register` với header `X-Collab-Key`)
   - `APPCHECK_COLLAB_KEY`: Khóa bí mật tùy chọn để cập nhật `deviceToken` từ iOS Shortcut
4. Dán URL Render mới (ví dụ `https://windhub-locket-celebrity.onrender.com`) vào biến `VITE_LOCKET_CELEBRITY_WORKER_URL` trên Vercel/WindHub hoặc dán trực tiếp trong hộp **Máy chủ Celebrity** ngay trên giao diện tiện ích.
