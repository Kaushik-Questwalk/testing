const express = require('express');
const router = express.Router();
const { formidable, errors } = require("formidable");
const path = require('path');
const fs = require('fs/promises');
const { exec } = require('child_process');

// Upload directory
const UPLOAD_DIR = path.join(__dirname, '../uploads');
const FFMPEG_PATH = path.join(__dirname, '../ffmpeg/ffmpeg.exe');

// Ensure upload dir exists
async function ensureUploadDir() {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
}

// Generate thumbnail using ffmpeg
function generateThumbnail(videoPath, thumbnailPath) {
    return new Promise((resolve, reject) => {
        const command = `"${FFMPEG_PATH}" -i "${videoPath}" -ss 00:00:01.000 -vframes 1 "${thumbnailPath}"`;
        exec(command, (error, stdout, stderr) => {
            if (error) return reject(error);
            resolve(thumbnailPath);
        });
    });
}

// GET not allowed
router.get('/', (req, res) => {
    return res.status(405).json({ message: "Method not allowed" });
});

// POST upload
router.post('/', async (req, res) => {
    const form = formidable({
        multiples: true,
        maxFileSize: 10 * 1024 * 1024 * 1024, // 10GB
    });

    try {
        await ensureUploadDir();
        const [fields, files] = await form.parse(req);

        const uploadedFiles = [];

        // Iterate files
        for (const fileArray of Object.values(files)) {
            for (const file of Array.isArray(fileArray) ? fileArray : [fileArray]) {
                const filename = file.originalFilename;
                const destPath = path.join(UPLOAD_DIR, filename);

                await fs.copyFile(file.filepath, destPath);

                let thumbnailPath = null;
                if (/\.(mp4|mov|avi)$/i.test(filename)) {
                    thumbnailPath = path.join(UPLOAD_DIR, `${path.parse(filename).name}.jpg`);
                    try {
                        await generateThumbnail(destPath, thumbnailPath);
                    } catch (err) {
                        console.error("Thumbnail generation failed:", err.message);
                    }
                }

                uploadedFiles.push({
                    filename,
                    path: destPath,
                    thumbnail: thumbnailPath
                });
            }
        }

        res.status(200).json({ message: 'Files uploaded successfully', files: uploadedFiles });
    } catch (err) {
        console.error("Upload error:", err);
        if (err.code === errors.maxFieldsExceeded) {
            return res.status(400).json({ message: "Too many fields uploaded" });
        }
        res.status(500).json({ message: "Upload failed", error: err.message });
    }
});

// PUT not allowed
router.put('/', (req, res) => {
    return res.status(405).json({ message: "Method not allowed" });
});

// DELETE not allowed
router.delete('/', (req, res) => {
    return res.status(405).json({ message: "Method not allowed" });
});

module.exports = router;
