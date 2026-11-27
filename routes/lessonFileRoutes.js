const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");

const {
  getProtectedLessonFile,
} = require("../controllers/lessonFileController");

router.use(protect);

router.get("/:type/:filename", getProtectedLessonFile);

module.exports = router;
