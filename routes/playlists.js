const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { ObjectId } = require('mongodb');
const checkPermission = require('../middleware/checkPermissions');

const isValidObjectId = (id) => {
  if (!id) return false;
  try {
    return new ObjectId(id).toString() === id;
  } catch {
    return false;
  }
};

// Format media paths and thumbnails
const formatMediaPaths = async (playlist, req) => {
  if (!playlist || !Array.isArray(playlist.mediaArray)) return playlist;

  const BASE_URL = `${req.protocol}://${req.get("host")}`;
  const db = getDb();
  const mediaCollection = db.collection('media');

  const updatedMedia = await Promise.all(
    playlist.mediaArray.map(async (m) => {
      let mediaItem = null;
      let url = '';
      let thumbnail = '';

      if (m.mediaId && isValidObjectId(m.mediaId)) {
        mediaItem = await mediaCollection.findOne({ _id: new ObjectId(m.mediaId) });
      }

      if (mediaItem) {
        // Construct full URLs dynamically
        url = mediaItem.path.startsWith('http')
          ? mediaItem.path
          : `${BASE_URL}${mediaItem.path}`;
        thumbnail = mediaItem.thumbnail
          ? mediaItem.thumbnail.startsWith('http')
            ? mediaItem.thumbnail
            : `${BASE_URL}${mediaItem.thumbnail}`
          : null;
      } else {
        // Fallback: local file
        url = `${BASE_URL}/${m.fileName}${m.mediaExtension ? '.' + m.mediaExtension : ''}`;
        thumbnail = null;
      }

      // Handle YouTube links
      if (m.type === 'youtube' && m.path) {
        url = m.path;
        const videoIdMatch = m.path.match(
          /(?:youtube\.com\/(?:.*v=|.*\/embed\/|v\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
        );
        if (videoIdMatch) thumbnail = `https://img.youtube.com/vi/${videoIdMatch[1]}/0.jpg`;
      }

      return {
        ...m,
        url,
        thumbnail,
        type: mediaItem?.type || m.type || 'file',
        name: mediaItem?.name || m.fileName || 'Unknown'
      };
    })
  );

  playlist.mediaArray = updatedMedia;
  return playlist;
};

// GET all playlists or single playlist by ID
router.get('/', checkPermission("Playlists", "ViewPlaylists"), async (req, res) => {
  const db = getDb();
  const collection = db.collection('playlists');
  const { id } = req.query;

  try {
    let data;

    if (id && isValidObjectId(id)) {
      data = await collection.findOne({ _id: new ObjectId(id) });
      if (data) data = await formatMediaPaths(data, req);
    } else {
      const playlists = await collection.find({}).toArray();
      data = await Promise.all(playlists.map((p) => formatMediaPaths(p, req)));
    }

    res.status(200).json({ message: "Playlists fetched successfully", data });
  } catch (error) {
    console.error("Error retrieving playlists:", error);
    res.status(500).json({ message: "Error retrieving playlists" });
  }
});

// CREATE playlist
router.post('/', checkPermission("Playlists", "AddPlaylists"), async (req, res) => {
  const db = getDb();
  const collection = db.collection('playlists');

  try {
    const result = await collection.insertOne(req.body);
    const playlist = await formatMediaPaths({ ...req.body, _id: result.insertedId }, req);
    res.status(201).json({ message: "Playlist created successfully", data: playlist });
  } catch (error) {
    console.error("Error creating playlist:", error);
    res.status(500).json({ message: "Error creating playlist" });
  }
});

// UPDATE playlist (via body)
router.put('/', checkPermission("Playlists", "EditPlaylists"), async (req, res) => {
  const db = getDb();
  const collection = db.collection('playlists');
  const { id, ...updateData } = req.body;

  if (!id || !isValidObjectId(id)) return res.status(400).json({ message: "Invalid playlist ID" });

  try {
    await collection.updateOne({ _id: new ObjectId(id) }, { $set: updateData });
    let updatedPlaylist = await collection.findOne({ _id: new ObjectId(id) });
    updatedPlaylist = await formatMediaPaths(updatedPlaylist, req);

    res.status(200).json({ message: "Playlist updated successfully", data: updatedPlaylist });
  } catch (error) {
    console.error("Error updating playlist:", error);
    res.status(500).json({ message: "Error updating playlist" });
  }
});

// UPDATE playlist (via param)
router.put('/:id', checkPermission("Playlists", "EditPlaylists"), async (req, res) => {
  const db = getDb();
  const collection = db.collection('playlists');
  const { id } = req.params;
  const updateData = req.body;

  if (!id || !isValidObjectId(id)) return res.status(400).json({ message: "Invalid playlist ID" });

  try {
    await collection.updateOne({ _id: new ObjectId(id) }, { $set: updateData });
    let updatedPlaylist = await collection.findOne({ _id: new ObjectId(id) });
    updatedPlaylist = await formatMediaPaths(updatedPlaylist, req);

    res.status(200).json({ message: "Playlist updated successfully", data: updatedPlaylist });
  } catch (error) {
    console.error("Error updating playlist:", error);
    res.status(500).json({ message: "Error updating playlist" });
  }
});
// DELETE playlist
router.delete('/', checkPermission("Playlists", "DeletePlaylists"), async (req, res) => {
  const db = getDb();
  const playlistCollection = db.collection('playlists');
  const segmentCollection = db.collection('segmentPlaylists'); // IMPORTANT: For assignment check
  const { id } = req.query; // Expecting a single ID

  if (!id || !isValidObjectId(id)) return res.status(400).json({ message: "Invalid playlist ID" });

  try {
    const playlistId = String(id);

    // SECURITY CHECK: Check if the playlist is assigned in any segment
    const isAssigned = await segmentCollection.findOne({
      "segments.playlistId": playlistId
    });

    if (isAssigned) {
      return res.status(403).json({
        message: "Deletion blocked: This playlist is currently assigned to a layout segment and cannot be deleted."
      });
    }

    const result = await playlistCollection.deleteOne({ _id: new ObjectId(playlistId) });
    res.status(200).json({ message: "Playlist deleted successfully", data: result });
  } catch (error) {
    console.error("Error deleting playlist:", error);
    res.status(500).json({ message: "Error deleting playlist" });
  }
});

//  MULTI-DELETE playlist 
router.delete('/multidelete', checkPermission("Playlists", "DeletePlaylists"), async (req, res) => {
  const db = getDb();
  const playlistCollection = db.collection('playlists');
  const segmentCollection = db.collection('segmentPlaylists');
  const { ids } = req.body;

  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ message: "Invalid or empty list of playlist IDs" });
  }

  const validIds = ids.filter(id => isValidObjectId(id)).map(String);
  if (validIds.length === 0) {
    return res.status(400).json({ message: "No valid playlist IDs provided for deletion" });
  }

  try {
    // SECURITY CHECK: Find which of the requested IDs are assigned
    const assignedSegments = await segmentCollection.find({
      "segments.playlistId": { $in: validIds }
    }).toArray();

    // Collect all assigned playlist IDs
    const assignedIdsSet = new Set();
    assignedSegments.forEach(doc => {
      doc.segments.forEach(seg => {
        if (seg.playlistId) {
          seg.playlistId.forEach(pid => {
            if (validIds.includes(pid)) {
              assignedIdsSet.add(pid);
            }
          });
        }
      });
    });

    const assignedIds = Array.from(assignedIdsSet);
    const deletableIds = validIds.filter(id => !assignedIds.includes(id));
    const objectIdsToDelete = deletableIds.map(id => new ObjectId(id));

    let deletedCount = 0;

    if (objectIdsToDelete.length > 0) {
      // Only delete the unassigned playlists
      const result = await playlistCollection.deleteMany({
        _id: { $in: objectIdsToDelete }
      });
      deletedCount = result.deletedCount;
    }

    if (assignedIds.length > 0 && deletedCount === 0) {
      return res.status(403).json({
        message: "Deletion blocked: All selected playlists are currently assigned to layout segments.",
        assignedIds: assignedIds
      });
    }

    if (assignedIds.length > 0) {
      // Partial success/failure
      const assignedNames = assignedIds.map(id =>
        // We don't have the playlist name here, but can return the IDs for the frontend
        id
      );
      return res.status(200).json({
        message: `${deletedCount} playlists deleted successfully. ${assignedIds.length} playlists remain assigned and were not deleted.`,
        deletedCount: deletedCount,
        assignedIds: assignedIds
      });
    }

    res.status(200).json({
      message: `${deletedCount} playlists deleted successfully`,
      data: { deletedCount },
    });
  } catch (error) {
    console.error("Error multi-deleting playlists:", error);
    res.status(500).json({ message: "Error multi-deleting playlists" });
  }
});

module.exports = router;