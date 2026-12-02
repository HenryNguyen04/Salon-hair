(() => {
  const form = document.getElementById("bookingForm");
  const dateInput = document.getElementById("bDate");
  const servicesBox = document.getElementById("services");
  const slotBox = document.getElementById("slots");
  const errorBox = document.getElementById("bError");
  const summary = document.getElementById("summary");

  const ME_URL = "/api/me";
  let currentUser = null;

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

  const todayStr = () => new Date().toLocaleDateString("en-CA");
  dateInput.min = todayStr();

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

  async function loadServices() {
    try {
      const res = await fetch("/api/services");
      const data = await res.json();
      const list = Array.isArray(data) ? data : data.services || [];
      if (!res.ok || !list.length) throw new Error();

      servicesBox.innerHTML = "";
      list.forEach((s) =>
        servicesBox.appendChild(makeChip("service", s.id, s.name)),
      );

      // ?service= nhận slug (haircut), id (3) hoặc tên dịch vụ
      const wanted = (
        new URLSearchParams(location.search).get("service") || ""
      ).toLowerCase();
      if (wanted) {
        const svc = list.find(
          (s) =>
            String(s.slug || "").toLowerCase() === wanted ||
            String(s.id) === wanted ||
            String(s.name || "").toLowerCase() === wanted,
        );
        const match =
          svc &&
          [...servicesBox.querySelectorAll("input")].find(
            (i) => i.value === String(svc.id),
          );
        if (match) {
          match.checked = true;
          updateSummary();
        }
      }
    } catch {
      note(
        servicesBox,
        "Không tải được danh sách dịch vụ. Vui lòng tải lại trang.",
      );
    }
  }

  async function renderSlots() {
    const date = dateInput.value;
    if (!date)
      return note(slotBox, "Hãy chọn ngày hẹn trước để xem các khung giờ.");

    note(slotBox, "Đang tải khung giờ...");
    try {
      const res = await fetch(
        `/api/bookings/availability?date=${encodeURIComponent(date)}`,
      );
      const data = await res.json();
      if (date !== dateInput.value) return;
      if (!res.ok)
        return note(slotBox, data.message || "Không tải được khung giờ.");

      slotBox.innerHTML = "";
      data.slots.forEach((s) =>
        slotBox.appendChild(
          makeChip("time", s.time, s.time, {
            disabled: !s.available,
            title: s.available ? `Còn ${s.left} chỗ` : "Đã kín hoặc đã qua giờ",
          }),
        ),
      );
    } catch {
      note(slotBox, "Không kết nối được máy chủ, vui lòng thử lại.");
    }
    updateSummary();
  }

  function updateSummary() {
    const service = form.querySelector('input[name="service"]:checked');
    const time = form.querySelector('input[name="time"]:checked');
    const parts = [
      service && service.dataset.label,
      dateInput.value && formatDate(dateInput.value),
      time && time.value,
    ].filter(Boolean);
    summary.textContent = parts.length
      ? "Lịch của bạn: " + parts.join(" · ")
      : "";
  }

  dateInput.addEventListener("change", () => {
    renderSlots();
    updateSummary();
  });
  form.addEventListener("change", updateSummary);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const val = (id) => document.getElementById(id).value.trim();
    const service = form.querySelector('input[name="service"]:checked');
    const time = form.querySelector('input[name="time"]:checked');

    if (!val("bName") || !val("bPhone"))
      return showError("Vui lòng điền họ tên và số điện thoại.");
    if (!/^0\d{9}$/.test(val("bPhone").replace(/\s/g, ""))) {
      return showError("Số điện thoại cần có 10 chữ số và bắt đầu bằng 0.");
    }
    if (val("bEmail") && !/^\S+@\S+\.\S+$/.test(val("bEmail"))) {
      return showError("Email chưa đúng định dạng.");
    }
    if (!service) return showError("Vui lòng chọn dịch vụ.");
    if (!dateInput.value) return showError("Vui lòng chọn ngày hẹn.");
    if (!time) return showError("Vui lòng chọn giờ hẹn.");

    const body = {
      name: val("bName"),
      phone: val("bPhone"),
      email: val("bEmail"),
      serviceId: Number(service.value),
      date: dateInput.value,
      time: time.value,
      note: val("bNote"),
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
        if (res.status === 409) renderSlots();
        return;
      }

      const b = result.booking || {};
      form.reset();
      prefill();
      await renderSlots();
      updateSummary();
      showError(
        `${result.message || "Đặt lịch thành công."} (${b.serviceName || service.dataset.label}, ${formatDate(body.date)} lúc ${body.time})`,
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

  loadServices();
  renderSlots();
  loadUser().then((user) => {
    currentUser = user;
    prefill();
  });
})();
