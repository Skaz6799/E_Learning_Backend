const mongoose = require("mongoose");

const getHealth = (req, res) => {

  const dbStatus = mongoose.connection.readyState;

  const status = {
    0: "Disconnected",
    1: "Connected",
    2: "Connecting",
    3: "Disconnecting"
  };

  res.status(200).json({
    success: true,
    message: "LearnEase Pro API is working",
    database: status[dbStatus],
    timestamp: new Date()
  });
};

module.exports = { getHealth };
