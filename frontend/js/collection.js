(() => {
  const $ = (id) => document.getElementById(id);

  // ====== ĐƯỜNG DẪN API: sửa cho khớp back-end ======
  const API = {
    me: "/api/me",
    list: "/api/collection", // công khai -> { items: [{ id, name, service, description, image }] }
    items: "/api/admin/collection", // POST thêm (multipart) -> { item }
    item: (id) => `/api/admin/collection/${id}`, // PUT (multipart) -> { item } ; DELETE
  };

  // Dịch vụ cho ô chọn và bộ lọc. Tên phải trùng tên dịch vụ trong bảng services
  // để nút "Đặt kiểu này" chọn đúng dịch vụ ở trang đặt lịch.
  const SERVICES = ["Nhuộm tóc", "Uốn tóc", "Cắt tóc", "Phục hồi tóc"];

  // Dữ liệu mẫu, dùng khi API chưa có để trang vẫn hiển thị đủ nội dung
  const SEED = [
    {
      id: "s1",
      name: "Blonde ánh kim",
      service: "Nhuộm tóc",
      image: "/img/blonde.jpg",
      description:
        "Tông vàng sáng nhẹ, nâng tone đều màu và giữ độ bóng tự nhiên.",
    },
    {
      id: "s2",
      name: "Nâu hạt dẻ",
      service: "Nhuộm tóc",
      image: "/img/collection/nau-hat-de.jpg",
      description:
        "Màu nâu ấm, dễ phối với da Việt, phù hợp cả khi đi làm lẫn đi chơi.",
    },
    {
      id: "s3",
      name: "Sóng nước mềm",
      service: "Uốn tóc",
      image: "/img/collection/song-nuoc.jpg",
      description: "Lọn sóng lớn, buông mềm quanh vai, tạo độ phồng tự nhiên.",
    },
    {
      id: "s4",
      name: "Uốn cụp tự nhiên",
      service: "Uốn tóc",
      image: "/img/collection/uon-cup.jpg",
      description: "Phần đuôi cụp nhẹ, dễ tạo kiểu mỗi ngày và giữ nếp lâu.",
    },
    {
      id: "s5",
      name: "Layer nhẹ",
      service: "Cắt tóc",
      image: "/img/collection/layer-nhe.jpg",
      description:
        "Các lớp tóc mỏng giúp mái tóc có chuyển động, hợp nhiều dáng mặt.",
    },
    {
      id: "s6",
      name: "Bob ngang vai",
      service: "Cắt tóc",
      image: "/img/collection/bob-ngang-vai.jpg",
      description: "Đường cắt gọn, thanh lịch và dễ chăm sóc.",
    },
    {
      id: "s7",
      name: "Phục hồi sau tẩy",
      service: "Phục hồi tóc",
      image: "/img/collection/phuc-hoi-sau-tay.jpg",
      description:
        "Liệu trình cho tóc khô xơ sau khi tẩy hoặc nhuộm nhiều lần.",
    },
    {
      id: "s8",
      name: "Hấp dầu bóng mượt",
      service: "Phục hồi tóc",
      image: "/img/collection/hap-dau.jpg",
      description: "Cấp ẩm sâu, giúp tóc mềm và bóng, giảm chẻ ngọn.",
    },
  ];

  const ALL = "Tất cả";
  let items = [];
  let isAdmin = false;
  let filter = ALL;
  let visible = [];
  let index = 0;
  let editingId = null;
  let previewUrl = null;

  // Tên dịch vụ đã có trong bộ sưu tập (không trùng)
  const usedServices = () => [
    ...new Set(items.map((i) => i.service).filter(Boolean)),
  ];

  // Gõ "nhuộm tóc" thì đổi thành đúng tên đã có "Nhuộm tóc", tránh tạo hai mục giống nhau
  function canonicalService(raw) {
    const s = raw.replace(/\s+/g, " ").trim();
    const existing = [...SERVICES, ...usedServices()].find(
      (x) => x.toLowerCase() === s.toLowerCase(),
    );
    return existing || s;
  }

  function refreshServiceSuggestions() {
    const names = [...new Set([...SERVICES, ...usedServices()])];
    $("serviceList").replaceChildren(...names.map((n) => new Option(n, n)));
  }

  const grid = $("colGrid");
  const lb = $("colLightbox");
  const formDlg = $("colFormDialog");
  const form = $("colForm");

  // ---------- Tiện ích ----------
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  async function api(url, options = {}) {
    const headers = {};
    if (!(options.body instanceof FormData) && options.body)
      headers["Content-Type"] = "application/json";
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
    const t = $("colToast");
    t.textContent = text;
    t.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove("show"), 2600);
  }

  // Ảnh lỗi thì thay bằng khung màu, không để ô trống
  function media(item) {
    const wrap = el("div", "col-media");
    const img = new Image();
    img.alt = item.name;
    img.loading = "lazy";
    img.addEventListener("error", () => {
      img.remove();
      wrap.replaceWith(placeholder());
    });
    img.src = item.image;
    wrap.appendChild(img);
    return wrap;
  }
  const placeholder = () => el("div", "col-ph", "✦");

  // ---------- Bộ lọc ----------
  function renderFilter() {
    const names = [ALL, ...usedServices()];
    $("colFilter").replaceChildren(
      ...names.map((name) => {
        const b = el("button", "col-tab", name);
        b.type = "button";
        b.setAttribute("aria-pressed", String(name === filter));
        b.addEventListener("click", () => {
          filter = name;
          renderFilter();
          renderGrid();
        });
        return b;
      }),
    );
  }

  // ---------- Lưới ----------
  function card(item, i) {
    const c = el("article", "col-card");
    c.style.setProperty("--i", i);

    const open = el("button", "col-open");
    open.type = "button";
    open.setAttribute("aria-label", `Xem ${item.name}`);
    open.addEventListener("click", () => openLightbox(i));

    const info = el("div", "col-info");
    info.append(
      el("span", "col-title", item.name),
      el("span", "col-service", item.service),
    );

    c.append(media(item), open, info);

    if (isAdmin) {
      const tools = el("div", "col-card-tools");
      const edit = el("button", "col-icon-btn", "");
      edit.type = "button";
      edit.setAttribute("aria-label", "Sửa mẫu");
      edit.appendChild(el("i", "fa-solid fa-pen"));
      edit.addEventListener("click", () => openForm(item));
      const del = el("button", "col-icon-btn is-danger", "");
      del.type = "button";
      del.setAttribute("aria-label", "Xóa mẫu");
      del.appendChild(el("i", "fa-regular fa-trash-can"));
      del.addEventListener("click", () => removeItem(item));
      tools.append(edit, del);
      c.appendChild(tools);
    }
    return c;
  }

  function renderGrid() {
    visible =
      filter === ALL ? items : items.filter((i) => i.service === filter);
    grid.replaceChildren(...visible.map(card));
    $("colEmpty").hidden = visible.length > 0;
    $("colCount").textContent = visible.length ? `${visible.length} mẫu` : "";
  }

  // ---------- Xem ảnh lớn ----------
  function fillLightbox() {
    const item = visible[index];
    if (!item) return;
    $("lbMedia").replaceChildren(media(item));
    $("lbTag").textContent = item.service;
    $("lbTitle").textContent = item.name;
    $("lbDesc").textContent = item.description || "";
    $("lbBook").href =
      `./booking.html?service=${encodeURIComponent(item.service)}`;
    lb.dataset.single = String(visible.length <= 1);
    $("lbAdmin").hidden = !isAdmin;
  }

  function openLightbox(i) {
    index = i;
    fillLightbox();
    if (!lb.open) lb.showModal();
  }

  function step(dir) {
    index = (index + dir + visible.length) % visible.length;
    fillLightbox();
  }

  // ---------- Thêm / sửa ----------
  function resetPreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    $("fPreview").hidden = true;
    $("fPreview").removeAttribute("src");
  }

  function openForm(item = null) {
    editingId = item ? item.id : null;
    form.reset();
    resetPreview();
    $("fError").textContent = "";
    $("fTitle").textContent = item ? "Sửa mẫu" : "Thêm mẫu";
    $("fId").value = item ? item.id : "";
    $("fName").value = item ? item.name : "";
    $("fDesc").value = item ? item.description || "" : "";
    $("fService").value = item ? item.service : "";
    // Khi sửa, ảnh không bắt buộc đổi lại
    $("fImageHint").textContent = item ? "(bỏ trống nếu giữ ảnh cũ)" : "*";
    if (item) {
      $("fPreview").src = item.image;
      $("fPreview").hidden = false;
    }
    if (lb.open) lb.close();
    formDlg.showModal();
    $("fName").focus();
  }

  $("fImage").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return resetPreview();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    $("fPreview").src = previewUrl;
    $("fPreview").hidden = false;
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("fName").value.trim();
    const service = canonicalService($("fService").value);
    const desc = $("fDesc").value.trim();
    const file = $("fImage").files[0];
    const err = $("fError");
    err.textContent = "";

    if (!name) return (err.textContent = "Vui lòng nhập tên kiểu tóc.");
    if (!service) return (err.textContent = "Vui lòng nhập tên dịch vụ.");
    if (!editingId && !file)
      return (err.textContent = "Vui lòng chọn ảnh cho mẫu mới.");
    if (
      file &&
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      return (err.textContent = "Ảnh phải là JPG, PNG hoặc WebP.");
    }
    if (file && file.size > 3 * 1024 * 1024)
      return (err.textContent = "Ảnh tối đa 3 MB.");

    const fd = new FormData();
    fd.append("name", name);
    fd.append("service", service);
    fd.append("description", desc);
    if (file) fd.append("image", file);

    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const data = await api(editingId ? API.item(editingId) : API.items, {
        method: editingId ? "PUT" : "POST",
        body: fd,
      });
      const saved = data.item;
      items = editingId
        ? items.map((i) =>
            String(i.id) === String(editingId) ? { ...i, ...saved } : i,
          )
        : [...items.filter((i) => String(i.id) !== String(saved.id)), saved];
      refreshServiceSuggestions();
      renderFilter();
      renderGrid();
      formDlg.close();
      toast(editingId ? "Đã cập nhật mẫu." : "Đã thêm mẫu.");
    } catch (e2) {
      err.textContent =
        e2.status === 404 ? "Chưa có API quản lý bộ sưu tập." : e2.message;
    } finally {
      btn.disabled = false;
    }
  });

  // ---------- Xóa ----------
  async function removeItem(item) {
    if (!confirm(`Xóa mẫu "${item.name}"? Thao tác này không thể hoàn tác.`))
      return;
    try {
      await api(API.item(item.id), { method: "DELETE" });
      items = items.filter((i) => i.id !== item.id);
      if (lb.open) lb.close();
      renderFilter();
      renderGrid();
      toast("Đã xóa mẫu.");
    } catch (err) {
      toast(
        err.status === 404 ? "Chưa có API quản lý bộ sưu tập." : err.message,
      );
    }
  }

  // ---------- Sự kiện chung ----------
  $("lbPrev").addEventListener("click", () => step(-1));
  $("lbNext").addEventListener("click", () => step(1));
  $("lbClose").addEventListener("click", () => lb.close());
  lb.addEventListener("click", (e) => {
    if (e.target === lb) lb.close();
  });
  lb.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  });
  lb.querySelector('[data-action="lb-edit"]').addEventListener("click", () => {
    const item = visible[index];
    if (item) openForm(item);
  });
  lb.querySelector('[data-action="lb-delete"]').addEventListener(
    "click",
    () => {
      const item = visible[index];
      if (item) removeItem(item);
    },
  );

  formDlg.addEventListener("click", (e) => {
    if (e.target === formDlg) formDlg.close();
  });
  formDlg
    .querySelector('[data-action="close-form"]')
    .addEventListener("click", () => formDlg.close());
  formDlg.addEventListener("close", resetPreview);
  $("colAdd").addEventListener("click", () => openForm());

  // ---------- Khởi động ----------
  (async () => {
    try {
      const me = await api(API.me);
      isAdmin = (me.user || me).role === "admin";
    } catch {
      isAdmin = false;
    }
    $("colAdminBar").hidden = !isAdmin;

    // Ô chọn dịch vụ trong form

    try {
      const data = await api(API.list);
      items = data.items || [];
    } catch {
      items = SEED;
    }
    refreshServiceSuggestions();
    renderFilter();
    renderGrid();
  })();
})();
