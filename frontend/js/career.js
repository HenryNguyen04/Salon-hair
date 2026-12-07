(() => {
  const form = document.getElementById("applyForm");
  const errorBox = document.getElementById("cError");
  const submitBtn = form.querySelector("button[type=submit]");
  const gate = document.getElementById("loginGate");

  const val = (id) => document.getElementById(id).value.trim();

  function showMsg(msg, ok = false) {
    errorBox.classList.toggle("ok", ok);
    errorBox.textContent = msg;
  }

  function authHeaders() {
    const headers = { "Content-Type": "application/json" };
    const token = localStorage.getItem("token");
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }

  // ---- Kiểm tra đăng nhập: chưa đăng nhập thì ẩn form ----
  async function checkLogin() {
    try {
      const res = await fetch("/api/me", { headers: authHeaders() });
      if (!res.ok) return null;
      const data = await res.json();
      return data.user || data;
    } catch {
      return null;
    }
  }

  checkLogin().then((user) => {
    if (!user) {
      if (gate) gate.hidden = false;
      form.hidden = true;
      return;
    }
    // Điền sẵn thông tin từ tài khoản, chỉ điền ô còn trống
    const fill = (id, v) => {
      const el = document.getElementById(id);
      if (el && v && !el.value) el.value = v;
    };
    fill("fName", user.name);
    fill("fEmail", user.email);
    fill("fPhone", user.phone);
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const position = form.querySelector('input[name="position"]:checked');
    const types = [...form.querySelectorAll('input[name="type"]:checked')].map(
      (t) => t.value,
    );
    const phone = val("fPhone").replace(/\s/g, "");

    // ---- Kiểm tra nhanh ở trình duyệt (server sẽ kiểm tra lại) ----
    if (
      !val("fName") ||
      !val("fAddress") ||
      !val("fCity") ||
      !phone ||
      !val("fEmail")
    ) {
      return showMsg("Vui lòng điền đầy đủ các mục có dấu *.");
    }
    if (!/^0\d{9}$/.test(phone)) {
      return showMsg("Số điện thoại cần có 10 chữ số và bắt đầu bằng 0.");
    }
    if (!/^\S+@\S+\.\S+$/.test(val("fEmail"))) {
      return showMsg("Email chưa đúng định dạng.");
    }
    if (
      !document.getElementById("fLegal").checked ||
      !document.getElementById("fAge").checked
    ) {
      return showMsg("Bạn cần xác nhận cả hai điều kiện ứng tuyển.");
    }
    if (!position) return showMsg("Vui lòng chọn vị trí ứng tuyển.");
    if (types.length === 0) return showMsg("Vui lòng chọn hình thức làm việc.");

    const body = {
      name: val("fName"),
      address: val("fAddress"),
      city: val("fCity"),
      phone,
      email: val("fEmail"),
      social: val("fSocial"),
      position: position.value,
      types,
    };

    submitBtn.disabled = true;
    showMsg("Đang gửi hồ sơ...", true);

    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(body),
      });
      const result = await res.json().catch(() => ({}));

      if (res.status === 401) {
        return showMsg("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
      }
      if (!res.ok) {
        return showMsg(
          result.message || "Không gửi được hồ sơ, vui lòng thử lại.",
        );
      }

      form.reset();
      showMsg(
        result.message || "Đã nhận hồ sơ. Chúng tôi sẽ liên hệ bạn sớm.",
        true,
      );
    } catch {
      showMsg("Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.");
    } finally {
      submitBtn.disabled = false;
    }
  });
})();
