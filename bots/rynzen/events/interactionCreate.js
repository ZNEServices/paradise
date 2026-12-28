const { Events, MessageFlags } = require('discord.js');
const { logCommandUsage } = require('../handlers/command_log_handler');
const fs = require('node:fs');
const path = require('node:path');

const statsDataPath = path.join(process.cwd(), 'data', 'stats.json');
const invitePath = path.join(process.cwd(), 'config.conf');

const readJson = (p) => { try { if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')); } catch {} return {}; };
const writeJson = (p, d) => { try { fs.writeFileSync(p, JSON.stringify(d, null, 2)); } catch(e) { console.error(e); }};
const readFile = (p) => { try { if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8'); } catch {} return ''; };

module.exports = {
    name: Events.InteractionCreate,
    async execute(interaction, client) {
        if (interaction.isButton()) {
            const command = client.commands.find(c => 
                c.buttons && c.buttons.some(b => interaction.customId.startsWith(b))
            );
            if (command && command.executeButton) {
                try {
                    return await command.executeButton(interaction);
                } catch (error) {
                    console.error(`error executing button for ${command.data.name}:`, error);
                    try {
                        if (!interaction.replied && !interaction.deferred) {
                            await interaction.reply({ content: 'an error occurred with this button.', flags: [MessageFlags.Ephemeral] });
                        }
                    } catch (e) {}
                }
            }
        }

        if (!interaction.isChatInputCommand() && !interaction.isContextMenuCommand()) {
            if (interaction.isAutocomplete()) {
                const command = client.commands.get(interaction.commandName);
                if (!command || !command.autocomplete) return;
                try { await command.autocomplete(interaction); } catch (error) { console.error(`error during autocomplete for '${interaction.commandName}':`, error); }
            }
            return;
        }

        const inviteLink = readFile(invitePath).trim() || 'https://discord.gg/rynzen';
        const requiredRoleId = client.config.RYNZEN_USER_ROLE_ID;
        let member;
        
        try {
            const homeGuild = await client.guilds.fetch(client.config.HOME_GUILD_ID);
            member = await homeGuild.members.fetch(interaction.user.id);
        } catch (e) {}

        if (client.blacklist.has(interaction.user.id)) {
            const isAdmin = member && client.config.ADMIN_ROLE_ID && member.roles.cache.has(client.config.ADMIN_ROLE_ID);
            if (!isAdmin) {
                return interaction.reply({ content: 'you are blacklisted from using rynzen.', flags: [MessageFlags.Ephemeral] });
            }
        }
        
        if (requiredRoleId) {
            if (!member || !member.roles.cache.has(requiredRoleId)) {
                return interaction.reply({
                    content: `hi so this bot doesn't work without you verifying in our discord server:\n${inviteLink}\nif you're already in our server, then you must verify in-order to use the bot!!\n## [CLICK HERE TO VERIFY!!](https://vaultcord.win/rynzen)`,
                    flags: [MessageFlags.Ephemeral]
                });
            }
        }
        
        const commandName = interaction.commandName;
        
        if (interaction.inGuild() && interaction.channel) {
            const guildId = interaction.guild.id;
            const channelId = interaction.channel.id;
            
            let isAdminInHomeGuild = false;
            if (client.config.HOME_GUILD_ID && client.config.ADMIN_ROLE_ID) {
                try {
                    const homeGuild = await client.guilds.fetch(client.config.HOME_GUILD_ID).catch(() => null);
                    if (homeGuild) {
                        const member = await homeGuild.members.fetch(interaction.user.id).catch(() => null);
                        if (member) {
                            isAdminInHomeGuild = member.roles.cache.has(client.config.ADMIN_ROLE_ID);
                        }
                    }
                } catch (e) {}
            }
            
            const isServerBlocked = client.config.BLOCKED_SERVERS.includes(guildId);
            const isChannelBlocked = client.config.BLOCKED_CHANNELS.includes(channelId);
            const isCommandAllowed = client.config.ALLOWED_COMMANDS_IN_BLOCKED.includes(commandName);
            if ((isServerBlocked || isChannelBlocked) && !isCommandAllowed && !isAdminInHomeGuild) {
                try { await interaction.reply({ content: 'haha nga thought😂✌🏻', flags: [] });
                } catch (e) { console.error('failed to send safety block message:', e); } return;
            }
        }

        const command = client.commands.get(commandName);
        if (!command) { console.error(`no command matching ${commandName} was found.`); return; }

        try {
            const statsData = readJson(statsDataPath);
            statsData.command_usage ??= {};
            statsData.command_usage[commandName] = (statsData.command_usage[commandName] || 0) + 1;
            statsData.last_command = { name: commandName, user: interaction.user.id, time: Date.now() };
            writeJson(statsDataPath, statsData);
        } catch(e) { console.error('failed to log command for stats:', e); }

        const startTime = Date.now();
        let commandError = null;

        try {
            await command.execute(interaction);
        } catch (error) {
            commandError = error; console.error(`error executing command '${commandName}':`, error);
            try {
                if (interaction.replied || interaction.deferred) {
                    await interaction.followUp({ content: 'an error occurred while executing this command.', flags: [MessageFlags.Ephemeral] });
                } else {
                    await interaction.reply({ content: 'an error occurred while executing this command.', flags: [MessageFlags.Ephemeral] });
                }
            } catch (e) {
                console.error('failed to send error reply:', e);
            }
        } finally {
            if (interaction.isChatInputCommand()) {
                 const executionTime = Date.now() - startTime;
                 logCommandUsage(interaction, executionTime, commandError).catch(console.error);
            }
        }
    },
};
