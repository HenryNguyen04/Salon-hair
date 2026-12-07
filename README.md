# Maple Leaf Salon – Backend (Express + SQLite)

## Cài đặt

Project gồm backend (thư mục này) và frontend nằm sẵn trong `frontend/`:

```
salon-hair-fullstack/
├── src/, data/, package.json, .env.example   <- backend Express
├── fe-patch/                                 <- file cần thay/thêm vào FE (xem bên dưới)
└── frontend/                                 <- FE gốc (index.html, Html/, js/, img/, style.css)
```

Yêu cầu **Node.js 22.13 trở lên** (kiểm tra bằng `node -v`). Database dùng module `node:sqlite` có sẵn
trong Node nên không cần Python hay Visual Studio Build Tools.

```bash
npm install
copy .env.example .env    # Windows CMD  (macOS/Linux: cp .env.example .env)
npm run dev               # hoặc: npm start
```

Sau đó mở `.env` và sửa `JWT_SECRET`, `ADMIN_PASSWORD`.

Nếu `npm install` báo `EBUSY ... rmdir`, đó là do antivirus/VS Code đang khoá thư mục:
đóng VS Code, xoá thư mục `node_modules` rồi chạy lại.

Mở **http://localhost:3000** (đừng dùng Live Server cổng 5501: FE gọi `/api/...` cùng origin,
Express đã phục vụ luôn thư mục `frontend/`).

Admin mặc định (tạo ở lần chạy đầu): `admin@mpleafsalon.com` / `Admin@123456` — hãy đổi trong `.env`.

## API

| Method           | Đường dẫn                                  | Quyền                       | Mô tả                                           |
| ---------------- | ------------------------------------------ | --------------------------- | ----------------------------------------------- |
| POST             | /api/register                              | –                           | `{name,email,phone,password}`                   |
| POST             | /api/login                                 | –                           | `{email,password,remember}` → cookie httpOnly   |
| POST             | /api/logout                                | –                           | Xoá cookie                                      |
| GET              | /api/me                                    | đăng nhập                   | User hiện tại                                   |
| GET              | /api/services                              | –                           | 6 dịch vụ                                       |
| GET              | /api/bookings/availability?date=YYYY-MM-DD | –                           | Khung giờ còn trống                             |
| POST             | /api/bookings                              | – (login thì gắn tài khoản) | `{name,phone,email?,serviceId,date,time,note?,staffId?}` — `serviceId` là id **dịch vụ con** |
| GET              | /api/bookings/me                           | đăng nhập                   | Lịch của tôi                                    |
| PATCH            | /api/bookings/:id/cancel                   | đăng nhập                   | Khách huỷ lịch                                  |
| GET              | /api/bookings?status=&date=                | admin                       | Tất cả lịch hẹn                                 |
| PATCH            | /api/bookings/:id/status                   | admin                       | pending/confirmed/completed/cancelled           |
| POST             | /api/applications                          | –                           | Hồ sơ tuyển dụng (career.html)                  |
| GET/PATCH/DELETE | /api/applications[/:id[/status]]           | admin                       | Quản lý hồ sơ. Đổi sang `accepted` tự thêm vào bảng staff |
| GET/POST/DELETE  | /api/staff[/:id]                           | admin                       | Nhân viên (tối đa 10)                           |
| GET              | /api/staff/available?date=YYYY-MM-DD       | –                           | `{ staff: [{id,name,role}] }` đang làm + có ca ngày đó |
| GET              | /api/staff/:id/busy?date=YYYY-MM-DD        | –                           | `{ busy: ["12:00"] }` giờ đã có lịch + giờ ngoài ca |
| GET              | /api/services/catalog                      | –                           | `{ groups }` nhóm dịch vụ đang hiển thị + dịch vụ con |
| GET              | /api/admin/services                        | admin                       | `{ groups }` gồm cả nhóm ẩn                     |
| POST / PUT       | /api/admin/services/groups[/:id]           | admin                       | multipart: name, slug, description, sortOrder, isActive, image (≤3 MB, JPG/PNG/WebP) |
| DELETE           | /api/admin/services/groups/:id             | admin                       | Xoá nhóm + dịch vụ con (lịch hẹn cũ vẫn giữ tên dịch vụ) |
| POST             | /api/admin/services/groups/:id/items       | admin                       | `{ name, priceType: from/fixed/free, price }`   |
| PUT / DELETE     | /api/admin/services/items/:id              | admin                       | Sửa / xoá dịch vụ con                           |
| GET              | /api/admin/staff                           | admin                       | `{ staff: [{ id, name, role, status, schedule }] }` |
| PATCH            | /api/admin/staff/:id                       | admin                       | `{ status: working/leave/paused, schedule: [{ day 0-6, start, end }] }` |

Xác thực: cookie `token` (httpOnly) hoặc header `Authorization: Bearer <token>`.
Route `/api/admin/...`: chưa đăng nhập → 401, không phải admin → 403. Ảnh tải lên lưu ở `uploads/services/`, phục vụ tại `/uploads/...`.

Lỗi luôn trả `{ "message": "..." }` (đúng định dạng `frontend/js/auth.js` đang đọc).

## Nối với FE

- `frontend/js/auth.js` **không cần sửa** (đã khớp `/api/register`, `/api/login`).
- Thư mục `fe-patch/` (hướng dẫn ở đầu mỗi file):
  - `career.js` → thay `js/career.js`
  - `staff.js` → thay `js/staff.js` (system.html cần đăng nhập admin)
  - `booking.js` → thêm `js/booking.js`; `booking-snippet.html` dán vào `Html/booking.html`; `booking-extra.css` thêm vào cuối `style.css`
  - `nav-auth.js` (tuỳ chọn) → nút "Đăng nhập" thành "Đăng xuất"
- Nút đặt lịch ở service.html có thể trỏ `/Html/booking.html?service=haircut`
  (slug: hair-color, highlights, haircut, extensions, styling, treatment).

## Ghi chú

- Khi chạy sẽ thấy cảnh báo "SQLite is an experimental feature" của Node, có thể bỏ qua.
- SQLite (module `node:sqlite`) lưu ở `data/salon.db`, tự tạo bảng + dữ liệu mẫu. Xoá file để reset.
- Giờ nhận lịch 10:00–17:30 (30 phút/lịch), tối đa `MAX_BOOKINGS_PER_SLOT` lịch/khung giờ.
- Production: `NODE_ENV=production`, `JWT_SECRET` ≥ 32 ký tự, chạy sau HTTPS.
