// Mọi route /api/admin/... đều kiểm tra quyền admin ở server: chưa đăng nhập -> 401, không phải admin -> 403
const router = require("express").Router();
const { requireAdmin } = require("../../middleware/auth");

router.use(requireAdmin);
router.use("/services", require("./services"));
router.use("/staff", require("./staff"));

module.exports = router;
