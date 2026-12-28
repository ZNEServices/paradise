const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType, MessageFlags, ContainerBuilder, TextDisplayBuilder, SeparatorBuilder } = require('discord.js');

// hi gayrko this speed is in ms ok
const farmSpeed = 0;
const buttonSpeed = 0;
const normalSpeed = 0;
const burstSpeed = 0;

async function executeGhostPing(interactionContext, content, count, mentions, delayMs) {
    try {
        for (let i = 0; i < count; i++) {
            const msg = await interactionContext.followUp({ content: content, flags: [], allowedMentions: mentions }).catch(() => null);
            if (msg) await interactionContext.webhook.deleteMessage(msg.id).catch(() => {});
            if (delayMs > 0 && i < count - 1) await new Promise(resolve => setTimeout(resolve, delayMs));
        }
        return true;
    } catch (e) {
        return false;
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ghostping')
        .setDescription('ghostpings a user, role, or everyone with custom text')
        .addUserOption(option =>
            option.setName('target')
                .setDescription('the user to ghostping (default)')
                .setRequired(true))
        .addBooleanOption(option =>
            option.setName('everyone')
                .setDescription('ping @everyone instead of the user')
                .setRequired(false))
        .addRoleOption(option =>
            option.setName('role')
                .setDescription('ping a role instead of the user')
                .setRequired(false))
        .addStringOption(option =>
            option.setName('pre-text')
                .setDescription('custom text to add before the ping')
                .setRequired(false))
        .addStringOption(option =>
            option.setName('post-text')
                .setDescription('custom text to add after the ping')
                .setRequired(false))
        .addIntegerOption(option =>
            option.setName('pings')
                .setDescription('how many times to ping (1-5)')
                .setMinValue(1)
                .setMaxValue(5)
                .setRequired(false))
        .addBooleanOption(option =>
            option.setName('farm')
            .setDescription('activates farm mode to prepare a ghostping raid')
            .setRequired(false))
        .addBooleanOption(option =>
            option.setName('button')
                .setDescription('use buttons to select ping amount instead of automatic')
                .setRequired(false))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async execute(interaction) {
        const useFarm = interaction.options.getBoolean('farm');
        const useButtons = interaction.options.getBoolean('button');
        
        let optionCount = 0;
        if (useFarm) optionCount++;
        if (useButtons) optionCount++;
        if (interaction.options.getInteger('pings') !== null) optionCount++;
        if (optionCount > 1) {
            return interaction.reply({ content: 'you can only use one mode at a time nigga (pings, farm, or button)', flags: [MessageFlags.Ephemeral] });
        }

        const targetUser = interaction.options.getUser('target');
        const pingEveryone = interaction.options.getBoolean('everyone');
        const pingRole = interaction.options.getRole('role');
        const preText = interaction.options.getString('pre-text');
        const postText = interaction.options.getString('post-text');

        let pingTarget = targetUser.toString();
        let allowedMentions = { users:[targetUser.id] };

        if (pingEveryone) {
            pingTarget = '@everyone';
            allowedMentions = { parse: ['everyone'] };
        } else if (pingRole) {
            pingTarget = pingRole.toString();
            allowedMentions = { roles: [pingRole.id] };
        }

        const finalContent = [preText, pingTarget, postText].filter(Boolean).join(' ');

        if (useFarm) {
            let state = { tokens:[], attackStarted: false, msg: null };
            const expires = Math.floor((Date.now() + 600_000) / 1000);
            const pingCountPerToken = 5;
            let updateTimeout = null;

            const scheduleUpdate = () => { clearTimeout(updateTimeout); updateTimeout = setTimeout(() => interaction.editReply({ components: generateFarmPanel() }).catch(() => {}), 1200); };
            const farmRow = () => new ActionRowBuilder().addComponents( new ButtonBuilder().setCustomId(`gp_farm_${Date.now()}`).setLabel('farm').setStyle(ButtonStyle.Secondary) );

            const generateFarmPanel = () => {
                const isAttackDisabled = state.tokens.length === 0 || state.attackStarted;
                const c = new ContainerBuilder()
                    .addTextDisplayComponents(new TextDisplayBuilder().setContent('## ghostping farm panel'))
                    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
                    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
                        `**message preview:**\n> ${finalContent.slice(0, 200)}\n\n` +
                        `pings per farmed token: **${pingCountPerToken}**\n` +
                        `webhooks saved: **${state.tokens.length}**\n` +
                        `total pings: **${state.tokens.length * pingCountPerToken}**\n` +
                        `expires: <t:${expires}:R>`
                    ));
                
                if (state.msg) c.addTextDisplayComponents(new TextDisplayBuilder().setContent(`\n${state.msg}`));
                if (state.attackStarted) c.addSeparatorComponents(new SeparatorBuilder().setDivider(true)).addTextDisplayComponents(new TextDisplayBuilder().setContent('**attacking...**'));

                const mainFarmRow = new ActionRowBuilder().addComponents( new ButtonBuilder().setCustomId('gp_farm_panel_1').setLabel('farm').setStyle(ButtonStyle.Secondary).setDisabled(state.attackStarted), new ButtonBuilder().setCustomId('gp_farm_panel_2').setLabel('farm').setStyle(ButtonStyle.Secondary).setDisabled(state.attackStarted), new ButtonBuilder().setCustomId('gp_farm_panel_3').setLabel('farm').setStyle(ButtonStyle.Secondary).setDisabled(state.attackStarted), new ButtonBuilder().setCustomId('gp_farm_panel_4').setLabel('farm').setStyle(ButtonStyle.Secondary).setDisabled(state.attackStarted) );
                const actionRow = new ActionRowBuilder().addComponents( new ButtonBuilder().setCustomId('gp_more_buttons').setLabel('more farm buttons').setStyle(ButtonStyle.Primary).setDisabled(state.attackStarted), new ButtonBuilder().setCustomId('gp_attack').setLabel('attack!').setStyle(ButtonStyle.Danger).setDisabled(isAttackDisabled) );
                
                return [c.toJSON(), mainFarmRow, actionRow];
            };

            const res = await interaction.reply({ components: generateFarmPanel(), flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral], withResponse: true });
            const response = res.resource.message;
            const collector = response.createMessageComponentCollector({ time: 600_000 });

            collector.on('collect', async i => {
                if (i.user.id !== interaction.user.id) return i.reply({ content: 'sybau', flags: [MessageFlags.Ephemeral] });
                state.msg = null;
                if (state.attackStarted) return i.deferUpdate();

                if (i.customId.startsWith('gp_farm')) {
                    await i.deferUpdate(); state.tokens.push(i);
                    if (i.customId.startsWith('gp_farm_panel')) scheduleUpdate();
                } else if (i.customId === 'gp_more_buttons') {
                    await i.deferUpdate();
                    for (let k = 0; k < 4; k++) {
                        const followupRes = await i.followUp({ components: [farmRow()], flags: [MessageFlags.Ephemeral], withResponse: true }).catch(()=>{});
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
                } else if (i.customId === 'gp_attack') {
                    state.attackStarted = true; await i.update({ components: generateFarmPanel() });
                    const promises = state.tokens.map(tokenInteraction => executeGhostPing(tokenInteraction, finalContent, pingCountPerToken, allowedMentions, farmSpeed));
                    await Promise.allSettled(promises);
                    state.tokens =[]; state.attackStarted = false; state.msg = 'attack finished. farm again if u want';
                    scheduleUpdate();
                }
            });
            collector.on('end', async () => { clearTimeout(updateTimeout); try { const endPanel = new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent('panel expired')); const endRow = new ActionRowBuilder().addComponents( new ButtonBuilder().setCustomId('gp_expired').setLabel('expired').setStyle(ButtonStyle.Secondary).setDisabled(true)); await interaction.editReply({ components: [endPanel.toJSON(), endRow] }); } catch {} });

        } else if (useButtons) {
            const row1 = new ActionRowBuilder();
            for (let i = 1; i <= 5; i++) {
                row1.addComponents(new ButtonBuilder().setCustomId(`ghostping_${i}`).setLabel(`ping ${i}x`).setStyle(ButtonStyle.Secondary).setEmoji('👻'));
            }
            
            const row2 = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('ghostping_10').setLabel('ping 10x').setStyle(ButtonStyle.Danger).setEmoji('💥')
            );

            const res = await interaction.reply({ content: `ghostping target: ${pingTarget}`, components: [row1, row2], flags: [MessageFlags.Ephemeral], withResponse: true });
            const response = res.resource.message;
            const collector = response.createMessageComponentCollector({ componentType: ComponentType.Button, time: 120_000 });

            collector.on('collect', async i => {
                if (i.user.id !== interaction.user.id) {
                    await i.reply({ content: `this aint for u lol`, flags: [MessageFlags.Ephemeral] });
                    return;
                }

                if (i.customId === 'ghostping_10') {
                    const disabledRow2 = new ActionRowBuilder().addComponents(
                        new ButtonBuilder().setCustomId('ghostping_10_used').setLabel('ping 10x (used)').setStyle(ButtonStyle.Secondary).setEmoji('💥').setDisabled(true)
                    );
                    await interaction.editReply({ components: [row1, disabledRow2] }).catch(() => {});
                    
                    await i.reply({ content: 'ghostpinging 10x (double burst)...', flags: [MessageFlags.Ephemeral] });
                    
                    const tasks =[];
                    for (let j = 0; j < 5; j++) {
                        tasks.push((async () => {
                            const m1 = await interaction.followUp({ content: finalContent, flags: [], allowedMentions }).catch(() => null);
                            if (m1) await interaction.webhook.deleteMessage(m1.id).catch(()=>{});
                        })());
                        tasks.push((async () => {
                            const m2 = await i.followUp({ content: finalContent, flags: [], allowedMentions }).catch(() => null);
                            if (m2) await i.webhook.deleteMessage(m2.id).catch(()=>{});
                        })());
                        if (burstSpeed > 0 && j < 4) await new Promise(resolve => setTimeout(resolve, burstSpeed));
                    }
                    await Promise.allSettled(tasks);
                    await i.editReply({ content: 'done.' }).catch(() => {});
                } else {
                    await i.reply({ content: 'ghostpinging...', flags:[MessageFlags.Ephemeral] });
                    const pings = parseInt(i.customId.split('_')[1], 10);
                    await executeGhostPing(i, finalContent, pings, allowedMentions, buttonSpeed);
                    await i.editReply({ content: 'done.' }).catch(() => {});
                }
            });

            collector.on('end', async () => {
                const disabledRow1 = new ActionRowBuilder();
                for (let i = 1; i <= 5; i++) {
                    disabledRow1.addComponents( new ButtonBuilder().setCustomId(`gp_exp_${i}`).setLabel(`ping ${i}x`).setStyle(ButtonStyle.Secondary).setEmoji('👻').setDisabled(true));
                }
                const disabledRow2 = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('gp_exp_10').setLabel('ping 10x').setStyle(ButtonStyle.Danger).setEmoji('💥').setDisabled(true));
                await interaction.editReply({ content: 'buttons expired nigga', components:[disabledRow1, disabledRow2] }).catch(() => {});
            });

        } else {
            const pingCountFinal = interaction.options.getInteger('pings') ?? 1;
            await interaction.reply({ content: 'ghostpinging...', flags: [MessageFlags.Ephemeral] });
            await executeGhostPing(interaction, finalContent, pingCountFinal, allowedMentions, normalSpeed);
            await interaction.editReply({ content: 'done.' }).catch(() => {});
        }
    },
};
