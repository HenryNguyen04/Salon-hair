const router = require("express").Router();
const bcrypt = require("bcryptjs");
const db = require("../config/db");
const {
  signToken,
  setAuthCookie,
  clearAuthCookie,
  requireAuth,
} = require("../middleware/auth");
const {
  EMAIL_RE,
  PHONE_RE,
  str,
  bad,
  cleanPhone,
} = require("../middleware/validate");
const { HttpError } = require("../middleware/errorHandler");

// Hash giả để thời gian phản hồi không lộ email có tồn tại hay không
const DUMMY_HASH = bcrypt.hashSync("dummy-password", 10);

// POST /api/register  { name, email, phone, password }
router.post("/register", async (req, res, next) => {
  try {
    const name = str(req.body.name);
    const email = str(req.body.email).toLowerCase();
    const phone = cleanPhone(req.body.phone);
    const password =
      typeof req.body.password === "string" ? req.body.password : "";

    if (!name) throw bad("Vui lòng nhập họ và tên.");
    if (name.length > 100) throw bad("Họ và tên quá dài.");
    if (!EMAIL_RE.test(email)) throw bad("Email chưa đúng định dạng.");
    if (phone && !PHONE_RE.test(phone))
      throw bad("Số điện thoại cần có 10 chữ số và bắt đầu bằng 0.");
    if (password.length < 6) throw bad("Mật khẩu phải có ít nhất 6 ký tự.");
    if (password.length > 72) throw bad("Mật khẩu tối đa 72 ký tự.");

    if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) {
      throw new HttpError(409, "Email này đã được đăng ký.");
    }

    const hash = await bcrypt.hash(password, 10);
    const info = db
      .prepare(
        "INSERT INTO users (name, email, phone, password_hash) VALUES (?, ?, ?, ?)",
      )
      .run(name, email, phone || null, hash);

    res.status(201).json({
      message: "Đăng ký thành công.",
      user: {
        id: Number(info.lastInsertRowid),
        name,
        email,
        phone: phone || null,
        role: "customer",
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/login  { email, password, remember }
router.post("/login", async (req, res, next) => {
  try {
    const email = str(req.body.email).toLowerCase();
    const password =
      typeof req.body.password === "string" ? req.body.password : "";
    const remember = req.body.remember === true;

    const row = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    const ok = await bcrypt.compare(
      password,
      row ? row.password_hash : DUMMY_HASH,
    );
    if (!row || !ok)
      throw new HttpError(401, "Email hoặc mật khẩu không đúng.");

    setAuthCookie(res, signToken(row, remember), remember);
    res.json({
      message: "Đăng nhập thành công.",
      user: {
        id: row.id,
        name: row.name,
        email: row.email,
        phone: row.phone,
        role: row.role,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/logout
router.post("/logout", (_req, res) => {
  clearAuthCookie(res);
  res.json({ message: "Đã đăng xuất." });
});

// GET /api/me
router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// PUT /api/me  { name, phone }  -> cập nhật thông tin cá nhân (email không đổi được)
router.put("/me", requireAuth, (req, res, next) => {
  try {
    const name = str(req.body.name);
    const phone = cleanPhone(req.body.phone);

    if (!name) throw bad("Vui lòng nhập họ và tên.");
    if (name.length > 100) throw bad("Họ và tên quá dài.");
    if (phone && !PHONE_RE.test(phone))
      throw bad("Số điện thoại cần có 10 chữ số và bắt đầu bằng 0.");

    db.prepare("UPDATE users SET name = ?, phone = ? WHERE id = ?").run(
      name,
      phone || null,
      req.user.id,
    );
    const user = db
      .prepare("SELECT id, name, email, phone, role FROM users WHERE id = ?")
      .get(req.user.id);
    res.json({ message: "Đã lưu thông tin.", user });
  } catch (err) {
    next(err);
  }
});

// PUT /api/me/password  { currentPassword, newPassword }
router.put("/me/password", requireAuth, async (req, res, next) => {
  try {
    const current =
      typeof req.body.currentPassword === "string" ? req.body.currentPassword : "";
    const next_ =
      typeof req.body.newPassword === "string" ? req.body.newPassword : "";

    if (!current) throw bad("Vui lòng nhập mật khẩu hiện tại.");
    if (next_.length < 6) throw bad("Mật khẩu mới phải có ít nhất 6 ký tự.");
    if (next_.length > 72) throw bad("Mật khẩu tối đa 72 ký tự.");

    const row = db
      .prepare("SELECT password_hash FROM users WHERE id = ?")
      .get(req.user.id);
    if (!row || !(await bcrypt.compare(current, row.password_hash)))
      throw bad("Mật khẩu hiện tại không đúng.");
    if (await bcrypt.compare(next_, row.password_hash))
      throw bad("Mật khẩu mới phải khác mật khẩu hiện tại.");

    const hash = await bcrypt.hash(next_, 10);
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
      hash,
      req.user.id,
    );
    res.json({ message: "Đã đổi mật khẩu." });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
