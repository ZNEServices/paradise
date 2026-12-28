const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PREMIUM_PATH = path.join(process.cwd(), 'data', 'user', 'premium-people.yml');
const KEYS_PATH = path.join(process.cwd(), 'data', 'keys.yml');
const TRIALS_PATH = path.join(process.cwd(), 'data', 'user', 'trials.json');

// Ensure directories exist
if (!fs.existsSync(path.dirname(PREMIUM_PATH))) fs.mkdirSync(path.dirname(PREMIUM_PATH), { recursive: true });

const readJson = (p) => { try { if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) {} return {}; };
const writeJson = (p, d) => { try { fs.writeFileSync(p, JSON.stringify(d, null, 2)); } catch (e) {} };

const KEYWORDS = ['uratsundere', 'femboy', 'feet', 'igoontoanime', 'mythighsrthick', 'femboyfeet', 'gothmommies', 'mommy'];
const LEVELS = {
    'plus': 'RynZen Plus',
    'premium': 'RynZen Premium',
    'tuffest': 'RynZen Tuffest'
};

function parseDuration(str) {
    if (str === '-1') return -1;
    if (!str) return 0;
    const units = {
        y: 31536000000,
        mo: 2592000000,
        w: 604800000,
        d: 86400000,
        h: 3600000,
        m: 60000,
        s: 1000
    };
    if (/^\d+$/.test(str)) return parseInt(str) * units.d;
    
    // Sort keys by length descending to match 'mo' before 'm'
    const regex = /(\d+)(mo|y|w|d|h|m|s)/gi;
    let totalMs = 0;
    let match;
    while ((match = regex.exec(str)) !== null) {
        const val = parseInt(match[1]);
        const unit = match[2].toLowerCase();
        if (units[unit]) totalMs += val * units[unit];
    }
    return totalMs;
}

function generateKey(level, durationStr, customKeyword = null) {
    const keyword = customKeyword || KEYWORDS[Math.floor(Math.random() * KEYWORDS.length)];
    const hash = crypto.randomBytes(8).toString('hex');
    const key = `${keyword}-${hash}-rynzen`;
    
    const durationMs = parseDuration(durationStr);
    
    const keys = readJson(KEYS_PATH);
    keys.available ??= [];
    keys.available.push({
        key,
        level,
        duration: durationMs
    });
    writeJson(KEYS_PATH, keys);
    return key;
}

function massGenerate(level, durationStr, amount, customKeyword = null) {
    const generated = [];
    for (let i = 0; i < amount; i++) {
        generated.push(generateKey(level, durationStr, customKeyword));
    }
    return generated;
}

function redeemKey(userId, key) {
    const keys = readJson(KEYS_PATH);
    const premium = readJson(PREMIUM_PATH);
    
    const keyIndex = (keys.available || []).findIndex(k => k.key === key);
    if (keyIndex === -1) return { success: false, message: 'invalid or already used key' };
    
    const keyData = keys.available.splice(keyIndex, 1)[0];
    keys.used ??= [];
    keys.used.push({ ...keyData, userId, usedAt: Date.now() });
    
    const now = Date.now();
    const currentExpiry = premium[userId]?.expires || now;
    let newExpiry;
    if (keyData.duration === -1 || currentExpiry === -1) {
        newExpiry = -1;
    } else {
        newExpiry = Math.max(now, currentExpiry) + keyData.duration;
    }
    
    premium[userId] = {
        level: keyData.level,
        expires: newExpiry,
        redeemedAt: now
    };
    
    writeJson(KEYS_PATH, keys);
    writeJson(PREMIUM_PATH, premium);
    
    return { 
        success: true, 
        level: LEVELS[keyData.level], 
        expires: newExpiry 
    };
}

function getPremiumLevel(userId) {
    const premium = readJson(PREMIUM_PATH);
    const data = premium[userId];
    
    if (!data) return { level: 'Free', isPremium: false };
    
    if (data.expires !== -1 && data.expires && data.expires < Date.now()) {
        delete premium[userId];
        writeJson(PREMIUM_PATH, premium);
        return { level: 'Free', isPremium: false };
    }
    
    return { 
        level: LEVELS[data.level] || 'Free', 
        internalLevel: data.level,
        isPremium: true, 
        expires: data.expires 
    };
}

function removePremium(userId) {
    const premium = readJson(PREMIUM_PATH);
    if (!premium[userId]) return false;
    delete premium[userId];
    writeJson(PREMIUM_PATH, premium);
    return true;
}

function updatePremium(userId, level = null, durationStr = null) {
    const premium = readJson(PREMIUM_PATH);
    if (!premium[userId]) return false;
    
    if (level && LEVELS[level]) {
        premium[userId].level = level;
    }
    
    if (durationStr) {
        let ms = parseDuration(durationStr);
        if (durationStr.startsWith('-') && ms !== -1) ms = -ms;
        if (ms === -1) {
            premium[userId].expires = -1;
        } else if (ms > 0 || ms < 0) {
            const now = Date.now();
            const currentExpiry = premium[userId].expires || now;
            if (currentExpiry !== -1) premium[userId].expires = Math.max(now, currentExpiry) + ms;
        }
    }
    
    writeJson(PREMIUM_PATH, premium);
    return true;
}

function getAllPremiumUsers() {
    return readJson(PREMIUM_PATH);
}

function grantPremium(userId, level, durationMs) {
    const premium = readJson(PREMIUM_PATH);
    const now = Date.now();
    const currentExpiry = premium[userId]?.expires || now;
    premium[userId] = {
        level,
        expires: durationMs === -1 || currentExpiry === -1 ? -1 : Math.max(now, currentExpiry) + durationMs,
        redeemedAt: now
    };
    writeJson(PREMIUM_PATH, premium);
    return premium[userId].expires;
}

function useTrial(userId) {
    const trials = readJson(TRIALS_PATH);
    if (trials[userId]) return { success: false, message: 'you already used your trial lil bro' };
    
    const expiry = grantPremium(userId, 'plus', 5 * 60 * 1000);
    trials[userId] = Date.now();
    writeJson(TRIALS_PATH, trials);
    
    return { success: true, expires: expiry };
}

const isPremium = (userId) => getPremiumLevel(userId).isPremium;
const isPlus = (userId) => getPremiumLevel(userId).internalLevel === 'plus';
const isPremiumUser = (userId) => getPremiumLevel(userId).internalLevel === 'premium';
const isTuffest = (userId) => getPremiumLevel(userId).internalLevel === 'tuffest';
const hasCleanRaid = (userId) => { const level = getPremiumLevel(userId).internalLevel; return level === 'premium' || level === 'tuffest'; };

module.exports = {
    generateKey,
    massGenerate,
    redeemKey,
    getPremiumLevel,
    removePremium,
    updatePremium,
    getAllPremiumUsers,
    grantPremium,
    useTrial,
    parseDuration,
    isPremium,
    isPlus,
    isPremiumUser,
    isTuffest,
    hasCleanRaid,
    LEVELS,
    KEYWORDS
};
