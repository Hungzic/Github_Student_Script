/**
 * application-submitter.js — GitHub Education Application Submitter
 * 
 * Handles the complete application submission flow:
 *   1. Load user data and school data
 *   2. Generate randomized coordinates near the school
 *   3. Generate student ID card image
 *   4. Encode image as base64 payload
 *   5. Build and submit the POST request to GitHub
 *   6. Save payload + headers to payload.txt (JSON) for resubmit
 *   7. Save response to result.html for inspection
 */

const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { generateOffsetWithMath } = require('./utils/coordinate-offset');
const generateCard = require('./card-generator');
const { generateStrictPayload } = require('./image-encoder');
const { readUserJson } = require('./lib/session');
const { PATHS, GITHUB } = require('./lib/config');
const { buildFormHeaders } = require('./lib/github-headers');
const { saveResultHtml } = require('./lib/result-html');

/**
 * Save payload and headers to payload.txt as raw HTTP text format.
 * Format:
 *   POST /settings/education/developer_pack_applications HTTP/1.1
 *   Header1: value1
 *   Header2: value2
 *   (blank line)
 *   body
 * @param {string} body - The URL-encoded body string
 * @param {Object} headers - The request headers object
 */
function savePayloadToFile(body, headers) {
    const requestLine = `POST ${new URL(GITHUB.EDUCATION_SUBMIT).pathname} HTTP/1.1`;

    // Build header lines
    const headerLines = Object.entries(headers)
        .map(([key, value]) => `${key}: ${value}`)
        .join('\r\n');

    // Add Content-Length header
    const contentLength = `Content-Length: ${Buffer.byteLength(body, 'utf8')}`;

    // Combine: request line + headers + Content-Length + blank line + body
    const rawText = `${requestLine}\r\n${headerLines}\r\n${contentLength}\r\n\r\n${body}`;

    fs.writeFileSync(PATHS.PAYLOAD_TXT, rawText, 'utf8');
    console.log(`💾 Payload saved as raw HTTP text to: ${PATHS.PAYLOAD_TXT}`);
}

/**
 * Load payload and headers from payload.txt (raw HTTP text format).
 * @returns {{ body: string, headers: Object }|null} Loaded payload data or null if file not found
 */
function loadPayloadFromFile() {
    if (!fs.existsSync(PATHS.PAYLOAD_TXT)) {
        console.error("❌ payload.txt not found. Cannot resubmit.");
        return null;
    }
    try {
        const raw = fs.readFileSync(PATHS.PAYLOAD_TXT, 'utf8');

        // Split by double CRLF (or double LF) to separate headers from body
        const separatorIdx = raw.indexOf('\r\n\r\n');
        const altSeparatorIdx = raw.indexOf('\n\n');
        let headerPart, body;

        if (separatorIdx !== -1) {
            headerPart = raw.substring(0, separatorIdx);
            body = raw.substring(separatorIdx + 4);
        } else if (altSeparatorIdx !== -1) {
            headerPart = raw.substring(0, altSeparatorIdx);
            body = raw.substring(altSeparatorIdx + 2);
        } else {
            console.error("❌ payload.txt format invalid: no header/body separator found.");
            return null;
        }

        // Parse header lines (skip request line, e.g. "POST ... HTTP/1.1")
        const headerLines = headerPart.split(/\r?\n/);
        const headers = {};
        for (let i = 0; i < headerLines.length; i++) {
            const line = headerLines[i];
            // Skip the request line (e.g. "POST /path HTTP/1.1")
            if (i === 0 && /^(GET|POST|PUT|DELETE|PATCH)\s/i.test(line)) continue;
            // Skip Content-Length (axios will recalculate)
            if (/^Content-Length:/i.test(line)) continue;

            const colonIdx = line.indexOf(':');
            if (colonIdx > 0) {
                const key = line.substring(0, colonIdx).trim();
                const value = line.substring(colonIdx + 1).trim();
                headers[key] = value;
            }
        }

        if (!body || Object.keys(headers).length === 0) {
            console.error("❌ payload.txt is missing body or headers.");
            return null;
        }

        console.log(`📂 Loaded payload from: ${PATHS.PAYLOAD_TXT}`);
        return { body, headers };
    } catch (err) {
        console.error("❌ Error reading payload.txt:", err.message);
        return null;
    }
}

