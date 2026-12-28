import { logger } from '../utils/logger.js';
import { config } from '../utils/config.js';
import { tosCommand } from '../commands/tos.js';
import { espCommand } from '../commands/esp.js';

/**
 * Message Create Event Handler
 * Handles prefix commands
 */

export async function handleMessageCreate(message, emailService) {
    // Ignore bot messages and messages without prefix
    if (message.author.bot || !message.content.startsWith(config.bot.prefix)) {
        return;
    }

    const args = message.content.slice(config.bot.prefix.length).split(/ +/);
    const command = args.shift().toLowerCase();

    try {
        if (command === 'tos') {
            await tosCommand.handlePrefix(message);
        } else if (command === 'esp') {
            await espCommand.handlePrefix(message, args, emailService);
        }
    } catch (error) {
        logger.error(`Command error: ${error.message}`);
        await message.reply('An error occurred while processing your command.').catch(() => {});
    }
}
