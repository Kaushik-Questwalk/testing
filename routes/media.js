const express = require("express");
const router = express.Router();
const formidable = require("formidable");
const { IncomingForm } = formidable;
const path = require("path");
const fs = require("fs/promises");
const { execFile } = require("child_process");
const { v4: uuidv4 } = require("uuid");
const { getDb } = require("../db");
const { ObjectId } = require("mongodb");
const checkPermission = require("../middleware/checkPermissions");

const writableRoot = process.env.USER_DATA_PATH || path.join(__dirname, "../");
const UPLOAD_DIR = path.join(writableRoot, "uploads");

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

// SECURITY: Enhanced path validation to prevent traversal attacks.
async function saveFile(file, folderName) {
  const sanitizedFilename = path.basename(file.originalFilename);
  const sanitizedFolder = path.basename(String(folderName || "default"));

  const relativePath = path.join(sanitizedFolder, sanitizedFilename);
  const destPath = path.join(UPLOAD_DIR, relativePath);

  const safeDestPath = path.normalize(destPath);
  const safeUploadDir = path.normalize(UPLOAD_DIR);

  if (!safeDestPath.startsWith(safeUploadDir)) {
    console.error("Path traversal blocked:", safeDestPath);
    throw new Error("Invalid file path specified.");
  }

  await ensureDir(path.dirname(safeDestPath));
  await fs.copyFile(file.filepath, safeDestPath);
  return `/uploads/${relativePath.replace(/\\/g, "/")}`;
}

// SECURITY: Uses execFile instead of exec to prevent shell injection.
async function generateVideoThumbnail(videoPath) {
  const folder = path.dirname(videoPath);
  const thumbName = `${uuidv4()}.jpg`;
  const thumbPath = path.join(folder, thumbName);

  const args = [
    "-i", videoPath,
    "-ss", "00:00:01.000",
    "-vframes", "1",
    thumbPath
  ];

  return new Promise((resolve, reject) => {
    execFile("ffmpeg", args, { timeout: 10000 }, (err) => {
      if (err) return reject(err);
      resolve(`/uploads/${path.relative(UPLOAD_DIR, thumbPath).replace(/\\/g, "/")}`);
    });
  });
}

// SECURITY: Uses execFile instead of exec to prevent shell injection.
async function getVideoDuration(videoPath) {
  const args = [
    "-v", "error",
    "-show_entries", "format=duration",
    "-of", "default=noprint_wrappers=1:nokey=1",
    videoPath
  ];

  return new Promise((resolve, reject) => {
    execFile("ffprobe", args, { timeout: 10000 }, (err, stdout) => {
      if (err) {
        console.error("ffprobe error:", err);
        return resolve(null);
      }
      try {
        const duration = parseFloat(parseFloat(stdout).toFixed(1));
        resolve(isNaN(duration) ? null : duration);
      } catch (e) {
        console.error("ffprobe output parsing error:", e);
        resolve(null);
      }
    });
  });
}


