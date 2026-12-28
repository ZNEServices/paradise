import dotenv from 'dotenv';

dotenv.config();

/**
 * Bot Configuration
 * Centralized configuration management for all env variables
 */
export const config = {
    discord: {
        token: process.env.DISCORD_TOKEN,
        guildId: process.env.GUILD_ID,
        channelId: process.env.CHANNEL_ID,
        logChannelId: process.env.LOG_CHANNEL_ID,
        roleId1: process.env.ROLE_ID_1,
        roleId2: process.env.ROLE_ID_2,
        allEmailsRoleId: '1492337007924609164',
    },
    bot: {
        name: 'Ossyra ESP Bot',
        version: '2.0.0',
        prefix: '.',
    },
};

/**
 * Load Email Accounts from environment variables
 * Format: SMTP_EMAIL_1, SMTP_PASSWORD_1, SMTP_EMAIL_2, etc.
 */
export function loadEmailAccounts() {
    const accounts = [];
    let index = 1;

    while (process.env[`SMTP_EMAIL_${index}`] && process.env[`SMTP_PASSWORD_${index}`]) {
        accounts.push({
            email: process.env[`SMTP_EMAIL_${index}`],
            password: process.env[`SMTP_PASSWORD_${index}`],
            attempts: 0,
            maxAttempts: 100,
        });
        index++;
    }

    return accounts;
}

/**
 * Validate required configuration
 */
export function validateConfig() {
    if (!config.discord.token) {
        throw new Error('[ERROR] DISCORD_TOKEN not found in .env file');
    }
    return true;
}