/**
 * Get the current public IP address using free geolocation APIs.
 * Uses the same providers as SchoolFetcher.getIpCoordinates().
 * @returns {string|null} Current IP address or null if all providers fail
 */
async function getCurrentIp() {
    const providers = [
        { name: 'ipwho.is', url: 'https://ipwho.is/', getIp: (d) => d.success ? d.ip : null },
        { name: 'ip-api.com', url: 'http://ip-api.com/json/?fields=query,status', getIp: (d) => d.status === 'success' ? d.query : null },
        { name: 'ipapi.co', url: 'https://ipapi.co/json/', getIp: (d) => d.error ? null : d.ip },
    ];

    for (const provider of providers) {
        try {
            const res = await axios.get(provider.url, { timeout: 10000 });
            const ip = provider.getIp(res.data);
            if (ip) {
                console.log(`🌐 Current IP: ${ip} (via ${provider.name})`);
                return ip;
            }
        } catch (e) {
            // Try next provider
        }
    }
    console.error("⚠️ Could not detect current IP. Will use all schools.");
    return null;
}

/**
 * Filter schools from data-sekolah.json by matching IP address.
 * @param {Array} schools - Full array of schools from data-sekolah.json
 * @param {string|null} currentIp - Current IP address to match
 * @returns {Array} Filtered schools (or all if no IP match / currentIp is null)
 */
function filterSchoolsByIp(schools, currentIp) {
    if (!currentIp) return schools;

    const matched = schools.filter(s => s.ip_address === currentIp);
    if (matched.length > 0) {
        console.log(`🏫 Found ${matched.length}/${schools.length} school(s) matching IP ${currentIp}`);
        return matched;
    }

    console.log(`⚠️ No schools match IP ${currentIp}. Using all ${schools.length} school(s).`);
    return schools;
}

/**
 * Get the next school index from school-index.json (rotation: 0 → 1 → ... → n → 0).
 * Resets to 0 if IP has changed or index exceeds total schools.
 * @param {number} totalSchools - Total number of available schools
 * @param {string|null} currentIp - Current IP address
 * @returns {number} The school index to use
 */
function getNextSchoolIndex(totalSchools, currentIp) {
    let indexData = { currentIndex: 0, lastIp: null, lastSchoolId: null, updatedAt: null };

    // Read existing index file
    if (fs.existsSync(PATHS.SCHOOL_INDEX)) {
        try {
            indexData = JSON.parse(fs.readFileSync(PATHS.SCHOOL_INDEX, 'utf8'));
        } catch (e) {
            console.log("⚠️ school-index.json corrupted, resetting to 0.");
        }
    }

    // Reset if IP changed (different set of schools)
    if (currentIp && indexData.lastIp && indexData.lastIp !== currentIp) {
        console.log(`🔄 IP changed (${indexData.lastIp} → ${currentIp}). Resetting school index to 0.`);
        indexData.currentIndex = 0;
    }

    // Wrap around if index exceeds available schools
    if (indexData.currentIndex >= totalSchools) {
        console.log(`🔄 All ${totalSchools} school(s) used. Cycling back to index 0.`);
        indexData.currentIndex = 0;
    }

    return indexData.currentIndex;
}

/**
 * Save the next school index to school-index.json after a submission.
 * @param {number} usedIndex - The index that was just used
 * @param {number} totalSchools - Total number of available schools
 * @param {string|null} currentIp - Current IP address
 * @param {string} schoolId - ID of the school that was used
 */
