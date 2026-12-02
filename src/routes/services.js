const router = require("express").Router();
const db = require("../config/db");
const { HttpError } = require("../middleware/errorHandler");

const toDto = (s) => ({
  id: s.id, slug: s.slug, name: s.name, description: s.description, image: s.image,
  items: JSON.parse(s.items),
});

// GET /api/services
router.get("/", (_req, res) => {
  const rows = db.prepare("SELECT * FROM services WHERE is_active = 1 ORDER BY id").all();
  res.json({ services: rows.map(toDto) });
});

// GET /api/services/:id
router.get("/:id", (req, res, next) => {
  const row = db.prepare("SELECT * FROM services WHERE id = ? AND is_active = 1").get(req.params.id);
  if (!row) return next(new HttpError(404, "Không tìm thấy dịch vụ."));
  res.json({ service: toDto(row) });
});

module.exports = router;
