const mongoose = require("mongoose");

const Quiz = require("../models/Quiz");
const QuizAttempt = require("../models/QuizAttempt");
const Lesson = require("../models/Lesson");
const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");

// Check whether the user can manage a course
const canManageCourse = (course, user) => {
  if (user.role === "admin") {
    return true;
  }

  return (
    user.role === "instructor" &&
    course.createdBy &&
    course.createdBy.toString() === user._id.toString()
  );
};


// Check student enrollment
const hasEnrollment = async (studentId, courseId) => {
  return Enrollment.exists({
    student: studentId,
    course: courseId,
    status: { $in: ["active", "completed"] },
  });
};


// Validate MongoDB ID
const isValidId = (id) => {
  return mongoose.Types.ObjectId.isValid(id);
};


// Remove correct answers from student-facing quiz data
const formatStudentQuiz = (quiz) => {
  const data = quiz.toObject ? quiz.toObject() : quiz;

  return {
    _id: data._id,
    title: data.title,
    description: data.description,
    lesson: data.lesson,
    course: data.course,
    duration: data.duration,
    passingScore: data.passingScore,
    maxAttempts: data.maxAttempts,

    questions: data.questions.map((question) => ({
      _id: question._id,
      questionText: question.questionText,
      options: question.options,
      marks: question.marks,
    })),
  };
};


// Check lesson and course management permission
const getManageableLesson = async (lessonId, user) => {
  const lesson = await Lesson.findById(lessonId).populate({
    path: "course",
    select: "title status createdBy",
  });

  if (!lesson) {
    return { error: "Lesson not found.", status: 404 };
  }

  if (!lesson.course) {
    return { error: "Associated course not found.", status: 404 };
  }

  if (!canManageCourse(lesson.course, user)) {
    return {
      error: "You are not authorized to manage this course.",
      status: 403,
    };
  }

  return { lesson };
};


// CREATE QUIZ
const createQuiz = async (req, res) => {
  try {
    const { lessonId } = req.params;

    if (!isValidId(lessonId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lesson ID.",
      });
    }

    const result = await getManageableLesson(lessonId, req.user);

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.error,
      });
    }

    const lesson = result.lesson;

    const {
      title,
      description,
      questions,
      duration,
      passingScore,
      maxAttempts,
      status,
    } = req.body;

    if (!title || !Array.isArray(questions) || questions.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Quiz title and at least one question are required.",
      });
    }

    const quiz = await Quiz.create({
      title,
      description,
      lesson: lesson._id,
      course: lesson.course._id,
      createdBy: req.user._id,
      questions,
      duration,
      passingScore,
      maxAttempts,
      status,
    });

    return res.status(201).json({
      success: true,
      message: "Quiz created successfully.",
      quiz,
    });

  } catch (error) {
    console.error("Create quiz error:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Failed to create quiz.",
    });
  }
};


// GET QUIZZES BY LESSON
const getQuizzesByLesson = async (req, res) => {
  try {
    const { lessonId } = req.params;

    if (!isValidId(lessonId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lesson ID.",
      });
    }

    const lesson = await Lesson.findById(lessonId).populate({
      path: "course",
      select: "title status createdBy",
    });

    if (!lesson || !lesson.course) {
      return res.status(404).json({
        success: false,
        message: "Lesson or course not found.",
      });
    }

    const manager = canManageCourse(lesson.course, req.user);

    if (req.user.role === "student") {
      if (
        lesson.status !== "published" ||
        lesson.course.status !== "published"
      ) {
        return res.status(404).json({
          success: false,
          message: "Lesson or course is not available.",
        });
      }

      const enrolled = await hasEnrollment(
        req.user._id,
        lesson.course._id
      );

      if (!enrolled) {
        return res.status(403).json({
          success: false,
          message: "Please enroll in this course to access quizzes.",
        });
      }
    } else if (!manager) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view these quizzes.",
      });
    }

    const filter = { lesson: lessonId };

    // Students can only see published quizzes
    if (req.user.role === "student") {
      filter.status = "published";
    }

    const quizzes = await Quiz.find(filter)
      .select("-questions.correctAnswer")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: quizzes.length,
      quizzes,
    });

  } catch (error) {
    console.error("Get quizzes error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch quizzes.",
    });
  }
};


