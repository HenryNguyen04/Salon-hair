(() => {
  const $ = (id) => document.getElementById(id);
  const grid = $("serviceGrid");
  if (!grid) return;

  // ====== ĐƯỜNG DẪN API: sửa ở đây cho khớp back-end của bạn ======
  const API = {
    me: "/api/me",
    publicList: "/api/services/catalog", // công khai, chỉ trả nhóm đang hiển thị -> { groups: [...] }
    adminList: "/api/admin/services", // admin, trả cả nhóm đang ẩn -> { groups: [...] }
    groups: "/api/admin/services/groups", // POST tạo -> { group } ; PUT/DELETE  .../groups/:id
    itemsOf: (groupId) => `/api/admin/services/groups/${groupId}/items`, // POST -> { item }
    item: (id) => `/api/admin/services/items/${id}`, // PUT -> { item } ; DELETE
  };
  // group: { id, name, slug, description, image, sortOrder, isActive, items: [...] }
  // item:  { id, name, priceType: "from" | "fixed" | "free", price: số nguyên VNĐ }
  // ================================================================

  const money = (n) =>
    new Intl.NumberFormat("vi-VN").format(Number(n) || 0) + "đ";
  let groups = [];
  let isAdmin = false;
  let importing = false;

  // Đọc các thẻ viết cứng trong HTML (trước khi render ghi đè) để admin nhập vào hệ thống 1 lần
  function readStaticCards() {
    return [...grid.querySelectorAll(":scope > .service-card")].map(
      (card, i) => {
        const href =
          card.querySelector(".btn-book")?.getAttribute("href") || "";
        const slug =
          new URLSearchParams(href.split("?")[1] || "").get("service") || "";
        const img = card.querySelector(":scope > img");
        return {
          name: card.querySelector("h3")?.textContent.trim() || "",
          slug,
          description: (card.querySelector(".service-desc")?.textContent || "")
            .replace(/\s+/g, " ")
            .trim(),
          imageUrl: img ? img.getAttribute("src") : "",
          sortOrder: i,
          items: [...card.querySelectorAll("li")].map((li) => {
            const priceEl = li.querySelector(".service-price");
            const text = (priceEl?.textContent || "")
              .replace(/\s+/g, " ")
              .trim();
            const free = /miễn phí/i.test(text);
            return {
              name: (
                li.querySelector(":scope > span:not(.service-price)")
                  ?.textContent || ""
              ).trim(),
              priceType: free
                ? "free"
                : priceEl?.querySelector("small")
                  ? "from"
                  : "fixed",
              price: free ? 0 : Number(text.replace(/\D/g, "")) || 0,
            };
          }),
        };
      },
    );
  }
  const staticGroups = readStaticCards();

  // ---------- Gọi API ----------
  async function api(url, options = {}) {
    const headers = {};
    if (!(options.body instanceof FormData))
      headers["Content-Type"] = "application/json";
    const token = localStorage.getItem("token");
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      let msg = data.message || "Có lỗi xảy ra, vui lòng thử lại.";
      // 404: ghi rõ đường dẫn đã gọi để đối chiếu với back-end
      if (res.status === 404)
        msg += ` [404 ${(options.method || "GET").toUpperCase()} ${url}]`;
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function toast(text) {
    const t = $("sv-toast");
    t.textContent = text;
    t.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove("show"), 2600);
  }
  const handleError = (err) =>
    err.status === 401 ? location.replace("./login.html") : toast(err.message);

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function iconBtn(action, icon, label) {
    const b = el("button", "sv-icon-btn");
    b.type = "button";
    b.dataset.action = action;
    b.setAttribute("aria-label", label);
    b.appendChild(el("i", icon));
    return b;
  }

  function fillPrice(node, item) {
    if (item.priceType === "free") return node.replaceChildren("Miễn phí");
    if (item.priceType === "from")
      return node.replaceChildren(
        el("small", "", "từ"),
        " " + money(item.price),
      );
    node.replaceChildren(money(item.price));
  }

  // ---------- Vẽ thẻ dịch vụ (cùng cấu trúc HTML với bản viết cứng) ----------
  function itemNode(it) {
    const li = el("li");
    li.dataset.id = it.id;
    li.appendChild(el("span", "", it.name));
    const price = el("span", "service-price");
    fillPrice(price, it);
    if (!isAdmin) {
      li.appendChild(price);
      return li;
    }
    const tools = el("span", "svc-item-tools");
    tools.append(
      iconBtn("edit-item", "fa-solid fa-pen", "Sửa dịch vụ"),
      iconBtn("delete-item", "fa-regular fa-trash-can", "Xóa dịch vụ"),
    );
    const right = el("span", "svc-right");
    right.append(price, tools);
    li.appendChild(right);
    return li;
  }

  function adminButton(action, icon, text, cls) {
    const b = el("button", "sv-btn sv-btn-sm " + cls);
    b.type = "button";
    b.dataset.action = action;
    b.append(el("i", icon), " " + text);
    return b;
  }

  function cardNode(g) {
    const card = el(
      "div",
      "service-card" + (isAdmin && !g.isActive ? " is-hidden-group" : ""),
    );
    card.dataset.id = g.id;

    if (isAdmin) {
      const tools = el("div", "svc-tools");
      if (!g.isActive)
        tools.appendChild(el("span", "svc-hidden-badge", "Đang ẩn"));
      tools.append(
        adminButton(
          "edit-group",
          "fa-solid fa-pen",
          "Sửa nhóm",
          "sv-btn-ghost",
        ),
        adminButton(
          "delete-group",
          "fa-regular fa-trash-can",
          "Xóa",
          "sv-btn-danger",
        ),
      );
      card.appendChild(tools);
    }

    if (g.image) {
      const img = el("img");
      img.src = g.image;
      img.alt = g.name;
      card.appendChild(img);
    } else if (isAdmin) {
      card.appendChild(el("div", "svc-noimg", "✦"));
    }

    const content = el("div", "service-content");
    content.appendChild(el("h3", "", g.name));
    if (g.description)
      content.appendChild(el("p", "service-desc", g.description));

    const ul = el("ul");
    g.items.forEach((it) => ul.appendChild(itemNode(it)));
    content.appendChild(ul);

    if (isAdmin)
      content.appendChild(
        adminButton(
          "add-item",
          "fa-solid fa-plus",
          "Thêm dịch vụ",
          "sv-btn-link svc-add-item",
        ),
      );

    const book = el("a", "btn-book", "Đặt lịch trải nghiệm dịch vụ");
    book.href = `/Html/booking.html?service=${encodeURIComponent(g.slug)}`;
    content.appendChild(book);

    card.appendChild(content);
    return card;
  }

  function render() {
    const nodes = groups.map(cardNode);
    if (isAdmin && nodes.length === 0) {
      const empty = el("div", "svc-empty");
      empty.appendChild(
        el(
          "p",
          "",
          'Chưa có dịch vụ nào trong hệ thống. Bấm "Thêm nhóm dịch vụ" để tạo mới' +
            (staticGroups.length
              ? ", hoặc nhập nội dung đang viết cứng trên trang."
              : "."),
        ),
      );
      if (staticGroups.length)
        empty.appendChild(
          adminButton(
            "import-static",
            "fa-solid fa-file-import",
            `Nhập ${staticGroups.length} nhóm dịch vụ hiện có`,
            "sv-btn-gold",
          ),
        );
      nodes.push(empty);
    }
    grid.replaceChildren(...nodes);
  }

  const sortGroups = () =>
    groups.sort(
      (a, b) =>
        (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
        String(a.id).localeCompare(String(b.id), undefined, { numeric: true }),
    );
  const findGroup = (id) => groups.find((g) => String(g.id) === String(id));
  // Back-end có thể trả _id (MongoDB) hoặc id: quy về id
  const withId = (o) =>
    o && o.id === undefined && o._id !== undefined ? { ...o, id: o._id } : o;
  const normalizeGroup = (g) => ({
    ...withId(g),
    items: (g.items || []).map(withId),
  });
  const normalize = (list) => list.map(normalizeGroup);

  // ---------- Hộp thoại chung ----------
  const setBusy = (form, busy) =>
    (form.querySelector("[type=submit]").disabled = busy);
  document.querySelectorAll(".sv-dialog").forEach((d) =>
    d.addEventListener("click", (e) => {
      if (e.target === d) d.close();
    }),
  );

  // ---------- Nhóm dịch vụ ----------
  const gForm = $("formGroup");
  let slugTouched = false;
  let previewUrl = null;

  const slugify = (s) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/gi, "d")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

  function showPreview(src) {
    const img = $("gPreview");
    img.hidden = !src;
    if (src) img.src = src;
  }

  function openGroupDialog(g) {
    gForm.reset();
    slugTouched = !!g;
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    }
    $("gError").textContent = "";
    $("dlgGroupTitle").textContent = g
      ? "Sửa nhóm dịch vụ"
      : "Thêm nhóm dịch vụ";
    $("gId").value = g ? g.id : "";
    $("gName").value = g ? g.name : "";
    $("gSlug").value = g ? g.slug : "";
    $("gOrder").value = g ? (g.sortOrder ?? 0) : groups.length;
    $("gDesc").value = g ? g.description || "" : "";
    $("gActive").checked = g ? !!g.isActive : true;
    showPreview(g && g.image);
    $("dlgGroup").showModal();
    $("gName").focus();
  }

  $("gName").addEventListener("input", () => {
    if (!slugTouched) $("gSlug").value = slugify($("gName").value);
  });
  $("gSlug").addEventListener("input", () => {
    slugTouched = true;
  });
  $("gImage").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = file ? URL.createObjectURL(file) : null;
    showPreview(previewUrl);
  });

  gForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = $("gId").value;
    const name = $("gName").value.trim();
    const slug = $("gSlug").value.trim();
    const err = $("gError");
    err.textContent = "";

    if (!name) return (err.textContent = "Vui lòng nhập tên nhóm.");
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return (err.textContent =
        "Mã nhóm chỉ gồm chữ thường không dấu, số và dấu gạch ngang.");
    }
    if (groups.some((g) => g.slug === slug && String(g.id) !== id))
      return (err.textContent = "Mã nhóm này đã được dùng.");

    const fd = new FormData();
    fd.append("name", name);
    fd.append("slug", slug);
    fd.append("description", $("gDesc").value.trim());
    fd.append("sortOrder", $("gOrder").value || "0");
    fd.append("isActive", $("gActive").checked ? "true" : "false");
    const file = $("gImage").files[0];
    if (file) fd.append("image", file);

    setBusy(gForm, true);
    try {
      const data = await api(id ? `${API.groups}/${id}` : API.groups, {
        method: id ? "PUT" : "POST",
        body: fd,
      });
      const old = id ? findGroup(id) : null;
      const raw = data.group || data;
      const returned = normalizeGroup(raw);
      const saved = { ...old, ...returned };
      saved.items = raw.items ? returned.items : (old && old.items) || [];
      groups = id
        ? groups.map((g) => (String(g.id) === id ? saved : g))
        : [...groups, saved];
      sortGroups();
      render();
      $("dlgGroup").close();
      toast(id ? "Đã cập nhật nhóm dịch vụ." : "Đã thêm nhóm dịch vụ.");
    } catch (e2) {
      if (e2.status === 401) return location.replace("./login.html");
      err.textContent = e2.message;
    } finally {
      setBusy(gForm, false);
    }
  });

  async function deleteGroup(g) {
    if (
      !confirm(
        `Xóa nhóm "${g.name}" và toàn bộ ${g.items.length} dịch vụ bên trong? Thao tác này không thể hoàn tác.`,
      )
    )
      return;
    try {
      await api(`${API.groups}/${g.id}`, { method: "DELETE" });
      groups = groups.filter((x) => x.id !== g.id);
      render();
      toast("Đã xóa nhóm dịch vụ.");
    } catch (err) {
      handleError(err);
    }
  }

  // ---------- Dịch vụ và giá ----------
  const iForm = $("formItem");
  const priceType = () =>
    iForm.querySelector('input[name="priceType"]:checked').value;

  function updatePriceUI() {
    const type = priceType();
    $("iPriceField").hidden = type === "free";
    fillPrice($("iPreview"), {
      priceType: type,
      price: Number($("iPrice").value) || 0,
    });
  }

  function openItemDialog(g, item) {
    iForm.reset();
    $("iError").textContent = "";
    $("dlgItemTitle").textContent = item ? "Sửa dịch vụ" : "Thêm dịch vụ";
    $("iId").value = item ? item.id : "";
    $("iGroupId").value = g.id;
    $("iGroupName").textContent = g.name;
    $("iName").value = item ? item.name : "";
    iForm.querySelector(
      `input[name="priceType"][value="${item ? item.priceType : "from"}"]`,
    ).checked = true;
    $("iPrice").value = item && item.priceType !== "free" ? item.price : "";
    updatePriceUI();
    $("dlgItem").showModal();
    $("iName").focus();
  }

  iForm
    .querySelectorAll('input[name="priceType"]')
    .forEach((r) => r.addEventListener("change", updatePriceUI));
  $("iPrice").addEventListener("input", updatePriceUI);

  iForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = $("iId").value;
    const group = findGroup($("iGroupId").value);
    const name = $("iName").value.trim();
    const type = priceType();
    const price = type === "free" ? 0 : Number($("iPrice").value);
    const err = $("iError");
    err.textContent = "";

    if (!name) return (err.textContent = "Vui lòng nhập tên dịch vụ.");
    if (type !== "free" && (!Number.isInteger(price) || price <= 0)) {
      return (err.textContent =
        "Giá phải là số nguyên lớn hơn 0, hoặc chọn kiểu Miễn phí.");
    }

    if (!group || group.id === undefined || group.id === null) {
      return (err.textContent =
        'Nhóm này chưa có mã (id) từ server. Hãy bấm "Nhập dịch vụ hiện có" hoặc tải lại trang sau khi API hoạt động.');
    }

    setBusy(iForm, true);
    try {
      const data = await api(id ? API.item(id) : API.itemsOf(group.id), {
        method: id ? "PUT" : "POST",
        body: JSON.stringify({ name, priceType: type, price }),
      });
      const saved = withId(data.item || data);
      group.items = id
        ? group.items.map((it) => (String(it.id) === id ? saved : it))
        : [...group.items, saved];
      render();
      $("dlgItem").close();
      toast(id ? "Đã cập nhật dịch vụ." : "Đã thêm dịch vụ.");
    } catch (e2) {
      if (e2.status === 401) return location.replace("./login.html");
      err.textContent = e2.message;
    } finally {
      setBusy(iForm, false);
    }
  });

  async function deleteItem(g, item) {
    if (!confirm(`Xóa dịch vụ "${item.name}"?`)) return;
    try {
      await api(API.item(item.id), { method: "DELETE" });
      g.items = g.items.filter((x) => x.id !== item.id);
      render();
      toast("Đã xóa dịch vụ.");
    } catch (err) {
      handleError(err);
    }
  }

  // ---------- Nhập nội dung viết cứng vào database (chạy một lần) ----------
  async function importStatic() {
    if (importing || !staticGroups.length) return;
    if (
      !confirm(
        `Nhập ${staticGroups.length} nhóm dịch vụ đang viết cứng trên trang vào hệ thống?`,
      )
    )
      return;
    importing = true;
    try {
      for (const sg of staticGroups) {
        const fd = new FormData();
        fd.append("name", sg.name);
        fd.append("slug", sg.slug);
        fd.append("description", sg.description);
        fd.append("sortOrder", String(sg.sortOrder));
        fd.append("isActive", "true");
        if (sg.imageUrl) {
          try {
            const r = await fetch(sg.imageUrl);
            if (r.ok)
              fd.append("image", await r.blob(), sg.imageUrl.split("/").pop());
          } catch {}
        }
        const data = await api(API.groups, { method: "POST", body: fd });
        const g = normalizeGroup(data.group || data);
        for (const it of sg.items) {
          const d = await api(API.itemsOf(g.id), {
            method: "POST",
            body: JSON.stringify(it),
          });
          g.items.push(withId(d.item || d));
        }
        groups.push(g);
      }
      toast("Đã nhập dịch vụ vào hệ thống.");
    } catch (err) {
      handleError(err);
    } finally {
      importing = false;
      sortGroups();
      render();
    }
  }

  // ---------- Một bộ lắng nghe cho mọi nút có data-action (chỉ chạy với admin) ----------
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn || !isAdmin) return;
    const g = findGroup(btn.closest(".service-card")?.dataset.id);
    const li = btn.closest("li");
    const item =
      g && li ? g.items.find((it) => String(it.id) === li.dataset.id) : null;

    switch (btn.dataset.action) {
      case "add-group":
        return openGroupDialog();
      case "import-static":
        return importStatic();
      case "edit-group":
        return g && openGroupDialog(g);
      case "delete-group":
        return g && deleteGroup(g);
      case "add-item":
        return g && openItemDialog(g);
      case "edit-item":
        return g && item && openItemDialog(g, item);
      case "delete-item":
        return g && item && deleteItem(g, item);
      case "close-dialog":
        return btn.closest("dialog").close();
    }
  });

  // ---------- Bật giao diện admin ----------
  function enableAdminUI() {
    // CSS và font chỉ nạp cho admin, khách thường không tải thêm gì
    [
      "../admin-service.css",
      "https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;500&display=swap",
    ].forEach((href) => {
      const link = el("link");
      link.rel = "stylesheet";
      link.href = href;
      document.head.appendChild(link);
    });

    const wrapper = grid.closest(".services-wrapper") || grid.parentElement;
    wrapper.classList.add("is-admin");

    const bar = el("div", "svc-admin-bar");
    const msg = el("p");
    msg.append(
      el("i", "fa-solid fa-user-gear"),
      "Chế độ quản trị: bạn có thể thêm, sửa hoặc xóa dịch vụ ngay trên trang này.",
    );
    bar.append(
      msg,
      adminButton(
        "add-group",
        "fa-solid fa-plus",
        "Thêm nhóm dịch vụ",
        "sv-btn-gold",
      ),
    );
    wrapper.insertBefore(bar, grid);
  }

  // ---------- Khởi động ----------
  // Nội dung viết cứng trong HTML được giữ làm dự phòng: chỉ bị thay khi API trả về dữ liệu.
  (async () => {
    let user = null;
    try {
      const data = await api(API.me);
      user = data.user || data;
    } catch {}
    isAdmin = !!user && user.role === "admin";

    try {
      if (isAdmin) {
        enableAdminUI();
        groups = normalize((await api(API.adminList)).groups || []);
        sortGroups();
        render();
      } else {
        const list = normalize((await api(API.publicList)).groups || []).filter(
          (g) => g.isActive !== false,
        );
        if (list.length) {
          groups = list;
          sortGroups();
          render();
        }
      }
    } catch (err) {
      if (isAdmin)
        toast(
          err.status === 404
            ? "Chưa có API dịch vụ, đang hiển thị nội dung mẫu."
            : err.message,
        );
    }
  })();
})();
