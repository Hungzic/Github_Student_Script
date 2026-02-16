/**
 * billing-updater.js — GitHub Billing Information Updater
 * 
 * Generates a random Indonesian identity (name + address) and submits it
 * as billing/payment information to GitHub. Used to fill in empty billing
 * fields required for the education application.
 * 
 * Flow:
 *   1. Generate random identity data (name from CSV, address from web)
 *   2. GET billing page → scrape authenticity_token
 *   3. POST billing form with random data
 */

const axios = require('axios');
const cheerio = require('cheerio');
const fs = require('fs');
const RandomPersonGenerator = require('./random-identity');
const { readUserJson } = require('./lib/session');
const { GITHUB, PATHS } = require('./lib/config');
const { buildNavigateHeaders, buildFormHeaders } = require('./lib/github-headers');

/**
 * Update billing/payment information with randomly generated identity data.
 * @param {Object} ua - User-Agent object from generateUA()
 */
async function updatePaymentInformation(ua) {

    const userData = readUserJson();
    if (!userData || !userData.cookies) {
        console.error(' [x] Failed to read user.json or cookies are empty.');
        return;
    }

    const cookieHeader = userData.cookies;
    const targetUser = userData.user_login;

    console.log(' [1] Starting request for user:', targetUser);

    // Generate random identity
    console.log(' [1.5] Generating random identity data...');
    let fakeData;
    try {
        fakeData = await RandomPersonGenerator.getRandomPerson();
        console.log('     ---------------------------------------');
        console.log('     Name    :', fakeData.Name);
        console.log('     Address :', fakeData.Address);
        console.log('     Zip     :', fakeData.Zip);
        console.log('     City    :', fakeData.City);
        console.log('     ---------------------------------------');
    } catch (err) {
        console.error(' [x] Failed to generate random data:', err.message);
        return;
    }

    // Split first and last name
    const nameParts = fakeData.Name.split(' ');
    const firstName = nameParts[0];
    const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : '.';

    const getHeaders = buildNavigateHeaders(ua, cookieHeader, GITHUB.BILLING);

    let scrapedToken = '';

    // --- Phase 2: GET billing page to scrape token ---
    try {
        const response = await axios.get(GITHUB.BILLING, {
            headers: getHeaders,
            validateStatus: status => status >= 200 && status < 400
        });

        // Save HTML for debugging
        fs.writeFileSync(PATHS.DEBUG_HTML, response.data);

        const $ = cheerio.load(response.data);
        const pageTitle = $('title').text().trim();

        // Check for sudo/password confirmation mode
        if (pageTitle.includes("Confirm password") || pageTitle.includes("Sign in")) {
            console.error(" [x] FAILED: GitHub is requesting login/password confirmation (Sudo Mode).");
            return;
        }

        // Find token: try form ID selector first, then fallback to action URL
        const formIdSelector = `#billing-settings-name-address-form-${targetUser}`;
        scrapedToken = $(`${formIdSelector} input[name="authenticity_token"]`).val();

        if (!scrapedToken) {
            scrapedToken = $('form[action="/account/contact"] input[name="authenticity_token"]').val();
        }

        if (!scrapedToken) {
            console.error(' [x] Token not found. Check "debug.html" for the raw page.');
            return;
        }

        console.log(' [✓] Token successfully retrieved.');

    } catch (error) {
        console.error(' [x] Error during GET request:', error.message);
        return;
    }

    // --- Phase 3: POST billing data ---
    const formData = new URLSearchParams();

    // Authentication token
    formData.append('authenticity_token', scrapedToken);

    // Random identity data
    formData.append('billing_contact[first_name]', firstName);
    formData.append('billing_contact[last_name]', lastName);
    formData.append('billing_contact[address1]', fakeData.Address);
    formData.append('billing_contact[address2]', '');
    formData.append('billing_contact[city]', fakeData.City);
    formData.append('billing_contact[country_code]', 'ID');  // Indonesia
    formData.append('billing_contact[region]', fakeData.Proviency);
    formData.append('billing_contact[postal_code]', fakeData.Zip);
    formData.append('vat_code', '');

    // Required hidden parameters
    formData.append('form_loaded_from', 'BILLING_SETTINGS');
    formData.append('target', 'user');
    formData.append('user_id', targetUser);
    formData.append('contact_type', 'billing');
    formData.append('return_to', '/settings/billing/payment_information');
    formData.append('submit', 'Save billing information');

    const postHeaders = buildFormHeaders(ua, cookieHeader, {
        turboFrame: 'settings-frame',
        referer: GITHUB.BILLING,
    });

    try {
        console.log(' [3] Sending billing data to GitHub...');
        const postResponse = await axios.post(GITHUB.CONTACT, formData.toString(), {
            headers: postHeaders,
            validateStatus: status => status >= 200 && status < 400
        });

        if (postResponse.status === 200 || postResponse.status === 302) {
            console.log(' [✓] SUCCESS: Billing information has been submitted.');
        } else {
            console.log(` [!] Warning: Status ${postResponse.status}.`);
        }

    } catch (error) {
        if (error.response) {
            console.error(` [x] Error ${error.response.status}: ${error.response.statusText}`);
        } else {
            console.error(' [x] Error:', error.message);
        }
    }
}

module.exports = updatePaymentInformation;
