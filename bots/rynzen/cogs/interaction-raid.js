const { SlashCommandBuilder, ContainerBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, SeparatorBuilder } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const { processContent } = require('../utils/invite_checker');
const { hasCleanRaid } = require('../utils/premium_manager');

const templatesPath = path.join(process.cwd(), 'templates');
const presetsPath = path.join(process.cwd(), 'data', 'user', 'presets');
const readDir = (p) => { try { if (fs.existsSync(p)) return fs.readdirSync(p); } catch {} return[]; };
const readFile = (p) => { try { if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8'); } catch {} return ''; };

let templateCache =[];
const updateTemplateCache = () => { try { templateCache =[]; if (fs.existsSync(templatesPath)) { const globalTemplates = fs.readdirSync(templatesPath).filter(file => file.endsWith('.txt')).map(file => ({ name: file.slice(0, -4), value: file.slice(0, -4) })); templateCache.push(...globalTemplates); } } catch (e) {} };
updateTemplateCache();

const farmRow = () => new ActionRowBuilder().addComponents( new ButtonBuilder().setCustomId(`ir_farm_${Date.now()}`).setLabel('farm').setStyle(ButtonStyle.Secondary) );

module.exports = {
    data: new SlashCommandBuilder()
        .setName('interaction-r4id')
        .setDescription('generates a panel to farm interaction tokens for a burst r4id')
        .addStringOption(option => option.setName('template').setDescription('use a global template or one of ur presets').setAutocomplete(true).setRequired(false))
        .addStringOption(option => option.setName('template1').setDescription('additional template to cycle through').setAutocomplete(true).setRequired(false))
        .addStringOption(option => option.setName('template2').setDescription('additional template to cycle through').setAutocomplete(true).setRequired(false))
        .addStringOption(option => option.setName('template3').setDescription('additional template to cycle through').setAutocomplete(true).setRequired(false))
        .addBooleanOption(option => option.setName('noinvite').setDescription('dont add the server invite to the message').setRequired(false))
        .addBooleanOption(option => option.setName('noeveryone').setDescription('dont add the default @everyone ping').setRequired(false))
        .addBooleanOption(option => option.setName('removemedia').setDescription('remove media links from the message').setRequired(false))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async autocomplete(interaction) {
        try {
            updateTemplateCache();
            const focusedOption = interaction.options.getFocused(true);
            const focusedValue = focusedOption.value;
            const choices =[...templateCache];
            const userPresetsDir = path.join(presetsPath, interaction.user.id); if (fs.existsSync(userPresetsDir)) { const userPresets = readDir(userPresetsDir).filter(file => file.endsWith('.txt')).map(file => ({ name: `(preset) ${file.slice(0, -4)}`, value: `user:${file.slice(0, -4)}` })); choices.push(...userPresets); }
            const filtered = choices.filter(choice => choice.name.toLowerCase().includes(focusedValue.toLowerCase())); await interaction.respond(filtered.slice(0, 25));
        } catch (error) { await interaction.respond([]).catch(() => {}); }
    },

    async execute(interaction) {
        let state = { tokens:[], attackStarted: false, msg: null };
        const expires = Math.floor((Date.now() + 600_000) / 1000);
        let updateTimeout = null;

        const templateNames = [
            interaction.options.getString('template'),
            interaction.options.getString('template1'),
            interaction.options.getString('template2'),
            interaction.options.getString('template3')
        ].filter(Boolean);

        const noInvite = interaction.options.getBoolean('noinvite') ?? false; 
        const noEveryone = interaction.options.getBoolean('noeveryone') ?? false; 
        const removeMedia = interaction.options.getBoolean('removemedia') ?? false;

        const botInvite = readFile(path.join(process.cwd(), 'config.conf')).trim();
        const defaultPath = path.join(process.cwd(), 'data', 'raid.txt');
        const defaultContent = readFile(defaultPath).trim();

        let messageContents = []; 
        let userError = null;

        try {
            if (templateNames.length > 0) {
                for (const name of templateNames) {
                    let content = '';
                    if (name.startsWith('user:')) {
                        const presetName = name.substring(5);
                        const presetPath = path.join(presetsPath, interaction.user.id, `${presetName}.txt`);
                        if (!fs.existsSync(presetPath)) { userError = `preset ${presetName} doesnt exist`; break; }
                        content = readFile(presetPath).trim();
                    } else {
                        const templatePath = path.join(templatesPath, `${name}.txt`);
                        if (!fs.existsSync(templatePath)) { userError = `template ${name} not found`; break; }
                        content = readFile(templatePath).trim();
                    }

                    if (noInvite) {
                        content = await processContent(content, botInvite);
                    } else if (botInvite && !hasCleanRaid(interaction.user.id)) {
                        content += `\n\n${botInvite}`;
                    }

                    if (removeMedia) content = content.replace(/https?:\/\/[^\s\n]+/g, '');
                    content = noEveryone ? content : `@everyone\n\n${content}`;
                    if (content.length > 2000) { userError = `template ${name} is too long`; break; }
                    messageContents.push(content);
                }
            } else {
                let content = defaultContent;
                if (!content) { userError = 'default raid message is empty'; }
                else {
                    if (noInvite) {
                        content = await processContent(content, botInvite);
                    } else if (botInvite && !hasCleanRaid(interaction.user.id)) {
                        content += `\n\n${botInvite}`;
                    }
                    if (removeMedia) content = content.replace(/https?:\/\/[^\s\n]+/g, '');
                    content = noEveryone ? content : `@everyone\n\n${content}`;
                    if (content.length > 2000) userError = 'default content too long';
                    messageContents.push(content);
                }
            }
        } catch (e) { userError = 'error preparing message'; }
        if (userError) return interaction.reply({ content: userError, flags: [MessageFlags.Ephemeral] });
        if (messageContents.length === 0) return interaction.reply({ content: 'no templates loaded', flags: [MessageFlags.Ephemeral] });

        const generatePanel = () => {
            const isAttackDisabled = state.tokens.length === 0 || state.attackStarted;
            const c = new ContainerBuilder().addTextDisplayComponents(td => td.setContent('## interaction r4id panel')); if(state.msg) c.addTextDisplayComponents(td => td.setContent(state.msg));
            c.addTextDisplayComponents(td => td.setContent(`webhooks saved: **${state.tokens.length}**\n` + `messages sendable: **${state.tokens.length * 5}**\n` + `expires: <t:${expires}:R>`));
            if (state.attackStarted) c.addSeparatorComponents(new SeparatorBuilder()).addTextDisplayComponents(td => td.setContent('**ok**'));
            const mainFarmRow = new ActionRowBuilder().addComponents( new ButtonBuilder().setCustomId('ir_farm_panel_1').setLabel('farm').setStyle(ButtonStyle.Secondary).setDisabled(state.attackStarted), new ButtonBuilder().setCustomId('ir_farm_panel_2').setLabel('farm').setStyle(ButtonStyle.Secondary).setDisabled(state.attackStarted), new ButtonBuilder().setCustomId('ir_farm_panel_3').setLabel('farm').setStyle(ButtonStyle.Secondary).setDisabled(state.attackStarted), new ButtonBuilder().setCustomId('ir_farm_panel_4').setLabel('farm').setStyle(ButtonStyle.Secondary).setDisabled(state.attackStarted) );
            const actionRow = new ActionRowBuilder().addComponents( new ButtonBuilder().setCustomId('ir_more_buttons').setLabel('more farm buttons').setStyle(ButtonStyle.Primary).setDisabled(state.attackStarted), new ButtonBuilder().setCustomId('ir_attack').setLabel('attackuu!1!!1').setStyle(ButtonStyle.Danger).setDisabled(isAttackDisabled) );
            c.addSeparatorComponents(new SeparatorBuilder())
             .addActionRowComponents(mainFarmRow)
             .addSeparatorComponents(new SeparatorBuilder())
             .addActionRowComponents(actionRow);
            return[c];
        };

        const res = await interaction.reply({ components: generatePanel(), flags:[MessageFlags.IsComponentsV2, MessageFlags.Ephemeral], withResponse: true });
        const response = res.resource?.message || res;
        
        const scheduleUpdate = () => { clearTimeout(updateTimeout); updateTimeout = setTimeout(() => interaction.editReply({ components: generatePanel() }).catch(() => {}), 1200); };
        const collector = response.createMessageComponentCollector({ time: 600_000 });

        collector.on('collect', async i => {
            if (i.user.id !== interaction.user.id) return i.reply({ content: 'sybau', flags: [MessageFlags.Ephemeral] });
            state.msg = null;
            if (state.attackStarted) return i.deferUpdate();

            if (i.customId.startsWith('ir_farm')) {
                await i.deferUpdate(); state.tokens.push(i);
                if (i.customId.startsWith('ir_farm_panel')) scheduleUpdate();
            } else if (i.customId === 'ir_more_buttons') {
                await i.deferUpdate();
                for (let k = 0; k < 4; k++) {
                    const followupRes = await i.followUp({ components: [farmRow()], flags:[MessageFlags.Ephemeral], withResponse: true }).catch(()=>{});
                    const followupMsg = followupRes?.resource?.message || followupRes;
                    if (followupMsg) {
                        const subCollector = followupMsg.createMessageComponentCollector({ time: 600_000 });
                        subCollector.on('collect', async sub_i => {
                            if (sub_i.user.id !== interaction.user.id) return sub_i.reply({ content: 'sybau', flags: [MessageFlags.Ephemeral] });
                            if (state.attackStarted) return sub_i.deferUpdate();
                            await sub_i.deferUpdate(); state.tokens.push(sub_i); scheduleUpdate();
                        });
                    }
                }
            } else if (i.customId === 'ir_attack') {
                state.attackStarted = true; await i.update({ components: generatePanel() });
                try { const raidsDbPath = path.join(process.cwd(), 'data', 'raids.json'); const db = JSON.parse(fs.readFileSync(raidsDbPath, 'utf8')); db.total_raids = (db.total_raids || 0) + 1; db.user_raids = db.user_raids || {}; db.user_raids[i.user.id] = (db.user_raids[i.user.id] || 0) + 1; fs.writeFileSync(raidsDbPath, JSON.stringify(db, null, 2)); } catch (e) {}
                
                let attackIdx = 0;
                const promises =[]; 
                for (const token of state.tokens) {
                    for (let j = 0; j < 5; j++) {
                        const content = messageContents[attackIdx % messageContents.length];
                        promises.push(token.followUp({ content: content, allowedMentions: { parse: ['everyone'] } }).catch(() => {}));
                        attackIdx++;
                    }
                }
                await Promise.allSettled(promises);
                state.tokens =[]; state.attackStarted = false; state.msg = 'attack finished farm again if u want';
                scheduleUpdate();
            }
        });
        collector.on('end', async () => { clearTimeout(updateTimeout); try { await interaction.editReply({ components:[ new ContainerBuilder().addTextDisplayComponents(td => td.setContent('panel expired')).addActionRowComponents(r => r.addComponents( new ButtonBuilder().setCustomId('ir_expired').setLabel('expired').setStyle(ButtonStyle.Secondary).setDisabled(true) ))] }); } catch {} });
    }
};