// GET SINGLE QUIZ
const getQuizById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz ID.",
      });
    }

    const quiz = await Quiz.findById(id).populate({
      path: "lesson",
      select: "title status course",
    }).populate({
      path: "course",
      select: "title status createdBy",
    });

    if (!quiz || !quiz.course) {
      return res.status(404).json({
        success: false,
        message: "Quiz not found.",
      });
    }

    if (req.user.role === "student") {
      if (
        quiz.status !== "published" ||
        quiz.course.status !== "published" ||
        (quiz.lesson && quiz.lesson.status !== "published")
      ) {
        return res.status(404).json({
          success: false,
          message: "Quiz is not available.",
        });
      }

      const enrolled = await hasEnrollment(
        req.user._id,
        quiz.course._id
      );

      if (!enrolled) {
        return res.status(403).json({
          success: false,
          message: "Please enroll in this course to access this quiz.",
        });
      }

      return res.status(200).json({
        success: true,
        quiz: formatStudentQuiz(quiz),
      });
    }

    if (!canManageCourse(quiz.course, req.user)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view this quiz.",
      });
    }

    return res.status(200).json({
      success: true,
      quiz,
    });

  } catch (error) {
    console.error("Get quiz error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch quiz.",
    });
  }
};


// UPDATE QUIZ
const updateQuiz = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz ID.",
      });
    }

    const quiz = await Quiz.findById(id);

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: "Quiz not found.",
      });
    }

    let canEdit = false;
    if (quiz.course) {
      const course = await Course.findById(quiz.course);
      if (course && canManageCourse(course, req.user)) {
        canEdit = true;
      }
    } else if (quiz.lesson) {
      const result = await getManageableLesson(quiz.lesson, req.user);
      if (!result.error) canEdit = true;
    }

    if (!canEdit) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to manage this quiz.",
      });
    }

    const allowedFields = [
      "title",
      "description",
      "questions",
      "duration",
      "passingScore",
      "maxAttempts",
      "status",
    ];

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        quiz[field] = req.body[field];
      }
    });

    await quiz.save();

    return res.status(200).json({
      success: true,
      message: "Quiz updated successfully.",
      quiz,
    });

  } catch (error) {
    console.error("Update quiz error:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Failed to update quiz.",
    });
  }
};


// DELETE QUIZ
const deleteQuiz = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz ID.",
      });
    }

    const quiz = await Quiz.findById(id);

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: "Quiz not found.",
      });
    }

    let canEdit = false;
    if (quiz.course) {
      const course = await Course.findById(quiz.course);
      if (course && canManageCourse(course, req.user)) {
        canEdit = true;
      }
    } else if (quiz.lesson) {
      const result = await getManageableLesson(quiz.lesson, req.user);
      if (!result.error) canEdit = true;
    }

    if (!canEdit) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to manage this quiz.",
      });
    }

    // Delete associated attempts too
    await QuizAttempt.deleteMany({ quiz: quiz._id });

    await quiz.deleteOne();

    return res.status(200).json({
      success: true,
      message: "Quiz and its attempts deleted successfully.",
    });

  } catch (error) {
    console.error("Delete quiz error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete quiz.",
    });
  }
};


// START QUIZ ATTEMPT
const startQuizAttempt = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz ID.",
      });
    }

    const quiz = await Quiz.findById(id).populate({
      path: "lesson",
      select: "title status",
    }).populate({
      path: "course",
      select: "title status",
    });

    if (!quiz || !quiz.course) {
      return res.status(404).json({
        success: false,
        message: "Quiz not found.",
      });
    }

    if (
      quiz.status !== "published" ||
      quiz.course.status !== "published" ||
      (quiz.lesson && quiz.lesson.status !== "published")
    ) {
      return res.status(400).json({
        success: false,
        message: "This quiz is not available.",
      });
    }

    const enrolled = await hasEnrollment(
      req.user._id,
      quiz.course._id
    );

    if (!enrolled) {
      return res.status(403).json({
        success: false,
        message: "Please enroll in this course to attempt the quiz.",
      });
    }

    // Close any unfinished attempts whose quiz duration has expired.
    const inProgressAttempts = await QuizAttempt.find({
      quiz: quiz._id,
      student: req.user._id,
      status: "in-progress",
    });

    const now = new Date();

    for (const oldAttempt of inProgressAttempts) {
      const expiresAt =
        oldAttempt.startedAt.getTime() + quiz.duration * 60 * 1000;

      if (now.getTime() >= expiresAt) {
        oldAttempt.status = "submitted";
        oldAttempt.submittedAt = now;
        oldAttempt.obtainedMarks = 0;
        oldAttempt.percentage = 0;
        oldAttempt.passed = false;
        oldAttempt.answers = [];

        await oldAttempt.save();
      }
    }

    // Reload attempts after expiring overdue attempts.
    const previousAttempts = await QuizAttempt.find({
      quiz: quiz._id,
      student: req.user._id,
    }).sort({ attemptNumber: -1 });

    const completedAttempts = previousAttempts.filter(
      (attempt) => attempt.status === "submitted"
    ).length;

    if (completedAttempts >= quiz.maxAttempts) {
      return res.status(400).json({
        success: false,
        message: "Maximum quiz attempts reached.",
      });
    }

    const activeAttempt = previousAttempts.find(
      (attempt) => attempt.status === "in-progress"
    );

    if (activeAttempt) {
      return res.status(409).json({
        success: false,
        message: "You already have an active quiz attempt.",
        attemptId: activeAttempt._id,
      });
    }

    const attempt = await QuizAttempt.create({
      quiz: quiz._id,
      student: req.user._id,
      course: quiz.course._id,
      lesson: quiz.lesson ? quiz.lesson._id : null,
      attemptNumber: completedAttempts + 1,
      totalMarks: quiz.questions.reduce(
        (total, question) => total + question.marks,
        0
      ),
    });

    return res.status(201).json({
      success: true,
      message: "Quiz attempt started successfully.",

      attempt: {
        _id: attempt._id,
        attemptNumber: attempt.attemptNumber,
        startedAt: attempt.startedAt,
        duration: quiz.duration,
      },

      quiz: formatStudentQuiz(quiz),
    });

  } catch (error) {
    console.error("Start quiz error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to start quiz.",
    });
  }
};


