// Ca làm + lịch bận của nhân viên, dùng chung cho /api/staff và /api/bookings
const db = require("../config/db");

// "YYYY-MM-DD" -> 0 = Thứ 2 ... 6 = Chủ nhật (khớp staff_schedules.day)
function dayIndex(date) {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}

// Ca làm của nhân viên trong ngày: [{ start, end }] (giờ nguyên)
function shiftsOn(staffId, date) {
  return db
    .prepare("SELECT start_hour AS start, end_hour AS end FROM staff_schedules WHERE staff_id = ? AND day = ?")
    .all(staffId, dayIndex(date));
}

// "HH:MM" nằm trong ca nào đó (lịch 30 phút phải kết thúc trước giờ hết ca)
function inShift(shifts, time) {
  const [h, m] = time.split(":").map(Number);
  const startMin = h * 60 + m;
  return shifts.some((s) => startMin >= s.start * 60 && startMin + 30 <= s.end * 60);
}

// Nhân viên đang làm (status = working) và có ca trong ngày
function availableStaff(date) {
  return db
    .prepare(
      `SELECT DISTINCT s.id, s.name, s.role FROM staff s
       JOIN staff_schedules sc ON sc.staff_id = s.id
       WHERE s.status = 'working' AND sc.day = ? ORDER BY s.id`,
    )
    .all(dayIndex(date));
}

// Giờ đã có lịch chưa huỷ của nhân viên trong ngày
function bookedTimes(staffId, date) {
  return db
    .prepare(
      `SELECT DISTINCT booking_time AS t FROM bookings
       WHERE staff_id = ? AND booking_date = ? AND status != 'cancelled' ORDER BY booking_time`,
    )
    .all(staffId, date)
    .map((r) => r.t);
}

module.exports = { dayIndex, shiftsOn, inShift, availableStaff, bookedTimes };
