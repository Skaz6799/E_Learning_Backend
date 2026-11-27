const express = require("express");
const router = express.Router();

const {
  protect,
  authorize,
} = require("../middleware/authMiddleware");

const {
  validateObjectId,
} = require("../middleware/validationMiddleware");

const {
  createQuiz,
  getQuizzesByLesson,
  getQuizzesByCourse,
  createCourseQuiz,
  getQuizById,
  updateQuiz,
  deleteQuiz,
  startQuizAttempt,
  submitQuizAttempt,
  getMyQuizAttempts,
  getQuizAttemptResult,
} = require("../controllers/quizController");

router.use(protect);

// Course-level Quizzes (quizzes for the entire course)
router.get(
  "/course/:courseId",
  validateObjectId("courseId"),
  getQuizzesByCourse
);

router.post(
  "/course/:courseId",
  authorize("admin", "instructor"),
  validateObjectId("courseId"),
  createCourseQuiz
);

// Instructor/Admin: create quiz for a lesson
router.post(
  "/lesson/:lessonId",
  validateObjectId("lessonId"),
  createQuiz
);

// Student/authorized course manager: get quizzes for a lesson
router.get(
  "/lesson/:lessonId",
  validateObjectId("lessonId"),
  getQuizzesByLesson
);

// Student: start a quiz attempt
router.post(
  "/:id/start",
  authorize("student"),
  validateObjectId("id"),
  startQuizAttempt
);

// Student: submit answers
router.post(
  "/:id/attempts/:attemptId/submit",
  authorize("student"),
  validateObjectId("id"),
  validateObjectId("attemptId"),
  submitQuizAttempt
);

// Student: view own attempts
router.get(
  "/:id/attempts/my",
  authorize("student"),
  validateObjectId("id"),
  getMyQuizAttempts
);

// Student: view one attempt result
router.get(
  "/:id/attempts/:attemptId/result",
  authorize("student"),
  validateObjectId("id"),
  validateObjectId("attemptId"),
  getQuizAttemptResult
);

// Update quiz
router.patch(
  "/:id",
  validateObjectId("id"),
  updateQuiz
);

// Delete quiz
router.delete(
  "/:id",
  validateObjectId("id"),
  deleteQuiz
);

// Get one quiz
router.get(
  "/:id",
  validateObjectId("id"),
  getQuizById
);

module.exports = router;
