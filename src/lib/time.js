// Khung giờ nhận lịch + ngày giờ theo giờ Việt Nam

// Giờ mở cửa theo footer FE: 10:00 - 18:00, mỗi lịch 30 phút (slot cuối 17:30)
const SLOTS = [];
for (let m = 10 * 60; m < 18 * 60; m += 30) {
  SLOTS.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
}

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
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

function isValidDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

module.exports = { SLOTS, nowVN, isValidDate };
