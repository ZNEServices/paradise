const { ContainerBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType, Events } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');

const CHANNEL_ID = require('../config.json').LIVE_LB_CHANNEL_ID;
const ROLE_GUILD_ID = require('../config.json').HOME_GUILD_ID;
const ROLE_ID = require('../config.json').LIVE_LB_ROLE_ID;
const REQUIRED_RAIDS = 1000;
const STATE_PATH = path.join(process.cwd(), 'data', 'leaderboard_state.json');
const RAIDS_PATH = path.join(process.cwd(), 'data', 'raids.json');

let state = { messageId: null };

const loadState = () => {
    try {
        if (fs.existsSync(STATE_PATH)) state = JSON.parse(fs.readFileSync(STATE_PATH, 'utf-8'));
    } catch (e) { console.error('[Live LB] Failed to load state:', e); }
};

const saveState = () => {
    try { fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2)); } 
    catch (e) { console.error('[Live LB] Failed to save state:', e); }
};

const readDb = () => {
    try {
        if (fs.existsSync(RAIDS_PATH)) return JSON.parse(fs.readFileSync(RAIDS_PATH, 'utf-8'));
    } catch (e) { console.error('[Live LB] Failed to read raids.json:', e); }
    return { total_raids: 0, user_raids: {} };
};

const updateLiveLeaderboard = async (client) => {
    if (!client.isReady()) return;
    const db = readDb();
    const sortedUsers = Object.entries(db.user_raids).sort(([, a], [, b]) => b - a).slice(0, 15);

    let userListString = 'no one has r4ided yet';
    if (sortedUsers.length > 0) {
        const userObjects = await Promise.all(sortedUsers.map(([id]) => client.users.fetch(id).catch(() => ({ id, tag: 'Unknown User' }))));
        userListString = userObjects.map((user, index) => {
            const raidCount = sortedUsers.find(([id]) => id === user.id)[1];
            return `${index + 1}. ${user.tag} - \`${raidCount}\` r4ids`;
        }).join('\n');
    }

    const container = new ContainerBuilder()
        .addTextDisplayComponents(td => td.setContent(`## live r4id leaderboard\n**total r4ids:** ${db.total_raids}`))
        .addSeparatorComponents()
        .addTextDisplayComponents(td => td.setContent(userListString))
        .addSeparatorComponents()
        .addTextDisplayComponents(td => td.setContent(`reach 1000 r4ids to get the <@&${ROLE_ID}> role (to flex)`))
        .addActionRowComponents(row => row.addComponents(
            new ButtonBuilder().setCustomId('lb_ephemeral_prev').setLabel('<').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('lb_ephemeral_next').setLabel('>').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('get_tuff_raider_role').setLabel('get tuff raider role!!!').setStyle(ButtonStyle.Danger)
        ));

    try {
        const channel = await client.channels.fetch(CHANNEL_ID);
        const payload = { components: [container], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } };
        
        if (state.messageId) {
            const message = await channel.messages.fetch(state.messageId).catch(() => null);
            if (message) { await message.edit(payload); return; }
        }
        const newMessage = await channel.send(payload);
        state.messageId = newMessage.id;
        saveState();
    } catch (e) {
        console.error('[Live LB] Failed to update message:', e);
        if (e.code === 10008) { state.messageId = null; saveState(); }
    }
};

