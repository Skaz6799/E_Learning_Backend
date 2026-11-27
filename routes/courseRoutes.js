
const express = require("express");
const router = express.Router();

const {
  createCourse,
  getAllCourses,
  getMyCourses,
  getCourseById,
  updateCourse,
  updateCourseStatus,
  deleteCourse,
} = require("../controllers/courseController");

const upload = require("../middleware/uploadMiddleware");

const {
  protect,
  authorize,
} = require("../middleware/authMiddleware");

// Public: browse published courses
router.get("/", getAllCourses);

// Protected: instructors and admins can manage courses
router.get(
  "/manage",
  protect,
  authorize("admin", "instructor"),
  getMyCourses
);

// Protected: view draft or archived course details
router.get(
  "/manage/:id",
  protect,
  authorize("admin", "instructor"),
  getCourseById
);

// Create course with optional thumbnail
router.post(
  "/",
  protect,
  authorize("admin", "instructor"),
  upload.single("thumbnail"),
  createCourse
);

// Update course
router.patch(
  "/:id",
  protect,
  authorize("admin", "instructor"),
  upload.single("thumbnail"),
  updateCourse
);

// Update course status
router.patch(
  "/:id/status",
  protect,
  authorize("admin", "instructor"),
  updateCourseStatus
);

// Delete course
router.delete(
  "/:id",
  protect,
  authorize("admin", "instructor"),
  deleteCourse
);

// Public: get a published course
router.get("/:id", getCourseById);

module.exports = router;
