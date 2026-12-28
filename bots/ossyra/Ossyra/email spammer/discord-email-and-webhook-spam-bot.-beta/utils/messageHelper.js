/**
 * Message Helper
 * Utilities for sending messages safely
 */

export async function safeSendMessage(message, content) {
    try {
        return await message.reply(content);
    } catch (error) {
        try {
            if (typeof content === 'object') {
                return await message.channel.send(content);
            }
            return await message.channel.send(`${message.author}, ${content}`);
        } catch (fallbackError) {
            console.error('[ERROR] Could not send message:', fallbackError.message);
        }
    }
}

export async function safeReplyInteraction(interaction, content, ephemeral = true) {
    try {
        await interaction.reply({ content, ephemeral });
    } catch (error) {
        console.error('[ERROR] Could not reply to interaction:', error.message);
    }
}
