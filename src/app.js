const express = require("express");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const env = require("./config/env");
require("./config/db"); // khởi tạo bảng + dữ liệu mẫu
const { notFound, errorHandler } = require("./middleware/errorHandler");

const app = express();

app.disable("x-powered-by");
app.use(
  helmet({
    // FE dùng Font Awesome (cdnjs), Google Fonts và onclick="" inline nên cần nới CSP
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        "script-src": ["'self'"],
        "script-src-attr": ["'unsafe-inline'"],
        "style-src": ["'self'", "'unsafe-inline'", "https://cdnjs.cloudflare.com", "https://fonts.googleapis.com"],
        "font-src": ["'self'", "https://cdnjs.cloudflare.com", "https://fonts.gstatic.com"],
        "img-src": ["'self'", "data:"],
        "upgrade-insecure-requests": null, // tránh lỗi khi demo qua http://IP-LAN
      },
    },
  })
);
app.use(express.json({ limit: "50kb" }));
app.use(cookieParser());

// ---- API (FE và API cùng origin nên không cần CORS) ----
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Thử quá nhiều lần, vui lòng đợi 15 phút." },
});
app.use("/api/login", authLimiter);
app.use("/api/register", authLimiter);
app.use("/api/me/password", authLimiter); // chống dò mật khẩu hiện tại

const api = express.Router();
api.use("/", require("./routes/auth"));
api.use("/services", require("./routes/services"));
api.use("/bookings", require("./routes/bookings"));
api.use("/applications", require("./routes/applications"));
api.use("/staff", require("./routes/staff"));
api.use("/admin", require("./routes/admin"));
api.get("/health", (_req, res) => res.json({ ok: true }));
api.use(notFound);
app.use("/api", api);

// ---- Phục vụ frontend ----
// Chặn /backend để không lộ source, .env, database qua web
app.use((req, res, next) => {
  if (/^\/backend(\/|$)/i.test(req.path)) return notFound(req, res);
  next();
});
// Ảnh do admin tải lên (nhóm dịch vụ)
app.use("/uploads", express.static(env.uploadsDir, { dotfiles: "ignore", index: false }));
app.use(express.static(env.frontendDir, { dotfiles: "ignore", index: "index.html" }));

app.use(errorHandler);

module.exports = app;
