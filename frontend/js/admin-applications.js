(() => {
  const $ = (id) => document.getElementById(id);
  const STATUS = {
    new: ["Mới", "ac-st-upcoming"],
    reviewed: ["Đã xem xét", "ac-st-confirmed"],
    accepted: ["Đã nhận", "ac-st-done"],
    rejected: ["Đã từ chối", "ac-st-cancelled"],
  };
  const PRIORITY = { new: 0, reviewed: 1, accepted: 2, rejected: 3 };
  const MESSAGES = {
    reviewed: "Đã đánh dấu đã xem xét.",
    accepted: "Đã nhận hồ sơ.",
    rejected: "Đã từ chối hồ sơ.",
  };
  const fmtDate = (s) =>
    String(s || "")
      .slice(0, 10)
      .split("-")
      .reverse()
      .join("/");

  let all = [];
  let status = "new";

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

  function renderStats() {
    const count = (s) => all.filter((a) => a.status === s).length;
    $("st-new").textContent = count("new");
    $("st-reviewed").textContent = count("reviewed");
    $("st-accepted").textContent = count("accepted");
    $("st-total").textContent = all.length;
    $("cnt-all").textContent = all.length;
    ["new", "reviewed", "accepted", "rejected"].forEach(
      (s) => ($("cnt-" + s).textContent = count(s)),
    );
  }

  function visible() {
    const q = $("fSearch").value.trim().toLowerCase();
    const pos = $("fPosition").value;
    return all
      .filter((a) => status === "all" || a.status === status)
      .filter((a) => !pos || a.position === pos)
      .filter(
        (a) =>
          !q ||
          [a.name, a.phone, a.email].some((v) =>
            (v || "").toLowerCase().includes(q),
          ),
      )
      .sort((a, b) => {
        const pa = PRIORITY[a.status] ?? 9;
        const pb = PRIORITY[b.status] ?? 9;
        return pa !== pb ? pa - pb : b.id - a.id;
      });
  }

  async function setStatus(app, next, card) {
    if (next === "rejected" && !confirm(`Từ chối hồ sơ của ${app.name}?`))
      return;
    card.querySelectorAll("button").forEach((x) => (x.disabled = true));
    try {
      await api(`/api/applications/${app.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      all = all.map((x) => (x.id === app.id ? { ...x, status: next } : x));
      render();
      if (next === "accepted" || app.status === "accepted") {
        document.dispatchEvent(new CustomEvent("staff:changed"));
      }
      toast(MESSAGES[next] || "Đã cập nhật trạng thái.");
    } catch (err) {
      toast(err.message);
      card.querySelectorAll("button").forEach((x) => (x.disabled = false));
    }
  }

  async function remove(app, card) {
    if (
      !confirm(
        `Xóa hẳn hồ sơ của ${app.name}? Thao tác này không thể hoàn tác.`,
      )
    )
      return;
    card.querySelectorAll("button").forEach((x) => (x.disabled = true));
    try {
      await api(`/api/applications/${app.id}`, { method: "DELETE" });
      all = all.filter((x) => x.id !== app.id);
      render();
      toast("Đã xóa hồ sơ.");
    } catch (err) {
      toast(err.message);
      card.querySelectorAll("button").forEach((x) => (x.disabled = false));
    }
  }

  function btn(text, cls, onClick) {
    const b = el("button", "ac-btn ac-btn-sm " + cls, text);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  }

  function card(app) {
    const st = STATUS[app.status] || [app.status, "ac-st-upcoming"];
    const c = el("article", "ac-card st-" + app.status);

    const when = el("div", "ac-when");
    when.append(
      el("strong", "", fmtDate(app.createdAt)),
      el("span", "", app.position),
    );

    const info = el("div", "adm-info");
    info.appendChild(el("p", "ac-services", app.name));

    const contact = el("p", "adm-customer");
    const tel = el("a", "", app.phone);
    tel.href = "tel:" + app.phone;
    const mail = el("a", "", app.email);
    mail.href = "mailto:" + app.email;
    contact.append(tel, " · ", mail);
    info.appendChild(contact);

    info.appendChild(
      el("p", "ac-note", [app.address, app.city].filter(Boolean).join(", ")),
    );

    if (app.social) {
      const p = el("p", "ac-note", "Mạng xã hội: ");
      if (/^https?:\/\//i.test(app.social)) {
        const a = el("a", "", app.social);
        a.href = app.social;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        p.appendChild(a);
      } else {
        p.append(app.social);
      }
      info.appendChild(p);
    }

    const tags = el("div", "adm-tags");
    (app.types || []).forEach((t) =>
      tags.appendChild(el("span", "adm-tag", t)),
    );
    info.appendChild(tags);

    const side = el("div", "ac-side");
    side.appendChild(el("span", "ac-badge " + st[1], st[0]));
    const actions = el("div", "adm-actions");
    if (app.status === "new")
      actions.appendChild(
        btn("Đã xem", "ac-btn-ghost", () => setStatus(app, "reviewed", c)),
      );
    if (app.status === "new" || app.status === "reviewed") {
      actions.append(
        btn("Nhận", "ac-btn-gold", () => setStatus(app, "accepted", c)),
        btn("Từ chối", "ac-btn-danger", () => setStatus(app, "rejected", c)),
      );
    } else {
      actions.appendChild(
        btn("Xem xét lại", "ac-btn-ghost", () => setStatus(app, "reviewed", c)),
      );
    }
    actions.appendChild(btn("Xóa", "ac-btn-ghost", () => remove(app, c)));
    side.appendChild(actions);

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
        el("h3", "", "Không có hồ sơ nào"),
        el("p", "", "Thử đổi bộ lọc trạng thái, vị trí hoặc từ khóa tìm kiếm."),
      );
      box.replaceChildren(empty);
      return;
    }
    box.replaceChildren(...list.map(card));
  }

  async function load(showError = true) {
    try {
      const data = await api("/api/applications");
      all = data.applications || [];
      render();
    } catch (err) {
      if (err.status === 401) return location.replace("./login.html");
      if (showError) toast(err.message);
    }
  }

  document.querySelectorAll(".adm-chip").forEach((c) =>
    c.addEventListener("click", () => {
      status = c.dataset.status;
      render();
    }),
  );
  $("fSearch").addEventListener("input", render);
  $("fPosition").addEventListener("change", render);
  $("btnRefresh").addEventListener("click", () => load());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !$("adm-content").hidden) load(false);
  });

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
