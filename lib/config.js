/**
 * config.js — Centralized Configuration
 * 
 * Single source of truth for all paths, URLs, and constants.
 * Change settings here instead of editing individual files.
 */

const path = require('path');

const ROOT_DIR = path.join(__dirname, '..');

module.exports = {
    ROOT_DIR,

    // File paths
    PATHS: {
        USER_JSON: path.join(ROOT_DIR, 'user.json'),
        SEKOLAH_JSON: path.join(ROOT_DIR, 'data-sekolah.json'),
        TEMPLATE: path.join(ROOT_DIR, 'template_v3.html'),
        CSV_NAMES: path.join(ROOT_DIR, 'indonesian-names.csv'),
        RESULT_HTML: path.join(ROOT_DIR, 'result.html'),
        DEBUG_HTML: path.join(ROOT_DIR, 'debug.html'),
        PAYLOAD_TXT: path.join(ROOT_DIR, 'payload.txt'),
        LOG_JSON: path.join(ROOT_DIR, 'log.json'),
        SCHOOL_INDEX: path.join(ROOT_DIR, 'school-index.json'),
        OUTPUT_DIR: path.join(ROOT_DIR, 'hasil_generate'),
    },

    // GitHub URLs
    GITHUB: {
        BASE: 'https://github.com',
        BILLING: 'https://github.com/settings/billing/payment_information',
        PROFILE_SETTINGS: 'https://github.com/settings/profile',
        EMAILS: 'https://github.com/settings/emails',
        EDUCATION_BENEFITS: 'https://github.com/settings/education/benefits?locale=en-US',
        EDUCATION_NEW_APP: 'https://github.com/settings/education/developer_pack_applications/new',
        EDUCATION_SUBMIT: 'https://github.com/settings/education/developer_pack_applications',
        EDUCATION_SCHOOLS: 'https://github.com/settings/education/developer_pack_applications/schools',
        CONTACT: 'https://github.com/account/contact',
    },

    // School search settings
    SCHOOL: {
        // Search radius in km from IP location
        RADIUS_KM: 10, // Updated default to larger area since we step through it
        RADIUS_STEP_KM: 5, // Step size for annulus search

        // Overpass API servers (tried in order, fallback if one fails)
        OVERPASS_SERVERS: [
            'https://overpass.kumi.systems/api/interpreter',
            'https://overpass-api.de/api/interpreter',
            'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
        ],
    },

    // Card generation
    CARD: {
        // Ensure that the path to chrome is correct
        CHROME_PATH: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        VIEWPORT: { width: 1011, height: 638, deviceScaleFactor: 2 },
        NIS_PREFIX: '24',
        NISN_PREFIX: '00',
        DEFAULT_LOCATION: 'Jakarta, 2024',
    },

    // Camera / image encoding settings
    CAMERA: {
        DEVICE_LABEL: 'Integrated Camera (5000:200b)',
        FILENAME: 'camera.jpg',
        MIME_TYPE: 'image/jpeg',
    },
};
