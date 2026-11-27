
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const uploadPath = path.join(
  __dirname,
  "../uploads/courses"
);

// Configure storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    fs.mkdir(uploadPath, { recursive: true }, (error) => {
      if (error) {
        return cb(error);
      }

      cb(null, uploadPath);
    });
  },

  filename: (req, file, cb) => {
    const uniqueName =
      `${Date.now()}-${require("crypto").randomUUID()}` +
      path.extname(file.originalname).toLowerCase();

    cb(null, uniqueName);
  },
});

// Validate image type
const fileFilter = (req, file, cb) => {
  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
  ];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new Error("Only JPG, PNG and WebP images are allowed"),
      false
    );
  }
};

// Configure multer
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});

module.exports = upload;
