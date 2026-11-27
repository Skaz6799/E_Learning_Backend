
const mongoose = require("mongoose");
const fs = require("fs/promises");
const path = require("path");

const Course = require("../models/Course");
const Category = require("../models/Category");

// --------------------------------------------------
// HELPER: Check whether user can manage a course
// --------------------------------------------------
const canManageCourse = (user, course) => {
  if (!user || !course) return false;

  // Admin can manage every course
  if (user.role === "admin") {
    return true;
  }

  // Instructor can manage only their own courses
  if (user.role === "instructor") {
    return (
      course.createdBy &&
      course.createdBy._id
        ? course.createdBy._id.toString() === user._id.toString()
        : course.createdBy.toString() === user._id.toString()
    );
  }

  return false;
};

// --------------------------------------------------
// HELPER: Delete uploaded thumbnail
// --------------------------------------------------
const deleteLocalFile = async (filePath) => {
  if (!filePath) return;

  const filename = path.basename(filePath);
  const absolutePath = path.join(
    __dirname,
    "../uploads/courses",
    filename
  );

  try {
    await fs.unlink(absolutePath);
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error("Thumbnail deletion failed:", error.message);
    }
  }
};

// --------------------------------------------------
// HELPER: Validate category
// --------------------------------------------------
const validateCategory = async (categoryId) => {
  if (!mongoose.isValidObjectId(categoryId)) {
    return null;
  }

  return await Category.findOne({
    _id: categoryId,
    isActive: true,
  });
};

// --------------------------------------------------
// CREATE COURSE
// POST /api/courses
// Admin and Instructor
// --------------------------------------------------
const createCourse = async (req, res, next) => {
  try {
    const {
      title,
      description,
      category,
      level,
      price,
      status,
    } = req.body;

    // Validate category ID
    const categoryExists = await validateCategory(category);

    if (!categoryExists) {
      if (req.file) {
        await deleteLocalFile(req.file.filename);
      }

      return res.status(400).json({
        success: false,
        message: "Invalid category ID or category is inactive",
      });
    }

    const course = await Course.create({
      title,
      description,
      category: categoryExists._id,
      level,
      price,
      status,
      thumbnail: req.file ? req.file.filename : "",
      createdBy: req.user._id,
    });

    const populatedCourse = await Course.findById(course._id)
      .populate("category", "name description")
      .populate("createdBy", "name email");

    res.status(201).json({
      success: true,
      message: "Course created successfully",
      course: populatedCourse,
    });
  } catch (error) {
    if (req.file) {
      await deleteLocalFile(req.file.filename);
    }

    next(error);
  }
};

// --------------------------------------------------
// GET ALL PUBLISHED COURSES
// GET /api/courses
// Public
// --------------------------------------------------
const getAllCourses = async (req, res, next) => {
  try {
    const {
      search,
      category,
      level,
      minPrice,
      maxPrice,
      page = 1,
      limit = 10,
    } = req.query;

    const filter = {
      status: "published",
    };

    // Search by course title or description
    if (search) {
      const safeSearch = search.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      filter.$or = [
        { title: { $regex: safeSearch, $options: "i" } },
        { description: { $regex: safeSearch, $options: "i" } },
      ];
    }

    // Filter using Category ObjectId
    if (category) {
      if (!mongoose.isValidObjectId(category)) {
        return res.status(400).json({
          success: false,
          message: "Invalid category ID",
        });
      }

      filter.category = category;
    }

    // Filter by course level
    if (level) {
      filter.level = level;
    }

    // Filter by price
    if (minPrice !== undefined || maxPrice !== undefined) {
      filter.price = {};

      if (minPrice !== undefined) {
        const minimum = Number(minPrice);

        if (!Number.isFinite(minimum) || minimum < 0) {
          return res.status(400).json({
            success: false,
            message: "Invalid minimum price",
          });
        }

        filter.price.$gte = minimum;
      }

      if (maxPrice !== undefined) {
        const maximum = Number(maxPrice);

        if (!Number.isFinite(maximum) || maximum < 0) {
          return res.status(400).json({
            success: false,
            message: "Invalid maximum price",
          });
        }

        filter.price.$lte = maximum;
      }

      if (
        filter.price.$gte !== undefined &&
        filter.price.$lte !== undefined &&
        filter.price.$gte > filter.price.$lte
      ) {
        return res.status(400).json({
          success: false,
          message: "Minimum price cannot exceed maximum price",
        });
      }
    }

    // Pagination validation
    const currentPage = Math.max(1, parseInt(page, 10) || 1);
    const perPage = Math.min(
      100,
      Math.max(1, parseInt(limit, 10) || 10)
    );

    const skip = (currentPage - 1) * perPage;

    const [courses, totalCourses] = await Promise.all([
      Course.find(filter)
        .populate("category", "name description")
        .populate("createdBy", "name email")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(perPage),

      Course.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      count: courses.length,
      totalCourses,
      currentPage,
      totalPages: Math.ceil(totalCourses / perPage),
      courses,
    });
  } catch (error) {
    next(error);
  }
};