const generateEphemeralPage = async (client, page) => {
    const db = readDb();
    const sortedUsers = Object.entries(db.user_raids).sort(([, a], [, b]) => b - a);
    const totalUsers = sortedUsers.length;
    const totalPages = Math.ceil(totalUsers / 20);
    const offset = page * 20;
    const pageData = sortedUsers.slice(offset, offset + 20);
    
    let userListString = 'no more users';
    if (pageData.length > 0) {
        const userObjects = await Promise.all(pageData.map(([id]) => client.users.fetch(id).catch(() => ({ id, tag: 'Unknown User' }))));
        userListString = userObjects.map((user, index) => {
            const rank = offset + index + 1;
            const raidCount = pageData.find(([id]) => id === user.id)[1];
            return `${rank}. ${user.tag} - \`${raidCount}\` r4ids`;
        }).join('\n');
    }

    const container = new ContainerBuilder()
        .addTextDisplayComponents(td => td.setContent(`## full r4id leaderboard\npage ${page + 1} of ${totalPages > 0 ? totalPages : 1}`))
        .addSeparatorComponents()
        .addTextDisplayComponents(td => td.setContent(userListString));
        
    const prevButton = new ButtonBuilder().setCustomId('ephemeral_lb_prev').setLabel('<').setStyle(ButtonStyle.Secondary).setDisabled(page === 0);
    const nextButton = new ButtonBuilder().setCustomId('ephemeral_lb_next').setLabel('>').setStyle(ButtonStyle.Secondary).setDisabled(page + 1 >= totalPages);

    return { container, prevButton, nextButton };
};

module.exports = (client) => {
    client.updateLiveLeaderboard = () => updateLiveLeaderboard(client);

    client.on('interactionCreate', async interaction => {
        if (!interaction.isButton()) return;
        
        if (interaction.customId === 'get_tuff_raider_role') {
            const db = readDb();
            if ((db.user_raids[interaction.user.id] || 0) < REQUIRED_RAIDS) {
                return interaction.reply({ content: 'you need 1000 r4ids nigga', flags: [MessageFlags.Ephemeral] });
            }
            try {
                const guild = await client.guilds.fetch(ROLE_GUILD_ID);
                const member = await guild.members.fetch(interaction.user.id);
                if (member.roles.cache.has(ROLE_ID)) {
                    return interaction.reply({ content: 'you already got it vro', flags: [MessageFlags.Ephemeral] });
                }
                await member.roles.add(ROLE_ID);
                await interaction.reply({ content: 'thanks for 1k r4ids!! love you mf', flags: [MessageFlags.Ephemeral] });
            } catch (e) {
                console.error('[Live LB] Failed to give role:', e);
                await interaction.reply({ content: 'couldnt give u the role something went wrong', flags: [MessageFlags.Ephemeral] });
            }
        } else if (interaction.customId === 'lb_ephemeral_prev' || interaction.customId === 'lb_ephemeral_next') {
            let currentPage = 0;
            const { container, prevButton, nextButton } = await generateEphemeralPage(client, currentPage);
            const row = new ActionRowBuilder().addComponents(prevButton, nextButton);

            const res = await interaction.reply({ components: [container, row], flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral], withResponse: true });
            const response = res.resource.message;

            const collector = response.createMessageComponentCollector({ componentType: ComponentType.Button, time: 300_000 });
            
            collector.on('collect', async i => {
                if (i.user.id !== interaction.user.id) { return i.reply({ content: `this aint for u lol`, flags: [MessageFlags.Ephemeral] }); }
                
                if (i.customId === 'ephemeral_lb_prev') currentPage--;
                if (i.customId === 'ephemeral_lb_next') currentPage++;

                const { container: newContainer, prevButton: newPrev, nextButton: newNext } = await generateEphemeralPage(client, currentPage);
                const newRow = new ActionRowBuilder().addComponents(newPrev, newNext);
                await i.update({ components: [newContainer, newRow] }).catch(() => {});
            });
            
            collector.on('end', async () => {
                const { container: finalContainer, prevButton: finalPrev, nextButton: finalNext } = await generateEphemeralPage(client, currentPage);
                finalPrev.setDisabled(true);
                finalNext.setDisabled(true);
                const finalRow = new ActionRowBuilder().addComponents(finalPrev, finalNext);
                await response.edit({ components: [finalContainer, finalRow] }).catch(()=>{});
            });
        }
    });

    client.once(Events.ClientReady, () => {
        loadState();
        client.updateLiveLeaderboard();
        let debounceTimeout;
        fs.watch(RAIDS_PATH, (event) => {
            if (event === 'change') {
                clearTimeout(debounceTimeout);
                debounceTimeout = setTimeout(() => {
                    client.updateLiveLeaderboard();
                }, 2000);
            }
        });
    });
};
