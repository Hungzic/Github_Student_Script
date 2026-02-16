/**
 * random-identity.js — Random Indonesian Identity Generator
 * 
 * Generates a random Indonesian name (from CSV) and a real Indonesian
 * address (from bestrandoms.com) for use in billing information.
 */

const fs = require('fs');
const axios = require('axios');
const cheerio = require('cheerio');
const path = require('path');
const { getUserAgent } = require('./user-agent');

// Name source: Indonesian names CSV file
const CSV_FILE_PATH = path.join(__dirname, 'indonesian-names.csv');

// Address source: bestrandoms.com random address generator
const URL_ADDRESS = 'https://www.bestrandoms.com/random-address-in-id?quantity=1';

const headers = {
    'User-Agent': getUserAgent(),
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
    'Referer': 'https://www.bestrandoms.com/',
    'Cookie': 's_cc=true; s_sq=%5B%5BB%5D%5D',
    'Connection': 'keep-alive'
};

class RandomPersonGenerator {
    /**
     * Generate a random Indonesian name by mixing first names and last names
     * from different random rows in the CSV file.
     * @returns {string} Uppercase full name (e.g., "BUDI SANTOSO")
     */
    static generateNameFromCSV() {
        try {
            const fileContent = fs.readFileSync(CSV_FILE_PATH, 'utf8');

            let lines = fileContent.trim().split('\n');
            // Skip header row if present
            if (lines[0].toLowerCase().includes('name,gender')) {
                lines.shift();
            }

            const fullNames = lines.map(line => line.split(',')[0].trim());

            // Pick random first name from one row
            const rowForFirst = fullNames[Math.floor(Math.random() * fullNames.length)];
            const firstName = rowForFirst.split(' ')[0];

            // Pick random last name from a different row
            const rowForSecond = fullNames[Math.floor(Math.random() * fullNames.length)];
            const partsSecond = rowForSecond.split(' ');
            const secondName = partsSecond.length > 1 ? partsSecond[1] : partsSecond[0];

            // Mix random first name with random last name
            return `${firstName} ${secondName}`.toUpperCase();

        } catch (error) {
            console.error("Error reading CSV file:", error.message)
            return "BUDI SANTOSO"; // Fallback name
        }
    }

    /**
     * Fetch a real Indonesian address from bestrandoms.com
     * @returns {{address: string, zip: string}} Address and zip code
     */
    static async getRealAddressData() {
        try {
            const response = await axios.get(URL_ADDRESS, { headers });
            const $ = cheerio.load(response.data);

            const getField = (label) => {
                const el = $('b').filter((i, e) => $(e).text().trim() === label);
                return el.parent().text().replace(label, '').trim();
            };

            const streetRaw = getField('Street:');
            const zipRaw = getField('Zip code:');

            if (!streetRaw || !zipRaw) {
                return { address: "Jalan Jendral Sudirman", zip: "10220" }; // Fallback
            }

            return {
                address: streetRaw,
                zip: zipRaw
            };
        } catch (error) {
            console.error("Error fetching address:", error.message);
            return { address: "Jalan Jendral Sudirman", zip: "10220" }; // Fallback
        }
    }

    /**
     * Generate a complete random person with name and address.
     * @returns {Promise<{Name: string, Address: string, Zip: string, State: string, Proviency: string, City: string}>}
     */
    static async getRandomPerson() {
        const finalName = this.generateNameFromCSV();
        const addressData = await this.getRealAddressData();

        return {
            Name: finalName,
            Address: addressData.address,
            Zip: addressData.zip,
            State: "Indonesia",
            Proviency: "Jakarta",
            City: "DKI Jakarta"
        };
    }
}

module.exports = RandomPersonGenerator;
