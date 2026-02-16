/**
 * session.js — Session & Cookie Management
 * 
 * Shared functions untuk membaca/menulis user.json dan mengelola cookies.
 * Menggantikan duplikasi di getToken.js, checkPaymentInformation.js, 
 * updatePaymentInformation.js, updateProfileName.js, getName.js, submit.js.
 */

const fs = require('fs');
const { PATHS } = require('./config');

/**
 * Baca user.json
 * @returns {Object} User data (cookies, user_login, authenticity_token, dll)
 */
function readUserJson() {
    if (!fs.existsSync(PATHS.USER_JSON)) {
        return { cookies: '', authenticity_token: '', user_login: '' };
    }
    return JSON.parse(fs.readFileSync(PATHS.USER_JSON, 'utf8'));
}

/**
 * Tulis data ke user.json
 * @param {Object} data - Data user yang akan disimpan
 */
function writeUserJson(data) {
    fs.writeFileSync(PATHS.USER_JSON, JSON.stringify(data, null, 2));
    console.log('  [Save] user.json updated.');
}

/**
 * Parse cookie string menjadi object
 * @param {string} cookieStr - Cookie string (format: "key1=val1; key2=val2")
 * @returns {Object} Cookie key-value pairs
 */
function parseCookies(cookieStr) {
    const cookies = {};
    if (!cookieStr) return cookies;
    cookieStr.split(';').forEach(c => {
        const [key, ...val] = c.split('=');
        if (key && key.trim()) cookies[key.trim()] = val.join('=').trim();
    });
    return cookies;
}

/**
 * Merge set-cookie header baru ke cookie string yang ada
 * @param {string} originalCookieStr - Cookie string asli
 * @param {string|string[]} newSetCookieHeader - Header set-cookie dari response
 * @returns {string} Cookie string yang sudah di-merge
 */
function updateCookies(originalCookieStr, newSetCookieHeader) {
    if (!newSetCookieHeader) return originalCookieStr;

    const cookieMap = parseCookies(originalCookieStr);

    const newCookiesArray = Array.isArray(newSetCookieHeader) ? newSetCookieHeader : [newSetCookieHeader];

    newCookiesArray.forEach(cookieStr => {
        const firstPart = cookieStr.split(';')[0];
        const [key, ...val] = firstPart.split('=');
        if (key && key.trim()) {
            cookieMap[key.trim()] = val.join('=').trim();
        }
    });

    return Object.entries(cookieMap)
        .map(([key, val]) => `${key}=${val}`)
        .join('; ');
}

module.exports = {
    readUserJson,
    writeUserJson,
    parseCookies,
    updateCookies,
};
