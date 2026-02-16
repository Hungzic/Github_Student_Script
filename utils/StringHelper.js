/**
 * StringHelper.js — String Utility Functions
 */

/**
 * Sanitize school name for search
 * Remove common location words and special characters
 */
function sanitizeName(name) {
    return name
        .replace(/\b(Kota|Kabupaten|Kecamatan|Provinsi|Daerah|Khusus|Ibukota)\b/gi, '')
        .replace(/\b(Negeri)\b/gi, '')
        .replace(/[^\w\s]/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Extract numbers from string (e.g. "SMA Negeri 3" → ["3"])
 */
function extractNumbers(str) {
    const matches = str.match(/\d+/g);
    return matches ? matches : [];
}

/**
 * Generate folder output name from school name
 * "SMA Negeri 3 Depok" → "sma_negeri_3_depok"
 */
function generateFolderOutput(name) {
    return name
        .toLowerCase()
        .replace(/[^\w\s]/g, '')
        .replace(/\s+/g, '_')
        .trim();
}

/**
 * Extract city/regency name from string based on known location set
 * @param {string} text - Text containing location name
 * @param {Set} locationSet - Set of location names (lowercase)
 * @param {Array} locationPhrases - Array of multi-word location phrases (lowercase)
 * @returns {Set} Set of found city names
 */
function extractCities(text, locationSet, locationPhrases) {
    const result = new Set();
    const lower = text.toLowerCase();

    // Check multi-word phrases first (e.g. "Kota Depok", "Jakarta Selatan")
    for (const phrase of locationPhrases) {
        if (lower.includes(phrase)) {
            result.add(phrase);
        }
    }

    // Check single words
    const words = lower.replace(/[^\w\s]/g, '').split(/\s+/);
    for (const word of words) {
        if (word.length > 2 && locationSet.has(word)) {
            result.add(word);
        }
    }

    return result;
}

module.exports = { sanitizeName, extractNumbers, generateFolderOutput, extractCities };
