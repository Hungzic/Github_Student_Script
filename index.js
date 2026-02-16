/**
 * index.js — Main Entry Point
 * 
 * Orchestrates the full GitHub Education application automation:
 *   1. Input cookies and verify session
 *   2. Check and fill billing information
 *   3. Sync profile name with billing name
 *   4. Refresh authentication token and fetch email
 *   5. Submit the education application
 */

const readline = require('readline');
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const cheerio = require('cheerio');
const SchoolFetcher = require('./modules/SchoolFetcher');
const checkBillingInformation = require('./billing-checker');
const updatePaymentInformation = require('./billing-updater');
const syncProfileNameFromBilling = require('./profile-sync');
const { submitApplication, resubmitApplication } = require('./application-submitter');
const { pollResult } = require('./result-checker');
const { step1_GetBenefits, step2_GetNewAppForm, step3_GetEmail, step4_PostCheck } = require('./token-manager');
const { generateUA } = require('./user-agent');
const { loginWithCredentials } = require('./modules/LoginHandler');
const { writeUserJson } = require('./lib/session');
const { buildBaseHeaders } = require('./lib/github-headers');
const { SCHOOL } = require('./lib/config');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const askQuestion = (query) => new Promise((resolve) => rl.question(query, resolve));

async function main() {
    console.log("==========================================");
    console.log("   SIMPLE APPLICATION GHS AUTOMATION      ");
    console.log("==========================================");


    const ua = generateUA();
    console.log(`🕵️ Session UA: ${ua.secChUaPlatform} Chrome v${ua.chromeVersion}`);
    console.log(`📱 Full User-Agent: "${ua.userAgent}"`);

    // 1. Input Cookies / Login
    console.log("\n[1] Setup Session");
    console.log("    [1] Manual Cookie Input");
    console.log("    [2] Auto Login (Email/Pass)");

    const choice = await askQuestion("Select Method (1/2): ");

    let cookieInput = '';

    if (choice === '2') {
        cookieInput = await loginWithCredentials(askQuestion, ua.userAgent);
        if (!cookieInput) {
            console.log("Login failed. Exiting.");
            process.exit(1);
        }
    } else {
        cookieInput = await askQuestion("Enter GitHub Cookie: ");
    }

    if (!cookieInput) {
        console.error("Cookie cannot be empty!");
        process.exit(1);
    }

    // Verify session and scrape basic info
    console.log("Verifying session and fetching user info...");
    const headers = buildBaseHeaders(ua, cookieInput);

    let user_login = '';
    let authenticity_token = '';

    try {
        const response = await axios.get('https://github.com/', { headers });
        const $ = cheerio.load(response.data);

        // Extract username from meta tag
        user_login = $('meta[name="user-login"]').attr('content');
        if (!user_login) {
            console.error("Failed to get username. Cookie may be invalid.");
            process.exit(1);
        }

        // Extract authenticity token
        authenticity_token = $('input[name="authenticity_token"]').val();

        console.log(`Logged in as: ${user_login}`);
    } catch (e) {
        console.error("Error connecting to GitHub:", e.message);
        process.exit(1);
    }

    // Fallback: fetch token from settings page if not found on homepage
    if (!authenticity_token) {
        console.log("Fetching authenticity token from settings...");
        try {
            const resp = await axios.get('https://github.com/settings/profile', { headers });
            const $ = cheerio.load(resp.data);
            authenticity_token = $('input[name="authenticity_token"]').first().val();
        } catch (e) {
            console.error("Warning: Could not fetch secondary token.");
        }
    }

    // Save session data
    const userData = {
        cookies: cookieInput,
        user_login: user_login,
        authenticity_token: authenticity_token || "CHANGEME",
        user_email: ""
    };

    writeUserJson(userData);
    console.log("Saved user.json");

    // 2. Check Billing Information
    console.log("\n[2] Checking Billing Information...");
    const billingOk = await checkBillingInformation(ua);

    if (!billingOk) {
        console.log("Billing info incomplete. Updating...");
        await updatePaymentInformation(ua);
    } else {
        console.log("Billing info is already set.");
    }

    // 3. Sync Profile Name with Billing Name
    console.log("\n[3] Syncing Profile Name with Billing Name...");
    await syncProfileNameFromBilling(ua);

    // 4. Refresh Token & Fetch Email
    console.log("\n[4] Refreshing Token & Fetching Email...");
    await step2_GetNewAppForm(ua);
    await step3_GetEmail(ua);
    await step4_PostCheck(ua);

    // 5. Fetch school data if not available
    const sekolahPath = path.join(__dirname, 'data-sekolah.json');
    if (!fs.existsSync(sekolahPath)) {
        console.log("\n[5] School data not found. Fetching nearby schools...");
        process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
        const fetcher = new SchoolFetcher();
        const myPos = await fetcher.getIpCoordinates();
        if (!myPos) {
            console.error("❌ Failed to get IP location. Cannot fetch schools.");
            rl.close();
            return;
        }
        const rawData = await fetcher.fetchOverpassMassive(myPos.lat, myPos.lon, SCHOOL.RADIUS_KM);
        const targets = fetcher.processAndFilter(rawData, myPos.lat, myPos.lon);
        if (targets.length > 0) {
            const results = await fetcher.checkGithub(targets, myPos.ip);
            if (results.length > 0) {
                fs.writeFileSync(sekolahPath, JSON.stringify(results, null, 2), 'utf8');
                console.log(`✅ Found ${results.length} schools. Saved to data-sekolah.json`);
            } else {
                console.error("❌ No matching schools found on GitHub. Cannot proceed.");
                rl.close();
                return;
            }
        } else {
            console.error("❌ No schools found nearby. Cannot proceed.");
            rl.close();
            return;
        }
    } else {
        console.log("\n[5] School data found. Skipping fetch.");
    }

    // 6. Submit Application
    console.log("\n[6] Submitting Application...");
    const submitResult = await submitApplication(ua);

    if (!submitResult) {
        console.error("\n❌ Submission failed. Cannot proceed.");
        rl.close();
        return;
    }

    // Save payload for potential resubmit
    const { payload: savedPayload, headers: savedHeaders } = submitResult;

    // 7. Poll for result (every 5 seconds, max 600 seconds)
    console.log("\n[7] Checking Application Result...");
    let result = await pollResult(ua, 5000, 600000);

    if (result === 'approved') {
        console.log("\n🎉🎉🎉 APPLICATION APPROVED! 🎉🎉🎉");
    } else if (result === 'denied') {
        // Denied — resubmit once with SAME payload
        console.log("\n⚠️ Application denied. Waiting 2 minutes before resubmitting...");

        // Add 2 minute delay
        await new Promise(resolve => setTimeout(resolve, 120000)); // 120 seconds

        console.log("Resubmitting with same payload (attempt 2/2)...");
        await resubmitApplication(savedPayload, savedHeaders);

        // Poll again after resubmit
        console.log("\n[8] Checking result after resubmit...");
        result = await pollResult(ua, 5000, 600000);

        if (result === 'approved') {
            console.log("\n🎉🎉🎉 APPLICATION APPROVED ON RESUBMIT! 🎉🎉🎉");
        } else if (result === 'denied') {
            console.log("\n❌ Application denied again. Max resubmit reached (1). Stopping.");
        } else {
            console.log("\n⏰ Polling timed out after resubmit. Check manually on GitHub.");
        }
    } else {
        console.log("\n⏰ Polling timed out. Check your application status manually on GitHub.");
    }

    console.log("\nAll Done!");
    rl.close();
}

main();
