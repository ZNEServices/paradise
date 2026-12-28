import { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { tosManager } from '../utils/tosManager.js';
import { logger } from '../utils/logger.js';
import { safeSendMessage } from '../utils/messageHelper.js';
import { config } from '../utils/config.js';
import { cooldownManager } from '../utils/cooldownManager.js';

/**
 * ESP (Email Spammer) Command Handler
 * Sends spam emails to target address
 */

export const espCommand = {
    name: 'esp',
    description: 'Send spam emails to a target address',

    async handlePrefix(message, args, emailService) {
        // Check ToS acceptance
        if (!tosManager.hasAccepted(message.author.id)) {
            await safeSendMessage(message, 'u gotta accept the tos first <:catsweat:1472262768840413278>');
            logger.warn(`User ${message.author.tag} tried .esp without ToS`);
            return;
        }

        // Check channel
        if (message.channelId !== config.discord.channelId) {
            await safeSendMessage(message, 'use it in the right channel <:tt_angry:1469741970602594438>');
            return;
        }

        // Validate arguments
        if (args.length < 2) {
            await safeSendMessage(message, 'Usage: `.esp <email> <message>`');
            return;
        }

        const toEmail = args[0];
        const emailMessage = args.slice(1).join(' ');

        // Validate email format
        if (!toEmail.includes('@')) {
            await safeSendMessage(message, 'invalid email quick check: it should contain an @ symbol');
            return;
        }

        // Check if email accounts are available
        if (emailService.accounts.length === 0) {
            await safeSendMessage(message, 'e');
            return;
        }

        // Get user role and email count
        const member = await message.guild.members.fetch(message.author.id);
        let emailCount = 0;

        const hasRole1 = member.roles.cache.has(config.discord.roleId1);
        const hasRole2 = member.roles.cache.has(config.discord.roleId2);
        const hasAllEmailsRole = member.roles.cache.has(config.discord.allEmailsRoleId);

        if (hasAllEmailsRole) {
            emailCount = 45;
        } else if (hasRole1 && hasRole2) {
            emailCount = 45; // Both roles: 10 + 35
        } else if (hasRole1) {
            emailCount = 10;
        } else if (hasRole2) {
            emailCount = 35;
        } else {
            await safeSendMessage(
                message,
                'u dont have the role to use this <:11_sweat:1483554761780236319> \n\n https://discord.com/channels/1469429583857062028/1469429585199497254/1485060028766359683'
            );
            return;
        }

        // Determine cooldown duration
        let cooldownMs = 0;
        if (hasRole1) {
            cooldownMs = 10 * 60 * 1000; // 10 minutes
        } else if (hasRole2) {
            cooldownMs = 2.5 * 60 * 1000; // 2 minutes 30 seconds
        }

        // Check cooldown
        if (cooldownManager.isInCooldown(message.author.id)) {
            const remainingMs = cooldownManager.getRemainingTime(message.author.id);
            const remainingMinutes = Math.ceil(remainingMs / (60 * 1000));
            const expireTimestamp = cooldownManager.getExpirationTimestamp(message.author.id);
            const expireTime = Math.floor(expireTimestamp / 1000);
            await safeSendMessage(message, `sorry <@${message.author.id}> youre in cooldown for ${remainingMinutes} minutes <:sweeting:1469723367295680564>\nyou will no longer have this cooldown at: <t:${expireTime}>`);
            return;
        }

        // If user has the allEmailsRole, show confirmation buttons
        if (hasAllEmailsRole) {
            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId(`esp_confirm_all_${message.author.id}`)
                    .setLabel('Use ALL emails (45)')
                    .setStyle(ButtonStyle.Danger),
                new ButtonBuilder()
                    .setCustomId(`esp_confirm_one_${message.author.id}`)
                    .setLabel('Use 1 email')
                    .setStyle(ButtonStyle.Secondary)
            );

            const confirmEmbed = new EmbedBuilder()
                .setTitle('📧 Email Count Confirmation')
                .setDescription('You have the **all emails** role!\nDo you want to send with **ALL emails (45)** or just **1**?')
                .addFields(
                    { name: 'Target', value: toEmail, inline: true },
                    { name: 'Message', value: emailMessage.slice(0, 100) || 'default', inline: true }
                )
                .setColor(0xFFA500)
                .setTimestamp();

            const confirmMsg = await safeSendMessage(message, {
                embeds: [confirmEmbed],
                components: [row],
            });

            // Store pending data for button handler
            if (!message.client.pendingEsp) message.client.pendingEsp = new Map();
            message.client.pendingEsp.set(message.author.id, {
                toEmail,
                emailMessage,
                emailService,
                message,
                cooldownMs,
                confirmMsg,
            });
            return;
        }

        // Start sending emails
        await safeSendMessage(message, `Spamming ${toEmail} with ${emailCount} emails...`);
        logger.info(`Starting email send: ${emailCount} emails to ${toEmail}`);

        const results = await emailService.sendMultiple(toEmail, emailMessage, emailCount);

        // Send completion embed to log channel
        const resultEmbed = new EmbedBuilder()
            .setTitle('ESP DONE!!! ')
            .addFields(
                { name: 'Target', value: toEmail, inline: false },
                { name: 'Sent', value: `${results.success}/${emailCount}`, inline: false },
                { name: 'Failed', value: `${results.failed}`, inline: false },
                { name: 'User', value: message.author.tag, inline: false }
            )
            .setColor(results.success > 0 ? 0x00FF00 : 0xFF0000)
            .setTimestamp();

        try {
            const logChannel = await message.client.channels.fetch(config.discord.logChannelId);
            if (logChannel) {
                await logChannel.send({ embeds: [resultEmbed] });
            }
        } catch (error) {
            logger.warn(`Could not send log: ${error.message}`);
        }

        await safeSendMessage(message, `done sp4mming!! **${results.success}/${emailCount}** emails sent <:0_plead:1483639291451015442>`);
        logger.success(`${message.author.tag} sent ${results.success}/${emailCount} emails to ${toEmail}`);

        // Set cooldown
        cooldownManager.setCooldown(message.author.id, cooldownMs);
    },
};

