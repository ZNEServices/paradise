const { SlashCommandBuilder, ContainerBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, TextDisplayBuilder, SeparatorBuilder } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const acorn = require('acorn');

const REQUIRED_GUILD_ID = require('../config.json').HOME_GUILD_ID;
const REQUIRED_ROLE_ID = require('../config.json').ADMIN_ROLE_ID;

const contextMap = { 0: 'guild', 1: 'bot dm', 2: 'private' };
const installMap = { 0: 'guild', 1: 'user' };

module.exports = {
    data: new SlashCommandBuilder()
        .setName('test')
        .setDescription('runs a full diagnostic test suite')
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async execute(interaction) {
        try {
            const guild = await interaction.client.guilds.fetch(REQUIRED_GUILD_ID);
            const member = await guild.members.fetch(interaction.user.id);
            if (!member.roles.cache.has(REQUIRED_ROLE_ID)) throw new Error();
        } catch (e) {
            return interaction.reply({ content: 'no perms', });
        }

        let state = { page: 0, logs: [], running: true };
        const pages = ['diagnostics', 'commands'];

        const generatePanel = () => {
            const c = new ContainerBuilder().setAccentColor(0x5865F2);
            if (state.page === 0) {
                c.addTextDisplayComponents(new TextDisplayBuilder().setContent(`## diagnostics\n` + (state.running ? 'testing...' : state.logs.slice(0, 10).join('\n'))));
            } else {
                c.addTextDisplayComponents(new TextDisplayBuilder().setContent(`## registered commands\n` + interaction.client.commands.map(cmd => {
                    const json = cmd.data.toJSON();
                    return `> **/${cmd.data.name}** | ${json.contexts?.map(c => contextMap[c]) || 'n/a'}`;
                }).join('\n')));
            }
            c.addSeparatorComponents(new SeparatorBuilder().setDivider(true));
            c.addActionRowComponents(new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('prev').setLabel('prev').setStyle(ButtonStyle.Secondary).setDisabled(state.page === 0 || state.running),
                new ButtonBuilder().setCustomId('next').setLabel('next').setStyle(ButtonStyle.Secondary).setDisabled(state.page === pages.length - 1 || state.running)
            ));
            return [c.toJSON()];
        };

        const msg = await interaction.reply({ components: generatePanel(), flags: [MessageFlags.IsComponentsV2], fetchReply: true });

        const run = async () => {
            state.logs = [];
            state.running = true;
            await interaction.editReply({ components: generatePanel() });

            state.logs.push(`- node: ${process.version}`);
            state.logs.push(`- discord.js: v${require('discord.js').version}`);
            state.logs.push(`- memory: ${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)} mb`);
            state.logs.push(`- ping: ${interaction.client.ws.ping}ms`);
            
            await new Promise(r => setTimeout(r, 2000));
            state.running = false;
            await interaction.editReply({ components: generatePanel() });
        };

        run();

        const col = msg.createMessageComponentCollector({ time: 600000 });
        col.on('collect', async i => {
            if (i.user.id !== interaction.user.id) return i.reply({ content: 'sybau', flags: [MessageFlags.Ephemeral] });
            if (i.customId === 'prev') state.page--;
            else if (i.customId === 'next') state.page++;
            await i.update({ components: generatePanel() });
        });
    }
};
