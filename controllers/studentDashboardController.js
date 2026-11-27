const Enrollment = require("../models/Enrollment");
const Lesson = require("../models/Lesson");
const LessonProgress = require("../models/LessonProgress");

// Calculate progress for one enrolled course
const calculateCourseProgress = async (studentId, course) => {
  // Only published courses allow lesson access
  if (course.status !== "published") {
    return {
      totalLessons: 0,
      completedLessons: 0,
      remainingLessons: 0,
      progressPercentage: 0,
    };
  }

  // Get all published lessons belonging to this course
  const publishedLessons = await Lesson.find({
    course: course._id,
    status: "published",
  }).select("_id");

  const lessonIds = publishedLessons.map((lesson) => lesson._id);

  const totalLessons = lessonIds.length;

  // Count completed progress records for published lessons only
  const completedLessons = totalLessons > 0
    ? await LessonProgress.countDocuments({
        student: studentId,
        course: course._id,
        lesson: { $in: lessonIds },
        isCompleted: true,
      })
    : 0;

  const remainingLessons = Math.max(
    totalLessons - completedLessons,
    0
  );

  const progressPercentage = totalLessons > 0
    ? Math.round((completedLessons / totalLessons) * 100)
    : 0;

  return {
    totalLessons,
    completedLessons,
    remainingLessons,
    progressPercentage,
  };
};


// GET STUDENT DASHBOARD
const getStudentDashboard = async (req, res) => {
  try {
    const studentId = req.user._id;

    // Get active and completed enrollments
    const enrollments = await Enrollment.find({
      student: studentId,
      status: { $in: ["active", "completed"] },
    })
      .populate({
        path: "course",
        select: "title description thumbnail category level price status",
      })
      .sort({ enrolledAt: -1 });

    // Remove enrollments whose course no longer exists
    const validEnrollments = enrollments.filter(
      (enrollment) => enrollment.course
    );

    // Calculate progress for all enrolled courses
    const enrolledCourses = await Promise.all(
      validEnrollments.map(async (enrollment) => {
        const course = enrollment.course;

        const progress = await calculateCourseProgress(
          studentId,
          course
        );

        // A course is considered completed if its enrollment
        // is completed or all its published lessons are completed.
        const isCompleted =
          enrollment.status === "completed" ||
          (
            progress.totalLessons > 0 &&
            progress.progressPercentage === 100
          );

        return {
          enrollmentId: enrollment._id,
          enrollmentStatus: enrollment.status,
          enrolledAt: enrollment.enrolledAt,

          course: {
            _id: course._id,
            title: course.title,
            description: course.description,
            thumbnail: course.thumbnail,
            category: course.category,
            level: course.level,
            price: course.price,
            status: course.status,
          },

          ...progress,

          courseStatus: isCompleted ? "completed" : "active",
        };
      })
    );

    // Calculate dashboard statistics
    const totalEnrolledCourses = enrolledCourses.length;

    const completedCourses = enrolledCourses.filter(
      (item) => item.courseStatus === "completed"
    ).length;

    const activeCourses = totalEnrolledCourses - completedCourses;

    const totalLessons = enrolledCourses.reduce(
      (total, item) => total + item.totalLessons,
      0
    );

    const completedLessons = enrolledCourses.reduce(
      (total, item) => total + item.completedLessons,
      0
    );

    const remainingLessons = Math.max(
      totalLessons - completedLessons,
      0
    );

    const overallProgress = totalLessons > 0
      ? Math.round((completedLessons / totalLessons) * 100)
      : 0;

    // Count cancelled enrollments separately
    const cancelledCourses = await Enrollment.countDocuments({
      student: studentId,
      status: "cancelled",
    });

    // Get recent completed lesson activity
    const courseIds = validEnrollments.map(
      (enrollment) => enrollment.course._id
    );

    let recentActivity = [];

    if (courseIds.length > 0) {
      const recentProgress = await LessonProgress.find({
        student: studentId,
        course: { $in: courseIds },
        isCompleted: true,
      })
        .populate({
          path: "lesson",
          match: { status: "published" },
          select: "title order duration",
        })
        .populate({
          path: "course",
          match: { status: "published" },
          select: "title thumbnail",
        })
        .sort({ completedAt: -1 })
        .limit(10);

      recentActivity = recentProgress
        .filter((item) => item.lesson && item.course)
        .slice(0, 5)
        .map((item) => ({
          lesson: {
            _id: item.lesson._id,
            title: item.lesson.title,
            order: item.lesson.order,
            duration: item.lesson.duration,
          },
          course: {
            _id: item.course._id,
            title: item.course.title,
            thumbnail: item.course.thumbnail,
          },
          completedAt: item.completedAt,
        }));
    }

    // Send dashboard response
    return res.status(200).json({
      success: true,
      message: "Student dashboard fetched successfully.",

      statistics: {
        totalEnrolledCourses,
        activeCourses,
        completedCourses,
        cancelledCourses,
        totalLessons,
        completedLessons,
        remainingLessons,
        overallProgress,
      },

      enrolledCourses,

      recentActivity,
    });

  } catch (error) {
    console.error("Student dashboard error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load student dashboard.",
    });
  }
};


module.exports = {
  getStudentDashboard,
};
