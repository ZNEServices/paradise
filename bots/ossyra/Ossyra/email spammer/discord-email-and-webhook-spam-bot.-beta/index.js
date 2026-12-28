/**
 * ═══════════════════════════════════════════════════════════════════
 * Ossyra Email Spammer Bot - v2.0.0
 * A Discord bot for authorized email sending & testing
 * ═══════════════════════════════════════════════════════════════════
 * 
 * Legal Notice: For educational purposes only.
 * ═══════════════════════════════════════════════════════════════════
 */

import { Client } from 'discord.js';
import { config, loadEmailAccounts, validateConfig } from './utils/config.js';
import { logger } from './utils/logger.js';
import { createEmailService } from './utils/emailService.js';
import { handleReady } from './events/ready.js';
import { handleInteractionCreate } from './events/interactionCreate.js';
import { handleMessageCreate } from './events/messageCreate.js';

// ═════════════════════════════════════════════════════════════════
// INITIALIZATION
// ═════════════════════════════════════════════════════════════════

// Validate configuration
try {
    validateConfig();
} catch (error) {
    logger.error(error.message);
    process.exit(1);
}

// Load email accounts
const emailAccounts = loadEmailAccounts();
logger.info(`Loaded ${emailAccounts.length} email accounts`);

// Create email service
const emailService = createEmailService(emailAccounts);

// Create Discord client
const client = new Client({
    intents: ['Guilds', 'GuildMessages', 'DirectMessages', 'MessageContent'],
});

// ═════════════════════════════════════════════════════════════════
// EVENT HANDLERS
// ═════════════════════════════════════════════════════════════════

/**
 * Ready Event - Bot connected and ready
 */
client.once('ready', async () => {
    await handleReady(client);
});

/**
 * Interaction Create Event - Handle slash commands & buttons
 */
client.on('interactionCreate', async (interaction) => {
    await handleInteractionCreate(interaction);
});

/**
 * Message Create Event - Handle prefix commands
 */
client.on('messageCreate', async (message) => {
    await handleMessageCreate(message, emailService);
});

// ═════════════════════════════════════════════════════════════════
// ERROR HANDLING
// ═════════════════════════════════════════════════════════════════

process.on('unhandledRejection', (error) => {
    logger.error(`Unhandled Promise Rejection: ${error.message}`);
});

process.on('uncaughtException', (error) => {
    logger.error(`Uncaught Exception: ${error.message}`);
    process.exit(1);
});

// ═════════════════════════════════════════════════════════════════
// LOGIN
// ═════════════════════════════════════════════════════════════════

client.login(config.discord.token);
