const router = require("express").Router();
const db = require("../config/db");
const env = require("../config/env");
const {
  optionalAuth,
  requireAuth,
  requireAdmin,
} = require("../middleware/auth");
const {
  PHONE_RE,
  EMAIL_RE,
  str,
  bad,
  cleanPhone,
} = require("../middleware/validate");
const { HttpError } = require("../middleware/errorHandler");

// Giờ mở cửa theo footer FE: 10:00 - 18:00, mỗi lịch 30 phút (slot cuối 17:30)
const SLOTS = [];
for (let m = 10 * 60; m < 18 * 60; m += 30) {
  SLOTS.push(
    `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`,
  );
}
const STATUSES = ["pending", "confirmed", "completed", "cancelled"];
// Luồng trạng thái hợp lệ (khớp các nút trên admin.html).
// completed và cancelled là trạng thái cuối: không mở lại được, tránh vượt số chỗ của khung giờ.
const TRANSITIONS = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};
const STATUS_VI = {
  pending: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  completed: "Đã hoàn thành",
  cancelled: "Đã huỷ",
};

// "Bây giờ" theo giờ Việt Nam, không phụ thuộc múi giờ server
function nowVN() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    time: `${p.hour}:${p.minute}`,
  };
}

function isValidDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function countsByTime(date) {
  const rows = db
    .prepare(
      `SELECT booking_time, COUNT(*) AS n FROM bookings
              WHERE booking_date = ? AND status != 'cancelled' GROUP BY booking_time`,
    )
    .all(date);
  return Object.fromEntries(rows.map((r) => [r.booking_time, r.n]));
}

const SELECT_BOOKING = `
  SELECT b.id, b.name, b.phone, b.email, b.booking_date AS date, b.booking_time AS time,
         b.note, b.status, b.created_at AS createdAt,
         b.service_id AS serviceId, COALESCE(s.name, b.service_name) AS serviceName, s.slug AS serviceSlug
  FROM bookings b LEFT JOIN services s ON s.id = b.service_id`;

// GET /api/bookings/availability?date=YYYY-MM-DD
router.get("/availability", (req, res, next) => {
  const date = str(req.query.date);
  if (!isValidDate(date))
    return next(bad("Ngày không hợp lệ (định dạng YYYY-MM-DD)."));
  const now = nowVN();
  if (date < now.date) return next(bad("Không thể đặt lịch trong quá khứ."));

  const counts = countsByTime(date);
  const slots = SLOTS.map((time) => {
    const left = env.maxBookingsPerSlot - (counts[time] || 0);
    const passed = date === now.date && time <= now.time;
    return { time, available: !passed && left > 0, left: Math.max(left, 0) };
  });
  res.json({ date, slots });
});

