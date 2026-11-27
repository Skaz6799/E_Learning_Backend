const mongoose = require("mongoose");
const fs = require("fs/promises");
const path = require("path");

const Lesson = require("../models/Lesson");
const LessonProgress = require("../models/LessonProgress");
const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");

// ======================================
// Helper 1: Check course management access
// ======================================

const canManageCourse = (course, user) => {
  if (user.role === "admin") return true;

  if (!course || !user) return false;

  const creatorId = course.createdBy?._id || course.createdBy;

  return (
    user.role === "instructor" &&
    creatorId &&
    creatorId.toString() === user._id.toString()
  );
};

// ======================================
// Helper 2: Check student enrollment
// ======================================

const hasActiveEnrollment = async (studentId, courseId) => {
  const enrollment = await Enrollment.exists({
    student: studentId,
    course: courseId,
    status: { $in: ["active", "completed"] },
  });

  return Boolean(enrollment);
};

// ======================================
// Helper 3: Delete a locally stored file
// ======================================

const deleteLocalFile = async (fileUrl) => {
  if (!fileUrl) return;

  const allowedFolders = [
    "/uploads/lessons/videos/",
    "/uploads/lessons/resources/",
  ];

  const isAllowed = allowedFolders.some((folder) =>
    fileUrl.startsWith(folder)
  );

  if (!isAllowed) return;

  const fileName = path.basename(fileUrl);

  const folder = fileUrl.startsWith("/uploads/lessons/videos/")
    ? "videos"
    : "resources";

  const filePath = path.join(
    __dirname,
    "../uploads/lessons",
    folder,
    fileName
  );

  try {
    await fs.unlink(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
};

// ======================================
// Helper 4: Clean up uploaded files
// ======================================

const cleanupUploadedFiles = async (files) => {
  if (!files) return;

  const uploadedFiles = [
    ...(files.video || []),
    ...(files.resources || []),
  ];

  await Promise.all(
    uploadedFiles.map((file) =>
      fs.unlink(file.path).catch(() => {})
    )
  );
};

// ======================================
// Helper 5: Format uploaded resources
// ======================================

const getUploadedResources = (files = []) => {
  return files.map((file) => ({
    name: file.originalname,
    file: `/uploads/lessons/resources/${file.filename}`,
  }));
};

// ======================================
// 1. Create a lesson
// ======================================

const createLesson = async (req, res, next) => {
  let saved = false;

  try {
    const { courseId } = req.params;

    const {
      title,
      description,
      duration,
      order,
      status,
      isPreview,
    } = req.body;

    if (!mongoose.isValidObjectId(courseId)) {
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
        message: "You are not allowed to manage this course.",
      });
    }

    if (!title || !order) {
      return res.status(400).json({
        success: false,
        message: "Lesson title and order are required.",
      });
    }

    const videoFile = req.files?.video?.[0];

    const lesson = await Lesson.create({
      course: courseId,
      title,
      description,
      duration: duration ? Number(duration) : 0,
      order: Number(order),
      status: status || "draft",
      isPreview: isPreview === true || isPreview === "true",
      video: videoFile
        ? `/uploads/lessons/videos/${videoFile.filename}`
        : "",
      resources: getUploadedResources(req.files?.resources),
    });

    saved = true;

    res.status(201).json({
      success: true,
      message: "Lesson created successfully.",
      lesson,
    });
  } catch (error) {
    if (!saved) await cleanupUploadedFiles(req.files);
    next(error);
  }
};

// ======================================
// 2. Get all lessons for a course
// ======================================

const getLessonsByCourse = async (req, res, next) => {
  try {
    const { courseId } = req.params;

    if (!mongoose.isValidObjectId(courseId)) {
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

    const canManage = canManageCourse(course, req.user);

    // Students must be enrolled in the course.
    if (req.user.role === "student") {
      if (course.status !== "published") {
        return res.status(403).json({
          success: false,
          message: "This course is not available.",
        });
      }

      const enrolled = await hasActiveEnrollment(
        req.user._id,
        courseId
      );

      if (!enrolled) {
        return res.status(403).json({
          success: false,
          message: "Please enroll in this course to access its lessons.",
        });
      }
    }

    const filter = {
      course: courseId,
    };

    // Non-managers only see published lessons.
    if (!canManage) {
      filter.status = "published";
    }

    const lessons = await Lesson.find(filter)
      .sort({ order: 1 })
      .select("-__v");

    res.status(200).json({
      success: true,
      count: lessons.length,
      lessons,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// 3. Get one lesson by ID
// ======================================

const getLessonById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lesson ID.",
      });
    }

    const lesson = await Lesson.findById(id).populate({
      path: "course",
      select: "title status createdBy",
    });

    if (!lesson || !lesson.course) {
      return res.status(404).json({
        success: false,
        message: "Lesson or associated course not found.",
      });
    }

    const canManage = canManageCourse(lesson.course, req.user);

    // Students must have enrollment in the associated course.
    if (req.user.role === "student") {
      if (lesson.course.status !== "published") {
        return res.status(403).json({
          success: false,
          message: "This course is not available.",
        });
      }

      const enrolled = await hasActiveEnrollment(
        req.user._id,
        lesson.course._id
      );

      if (!enrolled) {
        return res.status(403).json({
          success: false,
          message: "Please enroll in this course to access this lesson.",
        });
      }
    }

    if (lesson.status !== "published" && !canManage) {
      return res.status(403).json({
        success: false,
        message: "You cannot access this unpublished lesson.",
      });
    }

    res.status(200).json({
      success: true,
      lesson,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// 4. Update a lesson
// ======================================

const updateLesson = async (req, res, next) => {
  let saved = false;

  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lesson ID.",
      });
    }

    const lesson = await Lesson.findById(id);

    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Lesson not found.",
      });
    }

    const course = await Course.findById(lesson.course);

    if (!course || !canManageCourse(course, req.user)) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to update this lesson.",
      });
    }

    const {
      title,
      description,
      duration,
      order,
      status,
      isPreview,
    } = req.body;

    if (title !== undefined) lesson.title = title;
    if (description !== undefined) lesson.description = description;
    if (duration !== undefined) lesson.duration = Number(duration);
    if (order !== undefined) lesson.order = Number(order);
    if (status !== undefined) lesson.status = status;

    if (isPreview !== undefined) {
      lesson.isPreview =
        isPreview === true || isPreview === "true";
    }

    const oldVideo = lesson.video;
    const newVideo = req.files?.video?.[0];

    if (newVideo) {
      lesson.video = `/uploads/lessons/videos/${newVideo.filename}`;
    }

    if (req.files?.resources?.length) {
      lesson.resources.push(
        ...getUploadedResources(req.files.resources)
      );
    }

    await lesson.save();
    saved = true;

    // Delete old video only after successful save.
    if (newVideo && oldVideo) {
      await deleteLocalFile(oldVideo);
    }

    res.status(200).json({
      success: true,
      message: "Lesson updated successfully.",
      lesson,
    });
  } catch (error) {
    if (!saved) await cleanupUploadedFiles(req.files);
    next(error);
  }
};

