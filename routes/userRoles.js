const express = require("express");
const { getDb } = require("../db");
const { ObjectId } = require("mongodb");
const checkRole = require("../middleware/checkRole");
const checkPermission = require("../middleware/checkPermissions");

const router = express.Router();

/**
 *  Create a new Role (with default empty permissions)
 */
router.post("/", checkPermission("UserRole", "AddRole"), async (req, res) => {
  const db = getDb();
  const roleCollection = db.collection("userRoles");
  const permissionCollection = db.collection("permissions");

  try {
    const { title, status } = req.body;

    if (!title?.trim()) {
      return res.status(400).json({ success: false, message: "Title is required" });
    }

    // Check for duplicate
    const existingRole = await roleCollection.findOne({ title });
    if (existingRole) {
      return res.status(409).json({ success: false, message: "Role title already exists" });
    }

    // Create new role
    const newRole = {
      title: title.trim(),
      status: status ?? "Active",
    };
    const roleResult = await roleCollection.insertOne(newRole);

    // Initialize default permissions for the new role
    const defaultPermissions = {
      roleId: roleResult.insertedId.toString(),
      User: [],
      UserRole: [],
      Media: [],
      Display: [],
      Layouts: [],
      Schedules: [],
      Playlists: [],
      Groups: [],
      Tickers: [],
      Permissions: [],
      Reports: [],
      Settings: [],
      // roleDetails: {
      //   _id: roleResult.insertedId.toString(),
      //   title: newRole.title,
      //   status: newRole.status,
      // },
    };

    await permissionCollection.insertOne(defaultPermissions);

    res.status(201).json({
      success: true,
      message: "Role created successfully with default permissions",
      data: { ...newRole, _id: roleResult.insertedId },
    });
  } catch (error) {
    console.error("Error creating role:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

/**
 * Get All Roles
 */
router.get("/", checkPermission("UserRole", "ViewRole"), async (req, res) => {
  const db = getDb();
  const collection = db.collection("userRoles");

  try {
    const roles = await collection.find({}).toArray();
    res.status(200).json({
      success: true,
      message: "Fetched all roles successfully",
      data: roles,
    });
  } catch (error) {
    console.error("Error fetching roles:", error);
    res.status(500).json({ success: false, message: "Error fetching roles" });
  }
});

/**
 * Update Role
 */
router.put("/:id", checkPermission("UserRole", "EditRole"), async (req, res) => {
  const db = getDb();
  const collection = db.collection("userRoles");

  try {
    const { id } = req.params;
    const updateData = req.body;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid role ID" });
    }

    const existingRole = await collection.findOne({ _id: new ObjectId(id) });
    if (!existingRole) {
      return res.status(404).json({ success: false, message: "Role not found" });
    }

    if (existingRole.title === "superAdmin") {
      return res
        .status(403)
        .json({ success: false, message: "Cannot edit Super Admin role" });
    }

    await collection.updateOne({ _id: new ObjectId(id) }, { $set: updateData });

    const updatedRole = await collection.findOne({ _id: new ObjectId(id) });

    res.status(200).json({
      success: true,
      message: "Role updated successfully",
      data: updatedRole,
    });
  } catch (error) {
    console.error("Error updating role:", error);
    res.status(500).json({ success: false, message: "Error updating role" });
  }
});

/**
 * Delete Role
 */
router.delete("/:id", checkPermission("UserRole", "DeleteRole"), async (req, res) => {
  const db = getDb();
  const roleCollection = db.collection("userRoles");
  const permissionCollection = db.collection("permissions");

  try {
    const { id } = req.params;
    console.log("Role to delete:", id);

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid role ID" });
    }

    const role = await roleCollection.findOne({ _id: new ObjectId(id) });
    console.log("Role to delete:", role);
    if (!role) {
      return res.status(404).json({ success: false, message: "Role not found" });
    }

    if (role.title === "superAdmin") {
      return res
        .status(403)
        .json({ success: false, message: "Cannot delete Super Admin role" });
    }

    // Delete role and its permissions
    await roleCollection.deleteOne({ _id: new ObjectId(id) });
    await permissionCollection.deleteOne({ userId: id });

    res.status(200).json({
      success: true,
      message: "Role and related permissions deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting role:", error);
    res.status(500).json({ success: false, message: "Error deleting role" });
  }
});

module.exports = router;
