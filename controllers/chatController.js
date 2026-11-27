const ChatMessage = require("../models/ChatMessage");

// GET /api/chat/messages?courseId=...
const getMessages = async (req, res, next) => {
  try {
    const { courseId } = req.query;
    const filter = {};

    if (courseId && courseId !== "all") {
      if (courseId === "general") {
        filter.course = null;
      } else {
        filter.course = courseId;
      }
    }
    // If courseId === "all" or not provided, filter is empty {} to return all discussions

    const messages = await ChatMessage.find(filter)
      .populate("sender", "name email role")
      .populate("course", "title")
      .sort({ createdAt: -1 })
      .limit(100);

    // Return chronological order
    res.status(200).json({
      success: true,
      messages: messages.reverse(),
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/chat/messages
const sendMessage = async (req, res, next) => {
  try {
    const { courseId, message } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Message content cannot be empty",
      });
    }

    const targetCourse =
      courseId && courseId !== "all" && courseId !== "general"
        ? courseId
        : null;

    const chatMsg = await ChatMessage.create({
      course: targetCourse,
      sender: req.user._id,
      senderName: req.user.name,
      senderRole: req.user.role,
      message: message.trim(),
    });

    const populated = await ChatMessage.findById(chatMsg._id)
      .populate("sender", "name email role")
      .populate("course", "title");

    res.status(201).json({
      success: true,
      message: "Message sent",
      chatMessage: populated,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMessages,
  sendMessage,
};
