const router = require("express").Router();
const db = require("../config/db");
const env = require("../config/env");
const { requireAdmin } = require("../middleware/auth");
const { PHONE_RE, EMAIL_RE, str, bad, cleanPhone } = require("../middleware/validate");
const { HttpError } = require("../middleware/errorHandler");

// Khớp giá trị radio/checkbox trong Html/career.html
const POSITIONS = ["Stylist", "Phụ tá Stylist", "Lễ tân"];
const WORK_TYPES = ["Toàn thời gian", "Bán thời gian"];
const STATUSES = ["new", "reviewed", "accepted", "rejected"];

const toDto = (r) => ({
  id: r.id, name: r.name, address: r.address, city: r.city, phone: r.phone, email: r.email,
  social: r.social, position: r.position, types: JSON.parse(r.work_types),
  status: r.status, createdAt: r.created_at,
});

// POST /api/applications
router.post("/", (req, res, next) => {
  try {
    const name = str(req.body.name);
    const address = str(req.body.address);
    const city = str(req.body.city);
    const phone = cleanPhone(req.body.phone);
    const email = str(req.body.email).toLowerCase();
    const social = str(req.body.social).slice(0, 200);
    const position = str(req.body.position);
    const types = Array.isArray(req.body.types) ? [...new Set(req.body.types.map(str))] : [];

    if (!name || !address || !city || !phone || !email) throw bad("Vui lòng điền đầy đủ các mục có dấu *.");
    if (!PHONE_RE.test(phone)) throw bad("Số điện thoại cần có 10 chữ số và bắt đầu bằng 0.");
    if (!EMAIL_RE.test(email)) throw bad("Email chưa đúng định dạng.");
    if (!POSITIONS.includes(position)) throw bad("Vui lòng chọn vị trí ứng tuyển.");
    if (types.length === 0 || !types.every((t) => WORK_TYPES.includes(t))) throw bad("Vui lòng chọn hình thức làm việc.");

    db.prepare(`INSERT INTO applications (name, address, city, phone, email, social, position, work_types)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(name, address, city, phone, email, social || null, position, JSON.stringify(types));

    res.status(201).json({ message: "Đã nhận hồ sơ. Chúng tôi sẽ liên hệ bạn sớm." });
  } catch (err) {
    next(err);
  }
});

// ---- Admin ----
router.get("/", requireAdmin, (req, res) => {
  const status = str(req.query.status);
  const rows = STATUSES.includes(status)
    ? db.prepare("SELECT * FROM applications WHERE status = ? ORDER BY id DESC").all(status)
    : db.prepare("SELECT * FROM applications ORDER BY id DESC").all();
  res.json({ applications: rows.map(toDto) });
});

router.patch("/:id/status", requireAdmin, (req, res, next) => {
  const status = str(req.body.status);
  if (!STATUSES.includes(status)) return next(bad(`Trạng thái phải là: ${STATUSES.join(", ")}.`));
  let staff = null;
  try {
    db.transaction(() => {
      const app = db.prepare("SELECT * FROM applications WHERE id = ?").get(req.params.id);
      if (!app) throw new HttpError(404, "Không tìm thấy hồ sơ.");
      db.prepare("UPDATE applications SET status = ? WHERE id = ?").run(status, app.id);

      const linked = db.prepare("SELECT id FROM staff WHERE application_id = ?").get(app.id);
      if (status === "accepted" && !linked) {
        // Nhận hồ sơ -> thêm vào danh sách nhân sự (trạng thái working, chưa có lịch làm)
        const { n } = db.prepare("SELECT COUNT(*) AS n FROM staff").get();
        if (n >= env.maxStaff)
          throw new HttpError(409, `Đã đủ ${env.maxStaff} nhân viên, không thể nhận thêm.`);
        const info = db
          .prepare("INSERT INTO staff (name, role, application_id) VALUES (?, ?, ?)")
          .run(app.name, app.position, app.id);
        staff = { id: Number(info.lastInsertRowid), name: app.name, role: app.position, status: "working", schedule: [] };
      } else if (status !== "accepted" && linked) {
        // Bỏ nhận: xoá nhân viên vừa tạo nếu chưa có lịch hẹn nào, có rồi thì giữ lại
        const used = db.prepare("SELECT 1 FROM bookings WHERE staff_id = ? LIMIT 1").get(linked.id);
        if (!used) db.prepare("DELETE FROM staff WHERE id = ?").run(linked.id);
      }
    })();
  } catch (err) {
    return next(err);
  }
  res.json({ message: "Đã cập nhật trạng thái.", ...(staff ? { staff } : {}) });
});

router.delete("/:id", requireAdmin, (req, res, next) => {
  const info = db.prepare("DELETE FROM applications WHERE id = ?").run(req.params.id);
  if (!info.changes) return next(new HttpError(404, "Không tìm thấy hồ sơ."));
  res.json({ message: "Đã xoá hồ sơ." });
});

module.exports = router;