// SUBMIT QUIZ ATTEMPT
const submitQuizAttempt = async (req, res) => {
  try {
    const { id, attemptId } = req.params;
    const { answers } = req.body;

    if (!isValidId(id) || !isValidId(attemptId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz or attempt ID.",
      });
    }

    if (!Array.isArray(answers)) {
      return res.status(400).json({
        success: false,
        message: "Answers must be provided as an array.",
      });
    }

    const quiz = await Quiz.findById(id);

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: "Quiz not found.",
      });
    }

    const attempt = await QuizAttempt.findOne({
      _id: attemptId,
      quiz: quiz._id,
      student: req.user._id,
    });

    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: "Quiz attempt not found.",
      });
    }

    if (attempt.status !== "in-progress") {
      return res.status(400).json({
        success: false,
        message: "This quiz attempt has already been submitted.",
      });
    }

    // Enforce quiz duration on the server.
    const expiresAt =
      attempt.startedAt.getTime() + quiz.duration * 60 * 1000;

    if (Date.now() >= expiresAt) {
      attempt.status = "submitted";
      attempt.submittedAt = new Date();
      attempt.obtainedMarks = 0;
      attempt.percentage = 0;
      attempt.passed = false;
      attempt.answers = [];

      await attempt.save();

      return res.status(400).json({
        success: false,
        message: "Quiz time has expired. No marks were awarded.",
        result: {
          attemptId: attempt._id,
          totalMarks: attempt.totalMarks,
          obtainedMarks: 0,
          percentage: 0,
          passed: false,
          status: attempt.status,
          submittedAt: attempt.submittedAt,
        },
      });
    }

    // Reject duplicate or invalid question IDs
    const submittedQuestionIds = answers.map(
      (answer) => String(answer.questionId)
    );

    if (
      new Set(submittedQuestionIds).size !== submittedQuestionIds.length
    ) {
      return res.status(400).json({
        success: false,
        message: "Duplicate question answers are not allowed.",
      });
    }

    const questionMap = new Map(
      quiz.questions.map((question) => [
        question._id.toString(),
        question,
      ])
    );

    let obtainedMarks = 0;

    const evaluatedAnswers = [];

    for (const answer of answers) {
      const question = questionMap.get(
        String(answer.questionId)
      );

      if (!question) {
        return res.status(400).json({
          success: false,
          message: "An invalid question was submitted.",
        });
      }

      if (
        !Number.isInteger(answer.selectedOption) ||
        answer.selectedOption < 0 ||
        answer.selectedOption >= question.options.length
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid selected option.",
        });
      }

      const isCorrect =
        answer.selectedOption === question.correctAnswer;

      const marksAwarded = isCorrect ? question.marks : 0;

      obtainedMarks += marksAwarded;

      evaluatedAnswers.push({
        questionId: question._id,
        selectedOption: answer.selectedOption,
        isCorrect,
        marksAwarded,
      });
    }

    const totalMarks = quiz.questions.reduce(
      (total, question) => total + question.marks,
      0
    );

    const percentage = totalMarks > 0
      ? Math.round((obtainedMarks / totalMarks) * 100)
      : 0;

    const passed = percentage >= quiz.passingScore;

    attempt.answers = evaluatedAnswers;
    attempt.totalMarks = totalMarks;
    attempt.obtainedMarks = obtainedMarks;
    attempt.percentage = percentage;
    attempt.passed = passed;
    attempt.status = "submitted";
    attempt.submittedAt = new Date();

    await attempt.save();

    return res.status(200).json({
      success: true,
      message: "Quiz submitted successfully.",

      result: {
        attemptId: attempt._id,
        attemptNumber: attempt.attemptNumber,
        totalMarks,
        obtainedMarks,
        percentage,
        passingScore: quiz.passingScore,
        passed,
        status: attempt.status,
        submittedAt: attempt.submittedAt,
      },
    });

  } catch (error) {
    console.error("Submit quiz error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to submit quiz.",
    });
  }
};


