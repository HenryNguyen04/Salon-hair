const router = require("express").Router();
const db = require("../config/db");
const env = require("../config/env");
const { requireAdmin } = require("../middleware/auth");
const { str, bad } = require("../middleware/validate");
const { HttpError } = require("../middleware/errorHandler");
const { SLOTS, isValidDate } = require("../lib/time");
const { availableStaff, bookedTimes, shiftsOn, inShift } = require("../lib/staff");

// ---- Công khai: dùng cho trang Đặt lịch ----
function readDate(req) {
  const date = str(req.query.date);
  if (!isValidDate(date)) throw bad("Ngày không hợp lệ (định dạng YYYY-MM-DD).");
  return date;
}

// GET /api/staff/available?date=YYYY-MM-DD -> { staff: [{ id, name, role }] }
// Nhân viên status = working và có ca làm trong ngày đó
router.get("/available", (req, res, next) => {
  try {
    res.json({ staff: availableStaff(readDate(req)) });
  } catch (err) {
    next(err);
  }
});

// GET /api/staff/:id/busy?date=YYYY-MM-DD -> { busy: ["12:00", "12:30"] }
// Giờ đã có lịch chưa huỷ, cộng các khung giờ nằm ngoài ca làm (để FE khoá luôn)
router.get("/:id/busy", (req, res, next) => {
  try {
    const date = readDate(req);
    const st = db.prepare("SELECT id, status FROM staff WHERE id = ?").get(req.params.id);
    if (!st) throw new HttpError(404, "Không tìm thấy nhân viên.");
    const booked = new Set(bookedTimes(st.id, date));
    const shifts = st.status === "working" ? shiftsOn(st.id, date) : [];
    const busy = SLOTS.filter((t) => booked.has(t) || !inShift(shifts, t));
    res.json({ busy });
  } catch (err) {
    next(err);
  }
});

// ---- Admin: system.html là trang quản lý nội bộ ----
router.use(requireAdmin);

// GET /api/staff -> { staffs, max }
router.get("/", (_req, res) => {
  res.json({ staffs: db.prepare("SELECT id, name, role, status FROM staff ORDER BY id").all(), max: env.maxStaff });
});

// POST /api/staff  { name, role }
router.post("/", (req, res, next) => {
  try {
    const name = str(req.body.name);
    const role = str(req.body.role);
    if (!name || !role) throw bad("Vui lòng nhập đầy đủ tên và vị trí.");
    if (name.length > 100 || role.length > 100) throw bad("Tên hoặc chức vụ quá dài.");

    const create = db.transaction(() => {
      const { n } = db.prepare("SELECT COUNT(*) AS n FROM staff").get();
      if (n >= env.maxStaff) throw new HttpError(409, `Chỉ được tối đa ${env.maxStaff} nhân viên!`);
      return db.prepare("INSERT INTO staff (name, role) VALUES (?, ?)").run(name, role);
    });
    const info = create();
    res.status(201).json({ staff: { id: Number(info.lastInsertRowid), name, role, status: "working", schedule: [] } });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/staff/:id
router.delete("/:id", (req, res, next) => {
  const info = db.prepare("DELETE FROM staff WHERE id = ?").run(req.params.id);
  if (!info.changes) return next(new HttpError(404, "Không tìm thấy nhân viên."));
  res.json({ message: "Đã xoá nhân viên." });
});

module.exports = router;
