const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { ObjectId } = require('mongodb');

// GET /clientsLogs
router.get('/', async (req, res) => {
    const db = getDb();
    const collection = db.collection('clientsLogs');
    const { queryId } = req.query;
    try {
        let data;
        if (queryId) {
            data = await collection.findOne({ _id: new ObjectId(queryId) });
            if (!data) {
                return res.status(404).json({ message: "Client log not found" });
            }
        } else {
            data = await collection.find({}).toArray();
        }
        res.status(200).json(data);
    } catch (error) {
        console.error("GET /clientsLogs error: ", error);
        res.status(500).json({ message: "Error retrieving client log", error: error.message });
    }
});

// POST /clientsLogs
router.post('/', async (req, res) => {
    const db = getDb();
    const collection = db.collection('clientsLogs');
    try {
        if (!req.body || Object.keys(req.body).length === 0) {
            return res.status(400).json({ message: "Invalid request: body is empty" });
        }
        const result = await collection.insertOne(req.body);
        res.status(201).json({ message: "Client log added successfully", data: result });
    }
    catch (error) {
        console.error("POST /clientsLogs error: ", error);
        res.status(500).json({ message: "Error adding client log", error: error.message });
    }
});
router.get('/summary', async (req, res) => {
    const db = getDb();
    const collection = db.collection('clientsLogs');
    const { startDate, endDate } = req.query;

    try {
        const pipeline = [
            {
                $match: {
                    timestamp: {
                        $gte: startDate ? parseInt(startDate) : 0,
                        $lte: endDate ? parseInt(endDate) : Date.now()
                    }
                }
            },
            { $sort: { clientId: 1, timestamp: 1 } },
            {
                $group: {
                    _id: "$clientId",
                    logs: { $push: { status: "$status", ts: "$timestamp" } }
                }
            },
            {
                $project: {
                    clientId: "$_id",
                    stats: {
                        $reduce: {
                            input: { $range: [0, { $subtract: [{ $size: "$logs" }, 1] }] },
                            initialValue: { uptime: 0, downtime: 0, incidentCount: 0 },
                            in: {
                                $let: {
                                    vars: {
                                        curr: { $arrayElemAt: ["$logs", "$$this"] },
                                        next: { $arrayElemAt: ["$logs", { $add: ["$$this", 1] }] }
                                    },
                                    in: {
                                        uptime: {
                                            $add: ["$$value.uptime", {
                                                $cond: [{ $eq: ["$$curr.status", "live"] }, { $subtract: ["$$next.ts", "$$curr.ts"] }, 0]
                                            }]
                                        },
                                        downtime: {
                                            $add: ["$$value.downtime", {
                                                $cond: [{ $eq: ["$$curr.status", "offline"] }, { $subtract: ["$$next.ts", "$$curr.ts"] }, 0]
                                            }]
                                        },
                                        incidentCount: {
                                            $add: ["$$value.incidentCount", { $cond: [{ $eq: ["$$curr.status", "offline"] }, 1, 0] }]
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        ];

        const results = await collection.aggregate(pipeline).toArray();
        res.status(200).json(results);
    } catch (error) {
        console.error("Aggregation error:", error);
        res.status(500).json({ message: "Error calculating reports", error: error.message });
    }
});

module.exports = router;