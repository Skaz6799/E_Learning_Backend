const Review = require("../models/Review");
const Course = require("../models/Course");

// GET /api/reviews/course/:courseId
const getReviewsByCourse = async (req, res, next) => {
  try {
    const { courseId } = req.params;

    const reviews = await Review.find({ course: courseId })
      .populate("student", "name email")
      .sort({ createdAt: -1 });

    const total = reviews.length;
    const avgRating =
      total > 0
        ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / total).toFixed(1))
        : 0;

    res.status(200).json({
      success: true,
      count: total,
      averageRating: avgRating,
      reviews,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/reviews/course/:courseId
const createOrUpdateReview = async (req, res, next) => {
  try {
    const { courseId } = req.params;
    const { rating, comment } = req.body;

    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({
        success: false,
        message: "Rating must be between 1 and 5",
      });
    }

    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found",
      });
    }

    const review = await Review.findOneAndUpdate(
      { course: courseId, student: req.user._id },
      { rating: Number(rating), comment: comment || "" },
      { new: true, upsert: true, runValidators: true }
    ).populate("student", "name email");

    res.status(200).json({
      success: true,
      message: "Feedback submitted successfully",
      review,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getReviewsByCourse,
  createOrUpdateReview,
};
