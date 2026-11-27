
require("dotenv").config();

const mongoose = require("mongoose");
const Category = require("../models/Category");

const migrateCategories = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    // Use the raw MongoDB collection because existing
    // category values are still strings.
    const courses = await mongoose.connection
      .collection("courses")
      .find({
        category: { $type: "string" },
      })
      .toArray();

    const categoryNames = [
      ...new Set(
        courses
          .map((course) => course.category.trim())
          .filter(Boolean)
      ),
    ];

    const categoryMap = new Map();

    for (const name of categoryNames) {
      let category = await Category.findOne({ name });

      if (!category) {
        category = await Category.create({
          name,
          isActive: true,
        });
      }

      categoryMap.set(name, category._id);
    }

    let migratedCount = 0;

    for (const course of courses) {
      const name = course.category.trim();
      const categoryId = categoryMap.get(name);

      if (categoryId) {
        await mongoose.connection
          .collection("courses")
          .updateOne(
            { _id: course._id },
            { $set: { category: categoryId } }
          );

        migratedCount++;
      }
    }

    console.log("Category migration completed.");
    console.log("Categories created or reused:", categoryNames.length);
    console.log("Courses migrated:", migratedCount);
  } catch (error) {
    console.error("Migration failed:", error);
  } finally {
    await mongoose.disconnect();
  }
};

migrateCategories();
