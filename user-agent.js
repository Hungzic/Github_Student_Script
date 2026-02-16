/**
 * user-agent.js — Dynamic User-Agent Generator
 * 
 * Generates realistic, randomized Chrome User-Agent strings
 * along with matching sec-ch-ua headers for browser fingerprint consistency.
 * 
 * Usage:
 *   const { generateUA } = require('./user-agent');
 *   const ua = generateUA();
 *   // ua.userAgent       → full UA string
 *   // ua.secChUa         → sec-ch-ua header value
 *   // ua.secChUaMobile   → "?0"
 *   // ua.secChUaPlatform → '"Windows"' or '"macOS"'
 */

// Realistic recent Chrome major versions
const CHROME_VERSIONS = [120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144];

// Not-A-Brand variants used in sec-ch-ua header
const NOT_A_BRANDS = [
    { brand: 'Not/A)Brand', v: '8' },
    { brand: 'Not(A:Brand', v: '8' },
    { brand: 'Not_A Brand', v: '8' },
    { brand: 'Not?A_Brand', v: '8' },
    { brand: 'Not)A;Brand', v: '99' },
];

// Platform configurations for OS-specific UA strings
const PLATFORMS = [
    {
        platform: 'Windows',
        secPlatform: '"Windows"',
        osPart: 'Windows NT 10.0; Win64; x64',
    },
    {
        platform: 'macOS',
        secPlatform: '"macOS"',
        osPart: 'Macintosh; Intel Mac OS X 10_15_7',
    },
];

/**
 * Generate a random integer between min and max (inclusive)
 */
function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Pick a random element from an array
 */
function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Generate a complete, consistent set of browser identity headers.
 * 
 * @param {Object} [options] - Optional overrides
 * @param {string} [options.platform] - Force 'Windows' or 'macOS'
 * @param {number} [options.chromeVersion] - Force specific Chrome major version
 * @returns {{ userAgent: string, secChUa: string, secChUaMobile: string, secChUaPlatform: string, chromeVersion: number }}
 */
function generateUA(options = {}) {
    // Select platform
    const platformConfig = options.platform
        ? PLATFORMS.find(p => p.platform === options.platform) || PLATFORMS[0]
        : pick(PLATFORMS);

    // Select Chrome version
    const majorVersion = options.chromeVersion || pick(CHROME_VERSIONS);

    // Build minor/build/patch — Chrome uses X.0.BUILD.PATCH pattern
    const buildNumber = randInt(5800, 6800);
    const patchNumber = randInt(40, 250);
    const fullVersion = `${majorVersion}.0.${buildNumber}.${patchNumber}`;

    // Build User-Agent string
    const userAgent = `Mozilla/5.0 (${platformConfig.osPart}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${fullVersion} Safari/537.36`;

    // Build sec-ch-ua header
    const notABrand = pick(NOT_A_BRANDS);
    const secChUa = `"${notABrand.brand}";v="${notABrand.v}", "Chromium";v="${majorVersion}", "Google Chrome";v="${majorVersion}"`;

    return {
        userAgent,
        secChUa,
        secChUaMobile: '?0',
        secChUaPlatform: platformConfig.secPlatform,
        chromeVersion: majorVersion,
    };
}

/**
 * Shortcut: get just the User-Agent string
 * @returns {string}
 */
function getUserAgent() {
    return generateUA().userAgent;
}

module.exports = {
    generateUA,
    getUserAgent,
};
