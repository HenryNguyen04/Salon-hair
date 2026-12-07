(async () => {
  const link = document.querySelector('.menu a[href$="login.html"]');
  if (!link) return;
  const li = link.closest("li");

  let user = null;
  try {
    const res = await fetch("/api/me");
    if (!res.ok) return;
    user = (await res.json()).user;
  } catch {
    return;
  }
  if (!user) return;

  const ROLE = {
    admin: "Quản trị viên",
    staff: "Nhân viên",
    customer: "Khách hàng",
  };
  const name = user.name || user.fullName || "bạn";
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };
  const item = (icon, text, href) => {
    const li = el("li");
    const a = href ? el("a", "user-item") : el("button", "user-item");
    if (href) a.href = href;
    else a.type = "button";
    a.append(el("i", icon), document.createTextNode(text));
    li.appendChild(a);
    return { li, a };
  };

  const trigger = el("button", "user-trigger");
  trigger.type = "button";
  trigger.setAttribute("aria-haspopup", "true");
  trigger.setAttribute("aria-expanded", "false");
  trigger.append(
    el("span", "user-avatar", name.trim().charAt(0).toUpperCase()),
    el("span", "user-name", "Xin chào, " + name),
    el("i", "fa-solid fa-chevron-down user-caret"),
  );

  const menu = el("ul", "user-dropdown");
  const head = el("li", "user-head");
  head.append(
    el("strong", "", name),
    el("span", "", user.email || ""),
    el("em", "user-role", ROLE[user.role] || user.role || "Khách hàng"),
  );
  const profile = item(
    "fa-regular fa-user",
    "Trang cá nhân",
    "/Html/profile.html",
  );
  const manage = item(
    "fa-regular fa-calendar-check",
    "Quản lý lịch hẹn",
    "/Html/admin.html",
  );
  const apps = item(
    "fa-regular fa-id-card",
    "Quản Lý Nhân Sự",
    "/Html/admin-applications.html",
  );
  const myShifts = item(
    "fa-regular fa-calendar",
    "Lịch làm việc của tôi",
    "/Html/staff-schedule.html",
  );
  const out = item("fa-solid fa-arrow-right-from-bracket", "Đăng xuất");
  out.li.classList.add("user-logout");
  menu.append(
    head,
    profile.li,
    ...(user.role === "admin" ? [manage.li, apps.li] : []),
    ...(user.role === "staff" ? [myShifts.li] : []),
    out.li,
  );

  li.className = "transition user_menu";
  li.replaceChildren(trigger, menu);
  const close = () => {
    menu.classList.remove("open");
    trigger.setAttribute("aria-expanded", "false");
  };
  trigger.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = menu.classList.toggle("open");
    trigger.setAttribute("aria-expanded", open);
  });
  document.addEventListener("click", (e) => {
    if (!li.contains(e.target)) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });

  out.a.addEventListener("click", async () => {
    out.a.disabled = true;
    try {
      await fetch("/api/logout", { method: "POST" });
    } catch {}
    try {
      localStorage.removeItem("token");
    } catch {}
    location.href = "/index.html";
  });
})();
