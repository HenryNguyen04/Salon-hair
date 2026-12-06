const router = require("express").Router();
const { listGroups, getGroup } = require("../lib/catalog");
const { HttpError } = require("../middleware/errorHandler");

// GET /api/services/catalog -> { groups } (chỉ nhóm đang hiển thị) - dùng cho trang Dịch vụ
router.get("/catalog", (_req, res) => {
  res.json({ groups: listGroups({ onlyActive: true }) });
});

// GET /api/services -> { services } - dùng cho trang Đặt lịch (id + slug + name của nhóm)
router.get("/", (_req, res) => {
  res.json({ services: listGroups({ onlyActive: true }) });
});

// GET /api/services/:id
router.get("/:id", (req, res, next) => {
  const group = getGroup(req.params.id);
  if (!group || !group.isActive) return next(new HttpError(404, "Không tìm thấy dịch vụ."));
  res.json({ service: group });
});

module.exports = router;
