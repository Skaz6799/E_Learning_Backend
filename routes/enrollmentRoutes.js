
const express = require("express");

const router = express.Router();

const {
  enrollStudent,
  getMyEnrollments,
  checkEnrollment,
} = require("../controllers/enrollmentController");

const {
  protect,
  authorize,
} = require("../middleware/authMiddleware");

const {
  validateObjectId,
} = require("../middleware/validationMiddleware");

// All enrollment routes require authentication
router.use(protect);

// Student enrollment
router.post(
  "/:courseId",
  authorize("student"),
  validateObjectId("courseId"),
  enrollStudent
);

// Get logged-in student's enrolled courses
router.get(
  "/my-enrollments",
  authorize("student"),
  getMyEnrollments
);

// Check enrollment for a particular course
router.get(
  "/check/:courseId",
  authorize("student"),
  validateObjectId("courseId"),
  checkEnrollment
);

module.exports = router;
