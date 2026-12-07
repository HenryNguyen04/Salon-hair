(() => {
  const $ = (id) => document.getElementById(id);
  const section = $("staffMgr");
  if (!section) return;

  // ====== ĐƯỜNG DẪN API: sửa cho khớp back-end ======
  const API = {
    me: "/api/me",
    list: "/api/admin/staff", // GET -> { staff: [...] }
    update: (id) => `/api/admin/staff/${id}`, // PATCH { status, schedule }
  };
  // Nhân viên: { id, name, role, status, schedule: [{ day, start, end }] }
  // day: 0 = Thứ 2 ... 6 = Chủ nhật. start/end: số giờ (10, 18)
  // ==================================================

  const HOURS = [10, 11, 12, 13, 14, 15, 16, 17]; // mỗi ô là 1 giờ, 10:00 đến 18:00
  const DAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
  const STATUS = {
    working: ["Đang làm", "working"],
    leave: ["Nghỉ phép", "leave"],
    paused: ["Tạm nghỉ", "paused"],
  };

  let staff = [];
  let editing = null; // nhân viên đang sửa lịch
  let grid = {}; // { day: Set(giờ) } đang chỉnh trong hộp thoại

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  async function api(url, options = {}) {
    const headers = { "Content-Type": "application/json" };
    const token = localStorage.getItem("token");
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || "Có lỗi xảy ra, vui lòng thử lại.");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  // Chuyển lịch dạng khoảng (start/end) thành tập hợp các giờ, và ngược lại
  const toHours = (schedule = []) => {
    const map = {};
    schedule.forEach(({ day, start, end }) => {
      map[day] = map[day] || new Set();
      for (let h = start; h < end; h++) map[day].add(h);
    });
    return map;
  };
  const toShifts = (map) => {
    const shifts = [];
    Object.keys(map).forEach((day) => {
      const hours = [...map[day]].sort((a, b) => a - b);
      let s = null;
      hours.forEach((h, i) => {
        if (s === null) s = h;
        if (hours[i + 1] !== h + 1) {
          shifts.push({ day: Number(day), start: s, end: h + 1 });
          s = null;
        }
      });
    });
    return shifts;
  };
  const weeklyHours = (schedule = []) =>
    schedule.reduce((n, s) => n + (s.end - s.start), 0);

  // ---------- Bảng ----------
  function render() {
    const q = $("smSearch").value.trim().toLowerCase();
    const st = $("smStatus").value;
    const rows = staff.filter(
      (s) =>
        (!st || s.status === st) &&
        (!q || (s.name || "").toLowerCase().includes(q)),
    );

    const body = $("smBody");
    body.replaceChildren(...rows.map(row));
    $("smEmpty").hidden = rows.length > 0;
    $("smCount").textContent = `${rows.length}/${staff.length} nhân viên`;
  }

  function row(s) {
    const tr = el("tr");

    const name = el("td");
    name.append(
      el("strong", "", s.name),
      document.createElement("br"),
      el("small", "", `#${s.id}`),
    );

    const pos = el("td", "", s.role || "");

    const st = el("td");
    const [label, cls] = STATUS[s.status] || ["Không rõ", "paused"];
    st.appendChild(el("span", `sm-badge ${cls}`, label));

    const hours = el("td", "num", String(weeklyHours(s.schedule)));

    const mini = el("td");
    const bar = el("div", "sm-mini");
    const map = toHours(s.schedule);
    DAYS.forEach((_, d) => {
      const day = el("span");
      day.title =
        DAYS[d] + ": " + (map[d] ? [...map[d]].length + " giờ" : "nghỉ");
      if (map[d] && map[d].size) day.classList.add("on");
      bar.appendChild(day);
    });
    mini.appendChild(bar);

    const act = el("td", "act");
    const btn = el("button", "sm-btn", "Sửa lịch");
    btn.type = "button";
    btn.addEventListener("click", () => openDialog(s));
    act.appendChild(btn);

    tr.append(name, pos, st, hours, mini, act);
    return tr;
  }

  // ---------- Hộp thoại lịch ----------
  function drawGrid() {
    const g = $("smGrid");
    g.replaceChildren();
    g.appendChild(el("div"));
    DAYS.forEach((d) => g.appendChild(el("div", "head", d)));

    HOURS.forEach((h) => {
      g.appendChild(el("div", "time", `${String(h).padStart(2, "0")}:00`));
      DAYS.forEach((_, d) => {
        const b = el("button");
        b.type = "button";
        b.setAttribute("aria-label", `${DAYS[d]} ${h}:00`);
        const on = grid[d] && grid[d].has(h);
        b.classList.toggle("on", !!on);
        b.setAttribute("aria-pressed", String(!!on));
        b.addEventListener("click", () => {
          grid[d] = grid[d] || new Set();
          if (grid[d].has(h)) grid[d].delete(h);
          else grid[d].add(h);
          drawGrid();
        });
        g.appendChild(b);
      });
    });
  }

  function openDialog(s) {
    editing = s;
    grid = toHours(s.schedule);
    $("smDlgTitle").textContent = "Lịch làm việc";
    $("smDlgName").textContent = `${s.name} · ${s.role || ""}`;
    $("smDlgStatus").value = s.status || "working";
    $("smDlgError").textContent = "";
    drawGrid();
    $("smDialog").showModal();
  }

  $("smCancel").addEventListener("click", () => $("smDialog").close());

  $("smForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const status = $("smDlgStatus").value;
    const schedule = toShifts(grid);
    const btn = $("smForm").querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      await api(API.update(editing.id), {
        method: "PATCH",
        body: JSON.stringify({ status, schedule }),
      });
      Object.assign(editing, { status, schedule });
      render();
      $("smDialog").close();
    } catch (err) {
      $("smDlgError").textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });

  // ---------- Lọc ----------
  $("smSearch").addEventListener("input", render);
  $("smStatus").addEventListener("change", render);

  // Danh sách hồ sơ phía trên vừa nhận / bỏ nhận một người -> tải lại nhân sự
  document.addEventListener("staff:changed", async () => {
    if (section.hidden) return;
    try {
      const data = await api(API.list);
      staff = data.staff || [];
      render();
    } catch (err) {
      $("smError").textContent = err.message;
    }
  });

  // ---------- Khởi động ----------
  (async () => {
    try {
      const me = await api(API.me);
      const user = me.user || me;
      if (user.role !== "admin") return;
      section.hidden = false;
      const data = await api(API.list);
      staff = data.staff || [];
      render();
    } catch (err) {
      if (err.status === 401) return;
      section.hidden = false;
      $("smError").textContent =
        err.status === 404
          ? "Chưa có API quản lý nhân sự (/api/admin/staff)."
          : err.message;
    }
  })();
})();
