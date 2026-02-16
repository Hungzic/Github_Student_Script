/**
 * coordinate-offset.js — Geographic Coordinate Offset Generator
 * 
 * Given a latitude, longitude, and input value, generates a new coordinate
 * pair with a small random offset. Used to create slightly randomized
 * locations near a school for each application submission.
 * 
 * Offset distance formula: (inputValue / 50) * 2 meters
 * Direction: random angle (0–360°)
 */

// Default test coordinates (Depok, Indonesia)
const DEFAULT_LAT = -6.393985738490272;
const DEFAULT_LON = 106.84960077836651;
const DEFAULT_INPUT = 50; // meter

/**
 * Generate a coordinate offset from the given position.
 * 
 * @param {number} lat - Original latitude
 * @param {number} lon - Original longitude
 * @param {number} inputVal - Input value controlling offset distance
 * @returns {{ lat: number, lon: number, info: { inputAwal: number, jarakGeserMeter: number, sudutRadian: string } }}
 */
function generateOffsetWithMath(lat, lon, inputVal) {
    const R = 6378137; // Earth's radius in meters
    const pi = Math.PI;

    // Calculate real distance in meters
    // Example: input 10 → (10 / 50) * 2 = 0.4 meters
    const distanceMeters = (inputVal / 50) * 2;

    // Random direction (0 to 360 degrees, in radians)
    const randomAngle = Math.random() * 2 * pi;

    // Calculate coordinate displacement
    const dLat = (distanceMeters * Math.cos(randomAngle)) / R * (180 / pi);
    const dLon = (distanceMeters * Math.sin(randomAngle)) / (R * Math.cos(lat * pi / 180)) * (180 / pi);

    return {
        lat: lat + dLat,
        lon: lon + dLon,
        info: {
            inputAwal: inputVal,
            jarakGeserMeter: distanceMeters,
            sudutRadian: randomAngle.toFixed(4)
        }
    };
}

module.exports = { generateOffsetWithMath };

// --- Standalone Test ---
if (require.main === module) {
    const result = generateOffsetWithMath(DEFAULT_LAT, DEFAULT_LON, DEFAULT_INPUT);

    console.log(`Input: ${result.info.inputAwal}`);
    console.log(`Offset Distance: ${result.info.jarakGeserMeter} meters`);
    console.log(`New Coordinates: ${result.lat}, ${result.lon}`);
}
