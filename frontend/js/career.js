(() => {
  const form = document.getElementById("applyForm");
  const errorBox = document.getElementById("cError");
  const submitBtn = form.querySelector("button[type=submit]");

  function showMsg(msg, ok = false) {
    errorBox.classList.toggle("ok", ok);
    errorBox.textContent = msg;
  }

  const val = (id) => document.getElementById(id).value.trim();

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

    // ---- Gửi lên POST /api/applications ----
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await res.json().catch(() => ({}));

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
