/*  SchoolFetcher.js
 *
 *  Main class for finding schools using the Haversine Algorithm
 *  to measure distance between IP address location and school location.
 *  
 *  Flow: IP Geolocation → Overpass API → Filter → GitHub Match → Save JSON
 */

const axios = require('axios');
const cheerio = require('cheerio');
const fs = require('fs');
const path = require('path');
const { SCHOOL } = require('../lib/config');
const { getUserAgent } = require('../user-agent');

const { getDistanceFromLatLonInKm } = require('../utils/GeoUtils');
const { sanitizeName, extractNumbers, generateFolderOutput, extractCities } = require('../utils/StringHelper');
const { getSmartScore } = require('../utils/MatchLogic');

class SchoolFetcher {
    constructor() {

    }

    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // ==========================================
    // PHASE 0: IP GEOLOCATION (FREE, NO TOKEN)
    // ==========================================
    async getIpCoordinates() {
        console.log(`\n[INIT] Finding IP Location (Dynamic)...`);

        // API List (Priority: ipwho.is > ip-api.com > ipapi.co)
        const providers = [
            {
                name: 'ipwho.is', // Often more accurate for local ISPs
                url: 'https://ipwho.is/',
                parse: (data) => {
                    if (!data.success) return null;
                    return { lat: data.latitude, lon: data.longitude, ip: data.ip, city: data.city, region: data.region };
                }
            },
            {
                name: 'ip-api.com',
                url: 'http://ip-api.com/json/?fields=query,lat,lon,city,regionName,status',
                parse: (data) => {
                    if (data.status !== 'success') return null;
                    return { lat: data.lat, lon: data.lon, ip: data.query, city: data.city, region: data.regionName };
                }
            },
            {
                name: 'ipapi.co',
                url: 'https://ipapi.co/json/',
                parse: (data) => {
                    if (data.error) return null;
                    return { lat: data.latitude, lon: data.longitude, ip: data.ip, city: data.city, region: data.region };
                }
            }
        ];

        for (const provider of providers) {
            try {
                console.log(`   Trying ${provider.name}...`);
                const res = await axios.get(provider.url, {
                    timeout: 10000,
                    headers: { 'User-Agent': getUserAgent() }
                });

                const result = provider.parse(res.data);
                if (result) {
                    console.log(`✅ IP: ${result.ip}`);
                    console.log(`✅ Location: ${result.city}, ${result.region} (${result.lat}, ${result.lon})`);
                    return result;
                }
            } catch (e) {
                console.log(`   ⚠️ ${provider.name} failed: ${e.message}`);
            }
        }

        console.error(`❌ All providers failed. Ensure internet connection is stable.`);
        return null; // Don't fallback to Jakarta hardcoded
    }

    // ==========================================
    // PHASE 1: FETCH FROM OVERPASS (OpenStreetMap)
    // ==========================================
    async fetchOverpassMassive(lat, lon, maxRadiusKm) {
        const stepKm = SCHOOL.RADIUS_STEP_KM || 20;
        let totalSchools = [];

        console.log(`\n[PHASE 1] Starting Annulus Search (Max: ${maxRadiusKm}km, Step: ${stepKm}km)...`);

        for (let currentRadius = 0; currentRadius < maxRadiusKm; currentRadius += stepKm) {
            const innerRadiusMeters = currentRadius * 1000;
            const outerRadiusMeters = Math.min(currentRadius + stepKm, maxRadiusKm) * 1000;

            console.log(`   -> Fetching Ring: ${innerRadiusMeters / 1000}km - ${outerRadiusMeters / 1000}km...`);

            let query = "";

            if (innerRadiusMeters === 0) {
                query = `
                    [out:json][timeout:180];
                    (
                        node["amenity"~"school|university|college"](around:${outerRadiusMeters}, ${lat}, ${lon});
                        way["amenity"~"school|university|college"](around:${outerRadiusMeters}, ${lat}, ${lon});
                        relation["amenity"~"school|university|college"](around:${outerRadiusMeters}, ${lat}, ${lon});
                    );
                    out center;
                `;
            } else {
                query = `
                    [out:json][timeout:180];
                    (
                        node["amenity"~"school|university|college"](around:${outerRadiusMeters}, ${lat}, ${lon});
                        way["amenity"~"school|university|college"](around:${outerRadiusMeters}, ${lat}, ${lon});
                        relation["amenity"~"school|university|college"](around:${outerRadiusMeters}, ${lat}, ${lon});
                    )->.outer;
                    (
                        node["amenity"~"school|university|college"](around:${innerRadiusMeters}, ${lat}, ${lon});
                        way["amenity"~"school|university|college"](around:${innerRadiusMeters}, ${lat}, ${lon});
                        relation["amenity"~"school|university|college"](around:${innerRadiusMeters}, ${lat}, ${lon});
                    )->.inner;
                    (.outer; - .inner;);
                    out center;
                `;
            }

            const batchSchools = await this.executeOverpassQuery(query);
            totalSchools = totalSchools.concat(batchSchools);

            console.log(`      Found ${batchSchools.length} schools in this ring.`);
            await this.delay(1000);
        }

        console.log(`✅ TOTAL SUCCESS! Schools Found: ${totalSchools.length}`);
        return totalSchools;
    }

