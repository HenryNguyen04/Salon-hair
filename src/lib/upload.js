// Nhận ảnh nhóm dịch vụ (multipart, trường "image"): tối đa 3 MB, chỉ JPG / PNG / WebP.
// Tên file do server đặt; loại ảnh xác định bằng nội dung file chứ không tin đuôi file / mimetype.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const env = require("../config/env");
const { HttpError } = require("../middleware/errorHandler");

const MAX_SIZE = 3 * 1024 * 1024;
const URL_PREFIX = "/uploads/services/";
const dir = path.join(env.uploadsDir, "services");
fs.mkdirSync(dir, { recursive: true });

const parser = multer({
  storage: multer.memoryStorage(), // giữ trong RAM, chỉ ghi đĩa sau khi dữ liệu hợp lệ
  limits: { fileSize: MAX_SIZE, files: 1, fields: 20, fieldSize: 10 * 1024 },
}).single("image");

// Bọc multer để lỗi trả về { message } tiếng Việt với mã 400
function parseGroupForm(req, res, next) {
  parser(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      const msg =
        err.code === "LIMIT_FILE_SIZE"
          ? "Ảnh tối đa 3 MB."
          : err.code === "LIMIT_UNEXPECTED_FILE"
            ? "Chỉ được gửi một ảnh, ở trường image."
            : "Dữ liệu gửi lên không hợp lệ.";
      return next(new HttpError(400, msg));
    }
    next(err);
  });
}

function detectExt(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "png";
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP")
    return "webp";
  return null;
}

// Kiểm tra file (nếu có). Trả về hàm save() để ghi file khi đã chắc chắn lưu DB.
function checkImage(file) {
  if (!file) return null;
  const ext = detectExt(file.buffer);
  if (!ext) throw new HttpError(400, "Ảnh chỉ nhận định dạng JPG, PNG hoặc WebP.");
  const name = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
  return {
    url: URL_PREFIX + name,
    save: () => fs.writeFileSync(path.join(dir, name), file.buffer),
  };
}

// Chỉ xoá ảnh do server tải lên (ảnh mẫu /img/... không đụng tới)
function removeImage(url) {
  if (typeof url !== "string" || !url.startsWith(URL_PREFIX)) return;
  const name = path.basename(url);
  fs.rm(path.join(dir, name), { force: true }, () => {});
}

module.exports = { parseGroupForm, checkImage, removeImage };
