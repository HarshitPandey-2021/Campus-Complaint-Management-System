// Upload middleware

const multer = require("multer");

// Upload settings
const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024, files: 4 },
  fileFilter: (req, file, cb) => {
    if (file.fieldname === "images") {
      if (["image/jpeg", "image/png", "image/gif", "image/webp"].includes(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", file.fieldname));
      }
    } else if (file.fieldname === "pdfDocument") {
      if (file.mimetype === "application/pdf") cb(null, true);
      else cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", file.fieldname));
    } else {
      cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", file.fieldname));
    }
  },
});

module.exports = upload;

