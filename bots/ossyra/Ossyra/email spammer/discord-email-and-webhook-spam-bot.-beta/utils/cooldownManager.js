import fs from 'fs';
import { logger } from './logger.js';

const COOLDOWN_FILE_PATH = './cooldowns.json';

/**
 * Cooldown Manager
 * Handles persistence of user cooldowns for ESP command
 */
class CooldownManager {
    constructor() {
        this.cooldowns = this.loadFromFile();
    }

    /**
     * Load cooldown data from JSON file
     */
    loadFromFile() {
        if (fs.existsSync(COOLDOWN_FILE_PATH)) {
            try {
                const data = fs.readFileSync(COOLDOWN_FILE_PATH, 'utf-8');
                const cooldowns = JSON.parse(data);
                // Convert back to Map
                const map = new Map();
                for (const [userId, timestamp] of Object.entries(cooldowns)) {
                    map.set(userId, timestamp);
                }
                logger.success(`Loaded cooldowns for ${map.size} users`);
                return map;
            } catch (error) {
                logger.error(`Failed to load cooldown data: ${error.message}`);
                return new Map();
            }
        }
        return new Map();
    }

    /**
     * Save cooldown data to JSON file
     */
    saveToFile() {
        try {
            const obj = Object.fromEntries(this.cooldowns);
            fs.writeFileSync(COOLDOWN_FILE_PATH, JSON.stringify(obj, null, 2));
        } catch (error) {
            logger.error(`Failed to save cooldown data: ${error.message}`);
        }
    }

    /**
     * Set cooldown for user
     */
    setCooldown(userId, durationMs) {
        const expireTime = Date.now() + durationMs;
        this.cooldowns.set(userId, expireTime);
        this.saveToFile();
    }

    /**
     * Get remaining cooldown time in ms, or 0 if not in cooldown
     */
    getRemainingTime(userId) {
        const expireTime = this.cooldowns.get(userId);
        if (!expireTime) return 0;
        const remaining = expireTime - Date.now();
        return remaining > 0 ? remaining : 0;
    }

    /**
     * Check if user is in cooldown
     */
    isInCooldown(userId) {
        return this.getRemainingTime(userId) > 0;
    }

    /**
     * Get cooldown expiration timestamp
     */
    getExpirationTimestamp(userId) {
        return this.cooldowns.get(userId) || null;
    }
}

export const cooldownManager = new CooldownManager();