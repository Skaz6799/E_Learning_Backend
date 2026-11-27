const mongoose = require("mongoose");

const lessonProgressSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },

    lesson: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lesson",
      required: true,
    },

    isCompleted: {
      type: Boolean,
      default: false,
    },

    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// One progress record per student per lesson
lessonProgressSchema.index(
  { student: 1, lesson: 1 },
  { unique: true }
);

const LessonProgress = mongoose.model(
  "LessonProgress",
  lessonProgressSchema
);

module.exports = LessonProgress;