// --------------------------------------------------
// GET MY COURSES
// GET /api/courses/manage
// Admin and Instructor
// --------------------------------------------------
const getMyCourses = async (req, res, next) => {
  try {
    const {
      status,
      search,
      page = 1,
      limit = 10,
    } = req.query;

    const filter = {};

    // Instructor sees only their own courses
    if (req.user.role === "instructor") {
      filter.createdBy = req.user._id;
    }

    // Admin can see all courses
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
      const safeSearch = search.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      filter.$or = [
        { title: { $regex: safeSearch, $options: "i" } },
        { description: { $regex: safeSearch, $options: "i" } },
      ];
    }

    const currentPage = Math.max(1, parseInt(page, 10) || 1);
    const perPage = Math.min(
      100,
      Math.max(1, parseInt(limit, 10) || 10)
    );

    const skip = (currentPage - 1) * perPage;

    const [courses, totalCourses] = await Promise.all([
      Course.find(filter)
        .populate("category", "name description")
        .populate("createdBy", "name email")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(perPage),

      Course.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      count: courses.length,
      totalCourses,
      currentPage,
      totalPages: Math.ceil(totalCourses / perPage),
      courses,
    });
  } catch (error) {
    next(error);
  }
};

// --------------------------------------------------
// GET COURSE BY ID
// GET /api/courses/:id
// Public for published courses
// Admin/Instructor for their manageable courses
// --------------------------------------------------
const getCourseById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID",
      });
    }

    const course = await Course.findById(id)
      .populate("category", "name description")
      .populate("createdBy", "name email");

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found",
      });
    }

    // Draft and archived courses are not publicly accessible
    if (
      course.status !== "published" &&
      !canManageCourse(req.user, course)
    ) {
      return res.status(404).json({
        success: false,
        message: "Course not found",
      });
    }

    res.status(200).json({
      success: true,
      course,
    });
  } catch (error) {
    next(error);
  }
};

// --------------------------------------------------
// UPDATE COURSE
// PATCH /api/courses/:id
// Admin and course-owning Instructor
// --------------------------------------------------
const updateCourse = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      if (req.file) {
        await deleteLocalFile(req.file.filename);
      }

      return res.status(400).json({
        success: false,
        message: "Invalid course ID",
      });
    }

    const course = await Course.findById(id);

    if (!course) {
      if (req.file) {
        await deleteLocalFile(req.file.filename);
      }

      return res.status(404).json({
        success: false,
        message: "Course not found",
      });
    }

    // Check course ownership and permissions
    if (!canManageCourse(req.user, course)) {
      if (req.file) {
        await deleteLocalFile(req.file.filename);
      }

      return res.status(403).json({
        success: false,
        message: "You are not allowed to update this course",
      });
    }

    // Store previous thumbnail before replacing it
    const oldThumbnail = course.thumbnail;

    // Validate new category if provided
    if (req.body.category !== undefined) {
      const categoryExists = await validateCategory(
        req.body.category
      );

      if (!categoryExists) {
        if (req.file) {
          await deleteLocalFile(req.file.filename);
        }

        return res.status(400).json({
          success: false,
          message: "Invalid category ID or category is inactive",
        });
      }

      course.category = categoryExists._id;
    }

    // Update only allowed fields
    const allowedFields = [
      "title",
      "description",
      "level",
      "price",
      "status",
    ];

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        course[field] = req.body[field];
      }
    });

    // Replace thumbnail if a new image was uploaded
    if (req.file) {
      course.thumbnail = req.file.filename;
    }

    await course.save();

    // Delete old thumbnail only after successful save
    if (req.file && oldThumbnail) {
      await deleteLocalFile(oldThumbnail);
    }

    const updatedCourse = await Course.findById(id)
      .populate("category", "name description")
      .populate("createdBy", "name email");

    res.status(200).json({
      success: true,
      message: "Course updated successfully",
      course: updatedCourse,
    });
  } catch (error) {
    if (req.file) {
      await deleteLocalFile(req.file.filename);
    }

    next(error);
  }
};

// --------------------------------------------------
// UPDATE COURSE STATUS
// PATCH /api/courses/:id/status
// Admin and course-owning Instructor
// --------------------------------------------------
const updateCourseStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID",
      });
    }

    if (!["draft", "published", "archived"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course status",
      });
    }

    const course = await Course.findById(id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found",
      });
    }

    if (!canManageCourse(req.user, course)) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to update this course",
      });
    }

    course.status = status;

    await course.save();

    res.status(200).json({
      success: true,
      message: `Course ${status} successfully`,
      course,
    });
  } catch (error) {
    next(error);
  }
};

// --------------------------------------------------
// DELETE COURSE
// DELETE /api/courses/:id
// Admin and course-owning Instructor
// --------------------------------------------------
const deleteCourse = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID",
      });
    }

    const course = await Course.findById(id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found",
      });
    }

    if (!canManageCourse(req.user, course)) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to delete this course",
      });
    }

    const thumbnail = course.thumbnail;

    await course.deleteOne();

    // Delete thumbnail after course deletion succeeds
    if (thumbnail) {
      await deleteLocalFile(thumbnail);
    }

    res.status(200).json({
      success: true,
      message: "Course deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

// --------------------------------------------------
// EXPORT CONTROLLER FUNCTIONS
// --------------------------------------------------
module.exports = {
  createCourse,
  getAllCourses,
  getMyCourses,
  getCourseById,
  updateCourse,
  updateCourseStatus,
  deleteCourse,
};
