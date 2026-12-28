import { logger } from '../utils/logger.js';
import { handleToSButton } from '../commands/tos.js';
import { handleEspButton } from '../commands/esp.js';

/**
 * Interaction Create Event Handler
 * Handles slash commands, buttons, modals, etc.
 */

export async function handleInteractionCreate(interaction) {
    try {
        if (interaction.isChatInputCommand()) {
            const { tosCommand } = await import('../commands/tos.js');
            
            if (interaction.commandName === 'tos') {
                await tosCommand.handleSlash(interaction);
            }
        } else if (interaction.isButton()) {
            if (interaction.customId.startsWith('tos_')) {
                await handleToSButton(interaction);
            } else if (interaction.customId.startsWith('esp_confirm_')) {
                await handleEspButton(interaction);
            }
        }
    } catch (error) {
        logger.error(`Interaction error: ${error.message}`);
        if (!interaction.replied && !interaction.deferred) {
            await interaction.reply({ content: 'An error occurred!', ephemeral: true }).catch(() => {});
        }
    }
}
