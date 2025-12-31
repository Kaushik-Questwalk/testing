const express = require("express");
const router = express.Router();
const { getDb } = require('../db');
const { ObjectId } = require('mongodb');
const bcrypt = require('bcryptjs');
const checkRole = require("../middleware/checkRole");
const checkPermission = require("../middleware/checkPermissions");

// GET all users with roles
router.get('/', checkPermission("User", "ViewUser"), async (req, res) => {
  const db = getDb();
  const collection = db.collection('users');

  try {
    const allUsers = await collection.aggregate([
      {
        $lookup: {
          from: "userRoles",
          localField: "role",
          foreignField: "_id",
          as: "roleDetails"
        }
      },
      { $unwind: { path: "$roleDetails", preserveNullAndEmptyArrays: true } },
    ]).toArray();

    res.status(200).json({ success: true, data: allUsers });
  } catch (error) {
    console.error("Error retrieving users with roles:", error);
    res.status(500).json({ success: false, message: "Error retrieving users" });
  }
});

// GET user by ID
router.get('/:id', checkPermission("User", "ViewUser"), async (req, res) => {
  const db = getDb();
  const collection = db.collection('users');

  try {
    const { id } = req.params;
    const user = await collection.findOne({ _id: new ObjectId(id) });
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    res.status(200).json({ success: true, data: user });
  } catch (error) {
    res.status(500).json({ success: false, message: "Error retrieving user" });
  }
});
router.get('/profile/:id', async (req, res) => {
  const db = getDb();
  const collection = db.collection('users');

  try {
    const { id } = req.params;
    const user = await collection.findOne({ _id: new ObjectId(id) });
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    res.status(200).json({ success: true, data: user });
  } catch (error) {
    res.status(500).json({ success: false, message: "Error retrieving user" });
  }
});

