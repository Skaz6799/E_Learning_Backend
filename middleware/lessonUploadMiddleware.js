const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const videoPath = path.join(
  __dirname,
  "../uploads/lessons/videos"
);

const resourcePath = path.join(
  __dirname,
  "../uploads/lessons/resources"
);

// Create folders automatically
fs.mkdirSync(videoPath, { recursive: true });
fs.mkdirSync(resourcePath, { recursive: true });

// Configure storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === "video") {
      cb(null, videoPath);
    } else if (file.fieldname === "resources") {
      cb(null, resourcePath);
    } else {
      cb(new Error("Invalid upload field"));
    }
  },

  filename: (req, file, cb) => {
    const uniqueName =
      `${Date.now()}-${crypto.randomUUID()}` +
      path.extname(file.originalname).toLowerCase();

    cb(null, uniqueName);
  },
});

// Validate MIME types before upload
const fileFilter = (req, file, cb) => {
  const videoTypes = [
    "video/mp4",
    "video/webm",
    "video/quicktime",
  ];

  const resourceTypes = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/zip",
    "application/x-zip-compressed",
  ];

  if (
    file.fieldname === "video" &&
    videoTypes.includes(file.mimetype)
  ) {
    return cb(null, true);
  }

  if (
    file.fieldname === "resources" &&
    resourceTypes.includes(file.mimetype)
  ) {
    return cb(null, true);
  }

  cb(
    new Error(
      "Invalid file type. Upload MP4, WebM, MOV videos or PDF, DOC, DOCX, PPT, PPTX and ZIP resources."
    )
  );
};

// Configure Multer
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 500 * 1024 * 1024,
    files: 11,
  },
});

// Expected actual file signatures by extension
const allowedSignatures = {
  video: {
    ".mp4": ["mp4"],
    ".webm": ["webm"],
    ".mov": ["mov", "mp4"],
  },

  resources: {
    ".pdf": ["pdf"],
    ".doc": ["cfb"],
    ".docx": ["zip"],
    ".ppt": ["cfb"],
    ".pptx": ["zip"],
    ".zip": ["zip"],
  },
};

// Delete uploaded files if validation fails
const removeUploadedFiles = async (files) => {
  const allFiles = Object.values(files || {}).flat();

  await Promise.all(
    allFiles.map(async (file) => {
      try {
        await fs.promises.unlink(file.path);
      } catch (error) {
        if (error.code !== "ENOENT") {
          console.error("Upload cleanup error:", error.message);
        }
      }
    })
  );
};

// Validate actual file contents using magic bytes
const validateFileSignatures = async (files) => {
  const { fileTypeFromFile } = await import("file-type");

  const allFiles = Object.values(files || {}).flat();

  for (const file of allFiles) {
    const extension = path
      .extname(file.originalname)
      .toLowerCase();

    const expectedTypes =
      allowedSignatures[file.fieldname]?.[extension];

    if (!expectedTypes) {
      throw new Error(
        `Unsupported file extension: ${extension}`
      );
    }

    const detectedType = await fileTypeFromFile(file.path);

    if (
      !detectedType ||
      !expectedTypes.includes(detectedType.ext)
    ) {
      throw new Error(
        `File signature validation failed for ${file.originalname}`
      );
    }
  }
};

// Accept one video and up to ten resources
const multerUpload = upload.fields([
  { name: "video", maxCount: 1 },
  { name: "resources", maxCount: 10 },
]);

// Final upload middleware
const lessonUpload = (req, res, next) => {
  multerUpload(req, res, async (err) => {
    if (err) {
      return next(err);
    }

    try {
      await validateFileSignatures(req.files);

      next();
    } catch (error) {
      await removeUploadedFiles(req.files);

      error.statusCode = 400;
      next(error);
    }
  });
};

module.exports = lessonUpload;
