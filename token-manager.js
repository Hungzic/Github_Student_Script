/**
 * token-manager.js — GitHub Authentication Token Manager
 * 
 * Handles the multi-step process of obtaining and refreshing
 * authenticity tokens, cookies, and email from GitHub Education pages.
 * 
 * Steps:
 *   1. GET /settings/education/benefits → initial token + cookies
 *   2. GET /settings/education/developer_pack_applications/new → fresh token
 *   3. GET /settings/emails → primary email
 *   4. POST /settings/education/developer_pack_applications → final token via form check
 */

const axios = require('axios');
const cheerio = require('cheerio');
const { readUserJson, writeUserJson, updateCookies } = require('./lib/session');
const { GITHUB } = require('./lib/config');
const { buildBaseHeaders, buildNavigateHeaders, buildFormHeaders } = require('./lib/github-headers');
const { generateUA } = require('./user-agent');

// --- Step Functions ---

/**
 * Step 1: Fetch education benefits page to get initial token and cookies.
 */
async function step1_GetBenefits(ua) {
    console.log('\n--- Step 1: GET /settings/education/benefits ---');
    let userData = readUserJson();

    const config = {
        headers: {
            ...buildBaseHeaders(ua, userData.cookies),
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
            'Referer': 'https://github.com/education',
        }
    };

    try {
        const response = await axios.get(GITHUB.EDUCATION_BENEFITS, config);
        console.log('  Status:', response.status);

        // Merge new cookies from response
        if (response.headers['set-cookie']) {
            userData.cookies = updateCookies(userData.cookies, response.headers['set-cookie']);
            console.log('  Cookies retrieved and merged.');
        }

        // Parse HTML for token
        const $ = cheerio.load(response.data);

        let token = $('#custom-scopes-dialog-form input[name="authenticity_token"]').val();
        if (!token) token = $('input[name="authenticity_token"]').first().val();

        if (token) {
            console.log('  Token found:', token.substring(0, 15) + '...');
            userData.authenticity_token = token;
        } else {
            console.warn('  [WARN] authenticity_token not found in Step 1.');
        }

        // Extract user login from meta tag
        const userLogin = $('meta[name="user-login"]').attr('content');
        if (userLogin) {
            console.log('  User Login found:', userLogin);
            userData.user_login = userLogin;
        }

        writeUserJson(userData);
        return userData;

    } catch (error) {
        console.error('  Step 1 Error:', error.message);
        throw error;
    }
}

/**
 * Step 2: Fetch the new application form page to get a fresh authenticity token.
 */
async function step2_GetNewAppForm(ua) {
    console.log('\n--- Step 2: GET /settings/education/developer_pack_applications/new ---');
    let userData = readUserJson();

    const config = {
        headers: {
            ...buildBaseHeaders(ua, userData.cookies),
            'Accept': 'text/html, application/xhtml+xml',
            'Referer': GITHUB.EDUCATION_BENEFITS,
        },
        validateStatus: status => status >= 200 && status < 400,
        maxRedirects: 0
    };

    try {
        const response = await axios.get(GITHUB.EDUCATION_NEW_APP, config);
        console.log('  Status:', response.status);

        // Merge new cookies
        if (response.headers['set-cookie']) {
            userData.cookies = updateCookies(userData.cookies, response.headers['set-cookie']);
            console.log('  Cookies retrieved and merged.');
        }

        // Extract token via regex (hidden input field)
        const html = response.data;
        const authTokenMatch = html.match(/<input type="hidden" name="authenticity_token" value="([^"]+)"/);

        if (authTokenMatch && authTokenMatch[1]) {
            console.log('  Token found:', authTokenMatch[1].substring(0, 15) + '...');
            userData.authenticity_token = authTokenMatch[1];
        } else {
            // On 302 redirect, body may not contain token — cookies are still captured
            if (response.status !== 302) {
                console.warn('  [WARN] authenticity_token not found in Step 2.');
            }
        }

        writeUserJson(userData);
        return userData;

    } catch (error) {
        console.error('  Step 2 Error:', error.message);
        throw error;
    }
}

/**
 * Step 3: Fetch the emails settings page to extract the primary email address.
 */
