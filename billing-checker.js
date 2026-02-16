/**
 * billing-checker.js — GitHub Billing Information Validator
 * 
 * Checks whether the user's billing/payment information is filled in
 * by scraping the GitHub billing settings page and parsing form fields.
 * 
 * Returns true if billing data exists, false if all fields are empty.
 */

const axios = require('axios');
const cheerio = require('cheerio');
const { readUserJson } = require('./lib/session');
const { GITHUB } = require('./lib/config');
const { buildFormHeaders } = require('./lib/github-headers');

/**
 * Extracts billing information from HTML form fields
 * @param {string} html - HTML content of the billing page
 * @returns {Object} Extracted billing data
 */
function parseBillingData(html) {
    const $ = cheerio.load(html);

    const firstName = $('#billing_contact_first_name').attr('value') || "";
    const lastName = $('#billing_contact_last_name').attr('value') || "";
    const address = $('#billing_contact_address1').attr('value') || "";
    const city = $('#billing_contact_city').attr('value') || "";

    // Country: try selected option first, then fallback to value
    const countryVal = $('#billing_contact_country_code option[selected]').val() || $('#billing_contact_country_code').val() || "";
    const country = (countryVal === "") ? "" : countryVal;

    // Region: try input value, then selected option
    let region = $('#billing_contact_region').val() || "";
    if (!region) {
        region = $('select#billing_contact_region option[selected]').val() || "";
    }

    const postalZip = $('#billing_contact_postal_code').attr('value') || "";

    return { firstName, lastName, address, city, country, region, postalZip };
}

/**
 * Checks if all billing fields are empty
 * @param {Object} data - Billing data object
 * @returns {boolean} True if all fields are empty
 */
function areAllFieldsEmpty(data) {
    return (
        !data.firstName &&
        !data.lastName &&
        !data.address &&
        !data.city &&
        !data.country &&
        !data.region &&
        !data.postalZip
    );
}

/**
 * Main function: check if billing information is filled
 * @param {Object} ua - User-Agent object from generateUA()
 * @returns {boolean} True if billing data exists
 */
async function checkBillingInformation(ua) {
    // 1. Load user session
    const userData = readUserJson();
    if (!userData || !userData.cookies) {
        console.error("❌ Missing user data or cookies.");
        return false;
    }

    // 2. Build request config
    const config = {
        headers: buildFormHeaders(ua, userData.cookies, {
            turboFrame: 'settings-frame',
            referer: 'https://github.com/settings/security',
            accept: 'text/html, application/xhtml+xml',
        }),
    };

    try {
        console.log("🌐 Fetching billing information...");
        const response = await axios.get(GITHUB.BILLING, config);
        const html = response.data;

        // 3. Parse form fields
        const billingData = parseBillingData(html);

        console.log("--- Extracted Billing Data ---");
        console.log(billingData);

        // 4. Validate
        if (areAllFieldsEmpty(billingData)) {
            console.log("⚠️ Result: FALSE (All fields are empty)");
            return false;
        } else {
            console.log("✅ Result: TRUE (Found billing data)");
            return true;
        }

    } catch (error) {
        console.error("❌ Error performing request:", error.response ? `${error.response.status} ${error.response.statusText}` : error.message);
        return false;
    }
}

module.exports = checkBillingInformation;
