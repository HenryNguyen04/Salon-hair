// /api/admin/staff (requireAdmin đã gắn ở routes/admin/index.js)
const router = require("express").Router();
const db = require("../../config/db");
const { str, bad } = require("../../middleware/validate");
const { HttpError } = require("../../middleware/errorHandler");

const STATUSES = ["working", "leave", "paused"];
const MAX_SHIFTS = 7 * 24;

function schedulesByStaff() {
  const map = new Map();
  const rows = db
    .prepare("SELECT staff_id, day, start_hour, end_hour FROM staff_schedules ORDER BY day, start_hour")
    .all();
  for (const r of rows) {
    if (!map.has(r.staff_id)) map.set(r.staff_id, []);
    map.get(r.staff_id).push({ day: r.day, start: r.start_hour, end: r.end_hour });
  }
  return map;
}

const toDto = (s, schedule = []) => ({ id: s.id, name: s.name, role: s.role, status: s.status, schedule });

function getStaff(id) {
  const s = db.prepare("SELECT id, name, role, status FROM staff WHERE id = ?").get(id);
  if (!s) return null;
  const schedule = db
    .prepare("SELECT day, start_hour AS start, end_hour AS end FROM staff_schedules WHERE staff_id = ? ORDER BY day, start_hour")
    .all(id)
    .map((r) => ({ day: r.day, start: r.start, end: r.end }));
  return toDto(s, schedule);
}

// schedule: [{ day: 0..6 (0 = Thứ 2), start: 0..23, end: 1..24 }], các ca cùng ngày không được chồng nhau
function readSchedule(raw) {
  if (!Array.isArray(raw)) throw bad("Lịch làm việc phải là một danh sách.");
  if (raw.length > MAX_SHIFTS) throw bad("Lịch làm việc có quá nhiều ca.");
  const shifts = raw.map((x) => {
    const day = Number(x && x.day);
    const start = Number(x && x.start);
    const end = Number(x && x.end);
    if (!Number.isInteger(day) || day < 0 || day > 6) throw bad("Ngày trong lịch phải từ 0 (Thứ 2) đến 6 (Chủ nhật).");
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > 24 || start >= end)
      throw bad("Giờ bắt đầu và kết thúc phải là số nguyên từ 0 đến 24, giờ bắt đầu nhỏ hơn giờ kết thúc.");
    return { day, start, end };
  });
  shifts.sort((a, b) => a.day - b.day || a.start - b.start);
  for (let i = 1; i < shifts.length; i++) {
    if (shifts[i].day === shifts[i - 1].day && shifts[i].start < shifts[i - 1].end)
      throw bad("Các ca làm việc trong cùng một ngày bị trùng giờ.");
  }
  return shifts;
}

// GET /api/admin/staff -> { staff: [{ id, name, role, status, schedule }] }
router.get("/", (_req, res) => {
  const schedules = schedulesByStaff();
  const staff = db.prepare("SELECT id, name, role, status FROM staff ORDER BY id").all();
  res.json({ staff: staff.map((s) => toDto(s, schedules.get(s.id))) });
});

// PATCH /api/admin/staff/:id  { status?, schedule? } -> { staff }
router.patch("/:id", (req, res, next) => {
  try {
    const body = req.body || {};
    if (body.status === undefined && body.schedule === undefined)
      throw bad("Không có thông tin nào để cập nhật.");
    const status = body.status === undefined ? undefined : str(body.status);
    if (status !== undefined && !STATUSES.includes(status))
      throw bad(`Trạng thái phải là: ${STATUSES.join(", ")}.`);
    const schedule = body.schedule === undefined ? undefined : readSchedule(body.schedule);

    db.transaction(() => {
      if (!db.prepare("SELECT 1 FROM staff WHERE id = ?").get(req.params.id))
        throw new HttpError(404, "Không tìm thấy nhân viên.");
      if (status !== undefined)
        db.prepare("UPDATE staff SET status = ? WHERE id = ?").run(status, req.params.id);
      if (schedule !== undefined) {
        db.prepare("DELETE FROM staff_schedules WHERE staff_id = ?").run(req.params.id);
        const ins = db.prepare(
          "INSERT INTO staff_schedules (staff_id, day, start_hour, end_hour) VALUES (?, ?, ?, ?)",
        );
        for (const s of schedule) ins.run(req.params.id, s.day, s.start, s.end);
      }
    })();
    res.json({ message: "Đã cập nhật nhân viên.", staff: getStaff(req.params.id) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
