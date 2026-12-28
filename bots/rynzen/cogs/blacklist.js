const { SlashCommandBuilder, ContainerBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType, MessageFlags, SeparatorBuilder, SeparatorSpacingSize } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');

const BL_PATH = path.join(process.cwd(), 'data', 'bl.json');

const parseDuration = (str) => {
    if (!str) return null;
    const match = str.match(/^(\d+)([smhd])$/);
    if (!match) return null;
    const val = parseInt(match[1]);
    const unit = match[2];
    if (unit === 's') return val * 1000;
    if (unit === 'm') return val * 60 * 1000;
    if (unit === 'h') return val * 60 * 60 * 1000;
    if (unit === 'd') return val * 24 * 60 * 60 * 1000;
    return null;
};

const readBlacklist = () => {
    try {
        if (fs.existsSync(BL_PATH)) { 
            const data = JSON.parse(fs.readFileSync(BL_PATH, 'utf-8'));
            if (Array.isArray(data)) {
                return data.map(item => typeof item === 'string' ? { id: item, expires: null } : item);
            }
        }
    } catch (e) { console.error('Failed to read bl.json:', e); }
    return [];
};

const writeBlacklist = (data) => {
    try {
        fs.writeFileSync(BL_PATH, JSON.stringify(data, null, 2));
    } catch (e) { console.error('Failed to write bl.json:', e); }
};