// CREATE user
router.post('/', checkPermission("User", "AddUser"), async (req, res) => {
  const db = getDb();
  const collection = db.collection('users');
  const rolesCollection = db.collection('userRoles');

  try {
    const { firstname, lastname, phone, password, email, role, username, status } = req.body;

    const existingUser = await collection.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ success: false, message: "User already exists with this email." });
    }

    const roleDetails = await rolesCollection.findOne({ _id: new ObjectId(role) });
    if (!roleDetails) return res.status(404).json({ success: false, message: "Role not found." });

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = {
      firstname,
      lastname,
      phone,
      username,
      password: hashedPassword,
      email,
      role: new ObjectId(role),
      status,
    };

    const result = await collection.insertOne(newUser);
    res.status(201).json({ success: true, message: "User created successfully", data: result });
  } catch (error) {
    res.status(500).json({ success: false, message: "Error creating user" });
  }
});
router.put("/change-password/:targetUserId", checkPermission("User", "ChangePassword"), async (req, res) => {
  const db = getDb();
  const usersCollection = db.collection("users");
  const logsCollection = db.collection("auditLogs");

  try {
    const { targetUserId } = req.params;
    const loggedInUserId = req.user._id.toString();
    const { password } = req.body;

    // =============================
    //  PASSWORD VALIDATION RULES
    // =============================
    const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[@$!%*#?&]).{8,}$/;

    if (!passwordRegex.test(password)) {
      return res.status(400).json({
        success: false,
        message:
          "Password must be at least 8 characters long, include 1 letter, 1 number, and 1 special character."
      });
    }

    // =============================
    //  FETCH USERS
    // =============================
    const loggedInUser = await usersCollection.findOne({ _id: new ObjectId(loggedInUserId) });
    const targetUser = await usersCollection.findOne({ _id: new ObjectId(targetUserId) });

    if (!loggedInUser) return res.status(401).json({ success: false, message: "Unauthorized user." });
    if (!targetUser) return res.status(404).json({ success: false, message: "Target user not found." });

    const isCompanyAdmin = loggedInUser.companyadmin === "1";
    const isSuperAdmin = loggedInUser.superadmin === "1";
    const isNormalUser = !isCompanyAdmin && !isSuperAdmin;

    // =============================
    //  Normal User → Only Own Password
    // =============================
    if (isNormalUser && loggedInUserId !== targetUserId) {
      return res.status(403).json({
        success: false,
        message: "You can update only your own password."
      });
    }

    // =============================
    // SuperAdmin Restriction
    // =============================
    if (isSuperAdmin) {
      if (targetUser.superadmin === "1" || targetUser.companyadmin === "1") {
        return res.status(403).json({
          success: false,
          message: "Super Admin cannot change passwords of Company Admin or Super Admin."
        });
      }
    }

    // =============================
    //  CompanyAdmin → Can Update Anyone
    // =============================
    // No restriction for company admin

    // =============================
    //  UPDATE PASSWORD
    // =============================
    const hashedPassword = await bcrypt.hash(password, 10);

    await usersCollection.updateOne(
      { _id: new ObjectId(targetUserId) },
      { $set: { password: hashedPassword } }
    );

    // =============================
    //  AUDIT LOG
    // =============================
    await logsCollection.insertOne({
      action: "PASSWORD_CHANGED",
      changedBy: loggedInUserId,
      targetUser: targetUserId,
      changedAt: new Date(),
      roleOfChanger: {
        superadmin: loggedInUser.superadmin,
        companyadmin: loggedInUser.companyadmin
      }
    });

    return res.status(200).json({
      success: true,
      message: "Password updated successfully."
    });

  } catch (error) {
    console.error("Password Update Error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error."
    });
  }
});
// UPDATE user
router.put('/:id/:userId', checkPermission("User", "EditUser"), async (req, res) => {
  const db = getDb();
  const collection = db.collection("users");
  const rolesCollection = db.collection("userRoles");

  try {
    const { id, userId } = req.params;
    let updateData = { ...req.body };

    const currentUser = await collection.findOne({ _id: new ObjectId(userId) });
    if (!currentUser) {
      return res.status(404).json({ success: false, message: "Login first!" });
    }

    const existingUser = await collection.findOne({ _id: new ObjectId(id) });
    if (!existingUser) {
      return res.status(404).json({ success: false, message: "User not found." });
    }
    const isCompanyAdmin = currentUser.companyadmin === "1";

    if (!isCompanyAdmin) {
      if (
        existingUser.superadmin === "1" ||
        existingUser.companyadmin === "1" ||
        existingUser.email === "rahul@questwalk.com" ||
        existingUser?.roleDetails?.title === "superAdmin"
      ) {
        return res.status(403).json({
          success: false,
          message: "Can't edit Super Admin."
        });
      }
    }

    Object.keys(updateData).forEach(key => {
      if (updateData[key] === undefined || updateData[key] === null) {
        delete updateData[key];
      }
    });

    if (updateData.email && updateData.email !== existingUser.email) {
      const emailExists = await collection.findOne({ email: updateData.email });
      if (emailExists) {
        return res.status(400).json({
          success: false,
          message: "Email already in use by another user."
        });
      }
    }

    if (updateData.password) {
      updateData.password = await bcrypt.hash(updateData.password, 10);
    }

    if (updateData.role) {
      const roleDetails = await rolesCollection.findOne({
        _id: new ObjectId(updateData.role)
      });

      // if (!roleDetails) {
      //   return res.status(404).json({
      //     success: false,
      //     message: "Role not found."
      //   });
      // }

      updateData.role = new ObjectId(updateData.role);
      // updateData.roleDetails = {
      //   _id: roleDetails._id,
      //   title: roleDetails.title,
      //   status: roleDetails.status
      // };
    }

    await collection.updateOne(
      { _id: new ObjectId(id) },
      { $set: updateData }
    );

    const updatedUser = await collection.findOne({ _id: new ObjectId(id) });
    return res.status(200).json({
      success: true,
      message: "User updated successfully",
      data: updatedUser
    });

  } catch (error) {
    console.error("Update Error:", error);
    return res.status(500).json({ success: false, message: "Error updating user" });
  }
});



// DELETE user
router.delete('/:id/:userId', checkPermission("User", "DeleteUser"), async (req, res) => {
  const db = getDb();
  const collection = db.collection("users");

  try {
    const { id, userId } = req.params;

    const currentUser = await collection.findOne({ _id: new ObjectId(userId) });
    if (!currentUser) {
      return res.status(404).json({ success: false, message: "Login first!" });
    }

    const existingUser = await collection.findOne({ _id: new ObjectId(id) });
    if (!existingUser) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    if (currentUser.companyadmin === "1" && existingUser.companyadmin !== "1") {
      const result = await collection.deleteOne({ _id: new ObjectId(id) });
      return res.status(200).json({ success: true, message: "User deleted successfully", data: result });
    }

    if (
      existingUser.superadmin === "1" ||
      existingUser.companyadmin === "1" ||
      existingUser.email === "rahul@questwalk.com" ||
      existingUser?.roleDetails?.title === "superAdmin"
    ) {
      return res.status(403).json({ success: false, message: "Can't delete Super Admin." });
    }

    // Default delete
    const result = await collection.deleteOne({ _id: new ObjectId(id) });
    return res.status(200).json({ success: true, message: "User deleted successfully", data: result });

  } catch (error) {
    console.error("Delete error:", error);
    return res.status(500).json({ success: false, message: "Error deleting user" });
  }
});


module.exports = router;
