const { resubmitApplication } = require('./application-submitter');
const { pollResult } = require('./result-checker');
const { generateUA } = require('./user-agent');

(async () => {
    console.log("==========================================");
    console.log("   FORCE RESUBMIT APPLICATION             ");
    console.log("==========================================");

    // 1. Generate UA for this session (or load from somewhere if critical to match exactly, 
    // but usually a fresh compatible UA is fine for polling, while resubmit uses saved headers)
    const ua = generateUA();
    console.log(`🕵️ UA: ${ua.secChUaPlatform} Chrome v${ua.chromeVersion}`);

    // 2. Resubmit using payload.txt
    console.log("\n[1] Reading payload.txt and resubmitting...");
    const status = await resubmitApplication();

    if (!status) {
        console.error("❌ Resubmit failed. Check if payload.txt exists or network connection.");
        process.exit(1);
    }

    // 3. Poll for result
    console.log(`\n[2] Resubmit Success (Status: ${status}). Checking result...`);

    // Poll every 5 seconds, max 10 minutes
    const result = await pollResult(ua.userAgent, 5000, 600000);

    if (result === 'approved') {
        console.log("\n🎉🎉🎉 APPLICATION APPROVED! 🎉🎉🎉");
    } else if (result === 'denied') {
        console.log("\n❌ Application Denied.");
    } else {
        console.log("\n⏰ Polling timed out.");
    }

    console.log("\nDone.");
})();
