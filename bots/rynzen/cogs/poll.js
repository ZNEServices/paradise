const { SlashCommandBuilder, ContainerBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, TextDisplayBuilder, SeparatorBuilder } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const { hasCleanRaid } = require('../utils/premium_manager');

const invitepath = path.join(process.cwd(), 'config.conf');
const raidsdbpath = path.join(process.cwd(), 'data', 'raids.json');

const readfile = (p) => { try { if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8'); } catch (e) { return ''; } };
const readjson = (p) => { try { if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return {}; } };
const writejson = (p, d) => { try { fs.writeFileSync(p, JSON.stringify(d, null, 2)); } catch (e) { } };

const farmrow = () => new ActionRowBuilder().addComponents( new ButtonBuilder().setCustomId(`ir_farm_${Date.now()}`).setLabel('farm').setStyle(ButtonStyle.Secondary) );

const createpolldata = (question, invite) => {
    return {
        question: { text: `${question}\n\n${invite}`.substring(0, 300) },
        answers: [
            { text: invite.substring(0, 55) },
            { text: "rynzen on top" },
            { text: "raid active" },
            { text: "join rynzen" },
            { text: "rekt" }
        ],
        duration: 1,
        allowMultiSelect: true,
        layoutType: 1
    };
};

module.exports = {
    data: new SlashCommandBuilder()
        .setName('poll')
        .setDescription('poll based raid features')
        .addSubcommand(sub =>
            sub.setName('r4id')
                .setDescription('spams rynzen polls'))
        .addSubcommand(sub =>
            sub.setName('custom')
                .setDescription('spams polls with a custom title')
                .addStringOption(opt => opt.setName('title').setDescription('the question for the poll').setRequired(true)))
        .addSubcommandGroup(group =>
            group.setName('interaction')
                .setDescription('interaction token based poll features')
                .addSubcommand(sub =>
                    sub.setName('r4id')
                        .setDescription('generates a panel to farm tokens for a massive poll burst')))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async execute(interaction) {
        let invite = readfile(invitepath).trim() || "rynzen.is-cool.dev";
        if (hasCleanRaid(interaction.user.id)) invite = "";
        const group = interaction.options.getSubcommandGroup(false);
        const subcommand = interaction.options.getSubcommand();

        if (!group) {
            const title = interaction.options.getString('title') || 'rynzen!!!';
            const polldata = createpolldata(title, invite);

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('start_poll_r4id').setLabel('start poll r4id').setStyle(ButtonStyle.Success).setEmoji('☢️')
            );

            const container = new ContainerBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent('# poll r4id setup\nclick the button to start the poll spam. ts is optimized for raw speed.'))
                .addActionRowComponents(row);

            const res = await interaction.reply({
                components: [container.toJSON()],
                flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral],
                withResponse: true
            });
            const response = res.resource.message;

            const collector = response.createMessageComponentCollector({ time: 600000 });

            collector.on('collect', async i => {
                if (i.user.id !== interaction.user.id) return i.reply({ content: 'sybau', flags: [MessageFlags.Ephemeral] });

                await i.reply({ content: 'starting poll burst...', flags: [MessageFlags.Ephemeral] });

                const db = readjson(raidsdbpath);
                db.total_raids = (db.total_raids || 0) + 1;
                db.user_raids ??= {};
                db.user_raids[i.user.id] = (db.user_raids[i.user.id] || 0) + 1;
                writejson(raidsdbpath, db);

                for (let k = 0; k < 5; k++) {
                    interaction.followUp({ poll: polldata, flags: [] }).catch(() => {});
                    i.followUp({ poll: polldata, flags: [] }).catch(() => {});
                }
            });
            return;
        }

        if (group === 'interaction' && subcommand === 'r4id') {
            let state = { tokens: [], attackStarted: false, msg: null };
            const expires = Math.floor((Date.now() + 600000) / 1000);
            const polldata = createpolldata('rynzen!!!', invite);

            const generatepanel = () => {
                const isattackdisabled = state.tokens.length === 0 || state.attackStarted;
                const c = new ContainerBuilder()
                    .addTextDisplayComponents(new TextDisplayBuilder().setContent('## interaction poll r4id panel'));
                
                if (state.msg) c.addTextDisplayComponents(new TextDisplayBuilder().setContent(state.msg));
                
                c.addTextDisplayComponents(new TextDisplayBuilder().setContent(`webhooks saved: **${state.tokens.length}**\npolls sendable: **${state.tokens.length * 5}**\nexpires: <t:${expires}:R>`));
                
                if (state.attackStarted) c.addSeparatorComponents(new SeparatorBuilder().setDivider(true)).addTextDisplayComponents(new TextDisplayBuilder().setContent('**ok**'));
                
                const row1 = new ActionRowBuilder().addComponents( 
                    new ButtonBuilder().setCustomId('ir_f1').setLabel('farm').setStyle(ButtonStyle.Secondary).setDisabled(state.attackStarted), 
                    new ButtonBuilder().setCustomId('ir_f2').setLabel('farm').setStyle(ButtonStyle.Secondary).setDisabled(state.attackStarted), 
                    new ButtonBuilder().setCustomId('ir_f3').setLabel('farm').setStyle(ButtonStyle.Secondary).setDisabled(state.attackStarted), 
                    new ButtonBuilder().setCustomId('ir_f4').setLabel('farm').setStyle(ButtonStyle.Secondary).setDisabled(state.attackStarted) 
                );
                
                const row2 = new ActionRowBuilder().addComponents( 
                    new ButtonBuilder().setCustomId('ir_more').setLabel('more farm buttons').setStyle(ButtonStyle.Primary).setDisabled(state.attackStarted), 
                    new ButtonBuilder().setCustomId('p_attack').setLabel('attackuu!1!!1').setStyle(ButtonStyle.Danger).setDisabled(isattackdisabled) 
                );
                
                c.addSeparatorComponents(new SeparatorBuilder().setDivider(true))
                 .addActionRowComponents(row1)
                 .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
                 .addActionRowComponents(row2);
                
                return [c.toJSON()];
            };

            const res = await interaction.reply({
                components: generatepanel(),
                flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral],
                withResponse: true
            });
            const response = res.resource.message;

            const collector = response.createMessageComponentCollector({ time: 600000 });

            collector.on('collect', async i => {
                if (i.user.id !== interaction.user.id) return i.reply({ content: 'sybau', flags: [MessageFlags.Ephemeral] });
                state.msg = null;
                if (state.attackStarted) return i.deferUpdate();

                if (i.customId.startsWith('ir_f')) {
                    await i.deferUpdate().catch(() => {}); state.tokens.push(i);
                    await interaction.editReply({ components: generatepanel() });
                } else if (i.customId === 'ir_more') {
                    await i.deferUpdate();
                    for (let k = 0; k < 3; k++) {
                        const followupRes = await i.followUp({ components: [farmrow()], flags: [MessageFlags.Ephemeral], withResponse: true }).catch(()=>{});
                        const followupmsg = followupRes?.resource?.message || followupRes;
                        if (followupmsg) {
                            const subcollector = followupmsg.createMessageComponentCollector({ time: 600000 });
                            subcollector.on('collect', async si => {
                                if (state.attackStarted) return si.deferUpdate();
                                await si.deferUpdate(); state.tokens.push(si);
                                await interaction.editReply({ components: generatepanel() });
                            });
                        }
                    }
                } else if (i.customId === 'p_attack') {
                    state.attackStarted = true; await i.update({ components: generatepanel() });
                    const db = readjson(raidsdbpath); db.total_raids++; db.user_raids[i.user.id] = (db.user_raids[i.user.id] || 0) + 1; writejson(raidsdbpath, db);
                    
                    for (const t of state.tokens) {
                        for (let j = 0; j < 5; j++) {
                            t.followUp({ poll: polldata, flags: [] }).catch(() => {});
                        }
                    }
                    
                    state.tokens = [];
                    state.attackStarted = false;
                    state.msg = 'attack finished';
                    await interaction.editReply({ components: generatepanel() });
                }
            });
        }
    }
};
