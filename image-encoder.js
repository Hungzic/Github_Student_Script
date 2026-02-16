/**
 * image-encoder.js — Image Processing & Base64 Encoder
 * 
 * Resizes images to a maximum of 1280×1280, compresses to JPEG,
 * and encodes as a URL-safe base64 payload string ready for
 * GitHub Education form submission.
 * 
 * Also includes a standalone mode to batch-process all .jpg images
 * from a directory into encoded payloads.
 */

const sharp = require('sharp');
const fs = require('fs');
const path = require('path');
const { CAMERA } = require('./lib/config');

// Configuration
const GENERATE_DIR = 'hasil_generate';
const OUTPUT_FILE = 'hasil-encoding.json';

/**
 * Process a single image: resize, compress, and encode as base64 payload.
 * @param {string} imagePath - Path to the source image file
 * @returns {string|null} URL-encoded JSON payload string, or null on error
 */
async function generateStrictPayload(imagePath) {
    if (!fs.existsSync(imagePath)) {
        console.log(`Error: File ${imagePath} not found.`);
        return null;
    }

    // Resize and compress image using Sharp
    let imgBuffer;
    try {
        imgBuffer = await sharp(imagePath)
            .resize({ width: 1280, height: 1280, fit: 'inside' })  // Maintain aspect ratio
            .jpeg({ quality: 85, mozjpeg: true })                   // JPEG compression
            .toBuffer();
    } catch (err) {
        console.error(`Error processing image ${imagePath}:`, err);
        return null;
    }

    // Convert to base64 data URI
    const imgStr = imgBuffer.toString('base64');
    const base64Final = `data:image/jpeg;base64,${imgStr}`;

    // Build metadata payload
    // Note: Different browsers may have different metadata formats
    const payloadDict = {
        "image": base64Final,
        "metadata": {
            "filename": CAMERA.FILENAME,
            "type": "camera",
            "mimeType": CAMERA.MIME_TYPE,
            "deviceLabel": CAMERA.DEVICE_LABEL
        }
    };

    // Stringify and URL-encode the entire payload
    const jsonString = JSON.stringify(payloadDict);
    const finalPayload = encodeURIComponent(jsonString)
        .replace(/[!'()*]/g, function (c) {
            return '%' + c.charCodeAt(0).toString(16).toUpperCase();
        });

    return finalPayload;
}

/**
 * Recursively find all .jpg files in a directory.
 * @param {string} dir - Directory to scan
 * @returns {string[]} Array of absolute file paths
 */
function getAllImages(dir) {
    let results = [];
    const list = fs.readdirSync(dir);

    list.forEach(file => {
        file = path.join(dir, file);
        const stat = fs.statSync(file);

        if (stat && stat.isDirectory()) {
            results = results.concat(getAllImages(file));
        } else {
            if (path.extname(file).toLowerCase() === '.jpg') {
                results.push(file);
            }
        }
    });

    return results;
}

module.exports = { generateStrictPayload };

// --- Standalone Mode: batch-encode all images in GENERATE_DIR ---
if (require.main === module) {
    (async () => {
        console.log(`🔍 Scanning directory '${GENERATE_DIR}' for images...`);

        if (!fs.existsSync(GENERATE_DIR)) {
            console.error(`❌ Directory '${GENERATE_DIR}' not found!`);
            process.exit(1);
        }

        const imageFiles = getAllImages(GENERATE_DIR);

        if (imageFiles.length === 0) {
            console.log("⚠️ No .jpg images found.");
            process.exit(0);
        }

        console.log(`Found ${imageFiles.length} images. Processing...`);

        const outputData = [];

        for (const imgPath of imageFiles) {
            const dirName = path.dirname(imgPath);
            const schoolName = path.basename(dirName);
            const fileName = path.basename(imgPath, path.extname(imgPath));

            console.log(`Processing: [${schoolName}] ${fileName}`);

            const encoding = await generateStrictPayload(imgPath);

            if (encoding) {
                outputData.push({
                    school_name: schoolName,
                    nama: fileName,
                    encoding: encoding
                });
            }
        }

        fs.writeFileSync(OUTPUT_FILE, JSON.stringify(outputData, null, 2));
        console.log(`✅ Success! Data saved to '${OUTPUT_FILE}'`);
    })();
}
