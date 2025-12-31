const express = require("express");
const router = express.Router();
const { getDb } = require("../db");
const { ObjectId } = require("mongodb");
const checkPermission = require("../middleware/checkPermissions");

// GET /ticker
router.get("/", checkPermission("Tickers", "ViewTickers"), async (req, res) => {
  try {
    const db = getDb();
    const tickers = await db.collection("tickers").find({}).toArray();
    res.json(tickers);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch tickers", error: err.message });
  }
});
// GET /tickers/:id
router.get("/:id", checkPermission("Tickers", "ViewTickers"), async (req, res) => {
  try {
    const { id } = req.params;
    const db = getDb();

    // Fetch ticker by ObjectId
    const ticker = await db.collection("tickers").findOne({ _id: new ObjectId(id) });

    if (!ticker) {
      return res.status(404).json({ message: "Ticker not found" });
    }

    res.json(ticker);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch ticker", error: err.message });
  }
});


// POST /ticker
router.post('/', checkPermission("Tickers", "AddTickers"), async (req, res) => {
  try {
    const db = getDb();
    const tickerData = req.body;

    const result = await db.collection('tickers').insertOne({
      ...tickerData,
      createdAt: new Date(),
    });

    res.status(200).json({ message: 'Ticker saved', id: result.insertedId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Failed to save ticker', error: err.message });
  }
});

// PUT /ticker/:id
router.put("/:id", checkPermission("Tickers", "EditTickers"), async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body, updatedAt: new Date() };
    const db = getDb();
    const result = await db.collection("tickers").updateOne(
      { _id: new ObjectId(id) },
      { $set: updateData }
    );

    if (result.modifiedCount === 0) return res.status(404).json({ message: "Ticker not found" });
    res.json({ message: "Ticker updated successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to update ticker", error: err.message });
  }
});

// DELETE /ticker/:id
router.delete("/:id", checkPermission("Tickers", "DeleteTickers"), async (req, res) => {
  try {
    const { id } = req.params;
    const db = getDb();
    const result = await db.collection("tickers").deleteOne({ _id: new ObjectId(id) });
    if (result.deletedCount === 0) return res.status(404).json({ message: "Ticker not found" });
    res.json({ message: "Ticker deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to delete ticker", error: err.message });
  }
});

module.exports = router;
