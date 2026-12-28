const fs = require('node:fs');
const path = require('node:path');

const BL_PATH = path.join(process.cwd(), 'data', 'bl.json');
const blacklistCache = new Set();

const cleanupExpired = () => {
    try {
        if (!fs.existsSync(BL_PATH)) return;
        
        let rawData = JSON.parse(fs.readFileSync(BL_PATH, 'utf-8'));
        if (!Array.isArray(rawData)) return;

        let blacklist = rawData.map(item => typeof item === 'string' ? { id: item, expires: null } : item);
        const now = Date.now();
        const initialLength = blacklist.length;

        blacklist = blacklist.filter(item => item.expires === null || item.expires > now);

        if (blacklist.length !== initialLength) {
            console.log(`[Blacklist] Removed ${initialLength - blacklist.length} expired entries.`);
            fs.writeFileSync(BL_PATH, JSON.stringify(blacklist, null, 2));
        }

        blacklistCache.clear();
        blacklist.forEach(item => blacklistCache.add(item.id));

    } catch (e) {
        console.error('[Blacklist] Error processing blacklist:', e);
    }
};

cleanupExpired();

setInterval(cleanupExpired, 60000);

fs.watch(BL_PATH, (event) => {
    if (event === 'change') {
        setTimeout(cleanupExpired, 500); 
    }
});

module.exports = blacklistCache;
