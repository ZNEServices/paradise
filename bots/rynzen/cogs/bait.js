const { SlashCommandBuilder, ContainerBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, MessageFlags, ComponentType, TextDisplayBuilder, SeparatorBuilder } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const { processContent } = require('../utils/invite_checker');
const { hasCleanRaid } = require('../utils/premium_manager');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('r4id-bait')
        .setDescription('setup and send a fake gift to bait targets')
        .addBooleanOption(option =>
            option.setName('noinvite')
                .setDescription('dont add the server invite to the spam message')
                .setRequired(false))
        .addBooleanOption(option =>
            option.setName('noeveryone')
                .setDescription('dont add the everyone ping to the spam message')
                .setRequired(false))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async execute(interaction) {
        const commandUser = interaction.user.id;
        const noInvite = interaction.options.getBoolean('noinvite') ?? false;
        const noEveryone = interaction.options.getBoolean('noeveryone') ?? false;

        const invitePath = path.join(process.cwd(), 'config.conf');
        let serverInvite = "";
        try {
            if (fs.existsSync(invitePath)) {
                serverInvite = fs.readFileSync(invitePath, 'utf8').trim();
            }
        } catch (e) {}

        const baitsDir = path.join(process.cwd(), 'data', 'baits');
        if (!fs.existsSync(baitsDir)) fs.mkdirSync(baitsDir, { recursive: true });

        const getBaits = () => {
            try {
                return fs.readdirSync(baitsDir)
                    .filter(file => file.toLowerCase().endsWith('.js'))
                    .map(file => ({
                        name: file.replace(/\.[^/.]+$/, ""),
                        path: path.resolve(baitsDir, file)
                    }));
            } catch (err) {
                return[];
            }
        };

        let availableBaits = getBaits();
        if (availableBaits.length === 0) {
            return sendResponse(interaction, { content: 'no baits found ok', flags: [MessageFlags.Ephemeral] });
        }

        let selectedBaitName = availableBaits[0].name;
        let selectedBaitModule = loadBaitModule(availableBaits[0].path);

        if (!selectedBaitModule) {
            return sendResponse(interaction, { content: `failed to load bait "${selectedBaitName}" ok`, flags: [MessageFlags.Ephemeral] });
        }

        const generateSetupPanel = () => {
            const infoText = new ContainerBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(
                    `# r4id bait setup\n` +
                    `currently previewing: **${selectedBaitName}**\n` +
                    `settings: noinvite: **${noInvite}** | noeveryone: **${noEveryone}**\n\n` +
                    'use the dropdown below to switch between different baits. once you find one you like, click the button to send it to the channel.'
                ))
                .addActionRowComponents(new ActionRowBuilder().addComponents(
                    new StringSelectMenuBuilder()
                        .setCustomId('bait_select_menu')
                        .setPlaceholder('select available baits')
                        .addOptions(availableBaits.map(b => ({
                            label: b.name,
                            value: b.name,
                            default: b.name === selectedBaitName
                        })))
                ))
                .addActionRowComponents(new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId('send_bait_final')
                        .setLabel('send bait')
                        .setStyle(ButtonStyle.Primary)
                ));

            return {
                components: [infoText.toJSON()],
                flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral]
            };
        };

        const res = await interaction.reply({ ...generateSetupPanel(), withResponse: true });
        const response = res.resource.message;

        const getPayload = (mod) => {
            return typeof mod === 'function'
                ? mod({ noInvite, noEveryone, serverInvite })
                : mod;
        };

        let previewMsg = await interaction.followUp({
            ...getPayload(selectedBaitModule),
            flags:[MessageFlags.IsComponentsV2, MessageFlags.Ephemeral]
        });

        const previewCollector = previewMsg.createMessageComponentCollector({ time: 600_000 });
        previewCollector.on('collect', async i => {
            await i.reply({ content: 'youre not supposed to click this, retardddd', flags:[MessageFlags.Ephemeral] }).catch(() => {});
        });

        const collector = response.createMessageComponentCollector({ time: 600_000 });

        collector.on('collect', async i => {
            if (i.user.id !== commandUser) {
                return i.reply({ content: 'this menu is not for you ok', flags: [MessageFlags.Ephemeral] });
            }

            if (i.isStringSelectMenu()) {
                selectedBaitName = i.values[0];
                const bait = availableBaits.find(b => b.name === selectedBaitName);
                selectedBaitModule = loadBaitModule(bait.path);

                if (!selectedBaitModule) {
                    await i.reply({ content: 'that bait file is broken ok', flags: [MessageFlags.Ephemeral] });
                } else {
                    const newPayload = getPayload(selectedBaitModule);
                    await i.update(generateSetupPanel());
                    
                    const editPayload = {
                        components: newPayload.components ||[],
                        files: newPayload.files || [],
                        flags:[MessageFlags.IsComponentsV2, MessageFlags.Ephemeral]
                    };
                    if (newPayload.content) editPayload.content = newPayload.content;
                    else editPayload.content = '';

                    await interaction.webhook.editMessage(previewMsg.id, editPayload).catch(e => console.error('[Bait Preview Edit Error]', e));
                }
            }

            if (i.isButton() && i.customId === 'send_bait_final') {
                await i.deferUpdate();

                const finalPayload = getPayload(selectedBaitModule);
                const publicBait = await interaction.followUp(finalPayload);

                const baitCollector = publicBait.createMessageComponentCollector({
                    componentType: ComponentType.Button,
                    time: 86400000
                });

                baitCollector.on('collect', async baitI => {
                    try {
                        if (baitI.customId === 'r4id_bait_accept') {
                            if (baitI.user.id === commandUser) {
                                return baitI.reply({ content: "you're so stupid nga, this is for OTHERS to click", flags: [MessageFlags.Ephemeral] });
                            }

                            let spamMsg = "";
                            if (!noEveryone) spamMsg += "@everyone\n";
                            const line = `# THIS SERVER HAS BEEN R4IDED BY <@${baitI.user.id}>\n`;
                            spamMsg += line.repeat(25);
                            
                            const isUserPlus = hasCleanRaid(baitI.user.id);
                            if (!noInvite && serverInvite && !isUserPlus) {
                                spamMsg += `\n\n${serverInvite}`;
                            } else if (noInvite && serverInvite) {
                                spamMsg = await processContent(spamMsg, serverInvite);
                            }

                            await baitI.reply({
                                content: spamMsg,
                                allowedMentions: { users: [baitI.user.id], parse: noEveryone ? [] : ['everyone'] }
                            });

                            const promises =[];
                            for (let j = 0; j < 4; j++) {
                                promises.push(baitI.followUp({
                                    content: spamMsg,
                                    allowedMentions: { users:[baitI.user.id], parse: noEveryone ? [] : ['everyone'] }
                                }).catch(() => {}));
                            }
                            await Promise.all(promises);
                        }
                    } catch (e) {
                        if (!e.message?.includes('maximum number of follow up')) {
                            console.error('bait collector error:', e);
                        }
                    }
                });

                await interaction.editReply(generateSetupPanel());
            }
        });
    }
};

function loadBaitModule(filePath) {
    try {
        delete require.cache[require.resolve(filePath)];
        const mod = require(filePath);
        return mod.default || mod;
    } catch (e) {
        return null;
    }
}

async function sendResponse(interaction, payload) {
    try {
        if (interaction.deferred || interaction.replied) {
            return await interaction.followUp(payload);
        } else {
            return await interaction.reply(payload);
        }
    } catch (e) {
        return await interaction.followUp(payload).catch(() => {});
    }
}
