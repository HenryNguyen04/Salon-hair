(() => {
  // Quản lý nhân viên — dữ liệu lấy từ /api/staff (cần đăng nhập tài khoản admin)
  let MAX_STAFF = 10;
  let staffs = [];

  const staffList = document.getElementById("staffList");
  const counter = document.getElementById("counter");
  const message = document.getElementById("message");
  const nameInput = document.getElementById("nameInput");
  const roleInput = document.getElementById("roleInput");
  const addBtn = document.getElementById("addBtn");

  async function api(url, options = {}) {
    const res = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || "Có lỗi xảy ra, vui lòng thử lại.");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function render() {
    staffList.innerHTML = "";
    if (staffs.length === 0)
      staffList.innerHTML = '<p class="empty">Chưa có nhân viên nào.</p>';

    staffs.forEach((s) => {
      const card = document.createElement("div");
      card.className = "staff-card";
      card.innerHTML = `<div class="avatar"></div><h3></h3><p></p><button>Xóa</button>`;
      card.querySelector(".avatar").textContent = s.name
        .trim()
        .charAt(0)
        .toUpperCase();
      card.querySelector("h3").textContent = s.name;
      card.querySelector("p").textContent = s.role;
      card
        .querySelector("button")
        .addEventListener("click", () => removeStaff(s.id));
      staffList.appendChild(card);
    });

    counter.textContent = `Đang có ${staffs.length}/${MAX_STAFF} nhân viên`;
    addBtn.disabled = staffs.length >= MAX_STAFF;
  }

  function handleError(err) {
    if (err.status === 401 || err.status === 403) {
      message.innerHTML =
        'Trang này chỉ dành cho quản trị viên. <a href="/Html/login.html">Đăng nhập</a>';
      addBtn.disabled = true;
      return;
    }
    message.textContent = err.message;
  }

  async function loadStaff() {
    try {
      const data = await api("/api/staff");
      staffs = data.staffs;
      MAX_STAFF = data.max;
      render();
    } catch (err) {
      render();
      handleError(err);
    }
  }

  async function addStaff() {
    const name = nameInput.value.trim();
    const role = roleInput.value.trim();
    message.textContent = "";

    if (staffs.length >= MAX_STAFF) {
      message.textContent = `Chỉ được tối đa ${MAX_STAFF} nhân viên!`;
      return;
    }
    if (!name || !role) {
      message.textContent = "Vui lòng nhập đầy đủ tên và vị trí.";
      return;
    }
    try {
      const data = await api("/api/staff", {
        method: "POST",
        body: JSON.stringify({ name, role }),
      });
      staffs.push(data.staff);
      nameInput.value = "";
      roleInput.value = "";
      render();
    } catch (err) {
      handleError(err);
    }
  }

  async function removeStaff(id) {
    message.textContent = "";
    try {
      await api(`/api/staff/${id}`, { method: "DELETE" });
      staffs = staffs.filter((s) => s.id !== id);
      render();
    } catch (err) {
      handleError(err);
    }
  }

  addBtn.addEventListener("click", addStaff);
  [nameInput, roleInput].forEach((el) =>
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter") addStaff();
    }),
  );

  render();
  loadStaff();
})();
