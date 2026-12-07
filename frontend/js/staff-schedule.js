(() => {
  const $ = (id) => document.getElementById(id);

  // ====== ĐƯỜNG DẪN API: sửa cho khớp back-end ======
  const API = {
    me: "/api/me",
    schedule: "/api/staff/me/schedule",
    // -> { name, schedule: [{ day, start, end }], appointments: [{ id, date, time, service, customer, status }] }
  };
  const DAYS = [
    "Thứ 2",
    "Thứ 3",
    "Thứ 4",
    "Thứ 5",
    "Thứ 6",
    "Thứ 7",
    "Chủ nhật",
  ];
  const STATUS = {
    pending: ["Chờ xác nhận", "pending"],
    confirmed: ["Đã xác nhận", "confirmed"],
    cancelled: ["Đã hủy", "cancelled"],
  };
  const pad = (h) => String(h).padStart(2, "0");
  const fmtDate = (s) =>
    String(s || "")
      .slice(0, 10)
      .split("-")
      .reverse()
      .join("/");

  async function api(url) {
    const headers = {};
    const token = localStorage.getItem("token");
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(url, { headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || "Có lỗi xảy ra, vui lòng thử lại.");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function renderShifts(schedule) {
    const body = $("ssShifts");
    body.replaceChildren();
    const sorted = [...schedule].sort(
      (a, b) => a.day - b.day || a.start - b.start,
    );
    if (!sorted.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 3;
      td.className = "ss-empty";
      td.textContent = "Chưa có ca làm nào. Vui lòng liên hệ quản lý.";
      tr.appendChild(td);
      body.appendChild(tr);
      return;
    }
    sorted.forEach((s) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td></td><td></td><td class="num"></td>`;
      tr.children[0].textContent = DAYS[s.day] || "";
      tr.children[1].textContent = `${pad(s.start)}:00 – ${pad(s.end)}:00`;
      tr.children[2].textContent = `${s.end - s.start} giờ`;
      body.appendChild(tr);
    });
  }

  function renderAppointments(list) {
    const box = $("ssAppList");
    box.replaceChildren();
    const upcoming = list.filter((a) => a.status !== "cancelled");
    if (!list.length) {
      box.innerHTML =
        '<p class="ss-empty">Chưa có lịch hẹn nào được phân công.</p>';
      return;
    }
    list.forEach((a) => {
      const row = document.createElement("div");
      row.className = "ss-appt";

      const info = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = `${fmtDate(a.date)} · ${a.time}`;
      const sub = document.createElement("small");
      sub.textContent = `${a.service || ""}${a.customer ? " · " + a.customer : ""}`;
      info.append(title, sub);

      const [label, cls] = STATUS[a.status] || ["Không rõ", "pending"];
      const badge = document.createElement("span");
      badge.className = `ss-badge ${cls}`;
      badge.textContent = label;

      row.append(info, badge);
      box.appendChild(row);
    });
    $("ssAppts").textContent = upcoming.length;
  }

  function renderStats(schedule) {
    const hours = schedule.reduce((n, s) => n + (s.end - s.start), 0);
    const days = new Set(schedule.map((s) => s.day)).size;
    $("ssWeek").textContent = hours;
    $("ssDays").textContent = days;
  }

  async function load(name) {
    const data = await api(API.schedule);
    $("ssName").textContent =
      `Xin chào ${data.name || name || ""}. Đây là lịch làm việc tuần này của bạn.`;
    const schedule = data.schedule || [];
    renderStats(schedule);
    renderShifts(schedule);
    renderAppointments(data.appointments || []);
  }

  // ---------- Kiểm tra quyền: chỉ nhân viên được xem ----------
  (async () => {
    const guard = $("ss-guard");
    try {
      const me = await api(API.me);
      const user = me.user || me;
      if (user.role !== "staff") {
        guard.textContent = "Trang này chỉ dành cho nhân viên.";
        return;
      }
      guard.hidden = true;
      $("ss-content").hidden = false;
      await load(user.name);
    } catch (err) {
      if (err.status === 401) return location.replace("./login.html");
      if (err.status === 404) {
        $("ss-content").hidden = false;
        $("ssError").textContent =
          "Chưa có API lịch làm việc (/api/staff/me/schedule).";
        return;
      }
      guard.textContent = err.message;
    }
  })();
})();
