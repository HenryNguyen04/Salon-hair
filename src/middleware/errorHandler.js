// FE (js/auth.js) đọc lỗi từ trường `message`, nên mọi lỗi đều trả { message }
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function notFound(_req, res) {
  res.status(404).json({ message: "Không tìm thấy tài nguyên yêu cầu." });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Dữ liệu gửi lên không phải JSON hợp lệ." });
  }
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ message: status >= 500 ? "Lỗi máy chủ, vui lòng thử lại sau." : err.message });
}

module.exports = { HttpError, notFound, errorHandler };
