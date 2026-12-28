import fs from 'fs';
import { logger } from './logger.js';

const TOS_FILE_PATH = './tos-accepted.json';

/**
 * Terms of Service Manager
 * Handles persistence of user ToS acceptance
 */
class ToSManager {
    constructor() {
        this.acceptedUsers = this.loadFromFile();
    }

    /**
     * Load ToS data from JSON file
     */
    loadFromFile() {
        if (fs.existsSync(TOS_FILE_PATH)) {
            try {
                const data = fs.readFileSync(TOS_FILE_PATH, 'utf-8');
                const users = new Set(JSON.parse(data));
                logger.success(`Loaded ${users.size} users with ToS acceptance`);
                return users;
            } catch (error) {
                logger.error(`Failed to load ToS data: ${error.message}`);
                return new Set();
            }
        }
        return new Set();
    }

    /**
     * Save ToS data to JSON file
     */
    saveToFile() {
        try {
            fs.writeFileSync(TOS_FILE_PATH, JSON.stringify(Array.from(this.acceptedUsers), null, 2));
        } catch (error) {
            logger.error(`Failed to save ToS data: ${error.message}`);
        }
    }

    /**
     * Add user to accepted set
     */
    accept(userId) {
        this.acceptedUsers.add(userId);
        this.saveToFile();
    }

    /**
     * Remove user from accepted set
     */
    decline(userId) {
        this.acceptedUsers.delete(userId);
        this.saveToFile();
    }

    /**
     * Check if user has accepted ToS
     */
    hasAccepted(userId) {
        return this.acceptedUsers.has(userId);
    }
}

export const tosManager = new ToSManager();
