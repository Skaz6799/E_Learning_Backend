const path = require("path");
const fs = require("fs");

const Lesson = require("../models/Lesson");
const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");

exports.getProtectedLessonFile = async (req, res) => {
  try {
    const { type, filename } = req.params;

    if (!["videos", "resources"].includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid file type",
      });
    }

    // Only allow a simple filename, not a path
    if (
      !filename ||
      filename !== path.basename(filename) ||
      filename.includes("..")
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid filename",
      });
    }

    const fileField = type === "videos" ? "video" : "resources.file";

    const matchingLesson = await Lesson.findOne({
      $or: [
        { video: { $regex: filename.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") } },
        { "resources.file": { $regex: filename.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") } },
      ],
    });

    if (!matchingLesson) {
      return res.status(404).json({
        success: false,
        message: "File not found",
      });
    }

    const course = await Course.findById(matchingLesson.course);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found",
      });
    }

    const user = req.user;

    const isAdmin = user.role === "admin";

    const isCourseInstructor =
      user.role === "instructor" &&
      course.createdBy.toString() === user._id.toString();

    const isStudent =
      user.role === "student" &&
      course.status === "published" &&
      matchingLesson.status === "published";

    let hasAccess = isAdmin || isCourseInstructor;

    if (isStudent) {
      const enrollment = await Enrollment.exists({
        student: user._id,
        course: course._id,
        status: { $in: ["active", "completed"] },
      });

      hasAccess = Boolean(enrollment);
    }

    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this file",
      });
    }

    // Confirm that the filename is actually referenced by this lesson
    const referencedFiles = [];

    if (matchingLesson.video) {
      referencedFiles.push(matchingLesson.video);
    }

    if (Array.isArray(matchingLesson.resources)) {
      matchingLesson.resources.forEach((resource) => {
        if (resource.file) referencedFiles.push(resource.file);
      });
    }

    const isReferenced = referencedFiles.some(
      (file) => path.basename(file) === filename
    );

    if (!isReferenced) {
      return res.status(403).json({
        success: false,
        message: "File is not associated with this lesson",
      });
    }

    const uploadFolder = path.resolve(
      __dirname,
      "../uploads/lessons",
      type
    );

    const filePath = path.resolve(uploadFolder, filename);

    if (!filePath.startsWith(uploadFolder + path.sep)) {
      return res.status(400).json({
        success: false,
        message: "Invalid file path",
      });
    }

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        success: false,
        message: "File not found on server",
      });
    }

    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");

    return res.sendFile(filePath);
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to access lesson file",
      error: error.message,
    });
  }
};
