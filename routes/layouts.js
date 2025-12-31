const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { ObjectId } = require('mongodb');
const checkPermission = require('../middleware/checkPermissions');

// GET layouts
router.get('/', checkPermission("Layouts", "ViewLayouts"), async (req, res) => {
    const db = getDb();
    const collection = db.collection('layouts');
    const { layoutId } = req.query;

    try {
        let data;
        if (layoutId) {
            data = await collection.findOne({ _id: new ObjectId(layoutId) });
        } else {
            data = await collection.find({}).toArray();
        }
        res.status(200).json({ message: "Layouts fetched successfully", data });
    } catch (error) {
        console.error("Error retrieving layouts:", error);
        res.status(500).json({ message: "Error retrieving layouts" });
    }
});
router.get('/:id', checkPermission("Layouts", "ViewLayouts"), async (req, res) => {
    const db = getDb();
    const collection = db.collection('layouts');
    const { id } = req.params;

    try {
        if (!ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid Layout ID format" });
        }
        const data = await collection.findOne({ _id: new ObjectId(id) });
        if (!data) {
            return res.status(404).json({ message: "Layout not found" });
        }

        res.status(200).json({ message: "Layout fetched successfully", data });
    } catch (error) {
        console.error("Error retrieving layout:", error);
        res.status(500).json({ message: "Error retrieving layout" });
    }
});
// CREATE layout
router.post('/', checkPermission("Layouts", "AddLayouts"), async (req, res) => {
    const db = getDb();
    const collection = db.collection('layouts');
    try {
        const result = await collection.insertOne(req.body);
        res.status(201).json({ message: "Layout created successfully", data: result });
    } catch (error) {
        console.error("Error creating layout:", error);
        res.status(500).json({ message: "Error creating layout" });
    }
});

// UPDATE layout
router.put('/', checkPermission("Layouts", "EditLayouts"), async (req, res) => {
    const db = getDb();
    const collection = db.collection('layouts');
    try {
        const { id, ...updateData } = req.body;
        const result = await collection.updateOne(
            { _id: new ObjectId(id) },
            { $set: updateData }
        );
        res.status(200).json({ message: "Layout updated successfully", data: result });
    } catch (error) {
        console.error("Error updating layout:", error);
        res.status(500).json({ message: "Error updating layout" });
    }
});

// DELETE layout
router.delete('/', checkPermission("Layouts", "DeleteLayouts"), async (req, res) => {
    const db = getDb();
    const collection = db.collection('layouts');
    try {
        const { id } = req.query;
        const result = await collection.deleteOne({ _id: new ObjectId(id) });
        res.status(200).json({ message: "Layout deleted successfully", data: result });
    } catch (error) {
        console.error("Error deleting layout:", error);
        res.status(500).json({ message: "Error deleting layout" });
    }
});
router.delete('/deleteall', checkPermission("Layouts", "DeleteLayouts"), async (req, res) => {
    const db = getDb();
    const collection = db.collection('layouts');

    try {
        const { ids } = req.body; // expecting { ids: ["id1", "id2", ...] }

        if (!ids || !Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({ message: "Array of layout IDs is required" });
        }

        // Convert string IDs to MongoDB ObjectIds
        const objectIds = ids.map((id) => new ObjectId(id));

        const result = await collection.deleteMany({ _id: { $in: objectIds } });

        if (result.deletedCount === 0) {
            return res.status(404).json({ message: "No layouts found to delete" });
        }

        res.status(200).json({
            message: "Layouts deleted successfully",
            deletedCount: result.deletedCount,
        });
    } catch (error) {
        console.error("Error deleting layouts:", error);
        res.status(500).json({ message: "Error deleting layouts" });
    }
});


module.exports = router;