// ------------------- CREATE / UPLOAD -------------------
router.post("/", checkPermission("Media", "AddMedia"), async (req, res) => {
  const db = getDb();
  const collection = db.collection("media");

  await ensureDir(UPLOAD_DIR);

  const form = new IncomingForm({
    multitudes: true,
    keepExtensions: true,
    maxFileSize: 10 * 1024 * 1024 * 1024,
    uploadDir: UPLOAD_DIR
  });

  try {
    const [fields, files] = await new Promise((resolve, reject) => {
      form.parse(req, (err, fields, files) => err ? reject(err) : resolve([fields, files]));
    });

    const uploadedMedia = [];

    let parsedMetadata = [];
    let metadataField = fields.metadata;
    if (Array.isArray(metadataField)) metadataField = metadataField[0];
    if (metadataField) {
      try {
        parsedMetadata = JSON.parse(metadataField);
      } catch (e) {
        console.error("Failed to parse metadata JSON:", e);
      }
    }
    const metadataMap = new Map(
      parsedMetadata.map(m => [m.name, { sizeKB: m.sizeKB, duration: m.duration }])
    );

    // ------------------- Handle YouTube URL -------------------
    let youtubeUrl = fields.youtubeUrl;
    if (Array.isArray(youtubeUrl)) youtubeUrl = youtubeUrl[0];
    if (youtubeUrl) {
      const url = youtubeUrl.trim();

      const videoIdMatch = url.match(
        /(?:youtube\.com\/(?:.*v=|.*\/embed\/|v\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
      );

      if (!videoIdMatch)
        return res.status(400).json({ message: "Invalid YouTube URL" });

      const videoId = videoIdMatch[1];

      let name = "";
      if (fields.name) {
        name = Array.isArray(fields.name) ? fields.name[0] : fields.name;
        name = String(name).trim();
      }

      const doc = {
        name: name || videoId,
        type: "youtube",
        path: url,
        thumbnail: `https://img.youtube.com/vi/${videoId}/0.jpg`,
        created_at: new Date()
      };

      await collection.insertOne(doc);
      uploadedMedia.push(doc);
    }

    // ----- Handle local files -----
    if (files) {
      for (const fileEntry of Object.values(files)) {
        const fileArray = Array.isArray(fileEntry) ? fileEntry : [fileEntry];

        for (const file of fileArray) {

          // SECURITY: Basic MIME Type validation
          if (!file.mimetype || (
            !file.mimetype.startsWith('image/') &&
            !file.mimetype.startsWith('video/') &&
            !file.mimetype.startsWith('audio/') &&
            !file.mimetype.includes('pdf') &&
            !file.mimetype.includes('document') &&
            !file.mimetype.includes('text/')
          )) {
            console.warn(`File upload rejected due to unsafe MIME type: ${file.mimetype}`);
            continue;
          }


          const folderName = fields.folderName || "default";

          // SAVING FILE with Path Traversal Protection
          const savedPath = await saveFile(file, folderName);

          const ext = path.extname(file.originalFilename).toLowerCase();
          let type = "file";
          if ([".mp4", ".mov", ".avi"].includes(ext)) type = "video";
          else if ([".png", ".jpg", ".jpeg", ".gif"].includes(ext)) type = "image";
          else if (ext === ".pdf") type = "pdf";
          else if ([".ppt", ".pptx", ".doc", ".docx", ".xls", ".xlsx", ".txt"].includes(ext)) type = "document";

          // --- GET METADATA ---
          const fileMetadata = metadataMap.get(file.originalFilename) || {};
          const sizeInBytes = file.size;
          let duration = fileMetadata.duration;
          // --- END METADATA ---

          const cleanPath = savedPath.replace(/^\/uploads\//, "").replace(/^\/uploads\\/, "");
          const absoluteVideoPath = path.join(UPLOAD_DIR, cleanPath);
          let thumbnailPath = null;

          if (type === "video") {
            try {
              // 1. Generate Thumbnail (Uses execFile for security)
              thumbnailPath = await generateVideoThumbnail(absoluteVideoPath);
            } catch (err) {
              console.error("Thumbnail generation failed:", err.message);
            }

            // 2. Fallback for Duration (Uses execFile for security)
            if (!duration) {
              try {
                duration = await getVideoDuration(absoluteVideoPath);
              } catch (err) {
                console.error("Backend duration calculation failed:", err.message);
              }
            }
          }

          const doc = {
            name: file.originalFilename,
            type,
            path: savedPath,
            thumbnail: thumbnailPath,
            size: sizeInBytes,
            duration: duration,
            created_at: new Date()
          };

          await collection.insertOne(doc);
          uploadedMedia.push(doc);
        }
      }
    }

    res.status(201).json({ message: "Media uploaded successfully", data: uploadedMedia });
  } catch (err) {
    console.error("Upload error:", err);
    res.status(500).json({ message: "Error uploading media", error: err.message });
  }
});

// ------------------- READ -------------------
router.get('/', checkPermission("Media", "ViewMedia"), async (req, res) => {
  const db = getDb();
  const collection = db.collection('media');

  try {
    const { id } = req.query;
    let data = id ? await collection.findOne({ _id: new ObjectId(id) }) : await collection.find({}).toArray();
    const host = req.protocol + "://" + req.get("host");

    function format(item) {
      if (item.type !== "youtube") {
        if (item.path && !item.path.startsWith("http")) item.path = host + item.path;
        if (item.thumbnail && !item.thumbnail.startsWith("http")) item.thumbnail = host + item.thumbnail;
      }
      return item;
    }

    if (Array.isArray(data)) data = data.map(format);
    else if (data) data = format(data);

    res.status(200).json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error retrieving media" });
  }
});

// ------------------- UPDATE -------------------
router.put('/', checkPermission("Media", "EditMedia"), async (req, res) => {
  const db = getDb();
  const collection = db.collection('media');
  // SECURITY: Prevent updating path fields
  const { id, path: mediaPath, thumbnail: mediaThumbnail, ...updateData } = req.body;
  if (!id) return res.status(400).json({ message: "Missing media ID" });

  try {
    const result = await collection.updateOne({ _id: new ObjectId(id) }, { $set: updateData });
    res.status(200).json({ message: "Media updated successfully", data: result });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error updating media" });
  }
});

// ------------------- DELETE -------------------
router.delete('/', checkPermission("Media", "DeleteMedia"), async (req, res) => {
  const db = getDb();
  const mediaCollection = db.collection('media');
  const segmentCollection = db.collection('segmentPlaylists'); // IMPORTANT: Collection for assignment check
  const { id } = req.query;

  if (!id) return res.status(400).json({ message: "Missing media ID" });

  try {
    const mediaId = new ObjectId(id);

    const isAssigned = await segmentCollection.findOne({
      "media._id": mediaId
    });

    if (isAssigned) {
      return res.status(403).json({
        message: "Deletion blocked: This media is currently assigned to a playlist/segment and cannot be deleted."
      });
    }

    // 2. Proceed with deletion of file and database record
    const media = await mediaCollection.findOne({ _id: mediaId });
    if (!media) return res.status(404).json({ message: "Media not found" });

    if (media.type !== "youtube" && media.path) {

      const safeUploadDir = path.normalize(UPLOAD_DIR);
      const deletePaths = [];

      // Primary Media File Path (with Path Traversal check)
      const cleanPath = media.path.replace(/^\/uploads[/\\]/, "");
      const localPath = path.normalize(path.join(UPLOAD_DIR, cleanPath));
      if (localPath.startsWith(safeUploadDir)) {
        deletePaths.push(localPath);
      } else {
        console.error("Path traversal blocked during media deletion:", media.path);
      }

      // Thumbnail Path (with Path Traversal check)
      if (media.thumbnail) {
        const cleanThumb = media.thumbnail.replace(/^\/uploads[/\\]/, "");
        const thumbPath = path.normalize(path.join(UPLOAD_DIR, cleanThumb));
        if (thumbPath.startsWith(safeUploadDir)) {
          deletePaths.push(thumbPath);
        }
      }

      // Execute file deletions
      for (const p of deletePaths) {
        await fs.unlink(p).catch((e) => {
          if (e.code !== 'ENOENT') {
            console.log(`Error deleting file ${p}:`, e);
          } else {
            console.log("File deletion skipped (not found):", p);
          }
        });
      }
    }

    // Delete the media document
    await mediaCollection.deleteOne({ _id: mediaId });
    res.status(200).json({ message: "Media deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error deleting media" });
  }
});

module.exports = router;