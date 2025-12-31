const express = require("express");
const router = express.Router();
const { getDb } = require("../db");
const { ObjectId } = require("mongodb");
const checkPermission = require("../middleware/checkPermissions");

// ------------------------- Helpers -------------------------

const isValidObjectId = (id) => {
  try {
    return ObjectId.isValid(id) && String(new ObjectId(id)) === id;
  } catch {
    return false;
  }
};

// Format media URLs
const formatMediaPaths = async (group, req) => {
  if (!group || !Array.isArray(group.mediaArray)) return group;

  const db = getDb();
  const mediaCollection = db.collection("media");
  const MEDIA_BASE_URL = `${req.protocol}://${req.get("host")}`;

  const updatedMedia = await Promise.all(
    group.mediaArray.map(async (m) => {
      let mediaItem = null;

      if (m.mediaId && isValidObjectId(m.mediaId)) {
        mediaItem = await mediaCollection.findOne({ _id: new ObjectId(m.mediaId) });
      }

      let url = "";
      let thumbnail = "";

      if (mediaItem) {
        url = mediaItem.path?.startsWith("http")
          ? mediaItem.path
          : `${MEDIA_BASE_URL}${mediaItem.path}`;

        thumbnail = mediaItem.thumbnail
          ? mediaItem.thumbnail.startsWith("http")
            ? mediaItem.thumbnail
            : `${MEDIA_BASE_URL}${mediaItem.thumbnail}`
          : null;
      } else {
        url = `${MEDIA_BASE_URL}/${m.fileName}${m.mediaExtension ? "." + m.mediaExtension : ""}`;
        thumbnail = null;
      }

      // YouTube handling
      if (m.mediaType === "youtube") {
        const match = m.fileName?.match(/^[a-zA-Z0-9_-]{11}$/);
        if (match) thumbnail = `https://img.youtube.com/vi/${match[0]}/mqdefault.jpg`;
      }

      return {
        ...m,
        url,
        thumbnail,
        type: mediaItem?.type || m.mediaType || "file",
        name: mediaItem?.name || m.fileName || "Unknown",
      };
    })
  );

  return { ...group, mediaArray: updatedMedia };
};

// ------------------------- Routes -------------------------

// GET all groups / or single group
router.get("/", checkPermission("Groups", "ViewGroups"), async (req, res) => {
  try {
    const db = getDb();
    const collection = db.collection("groups");
    const { id } = req.query;

    if (id) {
      if (!isValidObjectId(id)) {
        return res.status(400).json({ message: "Invalid group ID" });
      }

      let group = await collection.findOne({ _id: new ObjectId(id) });
      if (!group) return res.status(404).json({ message: "Group not found" });

      group = await formatMediaPaths(group, req);
      return res.status(200).json({ message: "Group fetched", data: group });
    }

    const groups = await collection.find().toArray();
    const formatted = await Promise.all(groups.map((g) => formatMediaPaths(g, req)));

    res.status(200).json({ message: "Groups fetched", data: formatted });
  } catch (err) {
    console.error("GET groups error:", err);
    res.status(500).json({ message: "Error retrieving groups" });
  }
});

// CREATE group
router.post("/", checkPermission("Groups", "AddGroups"), async (req, res) => {
  try {
    const db = getDb();
    const collection = db.collection("groups");

    const result = await collection.insertOne(req.body);

    let group = { ...req.body, _id: result.insertedId };
    group = await formatMediaPaths(group, req);

    res.status(201).json({ message: "Group created successfully", data: group });
  } catch (err) {
    console.error("CREATE group error:", err);
    res.status(500).json({ message: "Error creating group" });
  }
});

// UPDATE group
router.put("/:id", checkPermission("Groups", "EditGroups"), async (req, res) => {
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: "Invalid group ID" });
  }

  try {
    const db = getDb();
    const collection = db.collection("groups");

    await collection.updateOne({ _id: new ObjectId(id) }, { $set: req.body });

    let updated = await collection.findOne({ _id: new ObjectId(id) });
    updated = await formatMediaPaths(updated, req);

    res.status(200).json({ message: "Group updated successfully", data: updated });
  } catch (err) {
    console.error("UPDATE group error:", err);
    res.status(500).json({ message: "Error updating group" });
  }
});

// DELETE group
router.delete("/:id", checkPermission("Groups", "DeleteGroups"), async (req, res) => {
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: "Invalid group ID" });
  }

  try {
    const db = getDb();
    const collection = db.collection("groups");

    const result = await collection.deleteOne({ _id: new ObjectId(id) });

    res.status(200).json({ message: "Group deleted successfully", data: result });
  } catch (err) {
    console.error("DELETE group error:", err);
    res.status(500).json({ message: "Error deleting group" });
  }
});

module.exports = router;
