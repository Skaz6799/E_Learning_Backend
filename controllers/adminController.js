const mongoose = require("mongoose");

const User = require("../models/User");
const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");
const Lesson = require("../models/Lesson");
const Quiz = require("../models/Quiz");
const QuizAttempt = require("../models/QuizAttempt");
const LessonProgress = require("../models/LessonProgress");

// Helper: validate MongoDB ObjectId
const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

// 1. GET ALL USERS
exports.getAllUsers = async (req, res) => {
  try {
    const {
      role,
      search,
      page = 1,
      limit = 10,
    } = req.query;

    const currentPage = Math.max(Number(page) || 1, 1);
    const pageLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);

    const filter = {};

    if (role) {
      if (!["admin", "instructor", "student"].includes(role)) {
        return res.status(400).json({
          success: false,
          message: "Invalid user role",
        });
      }

      filter.role = role;
    }

    if (search) {
      const searchRegex = new RegExp(
        search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i"
      );

      filter.$or = [
        { name: searchRegex },
        { email: searchRegex },
      ];
    }

    const totalUsers = await User.countDocuments(filter);

    const users = await User.find(filter)
      .select("-password")
      .sort({ createdAt: -1 })
      .skip((currentPage - 1) * pageLimit)
      .limit(pageLimit);

    return res.status(200).json({
      success: true,
      totalUsers,
      currentPage,
      totalPages: Math.ceil(totalUsers / pageLimit),
      users,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch users",
      error: error.message,
    });
  }
};

// 2. GET SINGLE USER
exports.getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    const user = await User.findById(id).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const [coursesCreated, enrollments] = await Promise.all([
      Course.countDocuments({ createdBy: id }),
      Enrollment.countDocuments({ student: id }),
    ]);

    return res.status(200).json({
      success: true,
      user,
      statistics: {
        coursesCreated,
        enrollments,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch user",
      error: error.message,
    });
  }
};

// 3. UPDATE USER ROLE
exports.updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    if (!["admin", "instructor", "student"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Role must be admin, instructor, or student",
      });
    }

    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Prevent an admin from changing their own role
    if (user._id.toString() === req.user._id.toString()) {
      return res.status(400).json({
        success: false,
        message: "You cannot change your own role",
      });
    }

    // Prevent removal of the last admin
    if (user.role === "admin" && role !== "admin") {
      const adminCount = await User.countDocuments({ role: "admin" });

      if (adminCount <= 1) {
        return res.status(400).json({
          success: false,
          message: "You cannot remove the last admin",
        });
      }
    }

    user.role = role;
    await user.save();

    const updatedUser = await User.findById(id).select("-password");

    return res.status(200).json({
      success: true,
      message: "User role updated successfully",
      user: updatedUser,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to update user role",
      error: error.message,
    });
  }
};

// 4. DELETE USER
exports.deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    if (id === req.user._id.toString()) {
      return res.status(400).json({
        success: false,
        message: "You cannot delete your own account",
      });
    }

    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (user.role === "admin") {
      const adminCount = await User.countDocuments({ role: "admin" });

      if (adminCount <= 1) {
        return res.status(400).json({
          success: false,
          message: "You cannot delete the last admin",
        });
      }
    }

    // Do not delete an instructor who owns courses.
    // This avoids leaving courses without a valid owner.
    if (user.role === "instructor") {
      const instructorCourses = await Course.countDocuments({
        createdBy: id,
      });

      if (instructorCourses > 0) {
        return res.status(400).json({
          success: false,
          message:
            "This instructor owns courses. Reassign those courses before deleting the account.",
        });
      }
    }

    // Remove student-related records before deleting the student.
    if (user.role === "student") {
      await Promise.all([
        Enrollment.deleteMany({ student: id }),
        LessonProgress.deleteMany({ student: id }),
        QuizAttempt.deleteMany({ student: id }),
      ]);
    }

    await User.findByIdAndDelete(id);

    return res.status(200).json({
      success: true,
      message: "User deleted successfully",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to delete user",
      error: error.message,
    });
  }
};

// 5. GET ALL COURSES FOR ADMIN
exports.getAllCoursesAdmin = async (req, res) => {
  try {
    const {
      status,
      search,
      page = 1,
      limit = 10,
    } = req.query;

    const currentPage = Math.max(Number(page) || 1, 1);
    const pageLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);

    const filter = {};

    if (status) {
      if (!["draft", "published", "archived"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid course status",
        });
      }

      filter.status = status;
    }

    if (search) {
      filter.title = {
        $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        $options: "i",
      };
    }

    const totalCourses = await Course.countDocuments(filter);

    const courses = await Course.find(filter)
      .populate("createdBy", "name email")
      .sort({ createdAt: -1 })
      .skip((currentPage - 1) * pageLimit)
      .limit(pageLimit)
      .lean();

    const coursesWithCounts = await Promise.all(
      courses.map(async (course) => {
        const [enrollmentCount, lessonCount] = await Promise.all([
          Enrollment.countDocuments({
            course: course._id,
            status: { $in: ["active", "completed"] },
          }),
          Lesson.countDocuments({ course: course._id }),
        ]);

        return {
          ...course,
          enrollmentCount,
          lessonCount,
        };
      })
    );

    return res.status(200).json({
      success: true,
      totalCourses,
      currentPage,
      totalPages: Math.ceil(totalCourses / pageLimit),
      courses: coursesWithCounts,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch courses",
      error: error.message,
    });
  }
};

