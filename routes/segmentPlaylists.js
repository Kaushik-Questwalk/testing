const express = require("express");
const router = express.Router();
const { getDb } = require("../db");
const { ObjectId } = require("mongodb");
const checkPermission = require("../middleware/checkPermissions");

// ------------------ PATCH assign/remove background music for a layout ------------------
router.patch("/:layoutId/backgroundMusic", checkPermission("Layouts", "EditLayouts"), async (req, res) => {
  const db = getDb();
  const layoutsCollection = db.collection("layouts");
  const { layoutId } = req.params;
  const { backgroundMusic } = req.body; // Expects { backgroundMusic: {mediaId, fileName, ...} } or { backgroundMusic: null }

  if (!layoutId) {
    return res.status(400).json({ message: "layoutId is required" });
  }

  try {
    const updateDoc = {
      $set: {
        backgroundMusic: backgroundMusic,
        updated_at: new Date(),
      },
    };

    const result = await layoutsCollection.updateOne(
      { _id: new ObjectId(layoutId) },
      updateDoc
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ message: "Layout not found" });
    }

    res.status(200).json({ message: "Background music updated successfully" });

  } catch (error) {
    console.error("Error updating background music:", error);
    res.status(500).json({ message: "Error updating background music" });
  }
});
// ------------------ END PATCH background music ------------------


// ------------------ GET layout with assigned media/playlists ------------------
router.get("/:layoutId", checkPermission("Layouts", "ViewLayouts"), async (req, res) => {
  const db = getDb();
  const BASE_URL = `${req.protocol}://${req.get("host")}`;
  const layoutsCollection = db.collection("layouts");
  const mappingCollection = db.collection("segmentPlaylists");
  const mediaCollection = db.collection("media");
  const playlistCollection = db.collection("playlists");

  const { layoutId } = req.params;

  try {
    const layout = await layoutsCollection.findOne({ _id: new ObjectId(layoutId) });
    if (!layout) return res.status(404).json({ message: "Layout not found" });

    const mapping = await mappingCollection.findOne({ layoutId });

    // Collect all media IDs from mapping + playlists
    let allMediaIds = [];

    mapping?.segments?.forEach((seg) => {
      if (seg.media?.length) {
        allMediaIds.push(...seg.media.map((m) => m.id || m._id || m.mediaId));
      }

      if (seg.playlistId?.length) {
        allMediaIds.push(...seg.playlistId);
      }
    });

    allMediaIds = [...new Set(allMediaIds)];

    // Fetch all media from DB
    const allMedia = await mediaCollection
      .find({
        _id: { $in: allMediaIds.filter(Boolean).map((id) => new ObjectId(id)) },
      })
      .toArray();

    // Normalize media with URLs and fallbacks
    const normalizeMedia = (m) => ({
      ...m,
      _id: m._id?.toString(),
      path: m.path
        ? m.path.startsWith("http")
          ? m.path
          : `${BASE_URL}${m.path}`
        : null,
      thumbnail: m.thumbnail
        ? m.thumbnail.startsWith("http")
          ? m.thumbnail
          : `${BASE_URL}${m.thumbnail}`
        : m.type === "pdf"
          ? `${BASE_URL}/images/icons/pdf.png`
          : `${BASE_URL}/images/icons/default.png`,
    });

    const mediaWithUrls = allMedia.map(normalizeMedia);

    // Build playlist map
    const playlists = await playlistCollection.find({}).toArray();
    const playlistMap = {};
    playlists.forEach((pl) => {
      playlistMap[pl._id.toString()] = {
        ...pl,
        mediaArray: (pl.mediaArray || []).map(normalizeMedia),
      };
    });

    // Map segments with media + playlists
    const segmentsWithMedia = layout.segments.map((seg) => {
      const mappedSegment =
        mapping?.segments?.find((s) => s.id === seg.id) || { media: [], playlistId: [] };

      // Segment media
      let mediaForSegment = mappedSegment.media
        ?.map((m) =>
          mediaWithUrls.find(
            (mm) => mm._id === (m.id || m._id?.toString() || m.mediaId?.toString())
          )
        )
        .filter(Boolean) || [];

      // Playlist media
      if (mappedSegment.playlistId?.length) {
        mappedSegment.playlistId.forEach((pid) => {
          if (playlistMap[pid]?.mediaArray?.length) {
            mediaForSegment.push(...playlistMap[pid].mediaArray);
          }
        });
      }

      // Deduplicate media by _id
      const uniqueMedia = Array.from(
        new Map(mediaForSegment.map((m) => [m._id || m.mediaId, m])).values()
      );

      return {
        ...seg,
        media: uniqueMedia,
        playlistId: mappedSegment.playlistId || [],
      };
    });

    res.status(200).json({
      message: "Layout with media fetched",
      layout: {
        ...layout,
        segments: segmentsWithMedia,
      },
    });
  } catch (err) {
    console.error("Error fetching layout media:", err);
    res.status(500).json({ message: "Error fetching layout media" });
  }
});

