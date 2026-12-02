const path = require("path");
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite"); // có sẵn trong Node 22.13+, không cần biên dịch
const bcrypt = require("bcryptjs");
const env = require("./env");

const dataDir = path.resolve(__dirname, "../../data");
fs.mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(path.join(dataDir, "salon.db"));
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");

// Giúp dùng db.transaction(fn) giống better-sqlite3
db.transaction = (fn) => (...args) => {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn(...args);
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
};

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  phone         TEXT,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','admin')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS services (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  description TEXT,
  image       TEXT,
  items       TEXT NOT NULL DEFAULT '[]',
  is_active   INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS bookings (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  service_id   INTEGER NOT NULL REFERENCES services(id),
  name         TEXT NOT NULL,
  phone        TEXT NOT NULL,
  email        TEXT,
  booking_date TEXT NOT NULL,
  booking_time TEXT NOT NULL,
  note         TEXT,
  status       TEXT NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending','confirmed','completed','cancelled')),
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_bookings_slot ON bookings (booking_date, booking_time);

CREATE TABLE IF NOT EXISTS applications (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  address    TEXT NOT NULL,
  city       TEXT NOT NULL,
  phone      TEXT NOT NULL,
  email      TEXT NOT NULL,
  social     TEXT,
  position   TEXT NOT NULL,
  work_types TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','reviewed','accepted','rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS staff (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  role       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

// Dữ liệu mẫu: 6 dịch vụ khớp Html/service.html
const services = [
  { slug: "hair-color", name: "Dịch vụ nhuộm màu", image: "/img/hair-color.jpg",
    description: "Các dịch vụ nhuộm màu được cá nhân hóa, khéo léo tôn lên vẻ đẹp riêng",
    items: ["Nhuộm màu theo phong cách riêng", "Dặm chân tóc", "Nhuộm chuyển màu tự nhiên", "Phủ bóng, cân chỉnh màu tóc", "Sửa và điều chỉnh màu tóc"] },
  { slug: "highlights", name: "Nhuộm Highlight", image: "/img/highlights.jpg",
    description: "Kỹ thuật nhuộm Highlight chuyên nghiệp, tạo hiệu ứng màu sắc tự nhiên",
    items: ["Highlight một phần tóc", "Highlight toàn bộ tóc", "Highlight tạo điểm nhấn quanh khuôn mặt", "Nhuộm màu vàng tùy chỉnh", "Highlight Balayage"] },
  { slug: "haircut", name: "Dịch vụ cắt tóc", image: "/img/haircut.png",
    description: "Cắt tóc chuyên nghiệp, tôn lên đường nét và phong cách riêng.",
    items: ["Cắt tóc nữ", "Cắt tóc nam", "Cắt tóc trẻ em", "Tư vấn và thiết kế kiểu tóc"] },
  { slug: "extensions", name: "Dịch vụ nối tóc", image: "/img/Extensions.jpg",
    description: "Dịch vụ nối tóc chuyên nghiệp, giúp bạn có được kiểu tóc như ý muốn.",
    items: ["Nối tóc bằng sợi", "Nối tóc bằng lông", "Nối tóc bằng keo", "Nối tóc bằng phương pháp khâu", "Bảo dưỡng và tháo tóc nối"] },
  { slug: "styling", name: "Dịch vụ tạo kiểu", image: "/img/styling.webp",
    description: "Tạo kiểu tinh tế, phù hợp cho mọi dịp",
    items: ["Sấy tạo kiểu", "Uốn tóc", "Duỗi tóc", "Tạo kiểu cho sự kiện đặc biệt", "Tạo kiểu xoăn / gợn sóng"] },
  { slug: "treatment", name: "Dịch vụ chăm sóc tóc", image: "/img/treatment.jpg",
    description: "Chăm sóc tóc chuyên sâu, giúp tóc khỏe mạnh và bóng mượt",
    items: ["Duỗi phục hồi Brazil", "Hấp dưỡng chuyên sâu", "Điều trị phục hồi tóc", "Dưỡng bóng tóc", "Chăm sóc da đầu"] },
];
const insertService = db.prepare(
  `INSERT OR IGNORE INTO services (slug, name, description, image, items) VALUES (@slug, @name, @description, @image, @items)`
);
for (const s of services) insertService.run({ ...s, items: JSON.stringify(s.items) });

// Admin mặc định
if (!db.prepare("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1").get()) {
  db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')")
    .run("Quản trị viên", env.adminEmail, bcrypt.hashSync(env.adminPassword, 10));
  console.log(`[seed] Đã tạo admin: ${env.adminEmail}`);
}

module.exports = db;