function saveNextSchoolIndex(usedIndex, totalSchools, currentIp, schoolId) {
    const nextIndex = (usedIndex + 1) % totalSchools;
    const data = {
        currentIndex: nextIndex,
        lastIp: currentIp,
        lastSchoolId: schoolId,
        updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(PATHS.SCHOOL_INDEX, JSON.stringify(data, null, 2), 'utf8');
    console.log(`💾 Next school index saved: ${nextIndex}/${totalSchools - 1} → school-index.json`);
}

/**
 * Submit the education application to GitHub.
 * Automatically detects current IP, filters schools, and rotates index.
 * @param {Object} ua - User-Agent object from generateUA()
 * @returns {{ status: number, payload: string, headers: Object, school: Object, schoolIndex: number }|undefined}
 */
async function submitApplication(ua) {
    try {
        console.log("🚀 Starting application submission...");
        console.log(`🕵️ Using Chrome v${ua.chromeVersion}`);

        // 1. Load user session data
        const userData = readUserJson();
        if (!userData.cookies) throw new Error("user.json not found or cookies missing");

        // 2. Detect current IP
        const currentIp = await getCurrentIp();

        // 3. Load school data & filter by IP
        if (!fs.existsSync(PATHS.SEKOLAH_JSON)) throw new Error("data-sekolah.json not found");
        const allSchools = JSON.parse(fs.readFileSync(PATHS.SEKOLAH_JSON, 'utf8'));
        const filteredSchools = filterSchoolsByIp(allSchools, currentIp);

        // 4. Get next school index (rotation)
        const idx = getNextSchoolIndex(filteredSchools.length, currentIp);
        const targetSchool = filteredSchools[idx];
        console.log(`🏫 Selected School [${idx}/${filteredSchools.length - 1}]: ${targetSchool.nama_sekolah} (ID: ${targetSchool.id})`);

        // 3. Generate randomized coordinates near the school
        const lat = parseFloat(targetSchool.lat);
        const lon = parseFloat(targetSchool.long);
        const radius = 50;
        const coordResult = generateOffsetWithMath(lat, lon, radius);

        console.log(`\n========================================`);
        console.log(`📍 TARGET SCHOOL: ${targetSchool.nama_sekolah}`);
        console.log(`📍 SCHOOL COORDS: ${targetSchool.lat}, ${targetSchool.long}`);
        console.log(`📍 GENERATED OFFSET COORDS: ${coordResult.lat}, ${coordResult.lon}`);
        console.log(`📍 OFFSET DISTANCE: ${coordResult.info.jarakGeserMeter} meters`);
        console.log(`========================================\n`);

        // 4. Generate student ID card
        console.log("💳 Generating Student Card...");
        const cardPath = await generateCard(ua);
        console.log(`✅ Card generated at: ${cardPath}`);

        // 5. Encode image as base64 payload
        console.log("🔐 Encoding Image for Payload...");
        const photoProof = await generateStrictPayload(cardPath);

        // Helper: URL-encode with space-to-plus replacement
        const encodeValue = (str) => encodeURIComponent(str).replace(/%20/g, '+');

        // 6. Build form body (URL-encoded parameters)
        const commonParams = [
            `authenticity_token=${encodeValue(userData.authenticity_token)}`,
            `dev_pack_form%5Bproof_type%5D=1.+Dated+school+ID+-+Good`,
            `dev_pack_form%5Bphoto_proof%5D=${photoProof}`,
            `dev_pack_form%5Bapplication_type%5D=student`,
            `dev_pack_form%5Bbrowser_location%5D=`,
            `dev_pack_form%5Bcamera_required%5D=true`,
            `dev_pack_form%5Bemail_domains%5D=%5B%5D`,
            `dev_pack_form%5Bform_variant%5D=initial_form`,
            `dev_pack_form%5Blatitude%5D=${coordResult.lat}`,
            `dev_pack_form%5Blocation_shared%5D=true`,
            `dev_pack_form%5Blongitude%5D=${coordResult.lon}`,
            `dev_pack_form%5Bnew_school%5D=false`,
            `dev_pack_form%5Boverride_distance_limit%5D=false`,
            `dev_pack_form%5Bschool_email%5D=${encodeValue(userData.user_email || '')}`,
            `dev_pack_form%5Bschool_name%5D=${encodeValue(targetSchool.nama_sekolah)}`,
            `dev_pack_form%5Bselected_school_id%5D=${targetSchool.id}`,
            `dev_pack_form%5Btwo_factor_required%5D=false`,
            `dev_pack_form%5Buser_too_far_from_school%5D=false`,
            `dev_pack_form%5Butm_content%5D=`,
            `dev_pack_form%5Butm_source%5D=`,
            `dev_pack_form%5Bform_variant%5D=upload_proof_form`,
            `submit=Submit+Application`
        ];

        const bodyString = commonParams.join('&');

        // 7. Build headers
        const requestHeaders = {
            ...buildFormHeaders(ua, userData.cookies),
            'X-GitHub-Client-Version': 'd7bfc78137af9a4828305e52ab993fce981d7085',
        };

        // 8. Save payload + headers to payload.txt as JSON (for inspection & resubmit)
        savePayloadToFile(bodyString, requestHeaders);

        // 9. Submit POST request to GitHub
        console.log("📤 Sending POST request to GitHub...");

        const axiosConfig = {
            method: 'POST',
            url: GITHUB.EDUCATION_SUBMIT,
            headers: requestHeaders,
            data: bodyString,
            maxRedirects: 0,               // Don't auto-redirect, capture raw response
            validateStatus: (s) => true,    // Accept all status codes (302, 422, etc.)
            timeout: 30000
        };

        const response = await axios(axiosConfig);

        console.log(`\n========================================`);
        console.log(`📩 Response Status: ${response.status} ${response.statusText}`);
        console.log(`========================================`);

        // Log important response headers
        const importantHeaders = ['location', 'set-cookie', 'content-type', 'x-request-id'];
        importantHeaders.forEach(h => {
            if (response.headers[h]) {
                console.log(`  ${h}: ${typeof response.headers[h] === 'object' ? JSON.stringify(response.headers[h]) : response.headers[h]}`);
            }
        });

        // 10. Save response to HTML for inspection
        saveResultHtml(response, PATHS.RESULT_HTML);
        console.log(`\n✅ Response saved to: ${PATHS.RESULT_HTML}`);

        // Status interpretation
        if (response.status === 200) {
            console.log("🎉 Status 200 — Response received. Check result.html for details.");
            // Save next school index only on success
            saveNextSchoolIndex(idx, filteredSchools.length, currentIp, targetSchool.id);
        } else if (response.status === 302) {
            console.log(`🔄 Redirect to: ${response.headers['location'] || 'unknown'}`);
            // Save next school index on redirect (usually means success)
            saveNextSchoolIndex(idx, filteredSchools.length, currentIp, targetSchool.id);
        } else if (response.status === 422) {
            console.log("⚠️  Status 422 — Unprocessable Entity. Token/session may be expired or form error.");
            console.log("⏭️  School index NOT advanced (submission failed).");
        } else if (response.status === 403) {
            console.log("🚫 Status 403 — Forbidden. Cookie/session may be invalid.");
            console.log("⏭️  School index NOT advanced (submission failed).");
        } else {
            console.log(`ℹ️  Status ${response.status}. Check result.html for response details.`);
        }

        // Return status (payload is now saved to file)
        return {
            status: response.status,
            payload: bodyString,
            headers: requestHeaders,
            school: targetSchool,
            schoolIndex: idx,
        };

    } catch (error) {
        console.error("❌ Error:", error.message);

        // Save error response if available
        if (error.response) {
            saveResultHtml(error.response, PATHS.RESULT_HTML);
            console.log(`📄 Error response saved to: ${PATHS.RESULT_HTML}`);
        }
        return null;
    }
}

/**
 * Resubmit the application by reading payload + headers from payload.txt.
 * Can also accept optional overrides from memory (backward compatible).
 * @param {string} [savedPayload] - Optional: body string override (if not provided, reads from file)
 * @param {Object} [savedHeaders] - Optional: headers override (if not provided, reads from file)
 * @returns {number|undefined} HTTP status code
 */
async function resubmitApplication(savedPayload, savedHeaders) {
    try {
        let body = savedPayload;
        let headers = savedHeaders;

        // If no payload/headers passed, load from payload.txt
        if (!body || !headers) {
            console.log("📂 Loading payload from payload.txt...");
            const loaded = loadPayloadFromFile();
            if (!loaded) return null;
            body = loaded.body;
            headers = loaded.headers;
        } else {
            console.log("📦 Using payload from memory.");
        }

        console.log("📤 Resending payload to GitHub...");

        const response = await axios({
            method: 'POST',
            url: GITHUB.EDUCATION_SUBMIT,
            headers: headers,
            data: body,
            maxRedirects: 0,
            validateStatus: (s) => true,
            timeout: 30000
        });

        console.log(`\n========================================`);
        console.log(`📩 Resubmit Response Status: ${response.status} ${response.statusText}`);
        console.log(`========================================`);

        saveResultHtml(response, PATHS.RESULT_HTML);
        console.log(`✅ Response saved to: ${PATHS.RESULT_HTML}`);

        return response.status;

    } catch (error) {
        console.error("❌ Resubmit error:", error.message);
        if (error.response) {
            saveResultHtml(error.response, PATHS.RESULT_HTML);
        }
        return null;
    }
}

module.exports = { submitApplication, resubmitApplication, loadPayloadFromFile };