// POST /api/bookings  { name, phone, email?, serviceId, date, time, note? }
// Khách chưa đăng nhập vẫn đặt được; đã đăng nhập thì gắn lịch vào tài khoản.
router.post("/", optionalAuth, (req, res, next) => {
  try {
    const name = str(req.body.name);
    const phone = cleanPhone(req.body.phone);
    const email = str(req.body.email).toLowerCase();
    const serviceId = Number(req.body.serviceId);
    const date = str(req.body.date);
    const time = str(req.body.time);
    const note = str(req.body.note).slice(0, 500);

    if (!name) throw bad("Vui lòng nhập họ và tên.");
    if (name.length > 100) throw bad("Họ và tên quá dài.");
    if (!PHONE_RE.test(phone))
      throw bad("Số điện thoại cần có 10 chữ số và bắt đầu bằng 0.");
    if (email && !EMAIL_RE.test(email)) throw bad("Email chưa đúng định dạng.");
    if (!Number.isInteger(serviceId)) throw bad("Vui lòng chọn dịch vụ.");
    if (!isValidDate(date)) throw bad("Ngày không hợp lệ.");
    if (!SLOTS.includes(time))
      throw bad("Giờ hẹn phải nằm trong 10:00 - 17:30, cách nhau 30 phút.");

    const now = nowVN();
    if (date < now.date || (date === now.date && time <= now.time))
      throw bad("Không thể đặt lịch trong quá khứ.");
    const service = db
      .prepare("SELECT name FROM services WHERE id = ? AND is_active = 1")
      .get(serviceId);
    if (!service) throw bad("Dịch vụ không tồn tại.");

    // Transaction để 2 người đặt cùng lúc không vượt quá số chỗ
    const create = db.transaction(() => {
      const { n } = db
        .prepare(
          `SELECT COUNT(*) AS n FROM bookings
                  WHERE booking_date = ? AND booking_time = ? AND status != 'cancelled'`,
        )
        .get(date, time);
      if (n >= env.maxBookingsPerSlot)
        throw new HttpError(
          409,
          "Khung giờ này đã kín, vui lòng chọn giờ khác.",
        );
      return db
        .prepare(
          `INSERT INTO bookings (user_id, service_id, service_name, name, phone, email, booking_date, booking_time, note)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          req.user ? req.user.id : null,
          serviceId,
          service.name,
          name,
          phone,
          email || null,
          date,
          time,
          note || null,
        );
    });

    const info = create();
    const booking = db
      .prepare(`${SELECT_BOOKING} WHERE b.id = ?`)
      .get(Number(info.lastInsertRowid));
    res
      .status(201)
      .json({
        message: "Đặt lịch thành công. Maple Leaf sẽ liên hệ xác nhận với bạn.",
        booking,
      });
  } catch (err) {
    next(err);
  }
});

// GET /api/bookings/me
router.get("/me", requireAuth, (req, res) => {
  const bookings = db
    .prepare(
      `${SELECT_BOOKING} WHERE b.user_id = ? ORDER BY b.booking_date DESC, b.booking_time DESC`,
    )
    .all(req.user.id);
  res.json({ bookings });
});

// PATCH /api/bookings/:id/cancel
router.patch("/:id/cancel", requireAuth, (req, res, next) => {
  const row = db
    .prepare("SELECT * FROM bookings WHERE id = ?")
    .get(req.params.id);
  if (!row || row.user_id !== req.user.id)
    return next(new HttpError(404, "Không tìm thấy lịch hẹn."));
  if (!["pending", "confirmed"].includes(row.status))
    return next(bad("Lịch hẹn này không thể huỷ."));
  db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(
    row.id,
  );
  res.json({ message: "Đã huỷ lịch hẹn." });
});

// ---- Admin ----
// GET /api/bookings?status=&date=
router.get("/", requireAdmin, (req, res) => {
  const where = [];
  const args = [];
  if (STATUSES.includes(req.query.status)) {
    where.push("b.status = ?");
    args.push(req.query.status);
  }
  if (isValidDate(str(req.query.date))) {
    where.push("b.booking_date = ?");
    args.push(str(req.query.date));
  }
  const sql = `${SELECT_BOOKING} ${where.length ? "WHERE " + where.join(" AND ") : ""}
               ORDER BY b.booking_date DESC, b.booking_time DESC`;
  res.json({ bookings: db.prepare(sql).all(...args) });
});

// PATCH /api/bookings/:id/status  { status }
router.patch("/:id/status", requireAdmin, (req, res, next) => {
  const status = str(req.body.status);
  if (!STATUSES.includes(status))
    return next(bad(`Trạng thái phải là: ${STATUSES.join(", ")}.`));
  try {
    // Đọc + ghi trong cùng transaction để 2 thao tác đồng thời không vượt luồng
    db.transaction(() => {
      const row = db
        .prepare("SELECT status FROM bookings WHERE id = ?")
        .get(req.params.id);
      if (!row) throw new HttpError(404, "Không tìm thấy lịch hẹn.");
      if (row.status === status) return; // không đổi gì
      if (!TRANSITIONS[row.status].includes(status))
        throw new HttpError(
          409,
          `Không thể chuyển lịch từ "${STATUS_VI[row.status]}" sang "${STATUS_VI[status]}".`,
        );
      db.prepare("UPDATE bookings SET status = ? WHERE id = ?").run(
        status,
        req.params.id,
      );
    })();
  } catch (err) {
    return next(err);
  }
  res.json({
    message: "Đã cập nhật trạng thái.",
    booking: db.prepare(`${SELECT_BOOKING} WHERE b.id = ?`).get(req.params.id),
  });
});

module.exports = router;
