(() => {
  const ITEMS = [
    {
      title: "Blonde ánh kim",
      service: "Nhuộm tóc",
      img: "/img/blonde.jpg",
      desc: "Tông vàng sáng nhẹ, nâng tone đều màu và giữ độ bóng tự nhiên cho mái tóc.",
    },
    {
      title: "Nâu hạt dẻ",
      service: "Nhuộm tóc",
      img: "/img/nau-hat-de.jpg",
      desc: "Màu nâu ấm dễ phối với da Việt, phù hợp cả khi đi làm lẫn đi chơi.",
    },
    {
      title: "Sóng nước mềm",
      service: "Uốn tóc",
      img: "/img/song-nuoc.jpg",
      desc: "Lọn sóng lớn, buông mềm quanh vai, tạo độ phồng tự nhiên cho tóc mỏng.",
    },
    {
      title: "Uốn cụp tự nhiên",
      service: "Uốn tóc",
      img: "/img/uon-cup.jpg",
      desc: "Phần đuôi cụp nhẹ, dễ tạo kiểu mỗi ngày và giữ nếp lâu.",
    },
    {
      title: "Layer nhẹ",
      service: "Cắt tóc",
      img: "/img/layer-nhe.jpg",
      desc: "Các lớp tóc mỏng giúp mái tóc có chuyển động, hợp nhiều dáng mặt.",
    },
    {
      title: "Bob ngang vai",
      service: "Cắt tóc",
      img: "/img/bob-ngang-vai.jpg",
      desc: "Đường cắt gọn, thanh lịch và dễ chăm sóc cho người bận rộn.",
    },
    {
      title: "Phục hồi sau tẩy",
      service: "Phục hồi tóc",
      img: "/img/phuc-hoi-sau-tay.png",
      desc: "Liệu trình phục hồi cho tóc khô xơ sau khi tẩy hoặc nhuộm nhiều lần.",
    },
    {
      title: "Hấp dầu bóng mượt",
      service: "Phục hồi tóc",
      img: "/img/hap-dau.jpg",
      desc: "Cấp ẩm sâu, giúp tóc mềm và bóng, giảm tình trạng chẻ ngọn.",
    },
  ];
  const ALL = "Tất cả";
  // ===========================================

  const grid = document.getElementById("grid");
  const filterBox = document.getElementById("filter");
  const dlg = document.getElementById("lightbox");
  const lbMedia = document.getElementById("lbMedia");
  const lbTag = document.getElementById("lbTag");
  const lbTitle = document.getElementById("lbTitle");
  const lbDesc = document.getElementById("lbDesc");
  const lbBook = document.getElementById("lbBook");
  const lbPrev = document.getElementById("lbPrev");
  const lbNext = document.getElementById("lbNext");

  let current = ALL;
  let visible = ITEMS;
  let index = 0;

  // Tạo khung ảnh; nếu ảnh không tải được thì thay bằng khung màu có tên kiểu tóc
  function makeMedia(item, className) {
    const wrap = document.createElement("div");
    wrap.className = className;

    const img = new Image();
    img.alt = item.title;
    img.loading = "lazy";
    img.addEventListener("error", () => {
      img.remove();
      wrap.classList.add("is-empty");
      const ph = document.createElement("span");
      ph.className = "col-ph";
      ph.textContent = "✦";
      wrap.appendChild(ph);
    });
    img.src = item.img;

    wrap.appendChild(img);
    return wrap;
  }

  // ---- Bộ lọc ----
  function renderFilter() {
    const names = [ALL, ...new Set(ITEMS.map((i) => i.service))];
    filterBox.innerHTML = "";
    names.forEach((name) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "col-btn";
      b.textContent = name;
      b.setAttribute("aria-pressed", String(name === current));
      b.addEventListener("click", () => {
        current = name;
        renderFilter();
        renderGrid();
      });
      filterBox.appendChild(b);
    });
  }

  // ---- Lưới ảnh ----
  function renderGrid() {
    visible =
      current === ALL ? ITEMS : ITEMS.filter((i) => i.service === current);
    grid.innerHTML = "";

    visible.forEach((item, i) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "col-btn col-card";
      card.style.setProperty("--i", i);
      card.setAttribute("aria-label", `Xem ${item.title}`);

      const info = document.createElement("span");
      info.className = "col-info";
      const title = document.createElement("span");
      title.className = "col-title";
      title.textContent = item.title;
      const service = document.createElement("span");
      service.className = "col-service";
      service.textContent = item.service;
      info.append(title, service);

      card.append(makeMedia(item, "col-thumb"), info);
      card.addEventListener("click", () => openLightbox(i));
      grid.appendChild(card);
    });
  }

  // ---- Cửa sổ xem ảnh lớn ----
  function fillLightbox() {
    const item = visible[index];
    lbMedia.replaceChildren(makeMedia(item, "col-lb-img"));
    lbTag.textContent = item.service;
    lbTitle.textContent = item.title;
    lbDesc.textContent = item.desc || "";
    // Trang đặt lịch đọc ?service=... và chọn sẵn dịch vụ
    lbBook.href = `./booking.html?service=${encodeURIComponent(item.service)}`;
    const many = visible.length > 1;
    lbPrev.hidden = lbNext.hidden = !many;
  }

  function openLightbox(i) {
    index = i;
    fillLightbox();
    if (!dlg.open) dlg.showModal();
    document.body.style.overflow = "hidden";
  }

  function step(dir) {
    index = (index + dir + visible.length) % visible.length;
    fillLightbox();
  }

  lbPrev.addEventListener("click", () => step(-1));
  lbNext.addEventListener("click", () => step(1));
  document
    .getElementById("lbClose")
    .addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) dlg.close();
  }); // bấm ra ngoài để đóng
  dlg.addEventListener("close", () => {
    document.body.style.overflow = "";
  });
  dlg.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  });

  renderFilter();
  renderGrid();
})();
