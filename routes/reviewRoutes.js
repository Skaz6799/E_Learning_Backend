const express = require("express");
const router = express.Router();
const {
  getReviewsByCourse,
  createOrUpdateReview,
} = require("../controllers/reviewController");
const { protect } = require("../middleware/authMiddleware");

// Public: view reviews for a course
router.get("/course/:courseId", getReviewsByCourse);

// Protected: submit or update review
router.post("/course/:courseId", protect, createOrUpdateReview);

module.exports = router;
