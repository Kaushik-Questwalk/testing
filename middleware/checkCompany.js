const jwt = require("jsonwebtoken");
const { getDb } = require("../db");
const { ObjectId } = require("mongodb");

const JWT_SECRET = process.env.JWT_SECRET || "468674af9ee99a1cc384d8f4a9a1252c";


const checkCompanyAdmin = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        
        // --- 1. Validate Token (Same as before) ---
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({ success: false, message: "Authorization failed: Token missing" });
        }
        
        const token = authHeader.split(" ")[1];
        let decoded;
        try {
            decoded = jwt.verify(token, JWT_SECRET);
        } catch (err) {
            return res.status(401).json({ success: false, message: "Invalid or expired token" });
        }

        // --- 2. Get User ---
        const db = getDb();
        const user = await db.collection("users").findOne({ _id: new ObjectId(decoded.userId) });

        if (!user) {
            return res.status(401).json({ success: false, message: "User not found" });
        }

        if (user.companyadmin !== "1") {
            return res.status(403).json({ 
                success: false, 
                message: "Access Denied: Only Company Admins can perform this action." 
            });
        }

        req.user = user;
        next();

    } catch (error) {
        console.error("Admin Check Error:", error);
        res.status(500).json({ success: false, message: "Internal Server Error" });
    }
};

module.exports = {  checkCompanyAdmin };