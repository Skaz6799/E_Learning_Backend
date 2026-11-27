const mongoose = require("mongoose");

// Validate MongoDB ObjectId from route parameters
const validateObjectId = (paramName = "id") => {
  return (req, res, next) => {
    const id = req.params[paramName];

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: `Invalid ${paramName}`,
      });
    }

    next();
  };
};

// Validate required fields in request body
const validateRequiredFields = (fields = []) => {
  return (req, res, next) => {
    const missingFields = fields.filter((field) => {
      const value = req.body[field];

      return (
        value === undefined ||
        value === null ||
        (typeof value === "string" && !value.trim())
      );
    });

    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Required fields are missing",
        missingFields,
      });
    }

    next();
  };
};

// Validate pagination query parameters
const validatePagination = (req, res, next) => {
  const { page, limit } = req.query;

  if (
    page !== undefined &&
    (!Number.isInteger(Number(page)) || Number(page) < 1)
  ) {
    return res.status(400).json({
      success: false,
      message: "Page must be a positive integer",
    });
  }

  if (
    limit !== undefined &&
    (!Number.isInteger(Number(limit)) ||
      Number(limit) < 1 ||
      Number(limit) > 100)
  ) {
    return res.status(400).json({
      success: false,
      message: "Limit must be between 1 and 100",
    });
  }

  next();
};

module.exports = {
  validateObjectId,
  validateRequiredFields,
  validatePagination,
};
