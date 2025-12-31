const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { ObjectId } = require('mongodb');
const checkPermission = require('../middleware/checkPermissions');
const { checkCompanyAdmin } = require('../middleware/checkCompany');

// GET /clients
router.get('/', checkPermission("Display", "ViewDisplay"), async (req, res) => {
  const db = getDb();
  const collection = db.collection('clients');
  const { queryId } = req.query;

  try {
    let data;
    if (queryId) {
      data = await collection.findOne({ _id: new ObjectId(queryId) });
      if (!data) {
        return res.status(404).json({ message: "Client not found" });
      }
    } else {
      data = await collection.find({}).toArray();
    }
    res.status(200).json(data);
  } catch (error) {
    console.error("GET /clients error: ", error);
    res.status(500).json({ message: "Error retrieving client", error: error.message });
  }
});

// POST /clients
router.post('/', checkPermission("Display", "AddDisplay"), async (req, res) => {
  const db = getDb();
  const collection = db.collection('clients');

  try {
    if (!req.body || Object.keys(req.body).length === 0) {
      return res.status(400).json({ message: "Invalid request: body is empty" });
    }

    const result = await collection.insertOne(req.body);
    res.status(201).json({ message: "Client added successfully", data: result });
  } catch (error) {
    console.error("POST /clients error: ", error);
    res.status(500).json({ message: "Error adding client", error: error.message });
  }
});

// PUT /clients
router.put('/',
  // checkPermission("Display", "EditDisplay"), 
  async (req, res) => {
    const db = getDb();
    const collection = db.collection('clients');

    try {
      const { deviceObj, id, clientIds, groups, ...updateFields } = req.body;
      let result;

      // ---------- Bulk update multiple devices ----------
      if (deviceObj && Array.isArray(deviceObj) && deviceObj.length > 0) {
        const bulkOps = deviceObj.map((device) => ({
          updateOne: {
            filter: { _id: new ObjectId(device.deviceId) },
            update: { $set: { ...device } }, // spread all fields from device object
            upsert: false,
          },
        }));
        result = await collection.bulkWrite(bulkOps);
      }
      // ---------- Update multiple clients by group ----------
      else if (clientIds && Array.isArray(clientIds) && groups && Array.isArray(groups)) {
        result = await collection.updateMany(
          { _id: { $in: clientIds.map((id) => new ObjectId(id)) } },
          [
            {
              $set: {
                group: {
                  $cond: [
                    { $isArray: "$group" },
                    { $setUnion: ["$group", groups] }, // merge without duplicates
                    { $setUnion: [["$group"], groups] }, // convert string -> array
                  ],
                },
              },
            },
          ]
        );
      }
      // ---------- Update single device/client ----------
      else if (id) {
        const updatedDevice = await collection.findOneAndUpdate(
          { _id: new ObjectId(id) },
          { $set: updateFields }, // all fields like volume, status, connectionStatus
          { returnDocument: 'after' }
        );

        if (!updatedDevice.value) {
          return res.status(404).json({ message: "Client not found" });
        }
        result = updatedDevice.value;
      }
      // ---------- Invalid request ----------
      else {
        return res.status(400).json({ message: "Invalid request: provide deviceObj, clientIds, or id" });
      }

      console.log("PUT /clients success:", req.body);
      res.status(200).json({ message: "Client updated successfully", data: result });
    } catch (error) {
      console.error("PUT /clients error:", error);
      res.status(500).json({ message: "Error updating client", error: error.message });
    }
  });

router.put("/storage", async (req, res) => {
  const db = getDb();
  const collection = db.collection("clients");
  const { deviceId, ...updateFields } = req.body;

  if (!deviceId) {
    return res.status(400).json({ message: "deviceId is required" });
  }

  if (!ObjectId.isValid(deviceId)) {
    return res.status(400).json({ message: "Invalid deviceId format" });
  }

  try {
    updateFields.lastUpdated = new Date();

    const updatedDevice = await collection.findOneAndUpdate(
      { _id: new ObjectId(deviceId) },
      { $set: updateFields },
      { returnDocument: "after" }
    );
    console.log("Storage info and all details updated for deviceId:", deviceId);
    res.status(200).json({ message: "Client updated with all details", data: updatedDevice.value });
  } catch (error) {
    console.error("PUT /clients/storage error:", error);
    res.status(500).json({ message: "Error updating storage info", error: error.message });
  }
});


router.delete('/', checkCompanyAdmin, async (req, res) => {
  const db = getDb();
  const collection = db.collection('clients');
  const { id } = req.query;

  try {
    if (!id) {
      return res.status(400).json({ message: "Invalid request: id is required" });
    }

    const result = await collection.deleteOne({ _id: new ObjectId(id) });
    if (result.deletedCount === 0) {
      return res.status(404).json({ message: "Client not found" });
    }

    res.status(200).json({ message: "Client deleted successfully", data: result });
  } catch (error) {
    console.error("DELETE /clients error: ", error);
    res.status(500).json({ message: "Error deleting client", error: error.message });
  }
});
// DELETE /multiple clients
router.delete('/multi', checkCompanyAdmin, async (req, res) => {
  const db = getDb();
  const collection = db.collection('clients');
  const { ids } = req.body;

  try {
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ message: "Invalid request: ids array is required" });
    }

    const objectIds = ids.map((id) => new ObjectId(id));
    const result = await collection.deleteMany({ _id: { $in: objectIds } });

    if (result.deletedCount === 0) {
      return res.status(404).json({ message: "No clients found to delete" });
    }

    res.status(200).json({
      message: `${result.deletedCount} client(s) deleted successfully`,
      data: result
    });
  } catch (error) {
    console.error("DELETE /clients error: ", error);
    res.status(500).json({ message: "Error deleting clients", error: error.message });
  }
});


module.exports = router;