// GET MY QUIZ ATTEMPTS
const getMyQuizAttempts = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz ID.",
      });
    }

    const quiz = await Quiz.findById(id);

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: "Quiz not found.",
      });
    }

    const enrolled = await hasEnrollment(
      req.user._id,
      quiz.course
    );

    if (!enrolled) {
      return res.status(403).json({
        success: false,
        message: "Please enroll in this course to view quiz attempts.",
      });
    }

    const attempts = await QuizAttempt.find({
      quiz: id,
      student: req.user._id,
    })
      .select("-answers")
      .sort({ attemptNumber: -1 });

    return res.status(200).json({
      success: true,
      count: attempts.length,
      attempts,
    });

  } catch (error) {
    console.error("Get attempts error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch quiz attempts.",
    });
  }
};


// GET ONE QUIZ ATTEMPT RESULT
const getQuizAttemptResult = async (req, res) => {
  try {
    const { id, attemptId } = req.params;

    if (!isValidId(id) || !isValidId(attemptId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz or attempt ID.",
      });
    }

    const attempt = await QuizAttempt.findOne({
      _id: attemptId,
      quiz: id,
      student: req.user._id,
    })
      .populate("quiz", "title passingScore")
      .populate("lesson", "title");

    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: "Quiz attempt not found.",
      });
    }

    if (attempt.status !== "submitted") {
      return res.status(400).json({
        success: false,
        message: "This quiz attempt has not been submitted.",
      });
    }

    return res.status(200).json({
      success: true,
      result: attempt,
    });

  } catch (error) {
    console.error("Get quiz result error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch quiz result.",
    });
  }
};


// GET QUIZZES BY COURSE (Course-level Quiz)
const getQuizzesByCourse = async (req, res) => {
  try {
    const { courseId } = req.params;

    if (!isValidId(courseId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID.",
      });
    }

    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    if (req.user.role === "student") {
      const enrolled = await hasEnrollment(req.user._id, courseId);
      if (!enrolled) {
        return res.status(403).json({
          success: false,
          message: "Please enroll in this course to access quizzes.",
        });
      }
    } else if (!canManageCourse(course, req.user)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view these quizzes.",
      });
    }

    const filter = { course: courseId };
    if (req.user.role === "student") {
      filter.status = "published";
    }

    const quizzes = await Quiz.find(filter)
      .select("-questions.correctAnswer")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: quizzes.length,
      quizzes,
    });
  } catch (error) {
    console.error("Get course quizzes error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch course quizzes.",
    });
  }
};

// CREATE QUIZ FOR ENTIRE COURSE
const createCourseQuiz = async (req, res) => {
  try {
    const { courseId } = req.params;

    if (!isValidId(courseId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID.",
      });
    }

    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    if (!canManageCourse(course, req.user)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to manage this course.",
      });
    }

    // Try finding any lesson for backward-compatible lesson reference
    const lesson = await Lesson.findOne({ course: courseId }).sort({ order: 1 });

    const {
      title,
      description,
      questions,
      duration,
      passingScore,
      maxAttempts,
      status,
    } = req.body;

    if (!title || !Array.isArray(questions) || questions.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Quiz title and at least one question are required.",
      });
    }

    const quiz = await Quiz.create({
      title,
      description: description || `Comprehensive assessment quiz for ${course.title}`,
      lesson: lesson ? lesson._id : null,
      course: courseId,
      createdBy: req.user._id,
      questions,
      duration: duration || 30,
      passingScore: passingScore || 50,
      maxAttempts: maxAttempts || 3,
      status: status || "published",
    });

    return res.status(201).json({
      success: true,
      message: "Course quiz created successfully.",
      quiz,
    });
  } catch (error) {
    console.error("Create course quiz error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to create quiz.",
    });
  }
};

module.exports = {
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
};
