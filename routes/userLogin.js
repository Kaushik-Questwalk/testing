const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { getDb } = require("../db");
const { ObjectId } = require("mongodb");

const router = express.Router();

const JWT_SECRET = "468674af9ee99a1cc384d8f4a9a1252c";

// LOGIN ROUTE
router.post("/", async (req, res) => {
  const db = getDb();
  const collection = db.collection("users");
  const { username, password } = req.body;

  try {
    const user = await collection.findOne({ username });
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found. Please register first." });
    }
    if (user.status !== "ACTIVE") {
      return res.status(403).json({
        success: false,
        message: "Your account is not active. Please contact the administrator."
      });
    }

    // Compare passwords
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Invalid credentials" });
    }

    // Detect role properly
    const roleTitle =
      user.superadmin === "1" || user.email === "rahul@questwalk.com"
        ? "superAdmin"
        : user.roleDetails?.title || "User";

    // Create JWT token with full info
    const token = jwt.sign(
      {
        userId: user._id,
        username: user.username,
        email: user.email,
        role: roleTitle,
      },
      JWT_SECRET,
      { expiresIn: "24h" }
    );

    res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: roleTitle,
      },
    });
  } catch (err) {
    console.error("Login Error:", err);
    res.status(500).json({ success: false, message: "Server error during login" });
  }
});

// VERIFY TOKEN ROUTE
router.post("/verify", async (req, res) => {
  const { token } = req.body;

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    res.status(200).json({
      success: true,
      message: "Token is valid",
      user: decoded,
    });
  } catch (err) {
    res.status(401).json({ success: false, message: "Invalid or expired token" });
  }
});

module.exports = router;
