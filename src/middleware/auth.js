const jwt = require("jsonwebtoken");
const db = require("../config/db");
const env = require("../config/env");
const { HttpError } = require("./errorHandler");

const COOKIE_NAME = "token";
const DAY = 24 * 60 * 60 * 1000;

function signToken(user, remember) {
  return jwt.sign({ sub: user.id }, env.jwtSecret, { expiresIn: remember ? "30d" : "1d" });
}

// remember = true -> cookie sống 30 ngày; false -> cookie phiên
function setAuthCookie(res, token, remember) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProd,
    ...(remember ? { maxAge: 30 * DAY } : {}),
  });
}

function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, sameSite: "lax", secure: env.isProd });
}

function loadUser(req) {
  // Nhận token từ cookie httpOnly, hoặc header Authorization: Bearer <token>
  const header = req.get("authorization") || "";
  const bearer = /^Bearer\s+(\S+)$/i.exec(header);
  const token = (bearer && bearer[1]) || (req.cookies && req.cookies[COOKIE_NAME]);
  if (!token) return null;
  try {
    const { sub } = jwt.verify(token, env.jwtSecret);
    return db.prepare("SELECT id, name, email, phone, role FROM users WHERE id = ?").get(sub) || null;
  } catch {
    return null;
  }
}

function optionalAuth(req, _res, next) {
  req.user = loadUser(req);
  next();
}

function requireAuth(req, _res, next) {
  req.user = loadUser(req);
  if (!req.user) return next(new HttpError(401, "Bạn cần đăng nhập để tiếp tục."));
  next();
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, (err) => {
    if (err) return next(err);
    if (req.user.role !== "admin") return next(new HttpError(403, "Bạn không có quyền thực hiện thao tác này."));
    next();
  });
}

module.exports = { signToken, setAuthCookie, clearAuthCookie, optionalAuth, requireAuth, requireAdmin };
