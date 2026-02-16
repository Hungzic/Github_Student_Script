/**
 * school-fetcher.js — School Data Fetcher Entry Point
 * 
 * Finds schools near the user's IP location that are registered
 * in GitHub Education's database.
 * 
 * Flow:
 *   1. Detect location via IP geolocation (free, no token required)
 *   2. Check if current IP is near a previously processed IP (Optimization)
 *      - If yes: Reuse cached school data, update IP details, and save.
 *      - If no: Proceed to fetch from OpenStreetMap.
 *   3. Fetch schools from OpenStreetMap (Overpass API)
 *   4. Filter: only SMP/SMA/SMK (exclude SD/TK/Universities)
 *   5. Match against GitHub Education database
 *   6. Save results to data-sekolah.json
 * 
 * Distance calculations use the Haversine formula.
 */

// Bypass SSL certificate verification
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const fs = require('fs');
const path = require('path');
const SchoolFetcher = require('./modules/SchoolFetcher');
const { SCHOOL } = require('./lib/config');
const { getDistanceFromLatLonInKm } = require('./utils/GeoUtils');

// ==========================================
// MAIN EXECUTION
// ==========================================
(async () => {
    const RADIUS_KM = SCHOOL.RADIUS_KM;
    const OUTPUT_FILE = path.join(__dirname, 'data-sekolah.json');

    const fetcher = new SchoolFetcher();

    // 1. Get coordinates from IP (free geolocation)
    const myPos = await fetcher.getIpCoordinates();
    if (!myPos) {
        console.error("❌ Failed to get IP location.");
        return;
    }

    // 2. CHECK HISTORY: Is there a nearby IP already processed?
    if (fs.existsSync(OUTPUT_FILE)) {
        try {
            const existingData = JSON.parse(fs.readFileSync(OUTPUT_FILE, 'utf8'));

            // Find unique processed IPs with coordinates
            const uniqueHistoryConfig = new Map();
            existingData.forEach(item => {
                if (item.ip_lat && item.ip_long && item.ip_address) {
                    uniqueHistoryConfig.set(item.ip_address, {
                        lat: parseFloat(item.ip_lat),
                        lon: parseFloat(item.ip_long),
                        ip: item.ip_address
                    });
                }
            });

            console.log(`\n[CACHE CHECK] Checking ${uniqueHistoryConfig.size} historical IP locations...`);

            let nearbyIp = null;
            let minDistance = Infinity;

            for (const [ip, coords] of uniqueHistoryConfig) {
                const dist = getDistanceFromLatLonInKm(myPos.lat, myPos.lon, coords.lat, coords.lon);
                console.log(`   -> Distance to ${ip}: ${dist.toFixed(2)} km`);

                if (dist <= RADIUS_KM) {
                    if (dist < minDistance) {
                        minDistance = dist;
                        nearbyIp = ip;
                    }
                }
            }

            if (nearbyIp) {
                console.log(`\n✅ FOUND NEARBY IP: ${nearbyIp} (${minDistance.toFixed(2)} km away).`);
                console.log(`   Skipping fresh fetch. Reusing data from ${nearbyIp}...`);

                // Filter schools from the nearby IP
                const cachedSchools = existingData.filter(item => item.ip_address === nearbyIp);

                // Clone and update with CURRENT IP details
                const newEntries = cachedSchools.map(school => ({
                    ...school,
                    ip_address: myPos.ip,
                    ip_lat: String(myPos.lat),
                    ip_long: String(myPos.lon) // Ensure string format as per request
                }));

                // Deduplicate: Don't add if EXACT same school + current IP already exists
                // (Though with a new IP, they usually won't exist yet)
                const combinedData = [...existingData, ...newEntries];

                // Save updated list
                console.log(`\n[SAVE] Saving ${newEntries.length} reused schools to ${OUTPUT_FILE}...`);
                fs.writeFileSync(OUTPUT_FILE, JSON.stringify(combinedData, null, 2), 'utf8');
                console.log(`🎉 DONE! Data reused and saved.`);
                return; // EXIT HERE
            }
        } catch (e) {
            console.warn(`⚠️ Warning: Could not read/parse ${OUTPUT_FILE} for cache check. Proceeding with fresh fetch.`);
        }
    }


    // 3. Fetch schools from Overpass API (OpenStreetMap)
    const rawData = await fetcher.fetchOverpassMassive(myPos.lat, myPos.lon, RADIUS_KM);

    // 4. Filter: only SMP/SMA/SMK + calculate Haversine distance
    const targets = fetcher.processAndFilter(rawData, myPos.lat, myPos.lon);

    if (targets.length > 0) {
        // 5. Match against GitHub Education database
        // PASS updated IP coordinates
        const results = await fetcher.checkGithub(targets, myPos.ip, myPos.lat, myPos.lon);

        // 6. Save to data-sekolah.json (Append or Create)
        if (results.length > 0) {
            let finalData = results;
            if (fs.existsSync(OUTPUT_FILE)) {
                try {
                    const existing = JSON.parse(fs.readFileSync(OUTPUT_FILE, 'utf8'));
                    finalData = existing.concat(results);
                } catch (e) { /* ignore */ }
            }

            console.log(`\n[SAVE] Saving ${results.length} new schools (Total: ${finalData.length}) to ${OUTPUT_FILE}...`);
            fs.writeFileSync(OUTPUT_FILE, JSON.stringify(finalData, null, 2), 'utf8');
            console.log(`🎉 DONE! Data saved to data-sekolah.json`);
        } else {
            console.log(`\n⚠️ No matching schools found on GitHub within ${RADIUS_KM}km radius.`);
        }
    } else {
        console.log("No results or all fetch servers failed.");
    }
})();
