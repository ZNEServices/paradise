const { SlashCommandBuilder, ContainerBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const { processContent } = require('../utils/invite_checker');
const { hasCleanRaid } = require('../utils/premium_manager');

const raidsDbPath = path.join(process.cwd(), 'data', 'raids.json');
const invitePath = path.join(process.cwd(), 'config.conf');
const readJson = (p) => { try { if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')); } catch {} return {}; };
const writeJson = (p, d) => { try { fs.writeFileSync(p, JSON.stringify(d, null, 2)); } catch(e) {} };
const readFile = (p) => { try { if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8'); } catch {} return ''; };

const farmRow = () => new ActionRowBuilder().addComponents( new ButtonBuilder().setCustomId(`cir_farm_${Date.now()}`).setLabel('farm').setStyle(ButtonStyle.Secondary) );

module.exports = {
    data: new SlashCommandBuilder()
        .setName('cust-interaction-r4id')
        .setDescription('starts an interaction r4id with a custom message')
        .addStringOption(option =>
            option.setName('message')
                .setDescription('the message to spam')
                .setRequired(true))
        .addBooleanOption(option => option.setName('noinvite').setDescription('dont add the server invite to the message').setRequired(false))
        .addBooleanOption(option => option.setName('noeveryone').setDescription('dont add the default @everyone ping').setRequired(false))
        .setIntegrationTypes(0, 1) 
        .setContexts(0, 1, 2), 

    async execute(interaction) {
        let state = { tokens:[], attackStarted: false, msg: null };
        const expires = Math.floor((Date.now() + 300_000) / 1000);
        let finalMessageContent;
        let updateTimeout = null;

        let messageContent = interaction.options.getString('message');
        const noInvite = interaction.options.getBoolean('noinvite') ?? false;
        const noEveryone = interaction.options.getBoolean('noeveryone') ?? false;

        const botInvite = readFile(invitePath).trim();

        if (!noInvite) {
            if (botInvite && !hasCleanRaid(interaction.user.id)) messageContent += `\n\n${botInvite}`;
        } else {
            messageContent = await processContent(messageContent, botInvite);
        }

        finalMessageContent = noEveryone ? messageContent : `@everyone\n\n${messageContent}`;
        if (finalMessageContent.length > 2000) return interaction.reply({ content: 'final message is over 2000 characters', flags: [MessageFlags.Ephemeral] });

        const generatePanel = () => {
            const isAttackDisabled = state.tokens.length === 0 || state.attackStarted;
            const c = new ContainerBuilder().addTextDisplayComponents(td => td.setContent('## custom interaction r4id panel')); if(state.msg) c.addTextDisplayComponents(td => td.setContent(state.msg));
            c.addTextDisplayComponents(td => td.setContent(`webhooks saved: **${state.tokens.length}**\n` + `messages sendable: **${state.tokens.length * 5}**\n` + `expires: <t:${expires}:R>`));
            if (state.attackStarted) c.addSeparatorComponents().addTextDisplayComponents(td => td.setContent('**ok**'));
            const mainFarmRow = new ActionRowBuilder().addComponents( new ButtonBuilder().setCustomId('cir_farm_panel_1').setLabel('farm').setStyle(ButtonStyle.Secondary).setDisabled(state.attackStarted), new ButtonBuilder().setCustomId('cir_farm_panel_2').setLabel('farm').setStyle(ButtonStyle.Secondary).setDisabled(state.attackStarted), new ButtonBuilder().setCustomId('cir_farm_panel_3').setLabel('farm').setStyle(ButtonStyle.Secondary).setDisabled(state.attackStarted), new ButtonBuilder().setCustomId('cir_farm_panel_4').setLabel('farm').setStyle(ButtonStyle.Secondary).setDisabled(state.attackStarted) );
            const actionRow = new ActionRowBuilder().addComponents( new ButtonBuilder().setCustomId('cir_more_buttons').setLabel('more farm buttons').setStyle(ButtonStyle.Primary).setDisabled(state.attackStarted), new ButtonBuilder().setCustomId('cir_attack').setLabel('attackuu!1!!1').setStyle(ButtonStyle.Danger).setDisabled(isAttackDisabled) );
            c.addSeparatorComponents().addActionRowComponents(mainFarmRow, actionRow);
            return [c];
        };

        const res = await interaction.reply({ components: generatePanel(), flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral], withResponse: true });
        const response = res.resource.message;

        const scheduleUpdate = () => { clearTimeout(updateTimeout); updateTimeout = setTimeout(() => interaction.editReply({ components: generatePanel() }).catch(() => {}), 1200); };
        const collector = response.createMessageComponentCollector({ time: 300_000 });

        collector.on('collect', async i => {
            if (i.user.id !== interaction.user.id) return i.reply({ content: 'sybau', flags: [MessageFlags.Ephemeral] });
            state.msg = null;
            if (state.attackStarted) return i.deferUpdate();

            if (i.customId.startsWith('cir_farm')) {
                await i.deferUpdate(); state.tokens.push(i);
                if (i.customId.startsWith('cir_farm_panel')) scheduleUpdate();
            } else if (i.customId === 'cir_more_buttons') {
                await i.deferUpdate();
                for (let k = 0; k < 4; k++) {
                    const followupRes = await i.followUp({ components: [farmRow()], flags: [MessageFlags.Ephemeral], withResponse: true }).catch(()=>{});
                    const followupMsg = followupRes?.resource?.message || followupRes;
                    if (followupMsg) {
                        const subCollector = followupMsg.createMessageComponentCollector({ time: 300_000 });
                        subCollector.on('collect', async sub_i => {
                            if (sub_i.user.id !== interaction.user.id) return sub_i.reply({ content: 'sybau', flags: [MessageFlags.Ephemeral] });
                            if (state.attackStarted) return sub_i.deferUpdate();
                            await sub_i.deferUpdate(); state.tokens.push(sub_i); scheduleUpdate();
                        });
                    }
                }
            } else if (i.customId === 'cir_attack') {
                state.attackStarted = true; await i.update({ components: generatePanel() });
                try { const db = readJson(raidsDbPath); db.total_raids = (db.total_raids || 0) + 1; db.user_raids = db.user_raids || {}; db.user_raids[i.user.id] = (db.user_raids[i.user.id] || 0) + 1; writeJson(raidsDbPath, db); } catch (dbError) {}
                const promises =[]; for (const token of state.tokens) for (let j = 0; j < 5; j++) promises.push(token.followUp({ content: finalMessageContent, allowedMentions: { parse: ['everyone'] } }).catch(() => {}));
                await Promise.allSettled(promises);
                state.tokens =[]; state.attackStarted = false; state.msg = 'attack finished farm again if u want';
                scheduleUpdate();
            }
        });
        collector.on('end', async () => { clearTimeout(updateTimeout); try { await interaction.editReply({ components:[ new ContainerBuilder().addTextDisplayComponents(td => td.setContent('panel expired')).addActionRowComponents(r => r.addComponents( new ButtonBuilder().setCustomId('cir_expired').setLabel('expired').setStyle(ButtonStyle.Secondary).setDisabled(true) ))] }); } catch {} });
    }
};
