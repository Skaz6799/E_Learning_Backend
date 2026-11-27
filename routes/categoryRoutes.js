const express = require("express");
const router = express.Router();

const {
  createCategory,
  getAllCategories,
  getManageCategories,
  getCategoryById,
  updateCategory,
  deleteCategory,
} = require("../controllers/categoryController");

const {
  protect,
  authorize,
} = require("../middleware/authMiddleware");

// Public: Get active categories
router.get("/", getAllCategories);

// Admin: Get all categories, including inactive
router.get(
  "/manage",
  protect,
  authorize("admin"),
  getManageCategories
);

// Admin: Create category
router.post(
  "/",
  protect,
  authorize("admin"),
  createCategory
);

// Get category by ID
router.get("/:id", getCategoryById);

// Admin: Update category
router.patch(
  "/:id",
  protect,
  authorize("admin"),
  updateCategory
);

// Admin: Delete category
router.delete(
  "/:id",
  protect,
  authorize("admin"),
  deleteCategory
);

module.exports = router;