/**
 * Handle ESP confirmation button interactions
 */
export async function handleEspButton(interaction) {
    const userId = interaction.customId.split('_').pop();

    // Only the original user can click the button
    if (interaction.user.id !== userId) {
        await interaction.reply({ content: 'this aint for you <:tt_angry:1469741970602594438>', ephemeral: true });
        return;
    }

    const pending = interaction.client.pendingEsp?.get(userId);
    if (!pending) {
        await interaction.reply({ content: 'this expired or was already used', ephemeral: true });
        return;
    }

    // Remove pending data
    interaction.client.pendingEsp.delete(userId);

    const { toEmail, emailMessage, emailService, message, cooldownMs, confirmMsg } = pending;

    // Disable buttons on the confirmation message
    try {
        if (confirmMsg && confirmMsg.edit) {
            await confirmMsg.edit({ components: [] });
        }
    } catch (_) {}

    let emailCount;
    if (interaction.customId.startsWith('esp_confirm_all_')) {
        emailCount = 45;
        await interaction.reply(`Sending ALL ${emailCount} emails to ${toEmail}...`);
    } else {
        emailCount = 1;
        await interaction.reply(`Sending 1 email to ${toEmail}...`);
    }

    logger.info(`Starting email send: ${emailCount} emails to ${toEmail} (button confirm by ${interaction.user.tag})`);

    const results = await emailService.sendMultiple(toEmail, emailMessage, emailCount);

    // Send completion embed to log channel
    const resultEmbed = new EmbedBuilder()
        .setTitle('ESP DONE!!! ')
        .addFields(
            { name: 'Target', value: toEmail, inline: false },
            { name: 'Sent', value: `${results.success}/${emailCount}`, inline: false },
            { name: 'Failed', value: `${results.failed}`, inline: false },
            { name: 'User', value: interaction.user.tag, inline: false }
        )
        .setColor(results.success > 0 ? 0x00FF00 : 0xFF0000)
        .setTimestamp();

    try {
        const logChannel = await interaction.client.channels.fetch(config.discord.logChannelId);
        if (logChannel) {
            await logChannel.send({ embeds: [resultEmbed] });
        }
    } catch (error) {
        logger.warn(`Could not send log: ${error.message}`);
    }

    await safeSendMessage(message, `done sp4mming!! **${results.success}/${emailCount}** emails sent <:0_plead:1483639291451015442>`);
    logger.success(`${interaction.user.tag} sent ${results.success}/${emailCount} emails to ${toEmail}`);

    // Set cooldown
    cooldownManager.setCooldown(userId, cooldownMs);
}
