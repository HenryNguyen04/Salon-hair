(() => {
  const $ = (id) => document.getElementById(id);
  const STATUS = {
    pending: ["Chờ xác nhận", "ac-st-upcoming"],
    confirmed: ["Đã xác nhận", "ac-st-confirmed"],
    completed: ["Đã hoàn thành", "ac-st-done"],
    cancelled: ["Đã hủy", "ac-st-cancelled"],
  };
  const PRIORITY = { pending: 0, confirmed: 1, completed: 2, cancelled: 3 };
  const todayStr = () => new Date().toLocaleDateString("en-CA");
  const fmtDate = (iso) => String(iso).split("-").reverse().join("/");

  let all = [];
  let status = "pending";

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

  function toast(text) {
    const t = $("ac-toast");
    t.textContent = text;
    t.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove("show"), 2600);
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  // ---- Thống kê + bộ đếm ----
  function renderStats() {
    const today = todayStr();
    const count = (s) => all.filter((b) => b.status === s).length;
    $("st-pending").textContent = count("pending");
    $("st-confirmed").textContent = count("confirmed");
    $("st-today").textContent = all.filter(
      (b) => b.date === today && b.status !== "cancelled",
    ).length;
    $("st-total").textContent = all.length;
    $("cnt-all").textContent = all.length;
    ["pending", "confirmed", "completed", "cancelled"].forEach(
      (s) => ($("cnt-" + s).textContent = count(s)),
    );
  }

  // ---- Lọc + sắp xếp ----
  function visible() {
    const q = $("fSearch").value.trim().toLowerCase();
    const date = $("fDate").value;
    return all
      .filter((b) => status === "all" || b.status === status)
      .filter((b) => !date || b.date === date)
      .filter(
        (b) =>
          !q ||
          [b.name, b.phone, b.email, b.serviceName].some((v) =>
            (v || "").toLowerCase().includes(q),
          ),
      )
      .sort((a, b) => {
        const pa = PRIORITY[a.status] ?? 9;
        const pb = PRIORITY[b.status] ?? 9;
        if (pa !== pb) return pa - pb;
        const ka = a.date + a.time;
        const kb = b.date + b.time;
        // chờ xử lý: gần nhất lên trước; đã xong/hủy: mới nhất lên trước
        return pa <= 1 ? ka.localeCompare(kb) : kb.localeCompare(ka);
      });
  }

  // ---- Thao tác ----
  async function setStatus(b, next, card) {
    if (
      next === "cancelled" &&
      !confirm(`Hủy lịch của ${b.name} lúc ${b.time} ngày ${fmtDate(b.date)}?`)
    )
      return;
    card.querySelectorAll("button").forEach((x) => (x.disabled = true));
    try {
      const data = await api(`/api/bookings/${b.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      const updated = data.booking || { ...b, status: next };
      all = all.map((x) => (x.id === b.id ? updated : x));
      render();
      toast(
        next === "confirmed"
          ? "Đã chấp nhận lịch hẹn."
          : next === "cancelled"
            ? "Đã hủy lịch hẹn."
            : "Đã đánh dấu hoàn thành.",
      );
    } catch (err) {
      toast(err.message);
      card.querySelectorAll("button").forEach((x) => (x.disabled = false));
    }
  }

  function actionButton(text, cls, onClick) {
    const b = el("button", "ac-btn ac-btn-sm " + cls, text);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  }

  function card(b) {
    const st = STATUS[b.status] || [b.status, "ac-st-upcoming"];
    const c = el("article", "ac-card st-" + b.status);

    const when = el("div", "ac-when");
    when.append(el("strong", "", fmtDate(b.date)), el("span", "", b.time));

    const info = el("div", "adm-info");
    info.appendChild(el("p", "ac-services", b.serviceName));
    const who = el("p", "adm-customer");
    who.appendChild(el("strong", "", b.name));
    const tel = el("a", "", b.phone);
    tel.href = "tel:" + b.phone;
    who.append(" · ", tel);
    info.appendChild(who);
    if (b.email) info.appendChild(el("p", "ac-note", b.email));
    if (b.note) info.appendChild(el("p", "ac-note", "Ghi chú: " + b.note));

    const side = el("div", "ac-side");
    side.appendChild(el("span", "ac-badge " + st[1], st[0]));
    const actions = el("div", "adm-actions");
    if (b.status === "pending") {
      actions.append(
        actionButton("Chấp nhận", "ac-btn-gold", () =>
          setStatus(b, "confirmed", c),
        ),
        actionButton("Hủy", "ac-btn-danger", () =>
          setStatus(b, "cancelled", c),
        ),
      );
    } else if (b.status === "confirmed") {
      actions.append(
        actionButton("Hoàn thành", "ac-btn-gold", () =>
          setStatus(b, "completed", c),
        ),
        actionButton("Hủy", "ac-btn-danger", () =>
          setStatus(b, "cancelled", c),
        ),
      );
    }
    if (actions.children.length) side.appendChild(actions);

    c.append(when, info, side);
    return c;
  }

  function render() {
    renderStats();
    document
      .querySelectorAll(".adm-chip")
      .forEach((c) =>
        c.classList.toggle("active", c.dataset.status === status),
      );
    const list = visible();
    const box = $("list");
    if (!list.length) {
      const empty = el("div", "ac-empty");
      empty.append(
        el("h3", "", "Không có lịch hẹn nào"),
        el("p", "", "Thử đổi bộ lọc trạng thái, ngày hoặc từ khóa tìm kiếm."),
      );
      box.replaceChildren(empty);
      return;
    }
    box.replaceChildren(...list.map(card));
  }

  async function load(showError = true) {
    try {
      const data = await api("/api/bookings");
      all = data.bookings || [];
      render();
    } catch (err) {
      if (err.status === 401) return location.replace("./login.html");
      if (showError) toast(err.message);
    }
  }

  // ---- Sự kiện ----
  document.querySelectorAll(".adm-chip").forEach((c) =>
    c.addEventListener("click", () => {
      status = c.dataset.status;
      render();
    }),
  );
  $("fSearch").addEventListener("input", render);
  $("fDate").addEventListener("change", render);
  $("btnToday").addEventListener("click", () => {
    $("fDate").value = todayStr();
    render();
  });
  $("btnClearDate").addEventListener("click", () => {
    $("fDate").value = "";
    render();
  });
  $("btnRefresh").addEventListener("click", () => load());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !$("adm-content").hidden) load(false);
  });

  // ---- Khởi tạo: chỉ admin mới vào được ----
  const guard = $("adm-guard");
  api("/api/me")
    .then((data) => {
      const user = data.user || data;
      if (user.role !== "admin") {
        guard.textContent = "Bạn không có quyền truy cập trang này.";
        return;
      }
      guard.hidden = true;
      $("adm-content").hidden = false;
      return load();
    })
    .catch((err) => {
      if (err.status === 401) location.replace("./login.html");
      else guard.textContent = "Không tải được thông tin tài khoản.";
    });
})();
