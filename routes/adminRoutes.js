const express = require("express");
const router = express.Router();

const { protect, authorize } = require("../middleware/authMiddleware");

const {
  validateObjectId,
} = require("../middleware/validationMiddleware");

const {
  getAllUsers,
  getUserById,
  updateUserRole,
  deleteUser,
  getAllCoursesAdmin,
  getAllEnrollmentsAdmin,
  getAdminDashboard,
  getQuizReports,
} = require("../controllers/adminController");

// All admin routes require authentication and admin role
router.use(protect);
router.use(authorize("admin"));

// Dashboard
router.get("/dashboard", getAdminDashboard);

// User management
router.get("/users", getAllUsers);

router.get(
  "/users/:id",
  validateObjectId("id"),
  getUserById
);

router.patch(
  "/users/:id/role",
  validateObjectId("id"),
  updateUserRole
);

router.delete(
  "/users/:id",
  validateObjectId("id"),
  deleteUser
);

// Course management overview
router.get("/courses", getAllCoursesAdmin);

// Enrollment reports
router.get("/enrollments", getAllEnrollmentsAdmin);

// Quiz reports
router.get("/quiz-reports", getQuizReports);

module.exports = router;