    async executeOverpassQuery(query) {
        const SERVERS = SCHOOL.OVERPASS_SERVERS;
        for (let i = 0; i < SERVERS.length; i++) {
            const serverUrl = SERVERS[i];
            try {
                const res = await axios.get(serverUrl, {
                    timeout: 120000,
                    headers: { 'User-Agent': getUserAgent() },
                    params: { data: query }
                });

                if (res.data && res.data.elements) {
                    return res.data.elements;
                }
            } catch (e) {
                console.error(`      ❌ Server ${i + 1} failed: ${e.message}`);
            }
        }
        console.error("      ❌ ALL SERVERS FAILED for this chunk.");
        return [];
    }


    processAndFilter(rawData, centerLat, centerLon) {
        console.log(`\n[PHASE 2] Filtering: KEEPING ONLY High School and University`);

        const seenNames = new Set();
        const processed = [];

        const blacklistKeywords = [
            "SD", "SDN", "SDS", "SDIT", "SDI", "MI", "MIN", "MIS",
            "TK", "PAUD", "KB", "RA", "TPA", "Playgroup", "Kindergarten", "BIMBA", "Daycare",
            "Elementary", "Primary", "Preschool", "Nursery", "Pre-K", "Junior School", "Infant",
            "Grundschule", "Primaria", "Maternelle", "Kitas",
            "\u5C0F\u5B66\u6821", "\u5E7C\u7A1A\u5712", "\u5C0F\u5B66", "\u5E7C\u513F\u56ED",
        ];

        const blacklistPattern = new RegExp(`\\b(${blacklistKeywords.join('|')})\\b`, 'i');

        rawData.forEach(item => {
            let fullName = item.tags['official_name'] || item.tags['name'];
            if (!fullName) return;

            const isAsianChar = /[\u3000-\u303f\u3040-\u309f\u30a0-\u30ff\uff00-\uff9f\u4e00-\u9faf\u3400-\u4dbf]/.test(fullName);

            if (isAsianChar) {
                if (fullName.includes("\u5C0F\u5B66\u6821") || fullName.includes("\u5E7C\u7A1A\u5712") || fullName.includes("\u5927\u5B66") || fullName.includes("\u5B66\u9662")) return;
            } else {
                if (blacklistPattern.test(fullName)) return;
            }

            const cleanNameKey = fullName.toLowerCase().replace(/\s/g, '');
            if (seenNames.has(cleanNameKey)) return;
            seenNames.add(cleanNameKey);

            const itemLat = item.lat || (item.center ? item.center.lat : null);
            const itemLon = item.lon || (item.center ? item.center.lon : null);
            if (!itemLat || !itemLon) return;

            const dist = getDistanceFromLatLonInKm(centerLat, centerLon, itemLat, itemLon);

            let addressParts = [];
            if (item.tags['addr:street']) addressParts.push(item.tags['addr:street']);
            if (item.tags['addr:housenumber']) addressParts.push(item.tags['addr:housenumber']);
            if (item.tags['addr:city']) addressParts.push(item.tags['addr:city']);

            let fullAddress = addressParts.length > 0 ? addressParts.join(', ') : "Address not found in OSM";

            processed.push({
                original_name: fullName,
                search_name: sanitizeName(fullName),
                lat: itemLat,
                lon: itemLon,
                distance: parseFloat(dist.toFixed(2)),
                real_address: fullAddress
            });
        });


        processed.sort((a, b) => a.distance - b.distance);

        console.log(`✅ ${processed.length} valid SMP/SMA schools found.`);
        return processed;
    }


