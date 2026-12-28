const { SlashCommandBuilder, ContainerBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ChannelType, ModalBuilder, TextInputBuilder, TextInputStyle, ComponentType, MessageFlags, TextDisplayBuilder, SeparatorBuilder } = require('discord.js');
const { request } = require('undici');
const fs = require('node:fs');
const path = require('node:path');
const { generateKey, massGenerate, redeemKey, getPremiumLevel, removePremium, updatePremium, getAllPremiumUsers, LEVELS, KEYWORDS } = require('../utils/premium_manager');

const raidsDbPath = path.join(process.cwd(), 'data', 'raids.json');
const gifStealersPath = path.join(process.cwd(), 'data', 'gif_stealers.json');
const templatesPath = path.join(process.cwd(), 'templates');
const presetsPath = path.join(process.cwd(), 'data', 'user', 'presets');
const grabbersPath = path.join(process.cwd(), 'data', 'grabbers');
const AUTH_API_URL = 'https://rynzenapi.pythonanywhere.com/api/read/auth';
const mediaRegex = /https?:\/\/\S+\.(?:png|jpg|jpeg|gif|webp)/gi;

const readJson = (p) => { try { if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { } return null; };
const writeJson = (p, d) => { try { fs.writeFileSync(p, JSON.stringify(d, null, 2)); } catch(e) { } };
const readDir = (p) => { try { if (fs.existsSync(p)) return fs.readdirSync(p); } catch {} return []; };
const readFile = (p) => { try { if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8'); } catch {} return ''; };
const writeFile = (p, d) => { try { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, d); } catch(e) { }};
const deleteFile = (p) => { try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch(e) { } };
const adminActionLog = async (client, action, user, details) => { try { const channel = await client.channels.fetch(client.config.LOG_CHANNEL_ID); if (channel?.isTextBased()) await channel.send(`Admin Log:\nUser: ${user.username} (${user.id})\nAction: ${action}\nDetails: ${details}`); } catch(e) { } };

module.exports = {
    data: new SlashCommandBuilder().setName('admin-tools').setDescription('access the bot control panel').setIntegrationTypes(0, 1).setContexts(0, 1, 2),
    async execute(interaction) {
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
            return interaction.reply({ content: 'u dont have permission to use this', flags: [MessageFlags.Ephemeral] });
        }

        let state = { 
            view: 'main', 
            page: 0, 
            authPage: 0,
            mediaPage: 0,
            msg: null, 
            selectedUser: null, 
            selectedFile: null, 
            selectedChannel: null, 
            fullAuthData:[], 
            authData:[], 
            authRecordIndex: 0,
            authSubPage: 0,
            authDetailMode: 'info',
            mediaUsers: [],
            filteredMediaUsers:[],
            premium_level: 'plus',
            premium_keyword: 'random',
            premium_duration: '30d',
            premium_amount: 1,
            selectedPremiumUser: null,
        };

        const generatePanel = async () => {
            const client = interaction.client;
            
            if (state.view === 'main') {
                const c = new ContainerBuilder().addTextDisplayComponents(td => td.setContent('## rynzen admin tools')); if (state.msg) c.addSeparatorComponents().addTextDisplayComponents(td => td.setContent(state.msg));
                c.addSeparatorComponents().addActionRowComponents(row => row.addComponents(new ButtonBuilder().setCustomId('admin_lb_manager').setLabel('leaderboard').setStyle(ButtonStyle.Primary), new ButtonBuilder().setCustomId('admin_templates').setLabel('templates').setStyle(ButtonStyle.Primary), new ButtonBuilder().setCustomId('admin_presets').setLabel('presets').setStyle(ButtonStyle.Primary), new ButtonBuilder().setCustomId('admin_say').setLabel('admin say').setStyle(ButtonStyle.Primary) ));
                c.addActionRowComponents(row => row.addComponents( new ButtonBuilder().setCustomId('admin_auth_history').setLabel('auth history').setStyle(ButtonStyle.Primary), new ButtonBuilder().setCustomId('admin_scan_media').setLabel('scan preset media').setStyle(ButtonStyle.Primary), new ButtonBuilder().setCustomId('admin_premium').setLabel('premium manager').setStyle(ButtonStyle.Primary), new ButtonBuilder().setCustomId('admin_premium_list').setLabel('premium users').setStyle(ButtonStyle.Primary) ));
                c.addActionRowComponents(r => r.addComponents(new ButtonBuilder().setCustomId('admin_gif_access').setLabel('gif stealers').setStyle(ButtonStyle.Secondary), new ButtonBuilder().setCustomId('admin_restart').setLabel('restart').setStyle(ButtonStyle.Danger)));
                c.addSeparatorComponents(new SeparatorBuilder()).addTextDisplayComponents(td => td.setContent('*thanks gemini oykfktktmns*')); return { components: [c] };
            }

            if (state.view === 'preset_media_scan') {
                const total = state.filteredMediaUsers.length;
                const c = new ContainerBuilder().addTextDisplayComponents(td => td.setContent(`## preset media scan\nuser **${state.mediaPage + 1}/${total}**`));
                
                if (total === 0) {
                    c.addSeparatorComponents().addTextDisplayComponents(td => td.setContent('no users found matching criteria.'));
                } else {
                    const userId = state.filteredMediaUsers[state.mediaPage];
                    const guild = await client.guilds.fetch(client.config.HOME_GUILD_ID).catch(() => null);
                    const member = guild ? await guild.members.fetch(userId).catch(() => null) : null;
                    const user = member ? member.user : await client.users.fetch(userId).catch(() => ({ username: 'unknown' }));
                    
                    const inServer = member ? '✅ true' : '❌ false';
                    const userFiles = readDir(path.join(presetsPath, userId));
                    let mediaFound =[];
                    for (const file of userFiles) {
                        const content = readFile(path.join(presetsPath, userId, file));
                        const matches = content.match(mediaRegex);
                        if (matches) matches.forEach(m => mediaFound.push(`• file \`${file}\`: ${m}`));
                    }

                    c.addSeparatorComponents().addTextDisplayComponents(td => td.setContent(`**user:** ${user.username} (<@${userId}>)\n**id:** \`${userId}\`\n**in server:** ${inServer}`));
                    if (mediaFound.length > 0) {
                        const list = mediaFound.join('\n');
                        c.addSeparatorComponents().addTextDisplayComponents(td => td.setContent(`**media found:**\n${list.slice(0, 1500)}${list.length > 1500 ? '...' : ''}`));
                    } else {
                        c.addSeparatorComponents().addTextDisplayComponents(td => td.setContent('no links found for this user.'));
                    }
                }

                c.addSeparatorComponents().addActionRowComponents(r => r.addComponents(
                    new ButtonBuilder().setCustomId('media_prev').setLabel('<').setStyle(ButtonStyle.Secondary).setDisabled(state.mediaPage === 0),
                    new ButtonBuilder().setCustomId('media_jump').setLabel('jump').setStyle(ButtonStyle.Secondary),
                    new ButtonBuilder().setCustomId('media_next').setLabel('>').setStyle(ButtonStyle.Secondary).setDisabled(state.mediaPage >= total - 1)
                ));
                c.addActionRowComponents(r => r.addComponents(
                    new ButtonBuilder().setCustomId('media_search_id').setLabel('search id').setStyle(ButtonStyle.Primary).setEmoji('🔍'),
                    new ButtonBuilder().setCustomId('media_search_name').setLabel('search name').setStyle(ButtonStyle.Primary).setEmoji('👤'),
                    new ButtonBuilder().setCustomId('media_reset').setLabel('reset').setStyle(ButtonStyle.Danger)
                ));
                c.addActionRowComponents(r => r.addComponents(new ButtonBuilder().setCustomId('admin_back_main').setLabel('back').setStyle(ButtonStyle.Secondary)));
                return { components: [c] };
            }

            if (state.view === 'auth_history_list') {
                const pageSize = 10;
                const totalPages = Math.ceil(state.authData.length / pageSize) || 1;
                state.authPage = Math.min(Math.max(0, state.authPage), totalPages - 1);
                const start = state.authPage * pageSize;
                const end = start + pageSize;
                const pageData = state.authData.slice(start, end);
                const c = new ContainerBuilder().addTextDisplayComponents(td => td.setContent(`## auth history`));
                if (state.msg) c.addSeparatorComponents().addTextDisplayComponents(td => td.setContent(state.msg));
                c.addTextDisplayComponents(td => td.setContent(`total records: **${state.authData.length}** | page **${state.authPage + 1}/${totalPages}**`));
                if (pageData.length === 0) {
                    c.addSeparatorComponents().addTextDisplayComponents(td => td.setContent('no records found'));
                } else {
                    const desc = pageData.map((record, i) => `**${start + i + 1}.** ${record.user?.username || 'unknown'} (\`${record.user?.id}\`) - <t:${Math.floor(new Date(record.timestamp).getTime() / 1000)}:R>`).join('\n');
                    c.addSeparatorComponents().addTextDisplayComponents(td => td.setContent(desc));
                    const select = new StringSelectMenuBuilder().setCustomId('auth_record_select').setPlaceholder('select record...').addOptions(pageData.map((record, i) => ({ label: `${record.user?.username} (${record.ip_address})`.slice(0, 100), value: `${start + i}` })));
                    c.addSeparatorComponents().addActionRowComponents(r => r.addComponents(select));
                }
                c.addSeparatorComponents().addActionRowComponents(r => r.addComponents(new ButtonBuilder().setCustomId('auth_prev').setLabel('<').setStyle(ButtonStyle.Secondary).setDisabled(state.authPage === 0), new ButtonBuilder().setCustomId('auth_select_page').setLabel('select page').setStyle(ButtonStyle.Secondary), new ButtonBuilder().setCustomId('auth_next').setLabel('>').setStyle(ButtonStyle.Secondary).setDisabled(state.authPage >= totalPages - 1)));
                c.addActionRowComponents(r => r.addComponents(new ButtonBuilder().setCustomId('auth_search_query').setLabel('search username/id').setStyle(ButtonStyle.Primary).setEmoji('🔍'), new ButtonBuilder().setCustomId('auth_reset').setLabel('reset filters').setStyle(ButtonStyle.Danger)));
                c.addActionRowComponents(r => r.addComponents(new ButtonBuilder().setCustomId('admin_back_main').setLabel('back').setStyle(ButtonStyle.Secondary))); 
                return { components: [c] };
            }

            if (state.view === 'auth_history_details') {
                const record = state.authData[state.authRecordIndex];
                if (!record) {
                    state.view = 'auth_history_list';
                    return await generatePanel();
                }

                const user = record.user;
                const totalUsers = state.authData.length;
                
                const c = new ContainerBuilder()
                    .addTextDisplayComponents(td => td.setContent(`## auth details | user ${state.authRecordIndex + 1} of ${totalUsers}`))
                    .addSeparatorComponents();
                    
                let subTotalPages = 1;
                
                if (state.authDetailMode === 'info') {
                    c.addTextDisplayComponents(td => td.setContent(
                        `**user:** ${user?.global_name || user?.username || 'unknown'} (\`${user?.id || 'none'}\`)\n` +
                        `**ip:** \`${record.ip_address || 'unknown'}\`\n` +
                        `**country:** \`${record.country || 'unknown'}\`\n` +
                        `**timestamp:** <t:${Math.floor(new Date(record.timestamp).getTime() / 1000)}:f>`
                    )).addSeparatorComponents();
                    
                    const guilds = record.guilds ||[];
                    subTotalPages = Math.ceil(guilds.length / 15) || 1;
                    state.authSubPage = Math.min(Math.max(0, state.authSubPage), subTotalPages - 1);
                    
                    const pageGuilds = guilds.slice(state.authSubPage * 15, state.authSubPage * 15 + 15);
                    const guildStr = pageGuilds.length > 0 ? pageGuilds.map(g => `> • ${g.name} (${g.id})${g.owner ? ' **(owner)**' : ''}`).join('\n') : 'no guild info';
                    
                    c.addTextDisplayComponents(td => td.setContent(`**guilds (${guilds.length}) - page ${state.authSubPage + 1}/${subTotalPages}:**\n${guildStr}`));
                } else {
                    const dataToShow = state.authDetailMode === 'headers' ? (record.headers || record.req_headers || 'no headers') : (record.token_info || record.token || record);
                    const strData = JSON.stringify(dataToShow, null, 2);
                    
                    const chunks = strData.match(/[\s\S]{1,1800}/g) || ['empty'];
                    subTotalPages = chunks.length;
                    state.authSubPage = Math.min(Math.max(0, state.authSubPage), subTotalPages - 1);
                    
                    c.addTextDisplayComponents(td => td.setContent(`**${state.authDetailMode} raw data (page ${state.authSubPage + 1}/${subTotalPages}):**\n\`\`\`json\n${chunks[state.authSubPage]}\n\`\`\``));
                }

                c.addSeparatorComponents();
                
                c.addActionRowComponents(r => r.addComponents(
                    new ButtonBuilder().setCustomId('auth_det_sub_prev').setLabel('< page').setStyle(ButtonStyle.Secondary).setDisabled(state.authSubPage === 0),
                    new ButtonBuilder().setCustomId('auth_det_sub_next').setLabel('page >').setStyle(ButtonStyle.Secondary).setDisabled(state.authSubPage >= subTotalPages - 1),
                    new ButtonBuilder().setCustomId('auth_det_user_prev').setLabel('< prev user').setStyle(ButtonStyle.Primary).setDisabled(state.authRecordIndex === 0),
                    new ButtonBuilder().setCustomId('auth_det_user_next').setLabel('next user >').setStyle(ButtonStyle.Primary).setDisabled(state.authRecordIndex >= totalUsers - 1)
                ));
                
                c.addActionRowComponents(r => r.addComponents(
                    new ButtonBuilder().setCustomId('auth_mode_info').setLabel('info & guilds').setStyle(state.authDetailMode === 'info' ? ButtonStyle.Success : ButtonStyle.Secondary),
                    new ButtonBuilder().setCustomId('auth_mode_headers').setLabel('headers').setStyle(state.authDetailMode === 'headers' ? ButtonStyle.Success : ButtonStyle.Secondary),
                    new ButtonBuilder().setCustomId('auth_mode_token').setLabel('token data').setStyle(state.authDetailMode === 'token' ? ButtonStyle.Success : ButtonStyle.Secondary),
                    new ButtonBuilder().setCustomId('auth_back_list').setLabel('back to list').setStyle(ButtonStyle.Danger)
                ));
                
                return { components: [c] };
            }

            if (state.view === 'admin_say_select_channel') {
                 const c = new ContainerBuilder().addTextDisplayComponents(td => td.setContent('## admin say\nselect a channel to send a message in'));
                 const components = [c];
                 try {
                     const guild = await client.guilds.fetch(client.config.HOME_GUILD_ID);
                     const channels = guild.channels.cache.filter(ch => ch.type === ChannelType.GuildText).map(ch => ({ label: `#${ch.name}`, value: ch.id }));
                     if (channels.length > 0) {
                        for (let i = 0; i < channels.length; i += 25) {
                            const chunk = channels.slice(i, i + 25);
                            const selectMenu = new StringSelectMenuBuilder().setCustomId(`admin_say_channel_select_${Math.floor(i / 25)}`).setPlaceholder(`select a channel (${i + 1}-${i + chunk.length})...`);
                            selectMenu.addOptions(chunk);
                            components.push(new ActionRowBuilder().addComponents(selectMenu));
                        }
                     } else { c.addTextDisplayComponents(td => td.setContent('no text channels found')); }
                 } catch (e) { c.addTextDisplayComponents(td => td.setContent(`error fetching channels: ${e.message}`)); }
                 components.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('admin_back_main').setLabel('back').setStyle(ButtonStyle.Secondary))); 
                 return { components };
            }
            if (state.view === 'admin_say_send') {
                 const channel = await client.channels.fetch(state.selectedChannel).catch(() => null);
                 const c = new ContainerBuilder().addTextDisplayComponents(td => td.setContent(`## admin say\nsending to: **${channel ? `#${channel.name}` : 'unknown'}**`));
                 if (state.msg) c.addSeparatorComponents().addTextDisplayComponents(td => td.setContent(state.msg));
                 c.addSeparatorComponents().addActionRowComponents(r => r.addComponents( new ButtonBuilder().setCustomId('admin_say_send_button').setLabel('send new message').setStyle(ButtonStyle.Success), new ButtonBuilder().setCustomId('admin_say_change_channel').setLabel('change channel').setStyle(ButtonStyle.Secondary) ));
                 return { components: [c] };
            }
            if (state.view === 'premium') {
                const c = new ContainerBuilder().addTextDisplayComponents(td => td.setContent(`## rynzen premium manager\n**level:** ${LEVELS[state.premium_level]}\n**keyword:** ${state.premium_keyword}\n**duration:** ${state.premium_duration === '-1' ? 'Infinite (-1)' : state.premium_duration}\n**amount:** ${state.premium_amount}`));
                if (state.msg) c.addSeparatorComponents().addTextDisplayComponents(td => td.setContent(state.msg));
                
                const levelSelect = new StringSelectMenuBuilder().setCustomId('admin_premium_level_select').setPlaceholder('select level...').addOptions(
                    { label: 'Plus', value: 'plus', default: state.premium_level === 'plus' },
                    { label: 'Premium', value: 'premium', default: state.premium_level === 'premium' },
                    { label: 'Tuffest', value: 'tuffest', default: state.premium_level === 'tuffest' }
                );

                const keywordOptions = [{ label: 'Random', value: 'random', default: state.premium_keyword === 'random' }];
                KEYWORDS.forEach(k => keywordOptions.push({ label: k, value: k, default: state.premium_keyword === k }));
                const keywordSelect = new StringSelectMenuBuilder().setCustomId('admin_premium_keyword_select').setPlaceholder('select keyword...').addOptions(keywordOptions);

                const components = [
                    c,
                    new ActionRowBuilder().addComponents(levelSelect),
                    new ActionRowBuilder().addComponents(keywordSelect),
                    new ActionRowBuilder().addComponents(
                        new ButtonBuilder().setCustomId('admin_premium_set_duration').setLabel('set duration').setStyle(ButtonStyle.Secondary),
                        new ButtonBuilder().setCustomId('admin_premium_set_amount').setLabel('set amount').setStyle(ButtonStyle.Secondary)
                    ),
                    new ActionRowBuilder().addComponents(
                        new ButtonBuilder().setCustomId('admin_premium_generate_now').setLabel('generate key(s)').setStyle(ButtonStyle.Success),
                        new ButtonBuilder().setCustomId('admin_back_main').setLabel('back').setStyle(ButtonStyle.Danger)
                    )
                ];
                return { components };
            }
            if (state.view === 'premium_list') {
                const users = getAllPremiumUsers();
                let entries = Object.entries(users).sort((a, b) => b[1].expires - a[1].expires);
                if (state.premiumListFilter) {
                   const q = state.premiumListFilter.toLowerCase();
                   const filtered = [];
                   for (const [id, data] of entries) {
                       if (id === q) { filtered.push([id, data]); continue; }
                       const user = await client.users.fetch(id).catch(() => null);
                       if (user && (user.username.toLowerCase().includes(q) || (user.globalName && user.globalName.toLowerCase().includes(q)))) filtered.push([id, data]);
                   }
                   entries = filtered;
                }
                const totalPages = Math.ceil(entries.length / 5) || 1;
                state.page = Math.min(Math.max(0, state.page), totalPages - 1);
                
                const pageData = entries.slice(state.page * 5, state.page * 5 + 5);
                const c = new ContainerBuilder().addTextDisplayComponents(td => td.setContent(`## premium user management\ntotal matching: **${entries.length}** | page **${state.page + 1}/${totalPages}**`));
                if (state.msg) c.addSeparatorComponents().addTextDisplayComponents(td => td.setContent(state.msg));

                if (entries.length === 0) {
                    c.addSeparatorComponents().addTextDisplayComponents(td => td.setContent('no premium users found.'));
                } else {
                    const resolvedUsers = await Promise.all(pageData.map(async ([id, data]) => {
                        const user = await client.users.fetch(id).catch(() => ({ username: 'unknown', id }));
                        return { id, data, user };
                    }));
                    const desc = resolvedUsers.map(({id, data, user}) => {
                        const expStr = data.expires === -1 ? 'Infinite' : `<t:${Math.floor(data.expires / 1000)}:R>`;
                        return `**User:** ${user.globalName || user.username} (<@${id}>) | \`${id}\`\n**Level:** ${LEVELS[data.level]}\n**Expires:** ${expStr}\n`;
                    }).join('---\n');
                    c.addSeparatorComponents().addTextDisplayComponents(td => td.setContent(desc));
                    
                    const select = new StringSelectMenuBuilder().setCustomId('admin_premium_user_select').setPlaceholder('select user to manage...').addOptions(resolvedUsers.map(({id, user}) => ({ label: `${user.globalName || user.username} (@${user.username})`.slice(0, 100), value: id })));
                    c.addSeparatorComponents().addActionRowComponents(r => r.addComponents(select));
                }

                c.addSeparatorComponents().addActionRowComponents(r => r.addComponents(
                    new ButtonBuilder().setCustomId('admin_premium_list_prev').setLabel('<').setStyle(ButtonStyle.Secondary).setDisabled(state.page === 0),
                    new ButtonBuilder().setCustomId('admin_premium_list_search').setLabel('search').setStyle(ButtonStyle.Primary).setEmoji('🔍'),
                    new ButtonBuilder().setCustomId('admin_premium_list_reset').setLabel('reset search').setStyle(ButtonStyle.Secondary).setDisabled(!state.premiumListFilter),
                    new ButtonBuilder().setCustomId('admin_premium_list_next').setLabel('>').setStyle(ButtonStyle.Secondary).setDisabled(state.page >= totalPages - 1)
                ));
                c.addActionRowComponents(r => r.addComponents(new ButtonBuilder().setCustomId('admin_back_main').setLabel('back').setStyle(ButtonStyle.Danger)));
                return { components: [c] };
            }

            if (state.view === 'premium_user_detail') {
                const userId = state.selectedPremiumUser;
                const premiumData = getAllPremiumUsers()[userId];
                if (!premiumData) { state.view = 'premium_list'; return await generatePanel(); }

                const user = await client.users.fetch(userId).catch(() => ({ username: 'unknown', tag: 'unknown#0000' }));
                const expStr = premiumData.expires === -1 ? 'Infinite' : `<t:${Math.floor(premiumData.expires / 1000)}:F> (<t:${Math.floor(premiumData.expires / 1000)}:R>)`;
                const c = new ContainerBuilder().addTextDisplayComponents(td => td.setContent(`## managing user: ${user.globalName || user.username}\n**id:** \`${userId}\`\n**level:** ${LEVELS[premiumData.level]}\n**expires:** ${expStr}`));
                if (state.msg) c.addSeparatorComponents().addTextDisplayComponents(td => td.setContent(state.msg));

                const tierSelect = new StringSelectMenuBuilder().setCustomId('admin_premium_user_tier_select').setPlaceholder('change tier...').addOptions(
                    { label: 'Plus', value: 'plus', default: premiumData.level === 'plus' },
                    { label: 'Premium', value: 'premium', default: premiumData.level === 'premium' },
                    { label: 'Tuffest', value: 'tuffest', default: premiumData.level === 'tuffest' }
                );

                const components = [
                    c,
                    new ActionRowBuilder().addComponents(tierSelect),
                    new ActionRowBuilder().addComponents(
                        new ButtonBuilder().setCustomId('admin_premium_user_add_time').setLabel('add time').setStyle(ButtonStyle.Primary),
                        new ButtonBuilder().setCustomId('admin_premium_user_remove_time').setLabel('sub time').setStyle(ButtonStyle.Secondary),
                        new ButtonBuilder().setCustomId('admin_premium_user_set_inf').setLabel('set inf').setStyle(ButtonStyle.Success)
                    ),
                    new ActionRowBuilder().addComponents(
                        new ButtonBuilder().setCustomId('admin_premium_user_remove').setLabel('revoke premium').setStyle(ButtonStyle.Danger),
                        new ButtonBuilder().setCustomId('admin_premium_list').setLabel('back to list').setStyle(ButtonStyle.Secondary)
                    )
                ];
                return { components };
            }

            if (state.view === 'leaderboard') {
                const db = readJson(raidsDbPath) || {}; const sorted = Object.entries(db.user_raids || {}).sort(([, a], [, b]) => b - a); const totalPages = Math.ceil(sorted.length / 10);
                const pageData = sorted.slice(state.page * 10, (state.page * 10) + 10);
                let text = (await Promise.all(pageData.map(async ([id, count], i) => `${(state.page * 10) + i + 1}. <@${id}> - \`${count}\``))).join('\n') || 'none';
                const c = new ContainerBuilder().addTextDisplayComponents(td => td.setContent(`## leaderboard\npage ${state.page + 1}/${totalPages || 1}`)).addSeparatorComponents().addTextDisplayComponents(td => td.setContent(text));
                c.addSeparatorComponents().addActionRowComponents(r => r.addComponents(new ButtonBuilder().setCustomId('admin_lb_prev').setLabel('<').setStyle(ButtonStyle.Primary).setDisabled(state.page === 0), new ButtonBuilder().setCustomId('admin_lb_next').setLabel('>').setStyle(ButtonStyle.Primary).setDisabled(state.page + 1 >= totalPages), new ButtonBuilder().setCustomId('admin_back_main').setLabel('back').setStyle(ButtonStyle.Secondary))); return { components: [c] };
            }
            
            
            if (state.view === 'templates' || (state.view === 'presets_files' && state.selectedUser)) {
                const isTemplates = state.view === 'templates'; const dir = isTemplates ? templatesPath : path.join(presetsPath, state.selectedUser); const files = readDir(dir).filter(f => f.endsWith('.txt')).map(f => f.slice(0, -4));
                const comps = []; const c = new ContainerBuilder().addTextDisplayComponents(td => td.setContent(`## ${isTemplates ? 'template' : `presets for ${state.selectedUser}`} manager`));
                if (state.selectedFile) { const content = readFile(path.join(dir, `${state.selectedFile}.txt`)); c.addSeparatorComponents().addTextDisplayComponents(td => td.setContent(`**preview: ${state.selectedFile}**\n\`\`\`\n${content.slice(0, 500)}\n\`\`\``)); }
                comps.push(c); if (files.length > 0) { const select = new StringSelectMenuBuilder().setCustomId('admin_file_select').setPlaceholder('select a file...'); select.addOptions(files.map(f => ({ label: f.slice(0, 100), value: f }))); comps.push(new ActionRowBuilder().addComponents(select)); }
                comps.push(new ActionRowBuilder().addComponents( new ButtonBuilder().setCustomId(isTemplates ? 'admin_template_new' : 'admin_preset_new').setLabel('new').setStyle(ButtonStyle.Success), new ButtonBuilder().setCustomId(isTemplates ? 'admin_template_edit' : 'admin_preset_edit').setLabel('edit').setStyle(ButtonStyle.Primary).setDisabled(!state.selectedFile), new ButtonBuilder().setCustomId(isTemplates ? 'admin_template_delete' : 'admin_preset_delete').setLabel('delete').setStyle(ButtonStyle.Danger).setDisabled(!state.selectedFile) ));
                if (!isTemplates) comps.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('admin_preset_delete_user').setLabel('delete ALL user presets').setStyle(ButtonStyle.Danger)));
                comps.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(isTemplates ? 'admin_back_main' : 'admin_presets').setLabel('back').setStyle(ButtonStyle.Secondary))); return { components: comps };
            }
            if (state.view === 'presets_user_select') {
                let userDirs = readDir(presetsPath);
                if (state.presetFilter) {
                   const q = state.presetFilter.toLowerCase();
                   const filtered = [];
                   for (const id of userDirs) {
                       if (id === q) { filtered.push(id); continue; }
                       const user = await client.users.fetch(id).catch(() => null);
                       if (user && (user.username.toLowerCase().includes(q) || (user.globalName && user.globalName.toLowerCase().includes(q)))) filtered.push(id);
                   }
                   userDirs = filtered;
                }

                const totalPages = Math.ceil(userDirs.length / 25) || 1;
                state.presetPage = state.presetPage || 0;
                state.presetPage = Math.min(Math.max(0, state.presetPage), totalPages - 1);
                
                const c = new ContainerBuilder().addTextDisplayComponents(td => td.setContent(`## preset manager - select user\npage ${state.presetPage + 1}/${totalPages}`));
                if (userDirs.length > 0) {
                    const pageDirs = userDirs.slice(state.presetPage * 25, state.presetPage * 25 + 25);
                    const users = await Promise.all(pageDirs.map(async id => {
                        const user = await client.users.fetch(id).catch(() => ({ id, username: 'unknown' }));
                        const fileCount = readDir(path.join(presetsPath, id)).filter(f => f.endsWith('.txt')).length;
                        return { user, id, fileCount };
                    }));
                    const select = new StringSelectMenuBuilder().setCustomId('admin_preset_user_select').setPlaceholder('select a user...');
                    select.addOptions(users.map(u => ({ label: `${u.user.globalName || u.user.username} (${u.fileCount} presets)`.slice(0, 100), value: u.id })));
                    c.addActionRowComponents(r => r.addComponents(select));
                } else {
                    c.addTextDisplayComponents(t => t.setContent('no users have presets'));
                }
                c.addSeparatorComponents().addActionRowComponents(r => r.addComponents(
                    new ButtonBuilder().setCustomId('admin_preset_list_prev').setLabel('<').setStyle(ButtonStyle.Secondary).setDisabled(state.presetPage === 0),
                    new ButtonBuilder().setCustomId('admin_preset_list_search').setLabel('search').setStyle(ButtonStyle.Primary).setEmoji('🔍'),
                    new ButtonBuilder().setCustomId('admin_preset_list_reset').setLabel('reset search').setStyle(ButtonStyle.Danger).setDisabled(!state.presetFilter),
                    new ButtonBuilder().setCustomId('admin_preset_list_next').setLabel('>').setStyle(ButtonStyle.Secondary).setDisabled(state.presetPage >= totalPages - 1)
                ));
                c.addActionRowComponents(r => r.addComponents(new ButtonBuilder().setCustomId('admin_back_main').setLabel('back').setStyle(ButtonStyle.Secondary)));
                return { components: [c] };
            }
            return { components:[new ContainerBuilder().addTextDisplayComponents(t => t.setContent(`unknown view: ${state.view}`))] };
        };
        
        const res = await interaction.reply({ ...await generatePanel(), flags:[MessageFlags.IsComponentsV2, MessageFlags.Ephemeral], withResponse: true });
        const response = res.resource.message;
        const collector = response.createMessageComponentCollector({ time: 900_000 });
        collector.on('end', () => {
            interaction.editReply({ components: [new ContainerBuilder().addTextDisplayComponents(t => t.setContent('panel expired.'))] }).catch(()=>{});
        });

        collector.on('collect', async i => {
            const handleContentModal = async (isTemplate, isEditing) => {
                const modal = new ModalBuilder().setCustomId('content_modal').setTitle(isEditing ? 'edit file' : 'new file');
                const nameInput = new TextInputBuilder().setCustomId('name').setLabel('file name').setStyle(TextInputStyle.Short).setRequired(true); const contentInput = new TextInputBuilder().setCustomId('content').setLabel('content').setStyle(TextInputStyle.Paragraph).setRequired(true);
                if (isEditing && state.selectedFile) { nameInput.setValue(state.selectedFile); const filePath = isTemplate ? path.join(templatesPath, `${state.selectedFile}.txt`) : path.join(presetsPath, state.selectedUser, `${state.selectedFile}.txt`); contentInput.setValue(readFile(filePath)); }
                modal.addComponents(new ActionRowBuilder().addComponents(nameInput), new ActionRowBuilder().addComponents(contentInput)); await i.showModal(modal);
                try {
                    const sub = await i.awaitModalSubmit({ time: 300_000 }); await sub.deferUpdate(); const newName = sub.fields.getTextInputValue('name'); const newContent = sub.fields.getTextInputValue('content');
                    const basePath = isTemplate ? templatesPath : path.join(presetsPath, state.selectedUser);
                    if (isEditing && state.selectedFile && newName !== state.selectedFile) deleteFile(path.join(basePath, `${state.selectedFile}.txt`));
                    writeFile(path.join(basePath, `${newName}.txt`), newContent);
                    state.selectedFile = newName; state.msg = `**success:** ${isEditing ? 'edited' : 'created'} ${newName}`; await adminActionLog(i.client, `file_${isEditing ? 'edit' : 'new'}`, i.user, `type: ${isTemplate ? 'template' : 'preset'}, file: ${newName}`);
                } catch (e) { console.error('content modal error:', e); state.msg = 'modal failed'; }
            };
            if (i.user.id !== interaction.user.id) return i.reply({ content: 'no permission', flags:[MessageFlags.Ephemeral] });
            state.msg = null;

            if (i.isButton()) {
                 const id = i.customId;
                 
                 if (id === 'admin_scan_media') {
                    await i.deferUpdate();
                    state.mediaUsers = readDir(presetsPath);
                    state.filteredMediaUsers = [...state.mediaUsers];
                    state.view = 'preset_media_scan'; state.mediaPage = 0;
                 } else if (id === 'media_prev') { await i.deferUpdate(); state.mediaPage--; }
                 else if (id === 'media_next') { await i.deferUpdate(); state.mediaPage++; }
                 else if (id === 'media_reset') { await i.deferUpdate(); state.filteredMediaUsers = [...state.mediaUsers]; state.mediaPage = 0; }
                 else if (id === 'media_jump') {
                    const modal = new ModalBuilder().setCustomId('media_jump_modal').setTitle('jump to page').addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('page').setLabel('page number').setStyle(TextInputStyle.Short).setRequired(true))); await i.showModal(modal);
                    try { const sub = await i.awaitModalSubmit({ time: 30000 }); await sub.deferUpdate(); const p = parseInt(sub.fields.getTextInputValue('page')); if (!isNaN(p)) state.mediaPage = Math.max(0, Math.min(p - 1, state.filteredMediaUsers.length - 1)); } catch {}
                 } else if (id === 'media_search_id') {
                    const modal = new ModalBuilder().setCustomId('ms_id_modal').setTitle('search user id').addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('id').setLabel('user id').setStyle(TextInputStyle.Short).setRequired(true))); await i.showModal(modal);
                    try { const sub = await i.awaitModalSubmit({ time: 30000 }); await sub.deferUpdate(); const q = sub.fields.getTextInputValue('id'); state.filteredMediaUsers = state.mediaUsers.filter(u => u.includes(q)); state.mediaPage = 0; } catch {}
                 } else if (id === 'media_search_name') {
                    const modal = new ModalBuilder().setCustomId('ms_name_modal').setTitle('search username').addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('query').setLabel('username').setStyle(TextInputStyle.Short).setRequired(true))); await i.showModal(modal);
                    try { 
                        const sub = await i.awaitModalSubmit({ time: 30000 }); await sub.deferUpdate();
                        state.msg = 'searching names...'; await interaction.editReply({ ...await generatePanel() });
                        const q = sub.fields.getTextInputValue('query').toLowerCase();
                        const matched =[];
                        for (const userId of state.mediaUsers) {
                            const user = await i.client.users.fetch(userId).catch(() => null);
                            if (user && user.username.toLowerCase().includes(q)) matched.push(userId);
                        }
                        state.filteredMediaUsers = matched; state.mediaPage = 0; state.msg = null;
                    } catch {}
                 } else if (id === 'admin_auth_history') {
                    await i.deferUpdate();
                    state.msg = 'fetching data...'; await interaction.editReply({ ...await generatePanel() });
                    try {
                        const { body } = await request(AUTH_API_URL); state.fullAuthData = (await body.json()).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
                        state.authData = state.fullAuthData; state.view = 'auth_history_list'; state.authPage = 0; state.msg = null;
                    } catch (e) { state.msg = 'auth fetch failed'; }
                 } else if (id === 'auth_prev') { await i.deferUpdate(); state.authPage--; }
                 else if (id === 'auth_next') { await i.deferUpdate(); state.authPage++; }
                 else if (id === 'auth_reset') { state.authData = state.fullAuthData; state.authPage = 0; state.msg = 'filters reset'; await i.deferUpdate(); }
                 else if (id === 'auth_search_query') {
                    const modal = new ModalBuilder().setCustomId('auth_search_query_modal').setTitle('search records').addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('query').setLabel('username or user id').setStyle(TextInputStyle.Short).setRequired(true))); await i.showModal(modal);
                    try { 
                        const sub = await i.awaitModalSubmit({ time: 60000 }); 
                        const q = sub.fields.getTextInputValue('query').toLowerCase(); 
                        state.authData = state.fullAuthData.filter(r => r.user?.id === q || r.user?.username?.toLowerCase().includes(q)); 
                        state.authPage = 0; 
                        state.msg = `filtered by: ${q}`; 
                        await sub.deferUpdate(); 
                    } catch {}
                 } else if (id === 'auth_select_page') {
                    const modal = new ModalBuilder().setCustomId('auth_page_modal').setTitle('go to page').addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('page').setLabel('page number').setStyle(TextInputStyle.Short).setRequired(true))); await i.showModal(modal);
                    try { const sub = await i.awaitModalSubmit({ time: 60000 }); const p = parseInt(sub.fields.getTextInputValue('page')); if (!isNaN(p)) state.authPage = p - 1; await sub.deferUpdate(); } catch {}
                 } else if (id === 'auth_det_sub_prev') { state.authSubPage--; await i.deferUpdate(); }
                 else if (id === 'auth_det_sub_next') { state.authSubPage++; await i.deferUpdate(); }
                 else if (id === 'auth_det_user_prev') { state.authRecordIndex--; state.authSubPage = 0; await i.deferUpdate(); }
                 else if (id === 'auth_det_user_next') { state.authRecordIndex++; state.authSubPage = 0; await i.deferUpdate(); }
                 else if (id === 'auth_mode_info') { state.authDetailMode = 'info'; state.authSubPage = 0; await i.deferUpdate(); }
                 else if (id === 'auth_mode_headers') { state.authDetailMode = 'headers'; state.authSubPage = 0; await i.deferUpdate(); }
                 else if (id === 'auth_mode_token') { state.authDetailMode = 'token'; state.authSubPage = 0; await i.deferUpdate(); }
                 else if (id === 'auth_back_list') { state.view = 'auth_history_list'; await i.deferUpdate(); }
                 else if (['admin_lb_add', 'admin_lb_remove', 'admin_gif_add', 'admin_gif_remove'].includes(id)) {
                    const isAdd = id.includes('add'); const type = id.includes('gif') ? 'gif' : 'raids'; const modal = new ModalBuilder().setCustomId(`modal_${type}_${isAdd}`).setTitle(`${isAdd ? 'add' : 'remove'} ${type === 'gif' ? 'access' : 'r4ids'}`); modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('user').setLabel('user id').setStyle(TextInputStyle.Short).setRequired(true))); if(type === 'raids') modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('amount').setLabel('amount').setStyle(TextInputStyle.Short).setRequired(true))); await i.showModal(modal);
                    try {
                        const sub = await i.awaitModalSubmit({ time: 120_000 }); await sub.deferUpdate(); const userId = sub.fields.getTextInputValue('user');
                        if (type === 'raids') {
                            const amt = parseInt(sub.fields.getTextInputValue('amount')); if(isNaN(amt)) { state.msg = '**error:** invalid number'; } else { const db = readJson(raidsDbPath); db.user_raids ??= {}; db.user_raids[userId] = (db.user_raids[userId] || 0) + (isAdd ? amt : -amt); writeJson(raidsDbPath, db); state.msg = `**success:** ${isAdd ? 'added' : 'removed'} ${amt} r4ids`; await adminActionLog(i.client, `edit_raids`, i.user, `target: ${userId}, amount: ${isAdd ? '+' : '-'}${amt}`); }
                        } else { let users = readJson(gifStealersPath) ||[]; if (isAdd) { if (!users.includes(userId)) users.push(userId); } else { users = users.filter(u => u !== userId); } writeJson(gifStealersPath, users); state.msg = `**success:** ${isAdd ? 'added' : 'removed'} access for ${userId}`; await adminActionLog(i.client, `edit_gif_access`, i.user, `target: ${userId}, action: ${isAdd ? 'add' : 'remove'}`); }
                    } catch(e){ state.msg = '**error:** modal timed out'; }
                 } else if (id === 'admin_premium') {
                    await i.deferUpdate();
                    state.view = 'premium';
                 } else if (id === 'admin_premium_list') {
                    await i.deferUpdate();
                    state.view = 'premium_list'; state.page = 0;
                 } else if (id === 'admin_premium_list_prev') { state.page--; await i.deferUpdate(); }
                 else if (id === 'admin_premium_list_next') { state.page++; await i.deferUpdate(); }
                 else if (id === 'admin_premium_set_duration') {
                    const modal = new ModalBuilder().setCustomId('admin_premium_dur_modal').setTitle('set duration').addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('duration').setLabel('duration (-1 = inf, e.g. 1y2mo)').setStyle(TextInputStyle.Short).setRequired(true).setValue(state.premium_duration)));
                    await i.showModal(modal);
                    try { 
                        const sub = await i.awaitModalSubmit({ time: 60000 }); 
                        await sub.deferUpdate(); 
                        state.premium_duration = sub.fields.getTextInputValue('duration');
                        await interaction.editReply({ ...await generatePanel() }).catch(() => {});
                    } catch {}
                    return;
                 } else if (id === 'admin_premium_set_amount') {
                    const modal = new ModalBuilder().setCustomId('admin_premium_amt_modal').setTitle('set amount').addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('amount').setLabel('how many keys?').setStyle(TextInputStyle.Short).setRequired(true).setValue(state.premium_amount.toString())));
                    await i.showModal(modal);
                    try { 
                        const sub = await i.awaitModalSubmit({ time: 60000 }); 
                        await sub.deferUpdate(); 
                        const amt = parseInt(sub.fields.getTextInputValue('amount')); 
                        if (!isNaN(amt)) state.premium_amount = Math.max(1, Math.min(25, amt));
                        await interaction.editReply({ ...await generatePanel() }).catch(() => {});
                    } catch {}
                    return;
                 } else if (id === 'admin_premium_generate_now') {
                    await i.deferUpdate();
                    const kw = state.premium_keyword === 'random' ? null : state.premium_keyword;
                    const keys = massGenerate(state.premium_level, state.premium_duration, state.premium_amount, kw);
                    state.msg = `**ok done!1!1!** generated **${keys.length}** key(s):\n\`\`\`\n${keys.join('\n')}\n\`\`\``;
                    await adminActionLog(i.client, 'mass_generate_premium', i.user, `level: ${state.premium_level}, amount: ${state.premium_amount}, keyword: ${state.premium_keyword}`);
                 } else if (id === 'admin_premium_user_add_time') {
                    const modal = new ModalBuilder().setCustomId('admin_premium_user_add_time_modal').setTitle('add time to user').addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('duration').setLabel('duration to add (e.g. 30d, 1y)').setStyle(TextInputStyle.Short).setRequired(true).setPlaceholder('30d')));
                    await i.showModal(modal);
                    try {
                        const sub = await i.awaitModalSubmit({ time: 60000 });
                        await sub.deferUpdate();
                        const dur = sub.fields.getTextInputValue('duration');
                        const updated = updatePremium(state.selectedPremiumUser, null, dur);
                        if (updated) {
                            state.msg = `**success:** added **${dur}** to <@${state.selectedPremiumUser}>`;
                            await adminActionLog(i.client, 'add_premium_time', i.user, `target: \`${state.selectedPremiumUser}\`, added: \`${dur}\``);
                        } else { state.msg = '**error:** failed to update user'; }
                        await interaction.editReply({ ...await generatePanel() }).catch(() => {});
                    } catch {}
                    return;
                 } else if (id === 'admin_premium_list_search') {
                    const modal = new ModalBuilder().setCustomId('admin_premium_search_modal').setTitle('search premium users').addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('query').setLabel('username or id').setStyle(TextInputStyle.Short).setRequired(true)));
                    await i.showModal(modal);
                    try { const sub = await i.awaitModalSubmit({ time: 60000 }); await sub.deferUpdate(); state.premiumListFilter = sub.fields.getTextInputValue('query'); state.page = 0; } catch {}
                 } else if (id === 'admin_premium_list_reset') { state.premiumListFilter = null; state.page = 0; await i.deferUpdate();
                 } else if (id === 'admin_premium_user_set_inf') {
                     await i.deferUpdate();
                     updatePremium(state.selectedPremiumUser, null, '-1');
                     state.msg = '**success:** set to infinite';
                 } else if (id === 'admin_premium_user_remove_time') {
                     const modal = new ModalBuilder().setCustomId('admin_premium_rem_time_modal').setTitle('remove time').addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('duration').setLabel('time to subtract (e.g. 1d)').setStyle(TextInputStyle.Short).setRequired(true)));
                     await i.showModal(modal);
                     try {
                         const sub = await i.awaitModalSubmit({ time: 60000 }); await sub.deferUpdate();
                         const durStr = sub.fields.getTextInputValue('duration');
                         updatePremium(state.selectedPremiumUser, null, '-' + durStr.replace(/^-/, ''));
                         state.msg = `**success:** removed ${durStr}`; await interaction.editReply({ ...await generatePanel() }).catch(() => {});
                     } catch {}
                 
                 } else if (id === 'admin_premium_user_remove') {
                    await i.deferUpdate();
                    const removed = removePremium(state.selectedPremiumUser);
                    if (removed) {
                        state.msg = `**success:** removed premium from \`${state.selectedPremiumUser}\``;
                        await adminActionLog(i.client, 'remove_premium', i.user, `target: \`${state.selectedPremiumUser}\``);
                        state.view = 'premium_list';
                    } else { state.msg = '**error:** failed to remove premium'; }
                 
                                  } else if (id === 'admin_preset_list_search') {
                    const modal = new ModalBuilder().setCustomId('admin_preset_search_modal').setTitle('search users').addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('query').setLabel('username or id').setStyle(TextInputStyle.Short).setRequired(true)));
                    await i.showModal(modal);
                    try { const sub = await i.awaitModalSubmit({ time: 60000 }); await sub.deferUpdate(); state.presetFilter = sub.fields.getTextInputValue('query'); state.presetPage = 0; } catch {}
                 } else if (id === 'admin_preset_list_reset') { state.presetFilter = null; state.presetPage = 0; await i.deferUpdate();
                 } else if (id === 'admin_preset_delete_user') {
                    await i.deferUpdate();
                    try { fs.rmSync(path.join(presetsPath, state.selectedUser), { recursive: true, force: true }); } catch {}
                    state.msg = `**success:** deleted all presets for ${state.selectedUser}`;
                    state.view = 'presets_user_select';
                    state.selectedUser = null;
                 
                 } else if (id === 'admin_template_new') await handleContentModal(true, false); 
                 else if (id === 'admin_template_edit') await handleContentModal(true, true); 
                 else if (id === 'admin_preset_new') await handleContentModal(false, false); 
                 else if (id === 'admin_preset_edit') await handleContentModal(false, true);
                 else if (id === 'admin_template_delete') { await i.deferUpdate(); if (state.selectedFile) { deleteFile(path.join(templatesPath, `${state.selectedFile}.txt`)); state.msg=`**success:** deleted ${state.selectedFile}`; await adminActionLog(i.client, 'delete_template', i.user, `file: ${state.selectedFile}`); state.selectedFile = null; } }
                 else if (id === 'admin_preset_delete') { await i.deferUpdate(); if (state.selectedFile && state.selectedUser) { deleteFile(path.join(presetsPath, state.selectedUser, `${state.selectedFile}.txt`)); state.msg=`**success:** deleted ${state.selectedFile}`; await adminActionLog(i.client, 'delete_preset', i.user, `file: ${state.selectedFile}`); state.selectedFile = null; } }
                 else if (id === 'admin_say_send_button') {
                    const modal = new ModalBuilder().setCustomId('admin_say_modal').setTitle('what to say'); modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('message').setLabel('message').setStyle(TextInputStyle.Paragraph).setRequired(true))); await i.showModal(modal);
                    try {
                        const sub = await i.awaitModalSubmit({ time: 300_000 }); await sub.deferUpdate(); const messageContent = sub.fields.getTextInputValue('message'); const targetChannel = await i.client.channels.fetch(state.selectedChannel);
                        if (targetChannel?.isTextBased()) { await targetChannel.send(messageContent); state.msg = `**success:** sent to <#${state.selectedChannel}>`; await adminActionLog(i.client, 'admin_say', i.user, `channel: <#${state.selectedChannel}>`); } else { state.msg = '**error:** channel not found'; }
                    } catch(e) { state.msg = 'modal timed out'; }
                 } else {
                    await i.deferUpdate(); switch(id) {
                        case 'admin_back_main': 
                            state.view = 'main'; state.page = 0; state.msg = null; state.selectedUser = null; 
                            state.selectedFile = null; state.selectedChannel = null; state.authData = []; state.premiumListFilter = null; state.presetFilter = null; 
                            state.authPage = 0; state.mediaPage = 0; state.authRecordIndex = 0; 
                            state.authSubPage = 0; state.authDetailMode = 'info'; 
                            break;
                        case 'admin_lb_manager': state.view = 'leaderboard'; state.page = 0; break;
                        case 'admin_lb_prev': if (state.page > 0) state.page--; break; case 'admin_lb_next': state.page++; break; case 'admin_templates': state.view = 'templates'; state.selectedFile = null; break;
                        case 'admin_presets': state.view = 'presets_user_select'; state.presetPage = 0; state.selectedUser = null, state.selectedFile = null; break;
                        case 'admin_preset_list_prev': state.presetPage--; break;
                        case 'admin_preset_list_next': state.presetPage++; break; 
                        case 'admin_restart': 
                            await interaction.editReply({ components: [new ContainerBuilder().addTextDisplayComponents(t=>t.setContent('restarting...'))], flags: [MessageFlags.IsComponentsV2] }); 
                            await adminActionLog(i.client, 'restart_bot', i.user, 'restarting'); 
                            require('child_process').spawn('bash', ['restart.sh', process.pid.toString()], { detached: true, stdio: 'ignore' }).unref();
                            return;
                        case 'admin_say': state.view = 'admin_say_select_channel'; break; case 'admin_say_change_channel': state.view = 'admin_say_select_channel'; break;
                        case 'admin_premium_list': state.view = 'premium_list'; state.page = 0; break;
                    }
                 }
            } else if (i.isStringSelectMenu()) {
                await i.deferUpdate();
                if (i.customId.startsWith('admin_say_channel_select')) { state.selectedChannel = i.values[0]; state.view = 'admin_say_send'; }
                else if (i.customId === 'admin_preset_user_select') { state.selectedUser = i.values[0]; state.view = 'presets_files'; state.selectedFile = null; }
                else if (i.customId === 'admin_file_select') { state.selectedFile = i.values[0]; }
                else if (i.customId === 'auth_record_select') { state.authRecordIndex = parseInt(i.values[0], 10); state.view = 'auth_history_details'; state.authSubPage = 0; state.authDetailMode = 'info'; }
                else if (i.customId === 'admin_premium_level_select') { state.premium_level = i.values[0]; }
                else if (i.customId === 'admin_premium_keyword_select') { state.premium_keyword = i.values[0]; }
                else if (i.customId === 'admin_premium_user_select') { state.selectedPremiumUser = i.values[0]; state.view = 'premium_user_detail'; }
                else if (i.customId === 'admin_premium_user_tier_select') {
                    const newTier = i.values[0];
                    const updated = updatePremium(state.selectedPremiumUser, newTier, null);
                    if (updated) {
                        state.msg = `**success:** changed <@${state.selectedPremiumUser}> to **${LEVELS[newTier]}**`;
                        await adminActionLog(i.client, 'change_premium_tier', i.user, `target: \`${state.selectedPremiumUser}\`, tier: \`${newTier}\``);
                    } else { state.msg = '**error:** failed to update tier'; }
                }
            }
            await interaction.editReply({ ...await generatePanel() }).catch(() => {});
        });
    }
};
