const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType, MessageFlags } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const { fetch } = require('undici');
const { processContent } = require('../utils/invite_checker');
const { hasCleanRaid } = require('../utils/premium_manager');

const raidsDbPath = path.join(process.cwd(), 'data', 'raids.json');
const invitePath = path.join(process.cwd(), 'config.conf');

const readDb = () => {
    try {
        if (fs.existsSync(raidsDbPath)) {
            const data = fs.readFileSync(raidsDbPath, 'utf-8');
            return JSON.parse(data);
        }
    } catch (e) {}
    return { total_raids: 0, user_raids: {} };
};

const writeDb = (data) => {
    try {
        fs.writeFileSync(raidsDbPath, JSON.stringify(data, null, 2));
    } catch (e) {}
};

const readFile = (p) => {
    try {
        if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8');
    } catch (e) {}
    return '';
};

module.exports = {
    data: new SlashCommandBuilder()
        .setName('custom-r4id')
        .setDescription('starts a custom r4id with ur own text')
        .addStringOption(option =>
            option.setName('tet')
                .setDescription('the text to send')
                .setRequired(true))
        .addBooleanOption(option =>
            option.setName('flash')
                .setDescription('10 messages in one sec(ignores djs queue, delay will be ignored)')
                .setRequired(false))
        .addIntegerOption(option =>
            option.setName('delay')
                .setDescription('delay between messages 0-5 seconds (if not using flash)')
                .setMinValue(0)
                .setMaxValue(5)
                .setRequired(false))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async execute(interaction) {
        let text = interaction.options.getString('tet');
        const delay = interaction.options.getInteger('delay') ?? 0;
        const flash = interaction.options.getBoolean('flash') ?? false;

        const botInvite = readFile(invitePath).trim();
        if (!hasCleanRaid(interaction.user.id)) {
            text = await processContent(text, botInvite);
        }

        if (text.length > 2000) {
            return interaction.reply({ content: 'the text is over 2000 characters and cannot be sent', flags: [MessageFlags.Ephemeral] });
        }

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('rynzen_custom_r4id_start_button').setLabel('start custom r4id').setStyle(ButtonStyle.Success).setEmoji('☢️')
        );

        const res = await interaction.reply({
            content: 'click the button to start the custom r4id',
            components: [row],
            flags: [MessageFlags.Ephemeral],
            withResponse: true
        });

        const message = res.resource.message;
        const collector = message.createMessageComponentCollector({ componentType: ComponentType.Button, time: 900_000 });

        collector.on('collect', async i => {
            if (i.user.id !== interaction.user.id) {
                await i.reply({ content: `sybau`, flags: [MessageFlags.Ephemeral] });
                return;
            }
            if (i.customId === 'rynzen_custom_r4id_start_button') {
                await i.deferUpdate();
                try {
                    const db = readDb();
                    db.total_raids++;
                    db.user_raids[i.user.id] = (db.user_raids[i.user.id] || 0) + 1;
                    writeDb(db);
                } catch (dbError) {}
                
                const parseOptions = ['users', 'roles', 'everyone'];

                if (flash) {
                    const payload = JSON.stringify({
                        content: text,
                        allowed_mentions: { parse: parseOptions }
                    });
                    
                    const appId = interaction.applicationId;
                    const token1 = interaction.token;
                    const token2 = i.token;
                    
                    const url1 = `https://discord.com/api/v10/webhooks/${appId}/${token1}`;
                    const url2 = `https://discord.com/api/v10/webhooks/${appId}/${token2}`;
                    const headers = { 'Content-Type': 'application/json' };

                    for (let idx = 0; idx < 5; idx++) {
                        fetch(url1, { method: 'POST', headers, body: payload }).catch(() => {});
                        fetch(url2, { method: 'POST', headers, body: payload }).catch(() => {});
                        if (idx < 4) await new Promise(r => setTimeout(r, 75));
                    }
                } else {
                    for (let count = 0; count < 5; count++) {
                        interaction.followUp({ content: text, flags: [], allowedMentions: { parse: parseOptions } }).catch(() => {});
                        i.followUp({ content: text, flags: [], allowedMentions: { parse: parseOptions } }).catch(() => {});
                        if (delay > 0 && count < 4) {
                            await new Promise(resolve => setTimeout(resolve, delay * 1000));
                        }
                    }
                }
            }
        });
        
        collector.on('end', () => {
            const disabledRow = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('rynzen_custom_r4id_expired').setLabel('panel expired').setStyle(ButtonStyle.Secondary).setDisabled(true)
            );
            interaction.editReply({ components: [disabledRow] }).catch(() => {});
        });
    },
};
