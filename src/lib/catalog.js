// Đọc nhóm dịch vụ + dịch vụ con, dùng chung cho route công khai và route admin
const db = require("../config/db");

const itemDto = (r) => ({ id: r.id, name: r.name, priceType: r.price_type, price: r.price });

const groupDto = (g, items = []) => ({
  id: g.id,
  name: g.name,
  slug: g.slug,
  description: g.description || "",
  image: g.image || "",
  sortOrder: g.sort_order,
  isActive: g.is_active === 1,
  items,
});

// onlyActive = true: bỏ nhóm đang ẩn (dành cho khách)
function listGroups({ onlyActive }) {
  const groups = db
    .prepare(
      `SELECT * FROM services ${onlyActive ? "WHERE is_active = 1" : ""} ORDER BY sort_order, id`,
    )
    .all();
  const items = db
    .prepare(
      `SELECT i.* FROM service_items i JOIN services g ON g.id = i.group_id
       ${onlyActive ? "WHERE g.is_active = 1" : ""} ORDER BY i.id`,
    )
    .all();
  const byGroup = new Map(groups.map((g) => [g.id, []]));
  for (const it of items) byGroup.get(it.group_id)?.push(itemDto(it));
  return groups.map((g) => groupDto(g, byGroup.get(g.id)));
}

function getGroup(id) {
  const g = db.prepare("SELECT * FROM services WHERE id = ?").get(id);
  if (!g) return null;
  const items = db
    .prepare("SELECT * FROM service_items WHERE group_id = ? ORDER BY id")
    .all(id);
  return groupDto(g, items.map(itemDto));
}

module.exports = { listGroups, getGroup, itemDto };
