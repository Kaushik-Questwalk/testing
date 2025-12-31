const jwt = require("jsonwebtoken");
const { getDb } = require("../db");
const { ObjectId } = require("mongodb");

const JWT_SECRET = process.env.JWT_SECRET || "468674af9ee99a1cc384d8f4a9a1252c";

module.exports = async function checkSuperAdmin(req, res, next) {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({ success: false, message: "Unauthorized: Missing token" });
        }

        const token = authHeader.split(" ")[1];
        const decoded = jwt.verify(token, JWT_SECRET);

        const db = getDb();
        const usersCollection = db.collection("users");

        // Fetch full user details to confirm role
        const user = await usersCollection.findOne({ _id: new ObjectId(decoded.userId) });

        if (!user) {
            return res.status(401).json({ success: false, message: "Unauthorized: Invalid user" });
        }

        // Check if user has superAdmin privileges
        if (
            user.superadmin === "1" ||
            user.email === "rahul@questwalk.com" ||
            user.roleDetails?.title === "superAdmin"
        ) {
            // Super admin — allow access
            req.user = user;
            return next();
        }

        // Not a super admin — block access
        return res.status(403).json({
            success: false,
            message: "Access denied: Only Super Admin can perform this action",
        });
    } catch (err) {
        console.error("Auth Middleware Error:", err);
        return res.status(401).json({ success: false, message: "Invalid or expired token" });
    }
};
