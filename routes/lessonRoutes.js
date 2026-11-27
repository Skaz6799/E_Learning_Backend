
const express = require("express");
const router = express.Router();

const {
  createLesson,
  getLessonsByCourse,
  getLessonById,
  updateLesson,
  deleteLesson,
  markLessonCompleted,
  getCourseProgress,
} = require("../controllers/lessonController");

const lessonUpload = require("../middleware/lessonUploadMiddleware");

const {
  protect,
  authorize,
} = require("../middleware/authMiddleware");

const {
  validateObjectId,
} = require("../middleware/validationMiddleware");

// All lesson routes require authentication
router.use(protect);

// 1. Get student course progress
router.get(
  "/course/:courseId/progress",
  authorize("student"),
  validateObjectId("courseId"),
  getCourseProgress
);

// 2. Get all lessons of a course
router.get(
  "/course/:courseId",
  authorize("admin", "instructor", "student"),
  validateObjectId("courseId"),
  getLessonsByCourse
);

// 3. Create a lesson
router.post(
  "/course/:courseId",
  authorize("admin", "instructor"),
  validateObjectId("courseId"),
  lessonUpload,
  createLesson
);

// 4. Mark lesson as completed
router.put(
  "/:id/complete",
  authorize("student"),
  validateObjectId("id"),
  markLessonCompleted
);

// 5. Update lesson
router.patch(
  "/:id",
  authorize("admin", "instructor"),
  validateObjectId("id"),
  lessonUpload,
  updateLesson
);

// 6. Delete lesson
router.delete(
  "/:id",
  authorize("admin", "instructor"),
  validateObjectId("id"),
  deleteLesson
);

// 7. Get individual lesson
router.get(
  "/:id",
  authorize("admin", "instructor", "student"),
  validateObjectId("id"),
  getLessonById
);

module.exports = router;
