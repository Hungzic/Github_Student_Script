/**
 * MatchLogic.js — School Name Matching Utilities
 */

/**
 * Dice's Coefficient (Bigram Similarity)
 * Measures the similarity between two strings based on bigram overlap.
 * Score 0 = totally different, 1 = identical
 * 
 * @param {string} s1 
 * @param {string} s2 
 * @returns {number} Similarity score 0-1
 */
function getSimilarity(s1, s2) {
    let first = s1.replace(/\s+/g, '').toLowerCase();
    let second = s2.replace(/\s+/g, '').toLowerCase();

    if (first === second) return 1;
    if (first.length < 2 || second.length < 2) return 0;

    let firstBigrams = new Map();
    for (let i = 0; i < first.length - 1; i++) {
        const bigram = first.substring(i, i + 2);
        const count = firstBigrams.has(bigram) ? firstBigrams.get(bigram) + 1 : 1;
        firstBigrams.set(bigram, count);
    }

    let intersectionSize = 0;
    for (let i = 0; i < second.length - 1; i++) {
        const bigram = second.substring(i, i + 2);
        const count = firstBigrams.has(bigram) ? firstBigrams.get(bigram) : 0;
        if (count > 0) {
            firstBigrams.set(bigram, count - 1);
            intersectionSize++;
        }
    }

    return (2.0 * intersectionSize) / (first.length + second.length - 2);
}

/**
 * Jaro-Winkler Distance
 * Measures similarity between two strings, giving higher weight to prefix matches.
 * Good for short strings like "SMAN 1" vs "SMAN 1 Jkt".
 * 
 * @param {string} s1 
 * @param {string} s2 
 * @returns {number} Score 0-1
 */
function jaroWinklerDistance(s1, s2) {
    let m = 0;

    // Exit early if either string is empty
    if (s1.length === 0 || s2.length === 0) return 0;

    // Match window size
    const matchWindow = Math.floor(Math.max(s1.length, s2.length) / 2) - 1;

    let s1Matches = new Array(s1.length).fill(false);
    let s2Matches = new Array(s2.length).fill(false);

    // Count matches
    for (let i = 0; i < s1.length; i++) {
        const start = Math.max(0, i - matchWindow);
        const end = Math.min(i + matchWindow + 1, s2.length);

        for (let j = start; j < end; j++) {
            if (s2Matches[j]) continue;
            if (s1[i] !== s2[j]) continue;
            s1Matches[i] = true;
            s2Matches[j] = true;
            m++;
            break;
        }
    }

    if (m === 0) return 0;

    // Count transpositions
    let k = 0;
    let t = 0;
    for (let i = 0; i < s1.length; i++) {
        if (!s1Matches[i]) continue;
        while (!s2Matches[k]) k++;
        if (s1[i] !== s2[k]) t++;
        k++;
    }
    t /= 2;

    // Jaro Similarity
    let jaro = ((m / s1.length) + (m / s2.length) + ((m - t) / m)) / 3;

    // Winkler Boost (Prefix)
    let l = 0; // Length of common prefix (max 4)
    const p = 0.1; // Scaling factor
    for (let i = 0; i < Math.min(s1.length, s2.length, 4); i++) {
        if (s1[i] === s2[i]) l++;
        else break;
    }

    return jaro + l * p * (1 - jaro);
}

/**
 * Smart Score Calculation
 * Combines Jaro-Winkler and Dice's Coefficient.
 * Prioritizes Jaro-Winkler for short strings/prefixes.
 */
function getSmartScore(s1, s2) {
    const cleanS1 = s1.toLowerCase().replace(/\s+/g, ' ').trim();
    const cleanS2 = s2.toLowerCase().replace(/\s+/g, ' ').trim();

    const dice = getSimilarity(s1, s2); // Existing bigram logic
    const jaro = jaroWinklerDistance(cleanS1, cleanS2);

    // If strings are very short (< 5 chars), trust Jaro more (typo resistance)
    if (cleanS1.length < 5 || cleanS2.length < 5) {
        return Math.max(dice, jaro);
    }

    // Otherwise, weighted average prioritizing Dice (better for partial word reordering)
    // But if Jaro is very high (strong prefix match), give it a boost.
    if (jaro > 0.9) return Math.max(dice, jaro);

    return (dice * 0.6) + (jaro * 0.4);
}

module.exports = { getSimilarity, getSmartScore };
