const router = require("express").Router();
const db = require("../config/db");
const env = require("../config/env");
const { requireAdmin } = require("../middleware/auth");
const { str, bad } = require("../middleware/validate");
const { HttpError } = require("../middleware/errorHandler");

// system.html là trang quản lý nội bộ nên toàn bộ route staff yêu cầu admin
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
