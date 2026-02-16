/**
 * profile-sync.js — GitHub Profile Name Synchronizer
 * 
 * Ensures the GitHub profile display name matches the billing name.
 * 
 * Flow:
 *   1. GET billing page → extract first + last name
 *   2. GET profile page → scrape authenticity_token from edit form
 *   3. POST profile update with the billing name
 */

const axios = require('axios');
const cheerio = require('cheerio');
const FormData = require('form-data');
const { readUserJson } = require('./lib/session');
const { GITHUB } = require('./lib/config');
const { buildNavigateHeaders } = require('./lib/github-headers');

/**
 * Sync profile display name with billing name.
 * @param {Object} ua - User-Agent object from generateUA()
 */
async function syncProfileNameFromBilling(ua) {
    // --- Phase 0: Load session data ---
    const userData = readUserJson();
    if (!userData.cookies || !userData.user_login) {
        console.error(' [x] Cookies or user_login is empty.');
        return;
    }

    const cookieHeader = userData.cookies;
    const targetUser = userData.user_login;

    const commonHeaders = buildNavigateHeaders(ua, cookieHeader);

    // --- Phase 1: GET billing name ---
    let fullNameToSet = "";

    try {
        console.log(' [1] Fetching name from billing information...');

        const billingResponse = await axios.get(GITHUB.BILLING, { headers: commonHeaders });
        const $billing = cheerio.load(billingResponse.data);

        const firstName = $billing('#billing_contact_first_name').val() || $billing('#billing_contact_first_name').attr('value') || "";
        const lastName = $billing('#billing_contact_last_name').val() || $billing('#billing_contact_last_name').attr('value') || "";

        if (!firstName && !lastName) {
            console.error(' [x] FAILED: First & last name in billing are EMPTY.');
            console.error('     Please run the billing updater script first.');
            return;
        }

        fullNameToSet = `${firstName} ${lastName}`.trim();
        console.log(` [i] Name found in billing: "${fullNameToSet}"`);

    } catch (error) {
        console.error(' [x] Error scraping billing page:', error.message);
        return;
    }

    // --- Phase 2: GET token from profile page ---
    let scrapedToken = '';
    const profileUrl = `${GITHUB.BASE}/${targetUser}`;

    try {
        console.log(' [2] Fetching token from profile page...');
        const profileResponse = await axios.get(profileUrl, { headers: commonHeaders });
        const $profile = cheerio.load(profileResponse.data);

        // Find the profile edit form
        const formSelector = `form.js-profile-editable-form[action="/users/${targetUser}"]`;
        scrapedToken = $profile(`${formSelector} input[name="authenticity_token"]`).val();

        if (!scrapedToken) {
            // Fallback: first token on the page
            scrapedToken = $profile('input[name="authenticity_token"]').first().val();
        }

        if (!scrapedToken) {
            console.error(' [x] FAILED: authenticity_token not found on profile page.');
            return;
        }
        console.log(' [✓] Profile token found.');

    } catch (error) {
        console.error(' [x] Error scraping profile page:', error.message);
        return;
    }

    // --- Phase 3: POST profile name update ---
    const postUrl = `${GITHUB.BASE}/users/${targetUser}`;

    // Build multipart form data
    const form = new FormData();
    form.append('_method', 'put');
    form.append('authenticity_token', scrapedToken);
    form.append('user[profile_name]', fullNameToSet);
    form.append('user[profile_bio]', '');
    form.append('user[profile_pronouns]', '');
    form.append('user[profile_company]', '');
    form.append('user[profile_location]', '');
    form.append('user[profile_local_time_zone_name]', '');
    form.append('user[profile_email]', '');
    form.append('user[profile_blog]', '');

    // Social accounts (generic empty slots)
    for (let i = 0; i < 4; i++) {
        form.append('user[profile_social_accounts][][key]', 'generic');
        form.append('user[profile_social_accounts][][url]', '');
    }

    const postHeaders = {
        ...commonHeaders,
        'Accept': 'text/html',
        'x-requested-with': 'XMLHttpRequest',
        'Referer': profileUrl,
        'Origin': 'https://github.com',
        'Sec-Fetch-Dest': 'empty',
        'Sec-Fetch-Mode': 'cors',
        ...form.getHeaders() // Required for multipart boundary
    };

    try {
        console.log(` [3] Sending profile update (Name: ${fullNameToSet})...`);
        const postResponse = await axios.post(postUrl, form, { headers: postHeaders });

        console.log('--------------------------------------------------');
        console.log(` Status Response: ${postResponse.status} ${postResponse.statusText}`);

        if (postResponse.status >= 200 && postResponse.status < 400) {
            console.log(` [✓] SUCCESS: Profile name synced with billing.`);
        } else {
            console.log(' [!] Check response status code.');
        }
        console.log('--------------------------------------------------');

    } catch (error) {
        if (error.response) {
            console.error(` [x] POST failed! Status: ${error.response.status}`);
        } else {
            console.error(' [x] Error:', error.message);
        }
    }
}

module.exports = syncProfileNameFromBilling;
