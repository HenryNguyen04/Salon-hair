require("dotenv").config();
const path = require("path");

const isProd = process.env.NODE_ENV === "production";

if (isProd && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  throw new Error("JWT_SECRET phải có ít nhất 32 ký tự khi chạy production.");
}

module.exports = {
  isProd,
  port: Number(process.env.PORT) || 3000,
  jwtSecret: process.env.JWT_SECRET || "dev-only-secret-khong-dung-o-production",
  frontendDir: path.resolve(__dirname, "../..", process.env.FRONTEND_DIR || "frontend"),
  uploadsDir: path.resolve(__dirname, "../..", process.env.UPLOADS_DIR || "uploads"),
  adminEmail: (process.env.ADMIN_EMAIL || "admin@mpleafsalon.com").toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || "Admin@123456",
  maxBookingsPerSlot: Number(process.env.MAX_BOOKINGS_PER_SLOT) || 3,
  maxStaff: 10, // khớp MAX_STAFF trong js/staff.js
};
