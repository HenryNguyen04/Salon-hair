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

-- Nhóm dịch vụ (vd "Dịch vụ nhuộm màu")
CREATE TABLE IF NOT EXISTS services (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  description TEXT,
  image       TEXT,
  items       TEXT NOT NULL DEFAULT '[]', -- cột cũ, không còn dùng (xem service_items)
  is_active   INTEGER NOT NULL DEFAULT 1,
  sort_order  INTEGER NOT NULL DEFAULT 0
);

-- Dịch vụ con trong nhóm. Xoá nhóm thì xoá luôn dịch vụ con.
CREATE TABLE IF NOT EXISTS service_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id   INTEGER NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  price_type TEXT NOT NULL CHECK (price_type IN ('from','fixed','free')),
  price      INTEGER NOT NULL DEFAULT 0 CHECK (price >= 0)
);
CREATE INDEX IF NOT EXISTS idx_service_items_group ON service_items (group_id);

-- service_id = NULL khi nhóm dịch vụ đã bị xoá; service_name giữ tên lúc đặt để vẫn hiển thị được
CREATE TABLE IF NOT EXISTS bookings (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  service_id   INTEGER REFERENCES services(id) ON DELETE SET NULL,
  service_name TEXT,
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
  status     TEXT NOT NULL DEFAULT 'working' CHECK (status IN ('working','leave','paused')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Lịch làm việc theo tuần. day: 0 = Thứ 2 ... 6 = Chủ nhật; giờ là số nguyên (10 = 10:00)
CREATE TABLE IF NOT EXISTS staff_schedules (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id   INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  day        INTEGER NOT NULL CHECK (day BETWEEN 0 AND 6),
  start_hour INTEGER NOT NULL CHECK (start_hour BETWEEN 0 AND 23),
  end_hour   INTEGER NOT NULL CHECK (end_hour BETWEEN 1 AND 24 AND end_hour > start_hour)
);
CREATE INDEX IF NOT EXISTS idx_staff_schedules_staff ON staff_schedules (staff_id);
`);

// ---- Nâng cấp database cũ (tạo trước khi có quản lý dịch vụ / nhân sự) ----
const hasColumn = (table, col) =>
  db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col);

if (!hasColumn("services", "sort_order")) {
  db.exec("ALTER TABLE services ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0");
  db.exec("UPDATE services SET sort_order = id - 1");
}
if (!hasColumn("staff", "status")) {
  db.exec(`ALTER TABLE staff ADD COLUMN status TEXT NOT NULL DEFAULT 'working'
           CHECK (status IN ('working','leave','paused'))`);
}
// bookings cũ có service_id NOT NULL nên không xoá được nhóm dịch vụ -> dựng lại bảng
if (!hasColumn("bookings", "service_name")) {
  db.exec("PRAGMA foreign_keys = OFF");
  db.transaction(() => {
    db.exec(`
      CREATE TABLE bookings_new (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
        service_id   INTEGER REFERENCES services(id) ON DELETE SET NULL,
        service_name TEXT,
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
      INSERT INTO bookings_new (id, user_id, service_id, service_name, name, phone, email,
                                booking_date, booking_time, note, status, created_at)
        SELECT b.id, b.user_id, b.service_id, s.name, b.name, b.phone, b.email,
               b.booking_date, b.booking_time, b.note, b.status, b.created_at
        FROM bookings b LEFT JOIN services s ON s.id = b.service_id;
      DROP TABLE bookings;
      ALTER TABLE bookings_new RENAME TO bookings;
      CREATE INDEX IF NOT EXISTS idx_bookings_slot ON bookings (booking_date, booking_time);
    `);
  })();
  db.exec("PRAGMA foreign_keys = ON");
}

// Đặt lịch theo dịch vụ con + chọn nhân viên.
// service_item_id: id dịch vụ con khách chọn (service_id vẫn là nhóm, service_name là tên dịch vụ con lúc đặt).
if (!hasColumn("bookings", "service_item_id")) {
  db.exec("ALTER TABLE bookings ADD COLUMN service_item_id INTEGER REFERENCES service_items(id) ON DELETE SET NULL");
}
if (!hasColumn("bookings", "staff_id")) {
  db.exec("ALTER TABLE bookings ADD COLUMN staff_id INTEGER REFERENCES staff(id) ON DELETE SET NULL");
}
db.exec("CREATE INDEX IF NOT EXISTS idx_bookings_staff ON bookings (staff_id, booking_date)");
// Nhân viên được tạo từ hồ sơ ứng tuyển (admin bấm "Nhận")
if (!hasColumn("staff", "application_id")) {
  db.exec("ALTER TABLE staff ADD COLUMN application_id INTEGER REFERENCES applications(id) ON DELETE SET NULL");
}
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_application ON staff (application_id)");
// Hồ sơ đã nhận trước khi có tính năng này -> thêm vào danh sách nhân sự
db.exec(`INSERT INTO staff (name, role, application_id)
         SELECT a.name, a.position, a.id FROM applications a
         WHERE a.status = 'accepted' AND NOT EXISTS (SELECT 1 FROM staff s WHERE s.application_id = a.id)`);

// ---- Dữ liệu mẫu: 6 nhóm dịch vụ. Giá chỉ là giá mẫu, admin sửa lại trên trang Dịch vụ ----
// item: [tên, priceType, price]
const services = [
  { slug: "hair-color", name: "Dịch vụ nhuộm màu", image: "/img/hair-color.jpg",
    description: "Các dịch vụ nhuộm màu được cá nhân hóa, khéo léo tôn lên vẻ đẹp riêng",
    items: [["Nhuộm màu theo phong cách riêng", "from", 500000], ["Dặm chân tóc", "from", 350000],
            ["Nhuộm chuyển màu tự nhiên", "from", 800000], ["Phủ bóng, cân chỉnh màu tóc", "from", 400000],
            ["Sửa và điều chỉnh màu tóc", "from", 600000]] },
  { slug: "highlights", name: "Nhuộm Highlight", image: "/img/highlights.jpg",
    description: "Kỹ thuật nhuộm Highlight chuyên nghiệp, tạo hiệu ứng màu sắc tự nhiên",
    items: [["Highlight một phần tóc", "from", 500000], ["Highlight toàn bộ tóc", "from", 900000],
            ["Highlight tạo điểm nhấn quanh khuôn mặt", "from", 400000], ["Nhuộm màu vàng tùy chỉnh", "from", 700000],
            ["Highlight Balayage", "from", 1200000]] },
  { slug: "haircut", name: "Dịch vụ cắt tóc", image: "/img/haircut.png",
    description: "Cắt tóc chuyên nghiệp, tôn lên đường nét và phong cách riêng.",
    items: [["Cắt tóc nữ", "fixed", 150000], ["Cắt tóc nam", "fixed", 100000],
            ["Cắt tóc trẻ em", "fixed", 80000], ["Tư vấn và thiết kế kiểu tóc", "free", 0]] },
  { slug: "extensions", name: "Dịch vụ nối tóc", image: "/img/Extensions.jpg",
    description: "Dịch vụ nối tóc chuyên nghiệp, giúp bạn có được kiểu tóc như ý muốn.",
    items: [["Nối tóc bằng sợi", "from", 1500000], ["Nối tóc bằng lông", "from", 1500000],
            ["Nối tóc bằng keo", "from", 1800000], ["Nối tóc bằng phương pháp khâu", "from", 2000000],
            ["Bảo dưỡng và tháo tóc nối", "from", 300000]] },
  { slug: "styling", name: "Dịch vụ tạo kiểu", image: "/img/styling.webp",
    description: "Tạo kiểu tinh tế, phù hợp cho mọi dịp",
    items: [["Sấy tạo kiểu", "fixed", 100000], ["Uốn tóc", "from", 500000], ["Duỗi tóc", "from", 500000],
            ["Tạo kiểu cho sự kiện đặc biệt", "from", 300000], ["Tạo kiểu xoăn / gợn sóng", "from", 250000]] },
  { slug: "treatment", name: "Dịch vụ chăm sóc tóc", image: "/img/treatment.jpg",
    description: "Chăm sóc tóc chuyên sâu, giúp tóc khỏe mạnh và bóng mượt",
    items: [["Duỗi phục hồi Brazil", "from", 1000000], ["Hấp dưỡng chuyên sâu", "fixed", 200000],
            ["Điều trị phục hồi tóc", "from", 400000], ["Dưỡng bóng tóc", "fixed", 250000],
            ["Chăm sóc da đầu", "fixed", 200000]] },
];

// user_version đánh dấu đã seed, để nhóm admin đã xoá không bị tạo lại khi khởi động lại server
if (db.prepare("PRAGMA user_version").get().user_version < 1) {
  db.transaction(() => {
    const insertItem = db.prepare(
      "INSERT INTO service_items (group_id, name, price_type, price) VALUES (?, ?, ?, ?)"
    );
    if (!db.prepare("SELECT 1 FROM services LIMIT 1").get()) {
      const insertGroup = db.prepare(
        "INSERT INTO services (slug, name, description, image, sort_order) VALUES (?, ?, ?, ?, ?)"
      );
      services.forEach((s, i) => {
        const { lastInsertRowid } = insertGroup.run(s.slug, s.name, s.description, s.image, i);
        for (const [name, type, price] of s.items) insertItem.run(lastInsertRowid, name, type, price);
      });
    } else if (!db.prepare("SELECT 1 FROM service_items LIMIT 1").get()) {
      // Database cũ: chuyển cột JSON items (chỉ có tên) sang service_items, lấy giá mẫu nếu khớp tên
      const sample = new Map(services.flatMap((s) => s.items.map((it) => [it[0], it])));
      for (const g of db.prepare("SELECT id, items FROM services").all()) {
        let names = [];
        try { names = JSON.parse(g.items); } catch {}
        for (const name of names) {
          const [, type, price] = sample.get(name) || [name, "from", 100000];
          insertItem.run(g.id, name, type, price);
        }
      }
    }
  })();
  db.exec("PRAGMA user_version = 1");
}

// Admin mặc định
if (!db.prepare("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1").get()) {
  db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')")
    .run("Quản trị viên", env.adminEmail, bcrypt.hashSync(env.adminPassword, 10));
  console.log(`[seed] Đã tạo admin: ${env.adminEmail}`);
}

module.exports = db;
