/**
 * profile-scraper.js — GitHub Billing Name Scraper
 * 
 * Scrapes the user's first and last name from the GitHub billing
 * payment information page. Returns the name in array format.
 */

const axios = require('axios');
const cheerio = require('cheerio');
const { readUserJson } = require('./lib/session');
const { GITHUB } = require('./lib/config');
const { buildNavigateHeaders } = require('./lib/github-headers');

class ProfileScraper {
    constructor() {
        this.userData = readUserJson();
    }

    /**
     * Fetch the billing name from GitHub payment information page.
     * @param {Object} ua - User-Agent object from generateUA()
     * @returns {Array<{name: string}>} Array containing the name object
     */
    async getName(ua) {
        if (!this.userData || !this.userData.user_login) {
            console.error('User data is invalid or incomplete.');
            return [];
        }

        // Use cookies from user.json (prefer 'cookies', fallback to 'Cookie')
        const cookie = this.userData.cookies || this.userData.Cookie;
        if (!cookie) {
            console.error('Cookie not found in user.json');
            return [];
        }

        const config = {
            headers: buildNavigateHeaders(ua, cookie, GITHUB.BILLING),
        };

        try {
            console.log(`Fetching name from Payment Information for: ${this.userData.user_login}...`);
            const response = await axios.get(GITHUB.BILLING, config);
            const $ = cheerio.load(response.data);

            const firstName = $('#billing_contact_first_name').attr('value') || "";
            const lastName = $('#billing_contact_last_name').attr('value') || "";

            let fullName = `${firstName} ${lastName}`.trim();

            return [
                { "name": fullName }
            ];

        } catch (error) {
            console.error('Error fetching profile name:', error.message);
            return [];
        }
    }
}

module.exports = ProfileScraper;
