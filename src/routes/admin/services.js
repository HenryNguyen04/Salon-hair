// /api/admin/services/... (requireAdmin đã gắn ở routes/admin/index.js)
const router = require("express").Router();
const db = require("../../config/db");
const { listGroups, getGroup, itemDto } = require("../../lib/catalog");
const { parseGroupForm, checkImage, removeImage } = require("../../lib/upload");
const { str, bad } = require("../../middleware/validate");
const { HttpError } = require("../../middleware/errorHandler");

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PRICE_TYPES = ["from", "fixed", "free"];
const notFound = (what) => new HttpError(404, `Không tìm thấy ${what}.`);
const slugTaken = () => new HttpError(409, "Mã nhóm (slug) này đã được dùng.");
const isUniqueError = (err) => /UNIQUE constraint failed/i.test(String(err && err.message));

// Đọc + kiểm tra trường của nhóm. old = nhóm hiện tại khi sửa: trường không gửi thì giữ giá trị cũ.
function readGroup(body = {}, old) {
  const has = (k) => body[k] !== undefined;
  const name = has("name") ? str(body.name) : old?.name;
  const slug = has("slug") ? str(body.slug) : old?.slug;
  const description = has("description") ? str(body.description) : old?.description || "";
  const sortRaw = has("sortOrder") ? str(String(body.sortOrder)) : undefined;
  const activeRaw = has("isActive") ? str(String(body.isActive)) : undefined;

  if (!name) throw bad("Vui lòng nhập tên nhóm.");
  if (name.length > 100) throw bad("Tên nhóm tối đa 100 ký tự.");
  if (!slug) throw bad("Vui lòng nhập mã nhóm (slug).");
  if (slug.length > 60) throw bad("Mã nhóm tối đa 60 ký tự.");
  if (!SLUG_RE.test(slug)) throw bad("Mã nhóm chỉ gồm chữ thường không dấu, số và dấu gạch ngang.");
  if (description.length > 500) throw bad("Mô tả tối đa 500 ký tự.");

  let sortOrder = old ? old.sortOrder : 0;
  if (sortRaw !== undefined && sortRaw !== "") {
    if (!/^-?\d+$/.test(sortRaw)) throw bad("Thứ tự hiển thị phải là số nguyên.");
    sortOrder = Number(sortRaw);
  }
  let isActive = old ? old.isActive : true;
  if (activeRaw !== undefined) {
    if (activeRaw !== "true" && activeRaw !== "false") throw bad('isActive phải là "true" hoặc "false".');
    isActive = activeRaw === "true";
  }
  return { name, slug, description, sortOrder, isActive };
}

function readItem(body = {}, old) {
  const has = (k) => body[k] !== undefined;
  const name = has("name") ? str(body.name) : old?.name;
  const priceType = has("priceType") ? str(body.priceType) : old?.priceType;
  if (!name) throw bad("Vui lòng nhập tên dịch vụ.");
  if (name.length > 150) throw bad("Tên dịch vụ tối đa 150 ký tự.");
  if (!PRICE_TYPES.includes(priceType)) throw bad("Kiểu giá phải là from, fixed hoặc free.");

  if (priceType === "free") return { name, priceType, price: 0 }; // miễn phí: luôn lưu 0
  const price = has("price") ? Number(body.price) : old?.price;
  if (!Number.isSafeInteger(price) || price <= 0) throw bad("Giá phải là số nguyên lớn hơn 0.");
  return { name, priceType, price };
}

const slugUsed = (slug, exceptId = 0) =>
  !!db.prepare("SELECT 1 FROM services WHERE slug = ? AND id != ?").get(slug, exceptId);

// GET /api/admin/services -> { groups } (gồm cả nhóm ẩn)
router.get("/", (_req, res) => {
  res.json({ groups: listGroups({ onlyActive: false }) });
});

