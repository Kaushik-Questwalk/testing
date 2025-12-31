const jwt = require("jsonwebtoken");
const { getDb } = require("../db");
const { ObjectId } = require("mongodb");

const JWT_SECRET = process.env.JWT_SECRET || "468674af9ee99a1cc384d8f4a9a1252c";

/**
 * Middleware factory to check user roles
 * @param {Array<string>} allowedRoles - roles that can access the route
 */
function checkRole(allowedRoles = []) {
    return async (req, res, next) => {
        try {
            const authHeader = req.headers.authorization;
            if (!authHeader || !authHeader.startsWith("Bearer ")) {
                return res
                    .status(401)
                    .json({ success: false, message: "Unauthorized: Missing token" });
            }

            const token = authHeader.split(" ")[1];
            const decoded = jwt.verify(token, JWT_SECRET);

            const db = getDb();
            const usersCollection = db.collection("users");
            const user = await usersCollection.findOne({
                _id: new ObjectId(decoded.userId),
            });

            if (!user) {
                return res
                    .status(401)
                    .json({ success: false, message: "Unauthorized: Invalid user" });
            }

            const userRole = user.roleDetails?.title || "User";

            // Always allow superAdmin
            if (user.superadmin === "1" || userRole === "superAdmin") {
                req.user = user;
                return next();
            }

            // Check allowed roles
            if (allowedRoles.includes(userRole)) {
                req.user = user;
                return next();
            }

            // Deny if not authorized
            const customMessage =
                allowedRoles.includes("superAdmin") && userRole !== "superAdmin"
                    ? "Only Super Admin can create role"
                    : `Access denied: Requires one of [${allowedRoles.join(", ")}] roles.`;

            return res.status(403).json({
                success: false,
                message: customMessage,
            });
        } catch (err) {
            console.error("Role check error:", err);
            return res
                .status(401)
                .json({ success: false, message: "Invalid or expired token" });
        }
    };
}

module.exports = checkRole;
