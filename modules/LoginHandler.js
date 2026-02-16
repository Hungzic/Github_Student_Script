/**
 * LoginHandler.js
 * Handles automated GitHub login using Email/Password and 2FA.
 */

const axios = require('axios');
const cheerio = require('cheerio');

// Helper to accumulate cookies
let cookieJar = '';

function updateCookies(headers) {
    if (headers['set-cookie']) {
        const newCookies = headers['set-cookie'].map(c => c.split(';')[0]);

        // Parse existing jar into object
        const currentCookies = cookieJar.split('; ').filter(Boolean).reduce((acc, curr) => {
            const [key, val] = curr.split('=');
            if (key) acc[key] = val;
            return acc;
        }, {});

        // Update/Add new cookies
        newCookies.forEach(c => {
            const partition = c.indexOf('=');
            if (partition > -1) {
                const key = c.substring(0, partition);
                const val = c.substring(partition + 1);
                currentCookies[key] = val;
            }
        });

        // Reconstruct cookie string
        cookieJar = Object.entries(currentCookies).map(([k, v]) => `${k}=${v}`).join('; ');
    }
}

/**
 * Perform login sequence
 * @param {Function} askQuestion - Function to prompt user input (returns Promise<string>)
 * @param {string} userAgent - User-Agent string to use
 * @returns {Promise<string|null>} - Returns cookie string if successful, null otherwise
 */
async function loginWithCredentials(askQuestion, userAgent) {
    const client = axios.create({
        baseURL: 'https://github.com',
        withCredentials: true,
        maxRedirects: 0, // Manual redirect handling
        validateStatus: (status) => status >= 200 && status < 400,
        headers: {
            'User-Agent': userAgent
        }
    });

    try {
        console.log('\n--- 🔐 Automated Login ---');
        console.log('Gets login page...');

        // 1. GET /login
        const loginPageEncoded = await client.get('/login');
        updateCookies(loginPageEncoded.headers);

        const $ = cheerio.load(loginPageEncoded.data);
        const loginForm = $('form[action="/session"]');
        if (!loginForm.length) {
            console.error('❌ Could not find login form. You might be blocked or using an incompatible UA.');
            return null;
        }

        const params = new URLSearchParams();

        // Extract inputs
        loginForm.find('input').each((i, el) => {
            const name = $(el).attr('name');
            const value = $(el).val() || '';
            if (name) params.append(name, value);
        });

        // 2. Prompt Credentials
        const email = await askQuestion('Enter GitHub Email: ');
        const password = await askQuestion('Enter GitHub Password: ');

        console.log('Logging in...');

        // 3. POST /session
        params.set('login', email);
        params.set('password', password);
        params.set('commit', 'Sign in');

        // Inject headers similar to browser
        if (!params.has('webauthn-conditional')) params.append('webauthn-conditional', 'undefined');
        if (!params.has('javascript-support')) params.append('javascript-support', 'true');
        if (!params.has('webauthn-support')) params.append('webauthn-support', 'supported');
        if (!params.has('webauthn-iuvpaa-support')) params.append('webauthn-iuvpaa-support', 'supported');
        if (!params.has('return_to')) params.append('return_to', 'https://github.com/login');

        const sessionResponse = await client.post('/session', params, {
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'Cookie': cookieJar,
                'Origin': 'https://github.com',
                'Referer': 'https://github.com/login'
            }
        });
        updateCookies(sessionResponse.headers);

        // Check for password error
        if (sessionResponse.status === 200) {
            const $error = cheerio.load(sessionResponse.data);
            const errorText = $error('.js-flash-alert').text();
            if (errorText && errorText.includes('Incorrect username or password')) {
                console.error('\n❌ Login Failed: Incorrect username or password.');
                return null;
            }
        }

        // Handle 2FA
        if (sessionResponse.status === 302 && sessionResponse.headers.location.includes('two-factor')) {
            console.log('⚠️ 2FA required.');

            const twoFactorUrl = sessionResponse.headers.location;
            const twoFactorPage = await client.get(twoFactorUrl, {
                headers: {
                    'Cookie': cookieJar,
                    'Referer': 'https://github.com/login'
                }
            });
            updateCookies(twoFactorPage.headers);

            const $2fa = cheerio.load(twoFactorPage.data);
            const token2FA = $2fa('input[name="authenticity_token"]').val();

            if (!token2FA) {
                console.error('❌ Could not find 2FA token.');
                return null;
            }

            const otp = await askQuestion('Enter 2FA Code (SMS/App): ');

            console.log('Verifying 2FA...');
            const params2fa = new URLSearchParams();
            params2fa.append('authenticity_token', token2FA);
            params2fa.append('app_otp', otp);

            const verifResponse = await client.post('/sessions/two-factor', params2fa, {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Cookie': cookieJar,
                    'Origin': 'https://github.com',
                    'Referer': twoFactorUrl
                }
            });
            updateCookies(verifResponse.headers);

            if (verifResponse.status === 200) {
                const $2faError = cheerio.load(verifResponse.data);
                const errorText2fa = $2faError('.js-flash-alert').text();
                if (errorText2fa && errorText2fa.includes('Two-factor authentication failed')) {
                    console.error('\n❌ Login Failed: Two-factor authentication failed.');
                    return null;
                }
            }

            if (verifResponse.status === 302) {
                console.log('✅ 2FA Successful!');
                return cookieJar;
            } else {
                console.error(`❌ Login failed at 2FA step. Status: ${verifResponse.status}`);
                return null;
            }

        } else if (sessionResponse.status === 302 && !sessionResponse.headers.location.includes('auth')) {
            console.log('✅ Login Successful!');
            return cookieJar;
        } else {
            console.error(`❌ Login failed. Status: ${sessionResponse.status}`);
            return null;
        }

    } catch (error) {
        console.error('❌ An error occurred during login:', error.message);
        return null;
    }
}

module.exports = { loginWithCredentials };