    async checkGithub(schoolsList, currentIp, ipLat, ipLon) {
        const userData = JSON.parse(fs.readFileSync(path.join(__dirname, '../user.json'), 'utf8'));
        const cookies = userData.cookies;

        if (!cookies) {
            console.error("❌ Cookies not found in user.json. Cannot check GitHub.");
            return [];
        }

        const finalResults = [];
        const seenSchoolIds = new Set();

        const headers = {
            'Host': 'github.com',
            'User-Agent': getUserAgent(),
            'Accept': 'text/fragment+html',
            'Cookie': cookies
        };

        console.log(`\n[PHASE 3] Checking GitHub (Strict Mode & Bigram)...`);

        const CONCURRENCY_LIMIT = 10; // adjusted to 10 to prevent rate limiting

        const processSchool = async (target, index) => {
            console.log(`[${index + 1}/${schoolsList.length}] ${target.distance}km | Q: "${target.search_name}"`);

            try {
                const res = await axios.get('https://github.com/settings/education/developer_pack_applications/schools', {
                    params: { q: target.search_name },
                    headers: headers
                });

                let found = false;
                if (res.status === 200) {
                    const $ = cheerio.load(res.data);
                    let bestMatch = null;
                    let maxScore = 0;

                    $('div.js-school-autocomplete-result-selection').each((_, el) => {
                        const domainStr = $(el).attr('data-email-domains');
                        const ghName = $(el).attr('data-school-name');

                        if (domainStr === '[]') {
                            // Check extracted numbers must match (SMA 1 ≠ SMA 2)
                            const numQ = extractNumbers(target.original_name);
                            const numR = extractNumbers(ghName);
                            if (numQ.join(',') !== numR.join(',')) return;

                            // Calculate Smart Score (Jaro-Winkler + Dice)
                            const score = getSmartScore(target.original_name, ghName);

                            // Dynamic Threshold Logic
                            // If name is short (<5 chars), be strict (0.85). Else standard (0.55).
                            const threshold = target.search_name.length < 5 ? 0.85 : 0.55;

                            if (score > threshold) {
                                // Relative Score Tracking
                                // If this score is significantly better, take it.
                                if (score > maxScore) {
                                    maxScore = score;
                                    bestMatch = { id: $(el).attr('data-selected-school-id'), name: ghName };
                                }
                            }
                        }
                    });

                    if (bestMatch) {
                        // DEDUPLICATION CHECK
                        if (seenSchoolIds.has(bestMatch.id)) {
                            console.log(`   => ⚠️ DUPLICATE: "${bestMatch.name}" (Ignored)`);
                            return;
                        }
                        seenSchoolIds.add(bestMatch.id);

                        console.log(`   => ✅ MATCH: "${bestMatch.name}" (Score: ${maxScore.toFixed(2)})`);
                        finalResults.push({
                            id: bestMatch.id,
                            folder_output: generateFolderOutput(bestMatch.name),
                            header_dinas: "PEMERINTAH DAERAH PROVINSI JAWA BARAT<br>DINAS PENDIDIKAN CABANG WILAYAH II",
                            nama_sekolah: bestMatch.name,
                            alamat_sekolah: "Jl. Jeruk Nipis No 25 Depok Jawa Barat 16454",
                            kota_tanggal: "Depok, 20 Juli 2024",
                            kepsek_nama: "Javascript",
                            kepsek_nip: "NIP. 19742492 199343 2 008",
                            lat: String(target.lat),
                            long: String(target.lon),
                            ip_address: currentIp,
                            ip_lat: ipLat,
                            ip_long: ipLon
                        });
                        found = true;
                    }
                }
                if (!found) console.log(`   => ❌`);
            } catch (e) {
                console.log(`   => ⚠️ Err: ${e.message}`);
            }
            await this.delay(1200);
        };

        // PROCESS IN BATCHES (concurrent)
        for (let i = 0; i < schoolsList.length; i += CONCURRENCY_LIMIT) {
            const chunk = schoolsList.slice(i, i + CONCURRENCY_LIMIT);
            const promises = chunk.map((school, idx) => processSchool(school, i + idx));
            await Promise.all(promises);

            if (i + CONCURRENCY_LIMIT < schoolsList.length) await this.delay(1000);
        }

        return finalResults;
    }
}

module.exports = SchoolFetcher;
