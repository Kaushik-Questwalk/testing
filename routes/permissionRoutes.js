// routes/permissionRoutes.js
const express = require("express");
const { getDb } = require("../db");
const { ObjectId } = require("mongodb");
const checkPermission = require("../middleware/checkPermissions");
const { User } = require("lucide-react");

const router = express.Router();

// Create or update permissions
router.post("/", checkPermission("Permissions", "AddPermissions"), async (req, res) => {
  const db = await getDb();
  const collection = db.collection("permissions");
  const rolesCollection = db.collection("userRoles");

  try {
    const { roleId, User, UserRole, Tickers, Groups, Permissions, Media, Display, Layouts, Schedules, Reports, Settings, Playlists } = req.body;

    if (!roleId) return res.status(400).json({ message: "roleId is required" });

    const role = await rolesCollection.findOne({ _id: new ObjectId(roleId) });
    if (!role) return res.status(404).json({ message: "Role not found" });

    if (role.title === "superAdmin") {
      return res.status(403).json({ message: "Can't edit Super Admin permissions" });
    }

    const permissionData = {
      roleId: role._id,
      User,
      UserRole,
      Media,
      Display,
      Layouts,
      Schedules,
      Playlists,
      Tickers,
      Groups,
      Permissions,
      Reports,
      Settings,
      // roleDetails: {
      //   _id: role._id,
      //   title: role.title,
      //   status: role.status,
      // },
    };

    const existing = await collection.findOne({ roleId });
    let result;

    if (existing) {
      await collection.updateOne({ roleId }, { $set: permissionData });
      result = await collection.findOne({ roleId });
      res.status(200).json({ message: "Permission updated successfully", data: result });
    } else {
      const insertRes = await collection.insertOne(permissionData);
      result = await collection.findOne({ _id: insertRes.insertedId });
      res.status(201).json({ message: "Permission added successfully", data: result });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error processing the request" });
  }
});

// Get permissions for a user
router.get("/:userId", checkPermission("Permissions", "ViewPermissions"), async (req, res) => {
  const db = await getDb();
  const collection = db.collection("permissions");

  try {
    const { userId } = req.params;
    const permission = await collection.findOne({ userId });

    if (!permission) return res.status(404).json({ message: "Permission not found" });

    res.status(200).json({ message: "Permission fetched successfully", data: permission });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error retrieving permission" });
  }
});

// Get all permissions
router.get("/", checkPermission("Permissions", "ViewPermissions"), async (req, res) => {
  const db = await getDb();
  const collection = db.collection("permissions");

  try {
    const permissions = await collection.find().toArray();

    if (!permissions.length) return res.status(404).json({ message: "No permissions found" });

    res.status(200).json({ message: "Permissions fetched successfully", data: permissions });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error retrieving permissions" });
  }
});

router.put("/superadmin-sync", checkPermission("Permissions", "EditPermissions"), async (req, res) => {
  const db = await getDb();
  const collection = db.collection("permissions");

  try {
    console.log("Incoming superadmin sync request:", req.body);

    //  Find the existing SuperAdmin record
    const superAdmin = await collection.findOne({ superadmin: true });

    console.log("SuperAdmin record:", superAdmin);

    if (!superAdmin) {
      return res.status(404).json({ message: "SuperAdmin not found" });
    }

    // Remove any roleDetails accidentally sent from frontend
    delete req.body.roleDetails;

    // Build update data safely (only permissions)
    const updateData = {};

    for (const [category, newPerms] of Object.entries(req.body)) {
      if (!Array.isArray(superAdmin[category])) superAdmin[category] = [];

      for (const perm of newPerms) {
        if (!superAdmin[category].includes(perm)) {
          superAdmin[category].push(perm);
        }
      }

      // Only include permission categories in update
      updateData[category] = superAdmin[category];
    }

    //Update only permission fields — never roleDetails or other fields
    await collection.updateOne(
      { _id: superAdmin._id },
      { $set: updateData }
    );

    console.log("SuperAdmin permissions updated successfully.");
    res.json({ message: "SuperAdmin permissions updated successfully" });

  } catch (err) {
    console.error(" SuperAdmin Sync Error:", err);
    res.status(500).json({ message: "Internal server error" });
  }
});

router.get(
  "/merged/:roleId",
  checkPermission("Permissions", "EditPermissions"),
  async (req, res) => {
    try {
      const db = await getDb();
      const permissionsCol = db.collection("permissions");
      const rolesCol = db.collection("userRoles");

      const { roleId } = req.params;

      //Get SuperAdmin role
      const superAdminRole = await rolesCol.findOne({ title: "superAdmin" });
      if (!superAdminRole)
        return res.status(404).json({ message: "SuperAdmin role not found" });

      //Get SuperAdmin permissions
      const superAdmin = await permissionsCol.findOne({
        $or: [
          { roleId: superAdminRole._id },
          { roleId: superAdminRole._id.toString() },
        ],
      });
      if (!superAdmin)
        return res.status(404).json({ message: "SuperAdmin permissions not found" });

      const targetRole = await rolesCol.findOne({
        $or: [
          { _id: new ObjectId(roleId) },
          { _id: roleId },
        ],
      });
      if (!targetRole)
        return res.status(404).json({ message: "Target role not found" });

      const userPerms =
        (await permissionsCol.findOne({
          $or: [
            { roleId },
            { roleId: new ObjectId(roleId) },
          ],
        })) || {};

      const excludedKeys = ["_id", "superadmin", "roleDetails", "roleId"];
      const categories = Object.keys(superAdmin).filter(
        (key) => !excludedKeys.includes(key)
      );

      const merged = {};
      for (const category of categories) {
        const superPerms = Array.isArray(superAdmin[category])
          ? superAdmin[category]
          : [];
        merged[category] = superPerms.map((perm) => ({
          name: perm,
          checked: userPerms?.[category]?.includes(perm) || false,
        }));
      }

      merged.roleDetails = {
        title: targetRole.title,
        roleId: targetRole._id.toString(),
        status: targetRole.status || "Unknown",
      };

      res.status(200).json({
        message: "Merged permissions fetched successfully",
        data: merged,
      });
    } catch (error) {
      console.error("Merged permissions error:", error);
      res.status(500).json({ message: "Error merging permissions" });
    }
  }
);

// Update permissions
router.put("/:roleId", checkPermission("Permissions", "EditPermissions"), async (req, res) => {
  const db = await getDb();
  const collection = db.collection("permissions");

  try {
    const { roleId } = req.params;
    const updateData = req.body;

    const result = await collection.updateOne({ roleId }, { $set: updateData });

    if (result.matchedCount === 0) {
      return res.status(404).json({ message: "No permission found to update" });
    }

    const updated = await collection.findOne({ roleId });
    res.status(200).json({ message: "Permission updated successfully", data: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error updating permission" });
  }
});


// Delete permissions
router.delete("/:roleId", checkPermission("Permissions", "DeletePermissions"), async (req, res) => {
  const db = await getDb();
  const collection = db.collection("permissions");

  try {
    const { roleId } = req.params;

    const result = await collection.deleteOne({ roleId });

    if (result.deletedCount === 0) {
      return res.status(404).json({ message: "Permission not found or already deleted" });
    }

    res.status(200).json({ message: "Permission deleted successfully" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error deleting permission" });
  }
});

module.exports = router;