// ======================================
// 5. Delete a lesson
// ======================================

const deleteLesson = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lesson ID.",
      });
    }

    const lesson = await Lesson.findById(id);

    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Lesson not found.",
      });
    }

    const course = await Course.findById(lesson.course);

    if (!course || !canManageCourse(course, req.user)) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to delete this lesson.",
      });
    }

    await LessonProgress.deleteMany({
      lesson: lesson._id,
    });

    await lesson.deleteOne();

    await deleteLocalFile(lesson.video);

    await Promise.all(
      lesson.resources.map((resource) =>
        deleteLocalFile(resource.file)
      )
    );

    res.status(200).json({
      success: true,
      message: "Lesson deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// 6. Mark a lesson as completed
// ======================================

const markLessonCompleted = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lesson ID.",
      });
    }

    if (req.user.role !== "student") {
      return res.status(403).json({
        success: false,
        message: "Only students can complete lessons.",
      });
    }

    const lesson = await Lesson.findById(id);

    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Lesson not found.",
      });
    }

    if (lesson.status !== "published") {
      return res.status(403).json({
        success: false,
        message: "This lesson is not published.",
      });
    }

    const course = await Course.findById(lesson.course);

    if (!course || course.status !== "published") {
      return res.status(403).json({
        success: false,
        message: "This course is not available.",
      });
    }

    // Verify student enrollment.
    const enrolled = await hasActiveEnrollment(
      req.user._id,
      lesson.course
    );

    if (!enrolled) {
      return res.status(403).json({
        success: false,
        message: "Please enroll in this course before completing lessons.",
      });
    }

    const progress = await LessonProgress.findOneAndUpdate(
      {
        student: req.user._id,
        lesson: lesson._id,
      },
      {
        $set: {
          course: lesson.course,
          isCompleted: true,
          completedAt: new Date(),
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );

    res.status(200).json({
      success: true,
      message: "Lesson marked as completed.",
      progress,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// 7. Get student's course progress
// ======================================

const getCourseProgress = async (req, res, next) => {
  try {
    const { courseId } = req.params;

    if (!mongoose.isValidObjectId(courseId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID.",
      });
    }

    if (req.user.role !== "student") {
      return res.status(403).json({
        success: false,
        message: "Only students can view their course progress.",
      });
    }

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    if (course.status !== "published") {
      return res.status(403).json({
        success: false,
        message: "This course is not available.",
      });
    }

    // Verify student enrollment.
    const enrolled = await hasActiveEnrollment(
      req.user._id,
      courseId
    );

    if (!enrolled) {
      return res.status(403).json({
        success: false,
        message: "Please enroll in this course to view your progress.",
      });
    }

    const publishedLessonIds = await Lesson.find({
      course: courseId,
      status: "published",
    }).distinct("_id");

    const totalLessons = publishedLessonIds.length;

    const completedLessons = await LessonProgress.countDocuments({
      student: req.user._id,
      course: courseId,
      isCompleted: true,
      lesson: {
        $in: publishedLessonIds,
      },
    });

    const percentage =
      totalLessons === 0
        ? 0
        : Math.round((completedLessons / totalLessons) * 100);

    res.status(200).json({
      success: true,
      course: course.title,
      totalLessons,
      completedLessons,
      remainingLessons: totalLessons - completedLessons,
      progressPercentage: percentage,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// Export controllers
// ======================================

module.exports = {
  createLesson,
  getLessonsByCourse,
  getLessonById,
  updateLesson,
  deleteLesson,
  markLessonCompleted,
  getCourseProgress,
};
