import { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { tosManager } from '../utils/tosManager.js';
import { logger } from '../utils/logger.js';
import { safeSendMessage, safeReplyInteraction } from '../utils/messageHelper.js';

/**
 * ToS Command Handler
 * Displays Terms of Service and manages acceptance
 */

const ToS_CONTENT = [
    {
        name: 'What is this tool?',
        value: 'This tool is provided for **educational and testing purposes only**. It is designed to help users understand email systems and authorized testing.',
        inline: false,
    },
    {
        name: 'Requirements',
        value: '• You must have **explicit permission** from the recipient(s) to send emails\n• You understand the legal implications of unauthorized email sending\n• You will use this responsibly and ethically',
        inline: false,
    },
    {
        name: 'Prohibited Uses',
        value: '• Do **not** use this tool for illegal purposes\n• Do **not** use this tool for abusive or malicious activities\n• Do **not** spam or harass anyone\n• Violation may result in legal action',
        inline: false,
    },
    {
        name: 'Liability',
        value: 'You are **solely responsible** for how you use this tool. The developers and Ossyra assume **zero liability** for misuse. By accepting, you agree to indemnify and hold harmless all developers.',
        inline: false,
    },
    {
        name: 'Consequences',
        value: 'Failure to follow these terms will result in:\n• Immediate access revocation\n• Removal from the server\n• Potential legal consequences',
        inline: false,
    }
];

export const tosCommand = {
    name: 'tos',
    description: 'View and accept the Terms of Service',
    
    async createSlashCommand(guild) {
        try {
            await guild.commands.create({
                name: this.name,
                description: this.description,
            });
            logger.success('Registered /tos command');
        } catch (error) {
            logger.error(`Failed to register /tos command: ${error.message}`);
        }
    },

    async handleSlash(interaction) {
        await sendToS(interaction.user, interaction);
    },

    async handlePrefix(message) {
        await sendToS(message.author, message);
    },
};

/**
 * Send ToS embed and buttons
 */
async function sendToS(user, context) {
    const embed = new EmbedBuilder()
        .setTitle('🔐 Ossyra Email Spammer - Terms of Service')
        .setDescription('Please read and accept our terms before using this service.')
        .setColor(0x5865F2)
        .addFields(...ToS_CONTENT)
        .setFooter({ text: 'Click Accept to continue using this service' })
        .setTimestamp();

    const acceptButton = new ButtonBuilder()
        .setCustomId(`tos_accept_${user.id}`)
        .setLabel('✓ Accept')
        .setStyle(ButtonStyle.Success)
        .setEmoji('✅');

    const declineButton = new ButtonBuilder()
        .setCustomId(`tos_decline_${user.id}`)
        .setLabel('✗ Decline')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('❌');

    const row = new ActionRowBuilder().addComponents(acceptButton, declineButton);

    try {
        await user.send({ embeds: [embed], components: [row] });

        const replyText = 'check ur dms <:v_1:1469603043262730347>';
        try {
            if (context.reply) {
                await context.reply(replyText);
            } else {
                await context.reply({ content: replyText, ephemeral: true });
            }
        } catch (replyError) {
            try {
                if (context.channel) {
                    await context.channel.send(`${user}, ${replyText}`);
                }
            } catch (fallbackError) {
                logger.error(`Could not send reply: ${fallbackError.message}`);
            }
        }
    } catch (error) {
        logger.error(`Failed to send ToS to ${user.tag}: ${error.message}`);
        try {
            if (context.reply) {
                await context.reply('failed to dm, turn on ur dms <:exhausted:1469603776921997468>');
            }
        } catch (finalError) {
            logger.error(`Could not send error message: ${finalError.message}`);
        }
    }
}

/**
 * Handle ToS button interactions
 */
export async function handleToSButton(interaction) {
    const [action, userId] = interaction.customId.split('_').slice(1);

    if (interaction.user.id !== userId) {
        await safeReplyInteraction(interaction, 'This is not for you!');
        return;
    }

    if (action === 'accept') {
        tosManager.accept(userId);
        await safeReplyInteraction(interaction, 'ty for accepting the ToS <a:e_1yay:1481803683368013965>');
        logger.success(`User ${interaction.user.tag} accepted ToS`);
    } else if (action === 'decline') {
        tosManager.decline(userId);
        await safeReplyInteraction(interaction, 'then get out <:exhausted:1469603776921997468>');
        logger.success(`User ${interaction.user.tag} declined ToS`);

        // Try to kick user
        try {
            const member = await interaction.guild.members.fetch(userId);
            await member.kick('Declined Terms of Service');
            logger.success(`Kicked ${interaction.user.tag}`);
        } catch (error) {
            logger.warn(`Could not kick ${interaction.user.tag}: ${error.message}`);
        }
    }
}
