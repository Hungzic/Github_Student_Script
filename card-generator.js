/**
 * card-generator.js — Student ID Card Generator
 * 
 * Generates a student ID card using Puppeteer to render an HTML template
 * and capture it as a JPEG screenshot.
 * 
 * Flow:
 *   1. Load school data from data-sekolah.json
 *   2. Fetch student name from billing profile
 *   3. Generate random NIS/NISN and identity details
 *   4. Render the card using HTML template via headless Chrome
 *   5. Save as JPEG image
 */

const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const { PATHS, CARD } = require('./lib/config');

/**
 * Generate a random numeric string of given length
 * @param {number} len - Number of digits
 * @returns {string}
 */
function randomNum(len) {
    let r = '';
    const chars = '0123456789';
    for (let i = 0; i < len; i++) r += chars.charAt(Math.floor(Math.random() * chars.length));
    return r;
}

/**
 * Generate a random place and date of birth string
 * @returns {string} e.g., "JAKARTA, 15 MAR 2008"
 */
/**
 * Generate a random place and date of birth string
 * @returns {string} e.g., "JAKARTA, 15 MAR 2008"
 */
function randomBirthInfo() {
    const cities = ['JAKARTA', 'DEPOK', 'BOGOR', 'BEKASI'];
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const city = cities[Math.floor(Math.random() * cities.length)];
    const day = Math.floor(Math.random() * 28) + 1;
    const month = months[Math.floor(Math.random() * months.length)];
    const year = Math.floor(Math.random() * 3) + 2007;
    return `${city}, ${day} ${month} ${year}`;
}

/**
 * Main: Generate a student ID card image.
 * @param {Object} ua - User-Agent object from generateUA()
 * @returns {string} Path to the generated card image
 */
async function generateCard(ua) {
    try {
        console.log("⏳ Loading database and image assets...");

        // Verify required files exist
        if (!fs.existsSync(PATHS.SEKOLAH_JSON)) {
            console.error("❌ School JSON file not found!");
            throw new Error("School JSON file not found");
        }

        if (!fs.existsSync(CARD.CHROME_PATH)) {
            console.error("❌ Chrome not found!");
            throw new Error("Chrome not found");
        }

        // Fetch student name from billing profile
        const ProfileScraper = require('./profile-scraper');
        const scraper = new ProfileScraper();
        const profiles = await scraper.getName(ua);
        const nameList = profiles.map(p => p.name).filter(n => n && n !== '...');

        const studentName = (nameList.length > 0) ? nameList[0] : "SAMPLE STUDENT";
        console.log(`ℹ️ Using name: ${studentName}`);

        // Load school data
        const rawSchools = JSON.parse(fs.readFileSync(PATHS.SEKOLAH_JSON, 'utf8'));

        // Read current school index from school-index.json (synced with application-submitter)
        let schoolIdx = 0;
        if (fs.existsSync(PATHS.SCHOOL_INDEX)) {
            try {
                const indexData = JSON.parse(fs.readFileSync(PATHS.SCHOOL_INDEX, 'utf8'));
                schoolIdx = indexData.currentIndex || 0;
                if (schoolIdx >= rawSchools.length) schoolIdx = 0;
            } catch (e) {
                console.log("⚠️ Could not read school-index.json, defaulting to index 0");
            }
        }

        const targetSchool = rawSchools[schoolIdx];
        const school = { ...targetSchool };
        console.log(`🏫 Card using school [${schoolIdx}/${rawSchools.length - 1}]: ${school.nama_sekolah}`);

        // Launch headless Chrome
        const browser = await puppeteer.launch({
            executablePath: CARD.CHROME_PATH,
            headless: "new",
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        });
        const page = await browser.newPage();
        await page.setViewport(CARD.VIEWPORT);

        // Load HTML template
        const htmlContent = fs.readFileSync(PATHS.TEMPLATE, 'utf8');
        await page.setContent(htmlContent, { waitUntil: 'load' });
        const cardElement = await page.$('.card-container');

        console.log(`🚀 Creating card for ${studentName} at ${school.nama_sekolah}...`);

        // Prepare card data
        // FORCE ENGLISH HEADER
        const englishHeader = "WEST JAVA PROVINCIAL GOVERNMENT\nEDUCATION OFFICE REGION II";

        // Translate Date
        let dateStr = school.kota_tanggal || CARD.DEFAULT_LOCATION;
        dateStr = dateStr.replace('Januari', 'January')
            .replace('Februari', 'February')
            .replace('Maret', 'March')
            .replace('April', 'April')
            .replace('Mei', 'May')
            .replace('Juni', 'June')
            .replace('Juli', 'July')
            .replace('Agustus', 'August')
            .replace('September', 'September')
            .replace('Oktober', 'October')
            .replace('November', 'November')
            .replace('Desember', 'December');

        const cardData = {
            nama: studentName.toUpperCase(),
            nis: CARD.NIS_PREFIX + randomNum(4),
            nisn: CARD.NISN_PREFIX + randomNum(8),
            ttl: randomBirthInfo(),
            alamat: "JL. JERUK RAYA NO. " + randomNum(2) + " JAKARTA BARAT",

            sch_header: englishHeader,
            sch_name: school.nama_sekolah,
            sch_addr: school.alamat_sekolah || '',
            sch_date: dateStr,
            sch_kepsek: school.kepsek_nama,
            sch_nip: (school.kepsek_nip || '').replace('NIP.', 'ID No.'),
        };

        // Inject data into the HTML template via DOM manipulation
        // Inject data into the HTML template via DOM manipulation
        await page.evaluate((d) => {
            const setText = (id, val) => {
                const el = document.getElementById(id);
                if (el) el.innerText = val;
            };

            // New Template Fields
            setText('sch_name', d.sch_name);
            setText('val_nama', d.nama);
            setText('val_id', d.id || d.nis); // Fallback if id is not set but nis is
            setText('val_ttl', d.ttl);

            // For address, we use the student address (d.alamat) 
            // OR if you prefer school address, use d.sch_addr. 
            // Based on "tests_card.js" using school address, let's use d.sch_addr if d.alamat is just a placeholder, 
            // but d.alamat is generated as "EDUCATION RD...", so let's stick to d.alamat or d.sch_addr.
            // Professional card usually has Student Address.
            // Let's use d.alamat for now as it maps to "Address" field.
            setText('val_address', d.alamat);

            // QR Code Logic
            const qrEl = document.getElementById('qr_code');
            if (qrEl) {
                // Use a reliable QR code API
                const data = d.id || d.nis || '12345';
                qrEl.src = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${data}`;
            }
        }, cardData);

        // Create output directory
        const outputDir = path.join(PATHS.OUTPUT_DIR, school.folder_output);
        if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

        // Save card as JPEG
        const safeName = studentName.replace(/[^a-z0-9]/gi, '_').toUpperCase();
        const finalPath = path.join(outputDir, `${safeName}_creative_v3.jpg`);

        await cardElement.screenshot({
            path: finalPath,
            type: 'jpeg',
            quality: 100,
            omitBackground: true
        });

        await browser.close();
        console.log(`✅ Card saved to: ${finalPath}`);
        return finalPath;

    } catch (error) {
        console.error("❌ Error generating card:", error);
        throw error;
    }
}

module.exports = generateCard;

// Standalone execution
if (require.main === module) {
    console.log("▶️ Running card generator directly...");
    const { generateUA } = require('./user-agent');
    const ua = generateUA({ platform: 'Windows' });
    generateCard(ua).catch(err => console.error("❌ Fatal Error:", err));
}
