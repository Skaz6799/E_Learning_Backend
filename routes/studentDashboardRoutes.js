
const express = require("express");
const router = express.Router();

const { protect, authorize } = require("../middleware/authMiddleware");

const {
  getStudentDashboard,
} = require("../controllers/studentDashboardController");

// All dashboard routes require authentication
router.use(protect);

// Only students can access their dashboard
router.get(
  "/dashboard",
  authorize("student"),
  getStudentDashboard
);

module.exports = router;
