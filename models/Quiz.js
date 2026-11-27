const mongoose = require("mongoose");

const questionSchema = new mongoose.Schema({
  questionText: {
    type: String,
    required: true,
    trim: true,
  },

  options: {
    type: [String],
    required: true,
    validate: {
      validator: function (options) {
        return options.length >= 2 &&
          options.every((option) => option.trim().length > 0);
      },
      message: "Each question must have at least 2 non-empty options.",
    },
  },

  correctAnswer: {
    type: Number,
    required: true,
    min: 0,
    validate: {
      validator: function (value) {
        return value < this.options.length;
      },
      message: "Correct answer must match an available option.",
    },
  },

  marks: {
    type: Number,
    required: true,
    min: 1,
    default: 1,
  },
});

const quizSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      trim: true,
      default: "",
    },

    lesson: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lesson",
      required: false, // Quizzes can belong to the entire course
    },

    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    questions: {
      type: [questionSchema],
      validate: {
        validator: function (questions) {
          return questions.length > 0;
        },
        message: "A quiz must contain at least one question.",
      },
    },

    duration: {
      type: Number,
      required: true,
      min: 1,
      default: 30,
    },

    passingScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 40,
    },

    maxAttempts: {
      type: Number,
      min: 1,
      default: 3,
    },

    status: {
      type: String,
      enum: ["draft", "published"],
      default: "draft",
    },
  },
  {
    timestamps: true,
  }
);

quizSchema.index({ lesson: 1, status: 1 });

module.exports = mongoose.model("Quiz", quizSchema);
