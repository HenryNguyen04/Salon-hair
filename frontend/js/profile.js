(() => {
  const $ = (id) => document.getElementById(id);
  const ROLE = {
    admin: "Quản trị viên",
    staff: "Nhân viên",
    customer: "Khách hàng",
  };
  const STATUS = {
    pending: ["Chờ xác nhận", "ac-st-upcoming"],
    confirmed: ["Đã xác nhận", "ac-st-confirmed"],
    completed: ["Đã hoàn thành", "ac-st-done"],
    cancelled: ["Đã hủy", "ac-st-cancelled"],
  };
  const fmtDate = (iso) => String(iso).split("-").reverse().join("/");
  let user = null;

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

  function setMsg(el, text, ok = false) {
    el.textContent = text;
    el.className = "cr-error" + (ok ? " ok" : "");
  }

  function toast(text) {
    const t = $("ac-toast");
    t.textContent = text;
    t.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove("show"), 2600);
  }

  function render() {
    const name = user.name || user.fullName || "Bạn";
    const role = ROLE[user.role] || user.role || "Khách hàng";
    $("pf-title").textContent = name;
    $("pf-avatar").textContent = name.trim().charAt(0).toUpperCase();
    $("pf-role").textContent = role;
    $("pf-role").hidden = false;
    $("pf-email-v").textContent = user.email || "—";
    $("pf-phone-v").textContent = user.phone || "Chưa cập nhật";
    $("pf-role-v").textContent = role;
    $("fName").value = name;
    $("fPhone").value = user.phone || "";
    $("fEmail").value = user.email || "";
  }

  // Tabs
  function openTab(name) {
    document.querySelectorAll(".ac-tab").forEach((t) => {
      const on = t.dataset.tab === name;
      t.classList.toggle("active", on);
      t.setAttribute("aria-selected", on);
    });
    document
      .querySelectorAll(".ac-panel")
      .forEach((p) => p.classList.remove("active"));
    $("tab-" + name).classList.add("active");
  }
  document
    .querySelectorAll(".ac-tab")
    .forEach((t) => t.addEventListener("click", () => openTab(t.dataset.tab)));
  const hashTab = location.hash.slice(1);
  if (["bookings", "info", "security"].includes(hashTab)) openTab(hashTab);

  // Lưu thông tin
  $("infoForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("fName").value.trim();
    const phone = $("fPhone").value.replace(/\s/g, "");
    const msg = $("infoMsg");
    if (!name) return setMsg(msg, "Vui lòng nhập họ và tên.");
    if (phone && !/^0\d{9}$/.test(phone))
      return setMsg(msg, "Số điện thoại cần có 10 chữ số và bắt đầu bằng 0.");

    const btn = e.target.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      const data = await api("/api/me", {
        method: "PUT",
        body: JSON.stringify({ name, phone }),
      });
      user = data.user || { ...user, name, phone };
      render();
      setMsg(msg, "");
      toast(data.message || "Đã lưu thông tin.");
    } catch (err) {
      setMsg(msg, err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // Đổi mật khẩu
  $("passForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const oldP = $("fOld").value;
    const newP = $("fNew").value;
    const newP2 = $("fNew2").value;
    const msg = $("passMsg");
    if (!oldP) return setMsg(msg, "Vui lòng nhập mật khẩu hiện tại.");
    if (newP.length < 6)
      return setMsg(msg, "Mật khẩu mới phải có ít nhất 6 ký tự.");
    if (newP.length > 72) return setMsg(msg, "Mật khẩu tối đa 72 ký tự.");
    if (newP !== newP2) return setMsg(msg, "Mật khẩu nhập lại không khớp.");

    const btn = e.target.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      const data = await api("/api/me/password", {
        method: "PUT",
        body: JSON.stringify({ currentPassword: oldP, newPassword: newP }),
      });
      e.target.reset();
      setMsg(msg, "");
      toast(data.message || "Đã đổi mật khẩu.");
    } catch (err) {
      setMsg(msg, err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // Đăng xuất
  $("pf-logout").addEventListener("click", async () => {
    try {
      await api("/api/logout", { method: "POST" });
    } catch {}
    try {
      localStorage.removeItem("token");
    } catch {}
    location.href = "/index.html";
  });

  // Lịch hẹn của tôi (GET /api/bookings/me, PATCH /api/bookings/:id/cancel)
  function bookingCard(b) {
    const st = STATUS[b.status] || [b.status, "ac-st-upcoming"];
    const card = document.createElement("article");
    card.className =
      "ac-card" + (b.status === "cancelled" ? " is-cancelled" : "");

    const when = document.createElement("div");
    when.className = "ac-when";
    const d = document.createElement("strong");
    d.textContent = fmtDate(b.date);
    const t = document.createElement("span");
    t.textContent = b.time;
    when.append(d, t);

    const info = document.createElement("div");
    const sv = document.createElement("p");
    sv.className = "ac-services";
    sv.textContent = b.serviceName;
    info.appendChild(sv);
    if (b.note) {
      const n = document.createElement("p");
      n.className = "ac-note";
      n.textContent = "Ghi chú: " + b.note;
      info.appendChild(n);
    }

    const side = document.createElement("div");
    side.className = "ac-side";
    const badge = document.createElement("span");
    badge.className = "ac-badge " + st[1];
    badge.textContent = st[0];
    side.appendChild(badge);

    if (b.status === "pending" || b.status === "confirmed") {
      const c = document.createElement("button");
      c.type = "button";
      c.className = "ac-btn ac-btn-ghost ac-btn-sm";
      c.textContent = "Hủy lịch";
      c.addEventListener("click", async () => {
        if (!confirm("Bạn chắc chắn muốn hủy lịch hẹn này?")) return;
        c.disabled = true;
        try {
          const data = await api(`/api/bookings/${b.id}/cancel`, {
            method: "PATCH",
          });
          toast(data.message || "Đã hủy lịch hẹn.");
          loadBookings();
        } catch (err) {
          toast(err.message);
          c.disabled = false;
        }
      });
      side.appendChild(c);
    }

    card.append(when, info, side);
    return card;
  }

  function listMessage(box, title, text, withButton) {
    const wrap = document.createElement("div");
    wrap.className = "ac-empty";
    const h = document.createElement("h3");
    h.textContent = title;
    const p = document.createElement("p");
    p.textContent = text;
    wrap.append(h, p);
    if (withButton) {
      const a = document.createElement("a");
      a.href = "./booking.html";
      a.className = "ac-btn ac-btn-gold";
      a.textContent = "Đặt lịch ngay";
      wrap.appendChild(a);
    }
    box.replaceChildren(wrap);
  }

  async function loadBookings() {
    const box = $("bookingList");
    try {
      const data = await api("/api/bookings/me");
      const list = data.bookings || [];
      if (!list.length) {
        return listMessage(
          box,
          "Bạn chưa có lịch hẹn nào",
          "Đặt lịch để trải nghiệm dịch vụ tại Maple Leaf Salon.",
          true,
        );
      }
      box.replaceChildren(...list.map(bookingCard));
    } catch (err) {
      listMessage(box, "Không tải được lịch hẹn", err.message, false);
    }
  }

  // Khởi tạo: chưa đăng nhập thì về trang đăng nhập
  api("/api/me")
    .then((data) => {
      user = data.user || data;
      render();
      loadBookings();
    })
    .catch((err) => {
      if (err.status === 401) location.replace("./login.html");
      else $("pf-title").textContent = "Không tải được thông tin tài khoản";
    });
})();
