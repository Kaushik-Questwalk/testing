import { FFmpeg } from '@ffmpeg/ffmpeg';

import pkg from '@ffmpeg/util';
const { fetchFile } = pkg;
import fs from 'fs';

export async function generateThumbnail(videoPath, thumbnailPath) {
    
    const ffmpeg = new FFmpeg();
    await ffmpeg.load();

    // Read the input video file
    const inputData = await fetchFile(videoPath);
    await ffmpeg.writeFile('input.mp4', inputData);

    // Generate thumbnail
    await ffmpeg.exec([
        '-ss', '5',
        '-i', 'input.mp4',
        '-frames:v', '1',
        '-q:v', '2',
        'output.jpg'
    ]);

    // Read the output and save it
    const data = await ffmpeg.readFile('output.jpg');
    fs.writeFileSync(thumbnailPath, Buffer.from(data));
}

