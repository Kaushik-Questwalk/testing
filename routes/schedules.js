const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { ObjectId } = require('mongodb');
const checkPermission = require('../middleware/checkPermissions');

// GET /schedules
router.get('/', checkPermission("Schedules", "ViewSchedules"), async (req, res) => {
    const db = getDb();
    const collection = db.collection('schedules');
    const { id } = req.query;

    try {
        let data;
        if (id) {
            data = await collection.findOne({ _id: new ObjectId(id) });
            if (!data) {
                return res.status(404).json({ message: "Schedule not found" });
            }
        } else {
            data = await collection.find({}).toArray();
        }
        res.status(200).json(data);
    } catch (error) {
        console.error("GET /schedules error:", error);
        res.status(500).json({ message: "Error retrieving schedule", error: error.message });
    }
});

// POST /schedules
router.post('/', checkPermission("Schedules", "AddSchedules"), async (req, res) => {
    const db = getDb();
    const collection = db.collection('schedules');

    try {
        if (!req.body || Object.keys(req.body).length === 0) {
            return res.status(400).json({ message: "Invalid request: body is empty" });
        }

        const result = await collection.insertOne(req.body);
        res.status(201).json({ message: "Schedule created successfully", data: result });
    } catch (error) {
        console.error("POST /schedules error:", error);
        res.status(500).json({ message: "Error creating schedule", error: error.message });
    }
});

// PUT /schedules
router.put('/', checkPermission("Schedules", "EditSchedules"), async (req, res) => {
    const db = getDb();
    const collection = db.collection('schedules');

    try {
        const { id, ...updateData } = req.body;
        if (!id) {
            return res.status(400).json({ message: "Invalid request: id is required" });
        }

        const result = await collection.updateOne(
            { _id: new ObjectId(id) },
            { $set: updateData }
        );

        if (result.matchedCount === 0) {
            return res.status(404).json({ message: "Schedule not found" });
        }

        res.status(200).json({ message: "Schedule updated successfully", data: result });
    } catch (error) {
        console.error("PUT /schedules error:", error);
        res.status(500).json({ message: "Error updating schedule", error: error.message });
    }
});

// DELETE /schedules
router.delete('/', checkPermission("Schedules", "DeleteSchedules"), async (req, res) => {
    const db = getDb();
    const collection = db.collection('schedules');
    const { id } = req.query;

    if (!id) return res.status(400).json({ message: "Missing schedule ID" });

    try {
        let objectId;
        try {
            objectId = new ObjectId(id);
        } catch {
            return res.status(400).json({ message: "Invalid schedule ID format" });
        }

        const result = await collection.deleteOne({ _id: objectId });

        if (result.deletedCount === 0) {
            return res.status(404).json({ message: "Schedule not found" });
        }

        res.status(200).json({ message: "Schedule deleted successfully" });
    } catch (err) {
        console.error("DELETE /schedules error:", err);
        res.status(500).json({ message: "Error deleting schedule", error: err.message });
    }
});



module.exports = router;
