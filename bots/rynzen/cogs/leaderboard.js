const { SlashCommandBuilder, ContainerBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType, MessageFlags, TextDisplayBuilder, SeparatorBuilder } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');

const PAGE_SIZE = 10;
const raidsDbPath = path.join(process.cwd(), 'data', 'raids.json');

const readDb = () => {
    try {
        if (fs.existsSync(raidsDbPath)) {
            return JSON.parse(fs.readFileSync(raidsDbPath, 'utf-8'));
        }
    } catch (e) {
        console.error('Failed to read raids.json:', e);
    }
    return { total_raids: 0, user_raids: {} };
};

const generateLeaderboardPage = async (interaction, page, searchUser = null) => {
    const db = readDb();
    const totalRaids = db.total_raids;
    
    let sortedUsers = Object.entries(db.user_raids)
        .map(([user_id, raid_count]) => ({ user_id, raid_count }))
        .sort((a, b) => b.raid_count - a.raid_count);

    if (searchUser) {
        sortedUsers = sortedUsers.filter(u => u.user_id === searchUser.id);
    }

    const totalUsers = sortedUsers.length;
    const totalPages = Math.ceil(totalUsers / PAGE_SIZE);
    const offset = page * PAGE_SIZE;
    const pageData = sortedUsers.slice(offset, offset + PAGE_SIZE);

    let userListString = 'no one has r4ided yet';
    if (searchUser && pageData.length === 0) {
        userListString = `no raid data found for ${searchUser.tag}`;
    } else if (pageData.length > 0) {
        const userFetchPromises = pageData.map(row => interaction.client.users.fetch(row.user_id).catch(() => ({ id: row.user_id, tag: 'Unknown User' })));
        const users = await Promise.all(userFetchPromises);
        
        userListString = users.map((user, index) => {
            const userRankData = sortedUsers.findIndex(u => u.user_id === user.id);
            const rank = userRankData !== -1 ? userRankData + 1 : offset + index + 1;
            const raidCount = pageData.find(r => r.user_id === user.id)?.raid_count || 0;
            return `${rank}. ${user.tag} - \`${raidCount}\` r4ids`;
        }).join('\n');
    }
    
    const title = searchUser ? `search results for ${searchUser.tag}` : `## r4id leaderboard\n**total r4ids:** ${totalRaids}`;

    const container = new ContainerBuilder()
        .addTextDisplayComponents(td => td.setContent(title))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(td => td.setContent(userListString));

    if (!searchUser) {
        container.addSeparatorComponents(new SeparatorBuilder())
                 .addTextDisplayComponents(td => td.setContent(`page ${page + 1} of ${totalPages > 0 ? totalPages : 1}`));
        
        const prevButton = new ButtonBuilder().setCustomId('lb_prev').setLabel('previous').setStyle(ButtonStyle.Secondary).setDisabled(page === 0);
        const nextButton = new ButtonBuilder().setCustomId('lb_next').setLabel('next').setStyle(ButtonStyle.Secondary).setDisabled(page + 1 >= totalPages);
        container.addActionRowComponents(row => row.addComponents(prevButton, nextButton));
    }

    return container;
};

module.exports = {
    data: new SlashCommandBuilder()
        .setName('leaderboard')
        .setDescription('shows the raid leaderboard works with userids too')
        .addUserOption(option =>
            option.setName('search')
                .setDescription('find a specific user on the leaderboard')
                .setRequired(false))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async execute(interaction) {
        await interaction.deferReply({ flags: [] });

        const searchUser = interaction.options.getUser('search');
        let currentPage = 0;

        try {
            const initialContainer = await generateLeaderboardPage(interaction, currentPage, searchUser);
            
            const response = await interaction.editReply({
                components: [initialContainer],
                flags: [MessageFlags.IsComponentsV2],
            });

            if (searchUser) return; // no collector for search results

            const collector = response.createMessageComponentCollector({
                componentType: ComponentType.Button,
                time: 300_000,
            });

            collector.on('collect', async i => {
                if (i.user.id !== interaction.user.id) {
                    await i.reply({ content: `this aint for u lol`, flags: [MessageFlags.Ephemeral] });
                    return;
                }
                
                await i.deferUpdate();

                const db = readDb();
                const totalUsers = Object.keys(db.user_raids).length;
                const totalPages = Math.ceil(totalUsers / PAGE_SIZE);

                if (i.customId === 'lb_prev' && currentPage > 0) {
                    currentPage--;
                } else if (i.customId === 'lb_next' && currentPage + 1 < totalPages) {
                    currentPage++;
                }
                
                const updatedContainer = await generateLeaderboardPage(i, currentPage);
                await interaction.editReply({ components: [updatedContainer] });
            });

            collector.on('end', async () => {
                try {
                    const finalContainer = await generateLeaderboardPage(interaction, currentPage);
                    finalContainer.components.find(c => c.data.type === 1).components.forEach(button => button.setDisabled(true));
                    await interaction.editReply({ components: [finalContainer] }).catch(() => {});
                } catch {}
            });

        } catch (error) {
            console.error('failed to generate leaderboard:', error);
            if (interaction.deferred || interaction.replied) {
                await interaction.editReply({ content: 'could not fetch the leaderboard', components: [] });
            }
        }
    }
};
