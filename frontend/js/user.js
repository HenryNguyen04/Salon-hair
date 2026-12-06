(async function () {
  const loginLink = document.querySelector('a[href$="login.html"]');
  if (!loginLink) return;

  try {
    const res = await fetch("/api/me", { credentials: "same-origin" });
    if (!res.ok) return;
    const { user } = await res.json();
    if (!user || !user.name) return;

    loginLink.textContent = "Xin chào, " + user.name;
    loginLink.href = "#";
    loginLink.title = "Bấm để đăng xuất";
    loginLink.addEventListener("click", async (e) => {
      e.preventDefault();
      if (!confirm("Bạn muốn đăng xuất?")) return;
      await fetch("/api/logout", { method: "POST" });
      window.location.href = "/index.html";
    });
  } catch (err) {
    console.error("[auth.js] lỗi:", err);
  }
})();
