const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType, MessageFlags } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const { fetch } = require('undici');
const { hasCleanRaid } = require('../utils/premium_manager');

const raidsDbPath = path.join(process.cwd(), 'data', 'raids.json');
const templatesPath = path.join(process.cwd(), 'templates');
const presetsPath = path.join(process.cwd(), 'data', 'user', 'presets');
const invitePath = path.join(process.cwd(), 'config.conf');

const readJson = (p) => { try { if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return {}; } };
const writeJson = (p, d) => { try { fs.writeFileSync(p, JSON.stringify(d, null, 2)); } catch (e) { } };
const readFile = (p) => { try { if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8'); } catch (e) { return ''; } };

let templateCache =[];
const updateTemplateCache = () => {
    try {
        templateCache =[];
        if (fs.existsSync(templatesPath)) {
            const globalTemplates = fs.readdirSync(templatesPath).filter(file => file.endsWith('.txt')).map(file => ({ name: file.slice(0, -4), value: file.slice(0, -4) }));
            templateCache.push(...globalTemplates);
        }
    } catch (e) { }
};
updateTemplateCache();

module.exports = {
    data: new SlashCommandBuilder()
        .setName('r4id')
        .setDescription("starts a r4id")
        .addStringOption(option =>
            option.setName('template')
                .setDescription('use a global template or one of ur presets')
                .setAutocomplete(true)
                .setRequired(false))
        .addStringOption(option =>
            option.setName('template1')
                .setDescription('additional template to cycle through')
                .setAutocomplete(true)
                .setRequired(false))
        .addStringOption(option =>
            option.setName('template2')
                .setDescription('additional template to cycle through')
                .setAutocomplete(true)
                .setRequired(false))
        .addStringOption(option =>
            option.setName('template3')
                .setDescription('additional template to cycle through')
                .setAutocomplete(true)
                .setRequired(false))
        .addBooleanOption(option =>
            option.setName('flash')
                .setDescription('10 messages in one sec(ignores djs queue, that meqns delay will be ignored.)')
                .setRequired(false))
        .addIntegerOption(option =>
            option.setName('delay')
                .setDescription('delay between messages in seconds (if not using flash)')
                .setMinValue(0)
                .setMaxValue(5)
                .setRequired(false))
        .addBooleanOption(option =>
            option.setName('noeveryone')
                .setDescription('dont add the default @everyone ping')
                .setRequired(false))
        .addBooleanOption(option =>
            option.setName('removemedia')
                .setDescription('remove media links from the message')
                .setRequired(false))
        .addBooleanOption(option =>
            option.setName('noinvite')
                .setDescription('remove all invite links and dont add server invite')
                .setRequired(false))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async autocomplete(interaction) {
        try {
            updateTemplateCache();
            const focusedOption = interaction.options.getFocused(true);
            const focusedValue = focusedOption.value;
            const choices = [...templateCache];
            const userPresetsDir = path.join(process.cwd(), 'data', 'user', 'presets', interaction.user.id);
            if (fs.existsSync(userPresetsDir)) {
                const userPresets = fs.readdirSync(userPresetsDir).filter(file => file.endsWith('.txt')).map(file => ({ name: `(preset) ${file.slice(0, -4)}`, value: `user:${file.slice(0, -4)}` }));
                choices.push(...userPresets);
            }
            const filtered = choices.filter(choice => choice.name.toLowerCase().includes(focusedValue.toLowerCase()));
            await interaction.respond(filtered.slice(0, 25));
        } catch (error) {
            await interaction.respond([]).catch(() => {});
        }
    },

    async execute(interaction) {
        const templateNames = [
            interaction.options.getString('template'),
            interaction.options.getString('template1'),
            interaction.options.getString('template2'),
            interaction.options.getString('template3')
        ].filter(Boolean);

        const delay = interaction.options.getInteger('delay') ?? 0;
        const flash = interaction.options.getBoolean('flash') ?? false;
        const noEveryone = interaction.options.getBoolean('noeveryone') ?? false;
        const removeMedia = interaction.options.getBoolean('removemedia') ?? false;
        const noInvite = interaction.options.getBoolean('noinvite') ?? false;
        
        let messageContents = [];
        let userError = null;

        const inviteContent = readFile(invitePath).trim();

        try {
            if (templateNames.length > 0) {
                for (const name of templateNames) {
                    let content = '';
                    if (name.startsWith('user:')) {
                        const presetName = name.substring(5);
                        const presetPath = path.join(process.cwd(), 'data', 'user', 'presets', interaction.user.id, `${presetName}.txt`);
                        if (!fs.existsSync(presetPath)) { userError = `preset ${presetName} doesnt exist`; break; }
                        content = readFile(presetPath).trim();
                    } else {
                        const templatePath = path.join(templatesPath, `${name}.txt`);
                        if (!fs.existsSync(templatePath)) { userError = `template ${name} not found`; break; }
                        content = readFile(templatePath).trim();
                    }

                    if (noInvite) {
                        content = content.replace(/discord\.gg\/[a-zA-Z0-9]+/g, '');
                        content = content.replace(/discord\.com\/invite\/[a-zA-Z0-9]+/g, '');
                        content = content.replace(/\n\s*\n/g, '\n').trim();
                    } else if (inviteContent && !hasCleanRaid(interaction.user.id)) {
                        content += `\n\n${inviteContent}`;
                    }

                    if (removeMedia) content = content.replace(/https?:\/\/[^\s\n]+/g, '');
                    content = noEveryone ? content : `@everyone\n\n${content}`;
                    if (content.length > 2000) { userError = `template ${name} is too long`; break; }
                    messageContents.push(content);
                }
            } else {
                const defaultPath = path.join(process.cwd(), 'data', 'raid.txt');
                let content = readFile(defaultPath).trim();
                if (noInvite) {
                    content = content.replace(/discord\.gg\/[a-zA-Z0-9]+/g, '');
                    content = content.replace(/discord\.com\/invite\/[a-zA-Z0-9]+/g, '');
                    content = content.replace(/\n\s*\n/g, '\n').trim();
                } else if (inviteContent && !hasCleanRaid(interaction.user.id)) {
                    content += `\n\n${inviteContent}`;
                }
                if (removeMedia) content = content.replace(/https?:\/\/[^\s\n]+/g, '');
                content = noEveryone ? content : `@everyone\n\n${content}`;
                if (content.length > 2000) userError = 'default content too long';
                messageContents.push(content);
            }
        } catch (e) {
            userError = 'error preparing message';
        }

        if (userError) return interaction.reply({ content: userError, flags:[MessageFlags.Ephemeral] });
        if (messageContents.length === 0) return interaction.reply({ content: 'no templates loaded', flags: [MessageFlags.Ephemeral] });

        const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('rynzen_r4id_start_button').setLabel('start r4id').setStyle(ButtonStyle.Success).setEmoji('☢️'));
        const res = await interaction.reply({
            content: 'click the button to start the r4id',
            components: [row],
            flags: [MessageFlags.Ephemeral],
            withResponse: true
        });

        const response = res.resource.message;
        const collector = response.createMessageComponentCollector({ componentType: ComponentType.Button, time: 900_000 });

        collector.on('collect', async i => {
            if (i.user.id !== interaction.user.id) return i.reply({ content: `sybau`, flags: [MessageFlags.Ephemeral] });

            if (i.customId === 'rynzen_r4id_start_button') {
                await i.deferUpdate();
                
                try {
                    const db = readJson(raidsDbPath);
                    db.total_raids = (db.total_raids || 0) + 1;
                    db.user_raids ??= {};
                    db.user_raids[i.user.id] = (db.user_raids[i.user.id] || 0) + 1;
                    writeJson(raidsDbPath, db);
                } catch (dbError) { }

                const parseOptions =['users', 'roles'];
                if (!noEveryone) parseOptions.push('everyone');

                if (flash) {
                    const appId = interaction.applicationId;
                    const token1 = interaction.token;
                    const token2 = i.token;
                    
                    const url1 = `https://discord.com/api/v10/webhooks/${appId}/${token1}`;
                    const url2 = `https://discord.com/api/v10/webhooks/${appId}/${token2}`;
                    const headers = { 'Content-Type': 'application/json' };

                    for (let idx = 0; idx < 5; idx++) {
                        const content1 = messageContents[idx % messageContents.length];
                        const content2 = messageContents[(idx + 1) % messageContents.length];
                        
                        fetch(url1, { method: 'POST', headers, body: JSON.stringify({ content: content1, allowed_mentions: { parse: parseOptions } }) }).catch(() => {});
                        fetch(url2, { method: 'POST', headers, body: JSON.stringify({ content: content2, allowed_mentions: { parse: parseOptions } }) }).catch(() => {});
                        if (idx < 4) await new Promise(r => setTimeout(r, 75));
                    }
                } else {
                    for (let count = 0; count < 5; count++) {
                        const content = messageContents[count % messageContents.length];
                        interaction.followUp({ content: content, flags: [], allowedMentions: { parse: parseOptions } }).catch(()=>{});
                        i.followUp({ content: content, flags: [], allowedMentions: { parse: parseOptions } }).catch(()=>{});
                        if (delay > 0) await new Promise(r => setTimeout(r, delay * 1000));
                    }
                }
            }
        });

        collector.on('end', () => {
            const disabledRow = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('rynzen_r4id_expired').setLabel('panel expired').setStyle(ButtonStyle.Secondary).setDisabled(true));
            interaction.editReply({ components: [disabledRow] }).catch(() => {});
        });
    },
};
