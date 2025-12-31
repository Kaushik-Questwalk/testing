const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { ObjectId } = require('mongodb');

// GET /users
router.get('/', async (req, res) => {
  const db = getDb();
  const collection = db.collection('users');
  try {
    const data = await collection.find();
    if (!data) {
      return res.status(404).json({ message: "No user info found" });
    }
    res.status(200).json({ data, message: "Users info fetched successfully" });
  } catch (error) {
    console.error("Users GET Error:", error);
    res.status(500).json({ message: "Error retrieving users info", error: error.message });
  }
});

// POST /users
router.post('/', async (req, res) => {
  const db = getDb();
  const collection = db.collection('users');

  try {
    const { id, ...payload } = req.body;

    if (id) {
      const result = await collection.updateOne(
        { _id: new ObjectId(id) },
        { $set: payload }
      );

      if (result.matchedCount === 0) {
        return res.status(404).json({ message: "Users info not found for update" });
      }

      return res.status(200).json({ message: "Users info updated successfully", data: result });
    } else {
      const result = await collection.insertOne(payload);
      res.status(201).json({ message: "User info created successfully", data: result });
    }
  } catch (error) {
    console.error("users POST Error:", error);
    res.status(500).json({ message: "Error saving user info", error: error.message });
  }
});

module.exports = router;
