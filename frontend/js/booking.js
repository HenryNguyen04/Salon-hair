(() => {
  const form = document.getElementById("bookingForm");
  const dateInput = document.getElementById("bDate");
  const servicesBox = document.getElementById("services");
  const subWrap = document.getElementById("subWrap");
  const subBox = document.getElementById("subItems");
  const slotBox = document.getElementById("slots");
  const errorBox = document.getElementById("bError");
  const summary = document.getElementById("summary");
  const staffSelect = document.getElementById("bStaff");
  const staffHint = document.getElementById("staffHint");

  const ME_URL = "/api/me";
  const CATALOG_URL = "/api/services/catalog";
  let currentUser = null;
  let groupsData = []; // [{ id, name, slug, items: [{ id, name, priceType, price }] }]

  // ---------- Tiện ích ----------
  const todayStr = () => new Date().toLocaleDateString("en-CA");
  const formatDate = (iso) => iso.split("-").reverse().join("/");

  function note(box, text) {
    box.innerHTML = "";
    const p = document.createElement("p");
    p.className = "bk-empty";
    p.textContent = text;
    box.appendChild(p);
  }

  function showError(msg, ok = false) {
    errorBox.classList.toggle("ok", ok);
    errorBox.textContent = msg;
  }

  function makeChip(
    name,
    value,
    text,
    { disabled = false, title = "", label = text } = {},
  ) {
    const wrap = document.createElement("label");
    wrap.className = "bk-chip";
    if (title) wrap.title = title;

    const input = document.createElement("input");
    input.type = "radio";
    input.name = name;
    input.value = value;
    input.dataset.label = label;
    input.disabled = disabled;

    const span = document.createElement("span");
    span.textContent = text;

    wrap.append(input, span);
    return wrap;
  }

  dateInput.min = todayStr();

  // ---------- Tự điền khi đã đăng nhập ----------
  async function loadUser() {
    const headers = {};
    const token = localStorage.getItem("token");
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
      const res = await fetch(ME_URL, { headers });
      if (!res.ok) return null;
      const data = await res.json();
      return data.user || data;
    } catch {
      return null;
    }
  }

  function prefill() {
    if (!currentUser) return;
    const fill = (id, value) => {
      const el = document.getElementById(id);
      if (el && value && !el.value) el.value = value;
    };
    fill("bName", currentUser.name || currentUser.fullName);
    fill("bPhone", currentUser.phone);
    fill("bEmail", currentUser.email);

    if (!form.querySelector(".bk-autofill")) {
      const hint = document.createElement("p");
      hint.className = "bk-autofill";
      hint.textContent =
        "Đã điền sẵn từ tài khoản của bạn. Bạn có thể sửa nếu đặt lịch cho người khác.";
      form.querySelector("h2").after(hint);
    }
  }

  // ---------- Bước 1: chọn nhóm ----------
  async function loadServices() {
    try {
      const res = await fetch(CATALOG_URL);
      const data = await res.json();
      groupsData = (data.groups || []).filter((g) => g.isActive !== false);
      if (!res.ok || !groupsData.length) throw new Error();

      servicesBox.innerHTML = "";
      groupsData.forEach((g) => {
        const chip = makeChip("group", g.id, g.name);
        chip.querySelector("input").dataset.slug = g.slug || "";
        servicesBox.appendChild(chip);
      });

      applyUrlSelection();
    } catch {
      note(
        servicesBox,
        "Không tải được danh sách dịch vụ. Vui lòng tải lại trang.",
      );
    }
  }

  // Từ trang Dịch Vụ: ?service=<slug nhóm> hoặc ?item=<id dịch vụ con>
  function applyUrlSelection() {
    const params = new URLSearchParams(location.search);
    const wantedGroup = params.get("service");
    const wantedItem = params.get("item");

    let group = null;
    if (wantedItem) {
      group = groupsData.find((g) =>
        g.items.some((it) => String(it.id) === wantedItem),
      );
    } else if (wantedGroup) {
      group = groupsData.find((g) => g.slug === wantedGroup);
    }
    if (!group) return;

    const chip = [...servicesBox.querySelectorAll('input[name="group"]')].find(
      (i) => i.value === String(group.id),
    );
    if (chip) chip.checked = true;
    renderSubItems(wantedItem);
  }

  // ---------- Bước 2: chọn dịch vụ con ----------
  function renderSubItems(preselectItemId = null) {
    const checked = servicesBox.querySelector('input[name="group"]:checked');
    subBox.innerHTML = "";

    if (!checked) {
      subWrap.hidden = true;
      return updateSummary();
    }

    const group = groupsData.find((g) => String(g.id) === checked.value);
    subWrap.hidden = false;

    if (!group || !group.items.length) {
      note(subBox, "Nhóm này chưa có dịch vụ cụ thể.");
    } else {
      group.items.forEach((it) => {
        const chip = makeChip("item", it.id, it.name);
        chip.querySelector("input").dataset.group = group.name;
        subBox.appendChild(chip);
      });
      if (preselectItemId) {
        const m = subBox.querySelector(
          `input[value="${CSS.escape(preselectItemId)}"]`,
        );
        if (m) m.checked = true;
      }
    }
    updateSummary();
  }

  servicesBox.addEventListener("change", () => renderSubItems());

  // ---------- Bước 3: chọn nhân viên (theo ngày) ----------
  async function loadStaffForDate() {
    const date = dateInput.value;
    const keep = staffSelect.value;
    staffSelect.innerHTML = '<option value="">Để salon sắp xếp</option>';

    if (!date) {
      staffHint.textContent = "Chọn ngày hẹn để xem nhân viên làm việc.";
      return;
    }
    staffHint.textContent = "Đang tải nhân viên...";
    try {
      const res = await fetch(
        `/api/staff/available?date=${encodeURIComponent(date)}`,
      );
      const data = await res.json();
      if (date !== dateInput.value) return; // đã đổi ngày trong lúc chờ
      if (!res.ok) throw new Error(data.message);

      (data.staff || []).forEach((s) => {
        const opt = document.createElement("option");
        opt.value = s.id;
        opt.textContent = s.name + (s.role ? ` · ${s.role}` : "");
        staffSelect.appendChild(opt);
      });
      if (keep && [...staffSelect.options].some((o) => o.value === keep)) {
        staffSelect.value = keep;
      }
      staffHint.textContent = data.staff?.length
        ? ""
        : "Không có nhân viên làm việc ngày này. Salon sẽ tự sắp xếp.";
    } catch {
      staffHint.textContent = "Không tải được danh sách nhân viên.";
    }
  }

  // Giờ mà nhân viên đã bận trong ngày, ví dụ ["12:00", "12:30"]
  async function fetchStaffBusy(date, staffId) {
    if (!staffId) return [];
    try {
      const res = await fetch(
        `/api/staff/${staffId}/busy?date=${encodeURIComponent(date)}`,
      );
      if (!res.ok) return [];
      const data = await res.json();
      return data.busy || [];
    } catch {
      return [];
    }
  }

  // ---------- Bước 4: khung giờ (khóa giờ kín và giờ nhân viên bận) ----------
  async function renderSlots() {
    const date = dateInput.value;
    const staffId = staffSelect.value;
    if (!date)
      return note(slotBox, "Hãy chọn ngày hẹn trước để xem các khung giờ.");

    note(slotBox, "Đang tải khung giờ...");
    try {
      const [res, busy] = await Promise.all([
        fetch(`/api/bookings/availability?date=${encodeURIComponent(date)}`),
        fetchStaffBusy(date, staffId),
      ]);
      const data = await res.json();
      if (date !== dateInput.value || staffId !== staffSelect.value) return; // đã đổi trong lúc chờ
      if (!res.ok)
        return note(slotBox, data.message || "Không tải được khung giờ.");

      slotBox.innerHTML = "";
      data.slots.forEach((s) => {
        const isBusy = busy.includes(s.time);
        slotBox.appendChild(
          makeChip("time", s.time, s.time, {
            disabled: !s.available || isBusy,
            title: isBusy
              ? "Nhân viên này đã có lịch"
              : s.available
                ? `Còn ${s.left} chỗ`
                : "Đã kín hoặc đã qua giờ",
          }),
        );
      });
    } catch {
      note(slotBox, "Không kết nối được máy chủ, vui lòng thử lại.");
    }
    updateSummary();
  }

  // ---------- Tóm tắt ----------
  function updateSummary() {
    const item = form.querySelector('input[name="item"]:checked');
    const time = form.querySelector('input[name="time"]:checked');
    const staffName =
      staffSelect.value && staffSelect.options[staffSelect.selectedIndex]
        ? staffSelect.options[staffSelect.selectedIndex].textContent.split(
            " · ",
          )[0]
        : "";
    const parts = [
      item && `${item.dataset.group} · ${item.dataset.label}`,
      dateInput.value && formatDate(dateInput.value),
      time && time.value,
      staffName,
    ].filter(Boolean);
    summary.textContent = parts.length
      ? "Lịch của bạn: " + parts.join(" · ")
      : "";
  }

  dateInput.addEventListener("change", () => {
    loadStaffForDate();
    renderSlots();
    updateSummary();
  });
  staffSelect.addEventListener("change", () => {
    renderSlots();
    updateSummary();
  });
  form.addEventListener("change", updateSummary);

  // ---------- Gửi lịch ----------
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const val = (id) => document.getElementById(id).value.trim();
    const item = form.querySelector('input[name="item"]:checked');
    const time = form.querySelector('input[name="time"]:checked');

    if (!val("bName") || !val("bPhone"))
      return showError("Vui lòng điền họ tên và số điện thoại.");
    if (!/^0\d{9}$/.test(val("bPhone").replace(/\s/g, ""))) {
      return showError("Số điện thoại cần có 10 chữ số và bắt đầu bằng 0.");
    }
    if (val("bEmail") && !/^\S+@\S+\.\S+$/.test(val("bEmail"))) {
      return showError("Email chưa đúng định dạng.");
    }
    if (!item) return showError("Vui lòng chọn nhóm và dịch vụ cụ thể.");
    if (!dateInput.value) return showError("Vui lòng chọn ngày hẹn.");
    if (!time) return showError("Vui lòng chọn giờ hẹn.");

    const body = {
      name: val("bName"),
      phone: val("bPhone"),
      email: val("bEmail"),
      serviceId: Number(item.value), // id của DỊCH VỤ CON
      date: dateInput.value,
      time: time.value,
      note: val("bNote"),
      staffId: staffSelect.value ? Number(staffSelect.value) : null,
    };

    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    showError("Đang gửi...", true);

    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await res.json().catch(() => ({}));

      if (!res.ok) {
        showError(result.message || "Không đặt được lịch, vui lòng thử lại.");
        if (res.status === 409) renderSlots(); // giờ vừa kín hoặc nhân viên vừa bận
        return;
      }

      const b = result.booking || {};
      form.reset();
      prefill();
      renderSubItems();
      await loadStaffForDate();
      await renderSlots();
      showError(
        `${result.message || "Đặt lịch thành công."} (${b.serviceName || item.dataset.label}, ${formatDate(body.date)} lúc ${body.time})`,
        true,
      );
    } catch {
      showError(
        "Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.",
      );
    } finally {
      btn.disabled = false;
    }
  });

  // ---------- Khởi động ----------
  loadServices();
  renderSlots();
  loadStaffForDate();
  loadUser().then((user) => {
    currentUser = user;
    prefill();
  });
})();
