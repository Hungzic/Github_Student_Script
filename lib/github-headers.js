/**
 * github-headers.js — GitHub Request Header Builders
 * 
 * Menggantikan copy-paste header construction di seluruh codebase.
 * Setiap builder menghasilkan headers yang sesuai untuk tipe request tertentu.
 */

/**
 * Base headers untuk semua request ke GitHub
 * @param {Object} ua - UA object dari generateUA()
 * @param {string} cookies - Cookie string
 * @returns {Object} Base headers
 */
function buildBaseHeaders(ua, cookies) {
    return {
        'Host': 'github.com',
        'Connection': 'keep-alive',
        'User-Agent': ua.userAgent,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Cookie': cookies,
    };
}

/**
 * Headers untuk navigasi halaman (GET request biasa)
 * @param {Object} ua - UA object
 * @param {string} cookies - Cookie string
 * @param {string} [referer] - Referer URL (optional)
 * @returns {Object} Navigate headers
 */
function buildNavigateHeaders(ua, cookies, referer) {
    return {
        ...buildBaseHeaders(ua, cookies),
        'sec-ch-ua': ua.secChUa,
        'sec-ch-ua-mobile': ua.secChUaMobile,
        'sec-ch-ua-platform': ua.secChUaPlatform,
        'Upgrade-Insecure-Requests': '1',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
        'Sec-Fetch-Site': 'same-origin',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-User': '?1',
        'Sec-Fetch-Dest': 'document',
        'Accept-Encoding': 'gzip, deflate, br, zstd',
        'Accept-Language': 'en-US,en;q=0.9',
        ...(referer ? { 'Referer': referer } : {}),
    };
}

/**
 * Headers untuk POST request dengan Turbo-Frame (form submissions)
 * @param {Object} ua - UA object
 * @param {string} cookies - Cookie string
 * @param {Object} [options] - Optional overrides
 * @param {string} [options.referer] - Referer URL
 * @param {string} [options.turboFrame] - Turbo-Frame value (default: 'dev-pack-form')
 * @param {string} [options.accept] - Accept header override
 * @returns {Object} Form submission headers
 */
function buildFormHeaders(ua, cookies, options = {}) {
    const {
        referer = 'https://github.com/settings/education/benefits?locale=en-US',
        turboFrame = 'dev-pack-form',
        accept = 'text/vnd.turbo-stream.html, text/html, application/xhtml+xml',
    } = options;

    return {
        'Host': 'github.com',
        'Connection': 'keep-alive',
        'sec-ch-ua-platform': ua.secChUaPlatform,
        'Turbo-Frame': turboFrame,
        'sec-ch-ua': ua.secChUa,
        'sec-ch-ua-mobile': ua.secChUaMobile,
        'User-Agent': ua.userAgent,
        'Accept': accept,
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'Origin': 'https://github.com',
        'Sec-Fetch-Site': 'same-origin',
        'Sec-Fetch-Mode': 'cors',
        'Sec-Fetch-Dest': 'empty',
        'Accept-Encoding': 'gzip, deflate, br',
        'Accept-Language': 'en-US,en;q=0.9',
        'Referer': referer,
        'Cookie': cookies,
    };
}

module.exports = {
    buildBaseHeaders,
    buildNavigateHeaders,
    buildFormHeaders,
};
