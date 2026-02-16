const { generateUA } = require('./user-agent');
const generateCard = require('./card-generator');

async function test() {
    console.log("------------------------------------------");
    console.log("   TESTING CARD GENERATOR (ENGLISH)       ");
    console.log("------------------------------------------");

    try {
        const ua = generateUA({ platform: 'Windows' });
        console.log(`🕵️ Generated UA: ${ua.userAgent}`);

        const cardPath = await generateCard(ua);
        console.log(`\n✅ SUCCESS! Card generated at: ${cardPath}`);
        console.log("Please check the generated image to verify English text.");
    } catch (error) {
        console.error("\n❌ FAILED:", error);
    }
}

test();
