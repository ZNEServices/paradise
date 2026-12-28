import { logger } from '../utils/logger.js';
import { config } from '../utils/config.js';

/**
 * Ready Event Handler
 * Triggered when bot successfully connects to Discord
 */

export async function handleReady(client) {
    logger.success(`Logged in as ${client.user.tag}`);
    logger.success(`Bot ID: ${client.user.id}`);

    // Register slash commands
    try {
        const guild = await client.guilds.fetch(config.discord.guildId);
        if (!guild) {
            logger.error('Guild not found');
            process.exit(1);
        }

        // Import command modules
        const { tosCommand } = await import('../commands/tos.js');
        
        // Register commands
        await tosCommand.createSlashCommand(guild);
        
        logger.success('All commands registered successfully');
    } catch (error) {
        logger.error(`Failed to register commands: ${error.message}`);
    }
}
