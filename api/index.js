const app = require("../app");
const connectDB = require("../config/db");

module.exports = async (req, res) => {
  try {
    await connectDB();
  } catch (error) {
    console.error("Database connection failure in serverless function:", error);
  }
  return app(req, res);
};