// ------------------ GET all segments ------------------
router.get("/", checkPermission("Layouts", "ViewLayouts"), async (req, res) => {
  const db = getDb();
  const mappingCollection = db.collection("segmentPlaylists");
  const playlistCollection = db.collection("playlists");
  const mediaCollection = db.collection("media");
  const BASE_URL = `${req.protocol}://${req.get("host")}`;

  try {
    // Fetch segment docs
    const segmentDocs = await mappingCollection.find({}).toArray();
    const allSegments = [];

    // ---- Fetch playlists ----
    const playlists = await playlistCollection.find({}).toArray();
    const playlistMap = {};
    playlists.forEach((pl) => {
      playlistMap[pl._id.toString()] = {
        ...pl,
        mediaArray: (pl.mediaArray || []).map((m) => ({
          ...m,
          _id: m._id?.toString?.() || m.mediaId?.toString?.(), // normalize
          path: m.path?.startsWith("http") ? m.path : `${BASE_URL}${m.path}`,
          thumbnail: m.thumbnail?.startsWith("http")
            ? m.thumbnail
            : m.thumbnail
              ? `${BASE_URL}${m.thumbnail}`
              : null,
        })),
      };
    });

    // ---- Collect all media ids from segments ----
    const allMediaIds = segmentDocs.flatMap((doc) =>
      doc.segments.flatMap((seg) => (seg.media || []).map((m) => m._id))
    );

    const uniqueMediaIds = [...new Set(allMediaIds)]
      .filter(Boolean)
      .map((id) => new ObjectId(id));

    const allMedia = await mediaCollection
      .find({ _id: { $in: uniqueMediaIds } })
      .toArray();

    const mediaMap = {};
    allMedia.forEach((m) => {
      mediaMap[m._id.toString()] = {
        ...m,
        _id: m._id.toString(),
        path: m.path?.startsWith("http") ? m.path : `${BASE_URL}${m.path}`,
        thumbnail: m.thumbnail?.startsWith("http")
          ? m.thumbnail
          : m.thumbnail
            ? `${BASE_URL}${m.thumbnail}`
            : null,
      };
    });

    // ---- Merge into final segments ----
    for (const doc of segmentDocs) {
      for (const seg of doc.segments) {
        let media = [];

        // Media directly assigned to segment
        if (seg.media?.length) {
          media.push(...seg.media.map((m) => mediaMap[m._id]).filter(Boolean));
        }

        // Media from playlists
        if (seg.playlistId?.length) {
          seg.playlistId.forEach((pid) => {
            const pl = playlistMap[pid];
            if (pl?.mediaArray?.length) {
              media.push(...pl.mediaArray);
            }
          });
        }

        // Deduplicate by _id
        const uniqueMedia = Array.from(
          new Map(media.map((m) => [m._id, m])).values()
        );

        allSegments.push({
          ...seg,
          layoutId: doc.layoutId,
          media: uniqueMedia,
          playlistId: seg.playlistId || [],
        });
      }
    }

    res.status(200).json({ message: "All segments fetched", data: allSegments });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error fetching all segments" });
  }
});


router.post("/", checkPermission("Layouts", "AddLayouts"), async (req, res) => {
  const db = getDb();
  const collection = db.collection("segmentPlaylists");
  const { layoutId, segment } = req.body;

  if (!layoutId || !segment || !segment.id) {
    return res.status(400).json({ message: "layoutId and segment with id are required" });
  }

  try {
    let mapping = await collection.findOne({ layoutId });

    segment.media = Array.isArray(segment.media) ? segment.media : [];
    segment.playlistId = Array.isArray(segment.playlistId) ? segment.playlistId : [];

    if (!mapping) {
      segment.assigned_at = Date.now();
      segment.updated_assigned_at = Date.now();
      await collection.insertOne({ layoutId, segments: [segment] });
    } else {
      const updatedSegments = [...mapping.segments];
      const index = updatedSegments.findIndex((s) => s.id === segment.id);

      if (index !== -1) {
        segment.assigned_at = updatedSegments[index].assigned_at || Date.now();
        segment.updated_assigned_at = Date.now();
        updatedSegments[index] = segment;
      } else {
        segment.assigned_at = Date.now();
        segment.updated_assigned_at = Date.now();
        updatedSegments.push(segment);
      }

      await collection.updateOne({ layoutId }, { $set: { segments: updatedSegments } });
    }

    res.status(200).json({ message: "Segment saved successfully" });
  } catch (error) {
    console.error("Error saving segment:", error);
    res.status(500).json({ message: "Error saving segment" });
  }
});

// ------------------ DELETE segment ------------------
router.delete("/:layoutId/:segmentId", checkPermission("Layouts", "DeleteLayouts"), async (req, res) => {
  const db = getDb();
  const collection = db.collection("segmentPlaylists");
  const { layoutId, segmentId } = req.params;

  try {
    const result = await collection.updateOne(
      { layoutId },
      { $pull: { segments: { id: Number(segmentId) || segmentId } } }
    );

    res.status(200).json({ message: "Segment mapping deleted", data: result });
  } catch (error) {
    console.error("Error deleting mapping:", error);
    res.status(500).json({ message: "Error deleting mapping" });
  }
});

module.exports = router;