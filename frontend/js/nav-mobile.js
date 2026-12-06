// Menu trên điện thoại: thêm nút ☰ vào header, bấm để mở/đóng danh sách menu.
// CSS tương ứng nằm ở cuối style.css (mục "Menu điện thoại").
(() => {
  const header = document.querySelector("header");
  const bar = header && header.querySelector(":scope > div");
  const nav = header && header.querySelector("nav");
  if (!bar || !nav) return;

  if (!nav.id) nav.id = "site-nav";

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "nav-toggle";
  btn.setAttribute("aria-label", "Mở menu");
  btn.setAttribute("aria-controls", nav.id);
  btn.setAttribute("aria-expanded", "false");
  btn.innerHTML = '<span class="nav-toggle-bar"></span>'.repeat(3);
  bar.appendChild(btn);

  const setOpen = (open) => {
    header.classList.toggle("nav-open", open);
    btn.setAttribute("aria-expanded", String(open));
    btn.setAttribute("aria-label", open ? "Đóng menu" : "Mở menu");
  };

  btn.addEventListener("click", () =>
    setOpen(!header.classList.contains("nav-open")),
  );

  // Bấm vào một link trong menu thì đóng menu
  nav.addEventListener("click", (e) => {
    if (e.target.closest("a[href]:not([href='#'])")) setOpen(false);
  });

  // Bấm ra ngoài header hoặc nhấn Esc thì đóng
  document.addEventListener("click", (e) => {
    if (!header.contains(e.target)) setOpen(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && header.classList.contains("nav-open")) {
      setOpen(false);
      btn.focus();
    }
  });

  // Quay lại màn hình rộng thì bỏ trạng thái mở
  matchMedia("(min-width: 1101px)").addEventListener("change", (e) => {
    if (e.matches) setOpen(false);
  });
})();
