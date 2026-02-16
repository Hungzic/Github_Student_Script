/**
 * logger.js — Application Result Logger
 * 
 * Logs each submission attempt to log.json with:
 *   - Timestamp
 *   - School ID, name, and index
 *   - Result (approved/denied/timeout/error)
 * 
 * Also manages the school index rotation tracker (school-index.json).
 */

const fs = require('fs');
const { PATHS } = require('./config');

/**
 * Append a submission result to log.json.
 * @param {Object} entry - Log entry
 * @param {string} entry.schoolId - School ID from data-sekolah.json
 * @param {string} entry.schoolName - School name
 * @param {number} entry.schoolIndex - Index used in data-sekolah.json
 * @param {string} entry.result - 'approved' | 'denied' | 'timeout' | 'error'
 * @param {string} [entry.note] - Optional additional note
 */
function logResult(entry) {
    let logs = [];

    // Read existing log
    if (fs.existsSync(PATHS.LOG_JSON)) {
        try {
            logs = JSON.parse(fs.readFileSync(PATHS.LOG_JSON, 'utf8'));
            if (!Array.isArray(logs)) logs = [];
        } catch {
            logs = [];
        }
    }

    // Append new entry
    logs.push({
        timestamp: new Date().toISOString(),
        schoolIndex: entry.schoolIndex,
        schoolId: entry.schoolId,
        schoolName: entry.schoolName,
        result: entry.result,
        note: entry.note || '',
    });

    fs.writeFileSync(PATHS.LOG_JSON, JSON.stringify(logs, null, 2), 'utf8');
    console.log(`📋 Result logged to log.json: [${entry.result.toUpperCase()}] ${entry.schoolName} (ID: ${entry.schoolId})`);
}

/**
 * Get the current school index (reads from school-index.json).
 * @param {number} totalSchools - Total number of schools in data-sekolah.json
 * @returns {number} The current school index to use
 */
function getCurrentSchoolIndex(totalSchools) {
    if (!fs.existsSync(PATHS.SCHOOL_INDEX)) {
        return 0;
    }
    try {
        const data = JSON.parse(fs.readFileSync(PATHS.SCHOOL_INDEX, 'utf8'));
        const idx = data.nextIndex || 0;
        // Wrap around if exceeds total
        return idx % totalSchools;
    } catch {
        return 0;
    }
}

/**
 * Advance the school index to the next one (wraps around).
 * @param {number} currentIndex - The index that was just used
 * @param {number} totalSchools - Total number of schools
 */
function advanceSchoolIndex(currentIndex, totalSchools) {
    const nextIndex = (currentIndex + 1) % totalSchools;
    const data = {
        lastUsedIndex: currentIndex,
        nextIndex: nextIndex,
        totalSchools: totalSchools,
        updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(PATHS.SCHOOL_INDEX, JSON.stringify(data, null, 2), 'utf8');
    console.log(`🔄 School index advanced: ${currentIndex} → ${nextIndex} (of ${totalSchools})`);
}

module.exports = { logResult, getCurrentSchoolIndex, advanceSchoolIndex };
