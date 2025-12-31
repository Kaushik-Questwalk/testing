const { spawn } = require('child_process');
// const ffmpeg = require('fluent-ffmpeg');
const path = require('path');
const fs = require('fs');
const https = require('https');
const http = require('http');

class VideoThumbnailExtractor {
  constructor() {
    this.ffmpegAvailable = false;
    // this.checkFfmpeg();
    // Default chunk size - 2MB should be enough for most video headers
    this.CHUNK_SIZE = 2 * 1024 * 1024; 
  }

//   checkFfmpeg() {
//     try {
//       const ffmpegProcess = spawn('ffmpeg', ['-version']);
//       ffmpegProcess.on('error', () => {
//         this.ffmpegAvailable = false;
//       });
//       ffmpegProcess.on('close', (code) => {
//         this.ffmpegAvailable = code === 0;
//       });
//     } catch (error) {
//       this.ffmpegAvailable = false;
//     }
//   }

  // Function to fetch just the first chunk of the video
  async fetchVideoChunk(videoPath) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let totalLength = 0;

      const handleStream = (stream) => {
        stream.on('data', (chunk) => {
          chunks.push(chunk);
          totalLength += chunk.length;
          
          // If we've got enough data, end the stream
          if (totalLength >= this.CHUNK_SIZE) {
            stream.destroy();
            const buffer = Buffer.concat(chunks);
            resolve(buffer);
          }
        });

        stream.on('end', () => {
          const buffer = Buffer.concat(chunks);
          resolve(buffer);
        });

        stream.on('error', reject);
      };

      if (videoPath.startsWith('http')) {
        // Handle remote videos
        const client = videoPath.startsWith('https') ? https : http;
        const request = client.get(videoPath, {
          headers: {
            Range: `bytes=0-${this.CHUNK_SIZE - 1}`
          }
        });
        request.on('response', handleStream);
        request.on('error', reject);
      } else {
        // Handle local files
        const stream = fs.createReadStream(videoPath, {
          start: 0,
          end: this.CHUNK_SIZE - 1
        });
        handleStream(stream);
      }
    });
  }

  // Extract frame using HTML5 video element with partial loading
  async extractFrameUsingCanvas(videoPath) {
    return new Promise(async (resolve, reject) => {
      try {
        // Get video chunk
        const videoChunk = await this.fetchVideoChunk(videoPath);
        
        // Create blob URL from the chunk
        const blob = new Blob([videoChunk], { type: 'video/mp4' });
        const videoUrl = URL.createObjectURL(blob);

        // Create video element
        const video = document.createElement('video');
        
        video.addEventListener('loadeddata', () => {
          // Create canvas
          const canvas = document.createElement('canvas');
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          
          // Draw the first frame
          const context = canvas.getContext('2d');
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          
          // Clean up
          URL.revokeObjectURL(videoUrl);
          
          // Convert to base64
          const thumbnail = canvas.toDataURL('image/jpeg');
          resolve(thumbnail);
        });

        video.addEventListener('error', (error) => {
          URL.revokeObjectURL(videoUrl);
          reject(error);
        });

        // Set the source and load
        video.src = videoUrl;
        video.load();

      } catch (error) {
        reject(error);
      }
    });
  }

  async extractFrameUsingFfmpeg(videoPath, outputPath) {
    if (!this.ffmpegAvailable) {
      throw new Error('FFmpeg is not available');
    }

    return new Promise((resolve, reject) => {
      ffmpeg(videoPath)
        .screenshots({
          timestamps: ['00:00:01'],
          filename: path.basename(outputPath),
          folder: path.dirname(outputPath),
          size: '320x240'
        })
        .on('error', reject)
        .on('end', () => resolve(outputPath));
    });
  }

  async extractThumbnail(videoPath, outputPath) {
    try {
      if (this.ffmpegAvailable) {
        return await this.extractFrameUsingFfmpeg(videoPath, outputPath);
      }

      const base64Data = await this.extractFrameUsingCanvas(videoPath);
      
      const base64Image = base64Data.split(';base64,').pop();
      fs.writeFileSync(outputPath, base64Image, { encoding: 'base64' });
      
      return outputPath;
    } catch (error) {
      throw new Error(`Failed to extract thumbnail: ${error.message}`);
    }
  }
}

module.exports = VideoThumbnailExtractor;