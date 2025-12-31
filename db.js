const { MongoClient } = require("mongodb");
const bcrypt = require("bcrypt");
require("dotenv").config();

const { createLayout } = require("./models/layout.model");
const { createUserRole } = require("./models/userRole.model");
const { createUser } = require("./models/user.model");
const { createPermission } = require("./models/permission.model");

let db;
let client;

async function connectToDatabase() {
  if (db) return db;

  try {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      throw new Error("MONGODB_URI is not defined in .env");
    }

    client = new MongoClient(uri);
    await client.connect();

    db = client.db("signagedb");
    console.log("Connected to MongoDB Atlas");

    const collections = await db.listCollections().toArray();
    const existing = collections.map((col) => col.name);

    // --- Seeding Data ---

    if (!existing.includes("layouts")) {
      await db.collection("layouts").insertOne(createLayout());
    }

    if (!existing.includes("userRoles")) {
      const { roles } = createUserRole();
      await db.collection("userRoles").insertMany(roles);
    }

    if (!existing.includes("users")) {
      const { superAdminRoleId, companyRoleId } = createUserRole();

      const superAdminPasswordHash = await bcrypt.hash("User@2025", 10);
      const userPasswordHash = await bcrypt.hash("Questwalk@2025", 10);

      const users = createUser({
        superAdminRoleId,
        companyRoleId,
        superAdminPasswordHash,
        userPasswordHash,
      });

      await db.collection("users").insertMany(users);
      console.log("Seeded default users.");
    }

    if (!existing.includes("permissions")) {
      const { superAdminRoleId } = createUserRole();
      await db
        .collection("permissions")
        .insertOne(createPermission(superAdminRoleId));
    }

    return db;
  } catch (err) {
    console.error("MongoDB Atlas init error:", err);
    throw err;
  }
}

// Graceful shutdown
const gracefulShutdown = async () => {
  if (client) await client.close();
  process.exit(0);
};

process.on("SIGINT", gracefulShutdown);
process.on("SIGTERM", gracefulShutdown);
process.on("SIGUSR2", async () => {
  if (client) await client.close();
  process.kill(process.pid, "SIGUSR2");
});

module.exports = {
  connectToDatabase,
  getDb: () => db,
};
