/**
 * result-checker.js — Application Result Polling
 * 
 * Polls the GitHub Education benefits page to check application status.
 * 
 * Logic:
 *   - If "Pending" found  → keep polling (still processing)
 *   - If "Approved" found → stop, return 'approved'
 *   - If no Pending & no Approved → return 'denied'
 */

const axios = require('axios');
const cheerio = require('cheerio');
const { readUserJson } = require('./lib/session');
const { buildNavigateHeaders } = require('./lib/github-headers');
const { GITHUB } = require('./lib/config');

/**
 * Check the application result once.
 * @param {Object} ua - User-Agent object
 * @returns {Promise<{status: 'approved'|'denied'|'pending', reason?: string}>} Current status and reason
 */
async function checkResult(ua) {
    try {
        const userData = readUserJson();
        const cookies = userData.cookies;

        const config = {
            method: 'get',
            url: 'https://github.com/settings/education/benefits?locale=en-US',
            headers: {
                'Host': 'github.com',
                'Connection': 'keep-alive',
                'Cache-Control': 'max-age=0',
                'sec-ch-ua': '"Not(A:Brand";v="8", "Chromium";v="144", "Google Chrome";v="144"',
                'sec-ch-ua-mobile': '?0',
                'sec-ch-ua-platform': '"Windows"',
                'Upgrade-Insecure-Requests': '1',
                'User-Agent': ua, // Use the passed UA
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
                'Sec-Fetch-Site': 'same-origin',
                'Sec-Fetch-Mode': 'navigate',
                'Sec-Fetch-User': '?1',
                'Sec-Fetch-Dest': 'document',
                'Referer': 'https://github.com/education',
                'Accept-Encoding': 'gzip, deflate, br, zstd',
                'Accept-Language': 'en-US,en;q=0.9',
                'Cookie': cookies
            }
        };

        // console.log('Fetching education benefits page...');
        const response = await axios.request(config);

        const $ = cheerio.load(response.data);

        // Check for "Approved"
        let hasApproved = false;
        $('span.text-bold.f6').each((i, el) => {
            if ($(el).text().trim().toLowerCase() === 'approved') {
                hasApproved = true;
            }
        });

        if (hasApproved) {
            return { status: 'approved' };
        }

        // Check for "Pending" FIRST
        if ($('body').text().toLowerCase().includes('pending')) {
            return { status: 'pending' };
        }

        // Check for specific rejection using the new logic
        let deniedCount = 0;
        let topMetadataUrl = null;

        $('summary').each((i, el) => {
            const deniedSpan = $(el).find('span.my-1.col-3.px-3.d-inline-block.text-bold.f6');
            if (deniedSpan.length > 0 && deniedSpan.text().trim() === 'Denied') {
                deniedCount++;
                if (!topMetadataUrl) {
                    const detailsElement = $(el).parent();
                    const includeFragment = detailsElement.find('include-fragment');
                    const src = includeFragment.attr('src');
                    if (src) {
                        topMetadataUrl = src;
                    }
                }
            }
        });

        if (topMetadataUrl) {
            // console.log(`Topmost Denied Metadata URL found: ${topMetadataUrl}`);
            const metadataUrl = `https://github.com${topMetadataUrl}`;

            const metadataConfig = {
                ...config,
                url: metadataUrl,
                headers: {
                    ...config.headers,
                    'X-Requested-With': 'XMLHttpRequest',
                    'Referer': 'https://github.com/settings/education/benefits?locale=en-US'
                }
            };

            const metadataResponse = await axios.request(metadataConfig);
            const $meta = cheerio.load(metadataResponse.data);
            const reasonText = $meta('.markdown-body.f5').text().trim();

            if (reasonText) {
                return { status: 'denied', reason: reasonText };
            }
        }

        // If we found denied items but couldn't extract a reason
        if (deniedCount > 0) {
            return { status: 'denied', reason: "Denied (Could not fetch specific reason details)" };
        }

        // If neither Approved, Denied (detected), nor Pending... check strictly for Flash error
        const flashError = $('.flash.flash-error').first().text().trim();
        if (flashError) {
            // This catches the "You can't perform that action" if it's the ONLY thing that appears
            return { status: 'denied', reason: flashError };
        }

        return { status: 'denied', reason: 'Unknown status' }; // Explicitly return denied if we can't determine success/pending

    } catch (error) {
        console.error("  ⚠️ Poll error:", error.message);
        return { status: 'pending' };
    }
}

/**
 * Poll for result at a fixed interval until approved, denied, or timeout.
 * @param {Object} ua - User-Agent object
 * @param {number} [intervalMs=5000] - Polling interval in ms
 * @param {number} [maxMs=600000] - Maximum polling duration in ms (default 10 min)
 * @returns {'approved'|'denied'|'timeout'} Final status
 */
async function pollResult(ua, intervalMs = 5000, maxMs = 600000, initialDelayMs = 10000) {
    const startTime = Date.now();
    const maxChecks = Math.floor(maxMs / intervalMs);
    let checkCount = 0;

    console.log(`\n🔄 Waiting ${initialDelayMs / 1000}s before first check, then polling every ${intervalMs / 1000}s (max ${maxMs / 1000}s)...\n`);

    // Wait before first check to give GitHub time to process
    await new Promise(resolve => setTimeout(resolve, initialDelayMs));

    while (checkCount < maxChecks) {
        checkCount++;
        const elapsed = Math.round((Date.now() - startTime) / 1000);
        process.stdout.write(`  [${elapsed}s] Check #${checkCount}...`);

        const result = await checkResult(ua);
        const status = result.status; // Extract status property

        if (status === 'approved') {
            console.log(` ✅ APPROVED!`);
            return 'approved';
        } else if (status === 'denied') {
            console.log(` ❌ DENIED`);
            console.log(`    ❗ Reason From Topmost: "${result.reason}"`);
            return 'denied';
        } else {
            // status === 'pending'
            console.log(` ⏳ Pending...`);
        }

        // Wait before next check (unless we've exceeded time)
        if (Date.now() - startTime + intervalMs > maxMs) {
            break;
        }
        await new Promise(resolve => setTimeout(resolve, intervalMs));
    }

    console.log(`\n⏰ Polling timed out after ${maxMs / 1000}s`);
    return 'timeout';
}

module.exports = { checkResult, pollResult };