// POST /api/admin/services/groups (multipart)
router.post("/groups", parseGroupForm, (req, res, next) => {
  let image = null;
  try {
    const g = readGroup(req.body);
    image = checkImage(req.file);
    if (slugUsed(g.slug)) throw slugTaken();
    if (image) image.save();
    const info = db
      .prepare(
        `INSERT INTO services (slug, name, description, image, is_active, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(g.slug, g.name, g.description || null, image ? image.url : null, g.isActive ? 1 : 0, g.sortOrder);
    res.status(201).json({ group: getGroup(Number(info.lastInsertRowid)) });
  } catch (err) {
    if (image) removeImage(image.url);
    next(isUniqueError(err) ? slugTaken() : err);
  }
});

// PUT /api/admin/services/groups/:id (multipart). Không gửi image -> giữ ảnh cũ.
router.put("/groups/:id", parseGroupForm, (req, res, next) => {
  let image = null;
  try {
    const old = getGroup(req.params.id);
    if (!old) throw notFound("nhóm dịch vụ");
    const g = readGroup(req.body, old);
    image = checkImage(req.file);
    if (slugUsed(g.slug, old.id)) throw slugTaken();
    if (image) image.save();
    db.prepare(
      `UPDATE services SET slug = ?, name = ?, description = ?, image = ?, is_active = ?, sort_order = ?
       WHERE id = ?`,
    ).run(
      g.slug, g.name, g.description || null, image ? image.url : old.image || null,
      g.isActive ? 1 : 0, g.sortOrder, old.id,
    );
    if (image) removeImage(old.image); // đã thay ảnh -> xoá file cũ
    res.json({ group: getGroup(old.id) });
  } catch (err) {
    if (image) removeImage(image.url);
    next(isUniqueError(err) ? slugTaken() : err);
  }
});

// DELETE /api/admin/services/groups/:id -> xoá luôn dịch vụ con (ON DELETE CASCADE)
// Lịch hẹn cũ của nhóm vẫn giữ, service_id thành NULL và hiển thị bằng service_name.
router.delete("/groups/:id", (req, res, next) => {
  const old = db.prepare("SELECT id, image FROM services WHERE id = ?").get(req.params.id);
  if (!old) return next(notFound("nhóm dịch vụ"));
  db.prepare("DELETE FROM services WHERE id = ?").run(old.id);
  removeImage(old.image);
  res.json({ message: "Đã xoá nhóm dịch vụ." });
});

// POST /api/admin/services/groups/:id/items  { name, priceType, price }
router.post("/groups/:id/items", (req, res, next) => {
  try {
    if (!db.prepare("SELECT 1 FROM services WHERE id = ?").get(req.params.id))
      throw notFound("nhóm dịch vụ");
    const it = readItem(req.body);
    const info = db
      .prepare("INSERT INTO service_items (group_id, name, price_type, price) VALUES (?, ?, ?, ?)")
      .run(req.params.id, it.name, it.priceType, it.price);
    const row = db.prepare("SELECT * FROM service_items WHERE id = ?").get(Number(info.lastInsertRowid));
    res.status(201).json({ item: itemDto(row) });
  } catch (err) {
    next(err);
  }
});

// PUT /api/admin/services/items/:id  { name, priceType, price }
router.put("/items/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM service_items WHERE id = ?").get(req.params.id);
    if (!row) throw notFound("dịch vụ");
    const it = readItem(req.body, itemDto(row));
    db.prepare("UPDATE service_items SET name = ?, price_type = ?, price = ? WHERE id = ?")
      .run(it.name, it.priceType, it.price, row.id);
    res.json({ item: itemDto(db.prepare("SELECT * FROM service_items WHERE id = ?").get(row.id)) });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/admin/services/items/:id
router.delete("/items/:id", (req, res, next) => {
  const info = db.prepare("DELETE FROM service_items WHERE id = ?").run(req.params.id);
  if (!info.changes) return next(notFound("dịch vụ"));
  res.json({ message: "Đã xoá dịch vụ." });
});

module.exports = router;
