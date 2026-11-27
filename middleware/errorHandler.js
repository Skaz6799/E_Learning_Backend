const errorHandler = (err, req, res, next) => {
  console.error(err.stack || err.message);

  let statusCode = err.statusCode || 500;
  let message = err.message || "Internal Server Error";

  if (err.name === "ValidationError") {
    statusCode = 400;
    message = Object.values(err.errors)
      .map((item) => item.message)
      .join(", ");
  }

  if (err.name === "CastError") {
    statusCode = 400;
    message = "Invalid resource ID or field value";
  }

  if (err.code === 11000) {
    statusCode = 409;
    message = "Duplicate record already exists";
  }

  if (err.name === "MulterError") {
    statusCode =
      err.code === "LIMIT_FILE_SIZE" ? 413 : 400;

    if (err.code === "LIMIT_FILE_SIZE") {
      message = "Uploaded file exceeds the allowed size";
    } else if (err.code === "LIMIT_FILE_COUNT") {
      message = "Too many files uploaded";
    } else if (err.code === "LIMIT_UNEXPECTED_FILE") {
      message = "Unexpected file field or too many files";
    } else {
      message = err.message;
    }
  }

  if (err.message && err.message.startsWith("Invalid file type")) {
    statusCode = 400;
    message = err.message;
  }

  res.status(statusCode).json({
    success: false,
    message:
      process.env.NODE_ENV === "production" && statusCode === 500
        ? "Internal Server Error"
        : message,
  });
};

module.exports = errorHandler;