const { HttpError } = require("./errorHandler");

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const PHONE_RE = /^0\d{9}$/; // giống career.js: 10 số, bắt đầu bằng 0

const str = (v) => (typeof v === "string" ? v.trim() : "");
const bad = (msg) => new HttpError(400, msg);
const cleanPhone = (v) => str(v).replace(/\s/g, "");

module.exports = { EMAIL_RE, PHONE_RE, str, bad, cleanPhone };
