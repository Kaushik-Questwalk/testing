const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { ObjectId } = require('mongodb');

// GET /dashboard
router.get('/', async (req, res) => {
  const db = getDb();
  const collection = db.collection('dashboardInfo');

  try {
    const data = await collection.findOne({});
    if (!data) {
      return res.status(404).json({ message: "No dashboard info found" });
    }
    res.status(200).json({ data, message: "Dashboard info fetched successfully" });
  } catch (error) {
    console.error("Dashboard GET Error:", error);
    res.status(500).json({ message: "Error retrieving dashboard info", error: error.message });
  }
});

// POST /dashboard
router.post('/', async (req, res) => {
  const db = getDb();
  const collection = db.collection('dashboardInfo');

  try {
    const { id, ...payload } = req.body;

    if (id) {
      const result = await collection.updateOne(
        { _id: new ObjectId(id) },
        { $set: payload }
      );

      if (result.matchedCount === 0) {
        return res.status(404).json({ message: "Dashboard info not found for update" });
      }

      return res.status(200).json({ message: "Dashboard info updated successfully", data: result });
    } else {
      const result = await collection.insertOne(payload);
      res.status(201).json({ message: "Dashboard info created successfully", data: result });
    }
  } catch (error) {
    console.error("Dashboard POST Error:", error);
    res.status(500).json({ message: "Error saving dashboard info", error: error.message });
  }
});
// POST /dashboard/devices
router.post('/devices', async (req, res) => {
  const db = getDb();
  const collection = db.collection('dashboardInfo');

  try {
    const { dashboardId, devices } = req.body;

    const result = await collection.updateOne(
      { dashboardId },
      { $set: { licenses: devices } }  // still using 'licenses' field for devices
    );

    res.status(200).json({ message: 'Devices updated successfully', result });
  } catch (error) {
    res.status(500).json({ message: 'Error updating devices', error: error.message });
  }
});
router.get('/:dashboardId', async (req, res) => {
  const db = getDb();
  const collection = db.collection('dashboardInfo');
  const { dashboardId } = req.params;

  try {
    const data = await collection.findOne({ dashboardId });
    if (!data) {
      return res.status(404).json({ message: "Dashboard not found" });
    }
    res.status(200).json({ data, message: "Dashboard fetched successfully" });
  } catch (error) {
    console.error("Dashboard GET Error:", error);
    res.status(500).json({ message: "Error retrieving dashboard", error: error.message });
  }
});
router.get('/userId/:userId', async (req, res) => {
  const db = getDb();
  const collection = db.collection('dashboardInfo');
  const { userId } = req.params;

  try {
    const data = await collection.findOne({ userId });
    if (!data) {
      return res.status(404).json({ message: "Dashboard not found" });
    }
    res.status(200).json({ data, message: "Dashboard fetched successfully" });
  } catch (error) {
    console.error("Dashboard GET Error:", error);
    res.status(500).json({ message: "Error retrieving dashboard", error: error.message });
  }
});
router.put('/:dashboardId', async (req, res) => {
  const db = getDb();
  const collection = db.collection('dashboardInfo');
  const { dashboardId } = req.params;
  const payload = req.body;

  try {
    const result = await collection.updateOne(
      { dashboardId },
      { $set: payload }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ message: "Dashboard not found" });
    }

    res.status(200).json({ message: "Dashboard updated successfully", data: result });
  } catch (error) {
    console.error("Dashboard PUT Error:", error);
    res.status(500).json({ message: "Error updating dashboard", error: error.message });
  }
});
router.put('/userId/:userId', async (req, res) => {
  const db = getDb();
  const collection = db.collection('dashboardInfo');
  const { userId } = req.params;
  const payload = req.body;

  try {
    const result = await collection.updateOne(
      { userId },
      { $set: payload }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    res.status(200).json({ message: "Licence updated successfully", data: result });
  } catch (error) {
    console.error("Dashboard PUT Error:", error);
    res.status(500).json({ message: "Error updating dashboard", error: error.message });
  }
});

module.exports = router;
