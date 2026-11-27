require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/User");

const createAdmin = async () => {
  try {
    // Connect to MongoDB
    await connectDB();

    const name = process.env.ADMIN_NAME;
    const email = process.env.ADMIN_EMAIL;
    const password = process.env.ADMIN_PASSWORD;

    // Check environment variables
    if (!name || !email || !password) {
      throw new Error("Admin environment variables are missing");
    }

    if (password.length < 12) {
      throw new Error("Admin password must contain at least 12 characters");
    }

    // Check whether admin already exists
    const existingAdmin = await User.findOne({
      email: email.trim().toLowerCase(),
    });

    if (existingAdmin) {
      console.log("Admin account already exists.");
      return;
    }

    // Create admin
    const admin = await User.create({
      name,
      email,
      password,
      role: "admin",
    });

    console.log("Admin created successfully!");
    console.log("Admin ID:", admin._id);
    console.log("Admin Email:", admin.email);
  } catch (error) {
    console.error("Admin creation failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

createAdmin();