module.exports = {
    data: new SlashCommandBuilder()
        .setName('blacklist')
        .setDescription('manage the user blacklist')
        .addSubcommand(sub => sub.setName('add')
            .setDescription('add a user to the blacklist')
            .addUserOption(opt => opt.setName('user').setDescription('the user to blacklist').setRequired(true))
            .addStringOption(opt => opt.setName('duration').setDescription('format is (1d, 12h, 30m). leave blank for permanent.').setRequired(false))
            .addStringOption(opt => opt.setName('reason').setDescription('reason for the blacklist').setRequired(false))
            .addBooleanOption(opt => opt.setName('dm').setDescription('whether to send a DM to the user (default: true)').setRequired(false)))
        .addSubcommand(sub => sub.setName('remove')
            .setDescription('remove a user from the blacklist')
            .addUserOption(opt => opt.setName('user').setDescription('the user to unblacklist').setRequired(true)))
        .addSubcommand(sub => sub.setName('list').setDescription('show all blacklisted users'))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async execute(interaction) {
        await interaction.deferReply();

        const homeGuildId = interaction.client.config.HOME_GUILD_ID;
        const adminRoleId = interaction.client.config.ADMIN_ROLE_ID;
        
        let hasAdminRole = false;
        if (homeGuildId) {
            try {
                const homeGuild = await interaction.client.guilds.fetch(homeGuildId).catch(() => null);
                if (homeGuild) {
                    const member = await homeGuild.members.fetch(interaction.user.id).catch(() => null);
                    if (member && adminRoleId) {
                        hasAdminRole = member.roles.cache.has(adminRoleId);
                    }
                }
            } catch (e) {}
        }
        
        if (!hasAdminRole) {
            return interaction.editReply({ content: 'u dont have permission to use this' });
        }

        const subcommand = interaction.options.getSubcommand();
        const targetUser = interaction.options.getUser('user');

        if (subcommand === 'add') {
            const durationStr = interaction.options.getString('duration');
            const reason = interaction.options.getString('reason');
            const shouldDM = interaction.options.getBoolean('dm') ?? true;
            const moderatorId = interaction.user.id;

            let expires = null;
            let durationMsg = 'permanent';

            if (durationStr) {
                const ms = parseDuration(durationStr);
                if (!ms) return interaction.editReply({ content: 'invalid duration format use 1s, 1m, 1h, or 1d' });
                expires = Date.now() + ms;
                durationMsg = `<t:${Math.floor(expires / 1000)}:R>`;
            }

            const blacklist = readBlacklist();
            const existingIndex = blacklist.findIndex(i => i.id === targetUser.id);
            
            const blacklistedEntry = { 
                id: targetUser.id, 
                expires, 
                reason: reason || null, 
                moderator: moderatorId 
            };

            if (existingIndex !== -1) {
                blacklist[existingIndex] = blacklistedEntry;
            } else {
                blacklist.push(blacklistedEntry);
            }

            writeBlacklist(blacklist);

            if (shouldDM) {
                try {
                    const dmEmbed = new ContainerBuilder()
                        .setAccentColor(0xED4245)
                        .addTextDisplayComponents(td => td.setContent(`## you have been blacklisted`))
                        .addSeparatorComponents(sep => sep.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
                        .addTextDisplayComponents(td => td.setContent(`you were blacklisted by <@${moderatorId}> (**${interaction.user.username}** | \`${moderatorId}\`)`));
                    
                    if (reason) {
                        dmEmbed.addSeparatorComponents(sep => sep.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
                               .addTextDisplayComponents(td => td.setContent(`**reason:**\n${reason}`));
                    }
                    
                    let durationContent = `**duration:**\n${durationStr || 'permanent'}`;
                    if (expires) {
                        durationContent += `\n**unblacklisted at:** <t:${Math.floor(expires / 1000)}:F> (<t:${Math.floor(expires / 1000)}:R>)`;
                    }

                    dmEmbed.addSeparatorComponents(sep => sep.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
                           .addTextDisplayComponents(td => td.setContent(durationContent));

                    await targetUser.send({ 
                        components: [dmEmbed],
                        flags: [MessageFlags.IsComponentsV2]
                    }).catch(() => {});
                } catch (e) {}
            }

            return interaction.editReply({ content: `ok blacklisted ${targetUser.tag} (${durationMsg})` });
        }

        if (subcommand === 'remove') {
            let blacklist = readBlacklist();
            if (!blacklist.find(i => i.id === targetUser.id)) {
                return interaction.editReply({ content: 'that user is not blacklisted' });
            }
            blacklist = blacklist.filter(i => i.id !== targetUser.id);
            writeBlacklist(blacklist);
            return interaction.editReply({ content: `ok unblacklisted ${targetUser.tag}` });
        }

        if (subcommand === 'list') {
            const blacklist = readBlacklist();
            if (blacklist.length === 0) {
                return interaction.editReply({ content: 'no one is blacklisted' });
            }
            
            let currentPage = 0;
            const generatePage = async (page) => {
                const totalPages = Math.ceil(blacklist.length / 5);
                const pageData = blacklist.slice(page * 5, (page * 5) + 5);
                
                const userList = await Promise.all(pageData.map(async item => {
                    const u = await interaction.client.users.fetch(item.id).catch(() => ({ id: item.id, tag: 'Unknown User' }));
                    const expiryText = item.expires ? `<t:${Math.floor(item.expires/1000)}:R>` : 'permanent';
                    const reasonText = item.reason || 'N/A';
                    const modText = item.moderator ? `<@${item.moderator}>` : 'N/A';
                    
                    return `**User:** ${u.tag} (\`${u.id}\`)\n**Expires:** ${expiryText}\n**Reason:** ${reasonText}\n**Moderator:** ${modText}\n`;
                }));
                
                const container = new ContainerBuilder()
                    .addTextDisplayComponents(td => td.setContent(`## blacklisted users\npage ${page + 1} of ${totalPages}\n\n${userList.join('\n---\n')}`));
                const row = new ActionRowBuilder().addComponents(
                    new ButtonBuilder().setCustomId('bl_prev').setLabel('<').setStyle(ButtonStyle.Primary).setDisabled(page === 0),
                    new ButtonBuilder().setCustomId('bl_next').setLabel('>').setStyle(ButtonStyle.Primary).setDisabled(page + 1 >= totalPages)
                );
                return { components: [container, row], flags: [MessageFlags.IsComponentsV2] };
            };
            
            const response = await interaction.editReply(await generatePage(currentPage));
            const collector = response.createMessageComponentCollector({ componentType: ComponentType.Button, time: 300_000 });

            collector.on('collect', async i => {
                if (i.user.id !== interaction.user.id) { 
                    await i.reply({ content: `this aint for u lol`, flags: [MessageFlags.Ephemeral] });
                    return;
                }
                if (i.customId === 'bl_prev') currentPage--;
                if (i.customId === 'bl_next') currentPage++;
                await i.update(await generatePage(currentPage));
            });
            
            collector.on('end', async () => {
                try {
                    const finalPage = await generatePage(currentPage);
                    finalPage.components[1].components.forEach(c => c.setDisabled(true));
                    await interaction.editReply(finalPage);
                } catch {}
            });
        }
    },
};
