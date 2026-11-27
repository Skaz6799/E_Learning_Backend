const express = require("express");
const router = express.Router();

const {
  getAllUsers,
  getUserById,
  updateUserRole,
  updateUserStatus,
} = require("../controllers/userController");

const {
  protect,
  authorize,
} = require("../middleware/authMiddleware");

// Every route in this file requires Admin access
router.use(protect, authorize("admin"));

// GET all users
router.get("/", getAllUsers);

// GET one user
router.get("/:id", getUserById);

// UPDATE user role
router.patch("/:id/role", updateUserRole);

// ACTIVATE / DEACTIVATE user
router.patch("/:id/status", updateUserStatus);

module.exports = router;