async function step3_GetEmail(ua) {
    console.log('\n--- Step 3: GET /settings/emails ---');
    let userData = readUserJson();

    const config = {
        headers: buildNavigateHeaders(ua, userData.cookies, GITHUB.EDUCATION_BENEFITS),
    };

    try {
        const response = await axios.get(GITHUB.EMAILS, config);
        console.log('  Status:', response.status);

        if (response.headers['set-cookie']) {
            userData.cookies = updateCookies(userData.cookies, response.headers['set-cookie']);
            console.log('  Cookies retrieved and merged.');
        }

        const $ = cheerio.load(response.data);

        // Find the span labeled "Primary" and extract the associated email text
        let primaryEmail = '';
        const primaryLabel = $('span.Label').filter((i, el) => $(el).text().trim() === 'Primary');

        if (primaryLabel.length > 0) {
            const labelsSpan = primaryLabel.closest('#labels');
            const parentSpan = labelsSpan.parent();

            primaryEmail = parentSpan.contents().filter(function () {
                return this.type === 'text';
            }).text().trim();

            if (primaryEmail) {
                console.log('  Primary Email found:', primaryEmail);
                userData.user_email = primaryEmail;
            }
        }

        if (!primaryEmail) {
            console.warn('  [WARN] Primary email not found.');
        }

        writeUserJson(userData);
        return userData;

    } catch (error) {
        console.error('  Step 3 Error:', error.message);
        throw error;
    }
}

/**
 * Step 4: POST form check to obtain the final authenticity token
 * needed for application submission.
 */
async function step4_PostCheck(ua) {
    console.log('\n--- Step 4: POST /settings/education/developer_pack_applications (form check) ---');
    let userData = readUserJson();

    if (!userData.authenticity_token) {
        console.warn('  [ABORT] No authenticity_token available for Step 4.');
        return;
    }

    // Build form parameters
    const params = new URLSearchParams();
    params.append('continue', 'Continue');
    params.append('authenticity_token', userData.authenticity_token);
    params.append('dev_pack_form[application_type]', 'student');
    params.append('dev_pack_form[school_name]', 'SMA Negeri 3 Depok');
    params.append('dev_pack_form[camera_required]', 'true');
    params.append('dev_pack_form[email_domains]', '[]');
    params.append('dev_pack_form[new_school]', 'false');
    params.append('dev_pack_form[override_distance_limit]', 'false');
    params.append('dev_pack_form[selected_school_id]', '60880');
    params.append('dev_pack_form[two_factor_required]', 'false');
    params.append('dev_pack_form[user_too_far_from_school]', 'false');
    params.append('dev_pack_form[school_email]', userData.user_email || '');
    params.append('dev_pack_form[latitude]', '-6.379602663857471');
    params.append('dev_pack_form[longitude]', '106.81114566652025');
    params.append('dev_pack_form[location_shared]', 'true');
    params.append('dev_pack_form[utm_source]', '');
    params.append('dev_pack_form[utm_content]', '');
    params.append('dev_pack_form[form_variant]', 'initial_form');
    params.append('dev_pack_form[browser_location]', '');

    const config = {
        headers: {
            ...buildFormHeaders(ua, userData.cookies),
            'X-GitHub-Client-Version': '123',
        }
    };

    try {
        const response = await axios.post(GITHUB.EDUCATION_SUBMIT, params, config);
        console.log('  Status:', response.status);

        // Update cookies from response
        if (response.headers['set-cookie']) {
            userData.cookies = updateCookies(userData.cookies, response.headers['set-cookie']);
            console.log('  Cookies updated.');
        }

        // Extract new token from response HTML
        const authTokenMatch = response.data.match(/name="authenticity_token"\s+value="([^"]+)"/);
        if (authTokenMatch && authTokenMatch[1]) {
            console.log('  Token found:', authTokenMatch[1].substring(0, 15) + '...');
            userData.authenticity_token = authTokenMatch[1];
        }

        writeUserJson(userData);

    } catch (error) {
        if (error.response) {
            console.error(`  Step 4 Error ${error.response.status}:`, error.response.statusText);
        } else {
            console.error('  Step 4 Error:', error.message);
        }
    }
}

// --- Standalone Runner ---

async function runWrapped() {
    try {
        const ua = generateUA({ platform: 'Windows' });
        console.log(`🕵️ Session UA: Chrome v${ua.chromeVersion}`);

        await step1_GetBenefits(ua);
        await step2_GetNewAppForm(ua);
        await step3_GetEmail(ua);
        await step4_PostCheck(ua);

        console.log('\nAll steps completed successfully.');
    } catch (err) {
        console.error('\nSequence failed:', err.message);
    }
}

// Only run when executed directly (not when required as module)
if (require.main === module) {
    runWrapped();
}

module.exports = {
    step1_GetBenefits,
    step2_GetNewAppForm,
    step3_GetEmail,
    step4_PostCheck
};