// 6. GET ALL ENROLLMENTS FOR ADMIN
exports.getAllEnrollmentsAdmin = async (req, res) => {
  try {
    const {
      status,
      page = 1,
      limit = 10,
    } = req.query;

    const currentPage = Math.max(Number(page) || 1, 1);
    const pageLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);

    const filter = {};

    if (status) {
      if (!["active", "completed", "cancelled"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid enrollment status",
        });
      }

      filter.status = status;
    }

    const totalEnrollments = await Enrollment.countDocuments(filter);

    const enrollments = await Enrollment.find(filter)
      .populate("student", "name email")
      .populate("course", "title price status")
      .sort({ createdAt: -1 })
      .skip((currentPage - 1) * pageLimit)
      .limit(pageLimit);

    return res.status(200).json({
      success: true,
      totalEnrollments,
      currentPage,
      totalPages: Math.ceil(totalEnrollments / pageLimit),
      enrollments,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch enrollments",
      error: error.message,
    });
  }
};

// 7. ADMIN DASHBOARD STATISTICS
exports.getAdminDashboard = async (req, res) => {
  try {
    const [
      totalUsers,
      totalAdmins,
      totalInstructors,
      totalStudents,
      totalCourses,
      publishedCourses,
      draftCourses,
      totalEnrollments,
      activeEnrollments,
      completedEnrollments,
      cancelledEnrollments,
      totalLessons,
      totalQuizzes,
      totalQuizAttempts,
      submittedQuizAttempts,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: "admin" }),
      User.countDocuments({ role: "instructor" }),
      User.countDocuments({ role: "student" }),
      Course.countDocuments(),
      Course.countDocuments({ status: "published" }),
      Course.countDocuments({ status: "draft" }),
      Enrollment.countDocuments(),
      Enrollment.countDocuments({ status: "active" }),
      Enrollment.countDocuments({ status: "completed" }),
      Enrollment.countDocuments({ status: "cancelled" }),
      Lesson.countDocuments(),
      Quiz.countDocuments(),
      QuizAttempt.countDocuments(),
      QuizAttempt.countDocuments({ status: "submitted" }),
    ]);

    return res.status(200).json({
      success: true,
      statistics: {
        users: {
          total: totalUsers,
          admins: totalAdmins,
          instructors: totalInstructors,
          students: totalStudents,
        },
        courses: {
          total: totalCourses,
          published: publishedCourses,
          draft: draftCourses,
        },
        enrollments: {
          total: totalEnrollments,
          active: activeEnrollments,
          completed: completedEnrollments,
          cancelled: cancelledEnrollments,
        },
        learning: {
          totalLessons,
          totalQuizzes,
          totalQuizAttempts,
          submittedQuizAttempts,
        },
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch admin dashboard statistics",
      error: error.message,
    });
  }
};

// 8. QUIZ PERFORMANCE REPORT
exports.getQuizReports = async (req, res) => {
  try {
    const quizzes = await Quiz.find()
      .populate("course", "title")
      .populate("lesson", "title")
      .populate("createdBy", "name email")
      .sort({ createdAt: -1 })
      .lean();

    const reports = await Promise.all(
      quizzes.map(async (quiz) => {
        const attempts = await QuizAttempt.find({
          quiz: quiz._id,
          status: "submitted",
        }).lean();

        const totalAttempts = attempts.length;

        const passedAttempts = attempts.filter(
          (attempt) => attempt.passed
        ).length;

        const averageScore =
          totalAttempts > 0
            ? attempts.reduce(
                (sum, attempt) => sum + attempt.percentage,
                0
              ) / totalAttempts
            : 0;

        return {
          quizId: quiz._id,
          title: quiz.title,
          course: quiz.course,
          lesson: quiz.lesson,
          instructor: quiz.createdBy,
          status: quiz.status,
          totalAttempts,
          passedAttempts,
          failedAttempts: totalAttempts - passedAttempts,
          passRate:
            totalAttempts > 0
              ? Number(
                  ((passedAttempts / totalAttempts) * 100).toFixed(2)
                )
              : 0,
          averageScore: Number(averageScore.toFixed(2)),
        };
      })
    );

    return res.status(200).json({
      success: true,
      totalQuizzes: reports.length,
      reports,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to generate quiz reports",
      error: error.message,
    });
  }
};
