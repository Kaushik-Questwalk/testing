const jwt = require("jsonwebtoken");
const { getDb } = require("../db");
const { ObjectId } = require("mongodb");

const JWT_SECRET = process.env.JWT_SECRET || "468674af9ee99a1cc384d8f4a9a1252c";

function checkPermission(category, ...actions) {
  return async (req, res, next) => {
    try {
      const authHeader = req.headers.authorization;

      if (!authHeader) {
        return res.status(401).json({ success: false, message: "Authorization header missing" });
      }

      if (!authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
          success: false,
          message: "Invalid token format. Use: Authorization: Bearer <token>",
        });
      }

      const token = authHeader.split(" ")[1];
      if (!token || token === "undefined" || token === "null") {
        return res.status(401).json({ success: false, message: "Token missing or malformed" });
      }

      let decoded;
      try {
        decoded = jwt.verify(token, JWT_SECRET);
      } catch (verifyError) {
        console.error("JWT Verify Error:", verifyError.message);
        return res.status(401).json({
          success: false,
          message: `Invalid or expired token (${verifyError.message})`,
        });
      }

      const db = getDb();
      const usersCollection = db.collection("users");
      const permissionsCollection = db.collection("permissions");

      const user = await usersCollection.findOne({ _id: new ObjectId(decoded.userId) });
      if (!user) {
        return res.status(401).json({ success: false, message: "User not found" });
      }

      if (user.superadmin === "1"|| user.companyadmin === "1" || user.roleDetails?.title === "superAdmin" || user.roleDetails?.title === "company") {
        req.user = user;
        return next();
      }

      const userPerms = await permissionsCollection.findOne({ roleId: user.role?.toString() });
      if (!userPerms) {
        return res.status(403).json({ success: false, message: "No permissions assigned to this role" });
      }

      const categoryPerms = userPerms[category] || [];
      const hasPermission = actions.some((action) => categoryPerms.includes(action));

      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: `Access Denied: Missing permission for ${category} → ${actions.join(", ")}`,
        });
      }

      req.user = user;
      next();
    } catch (err) {
      console.error("Permission check unexpected error:", err);
      return res.status(500).json({
        success: false,
        message: "Internal server error during permission check",
        error: err.message,
      });
    }
  };
}

module.exports = checkPermission;
