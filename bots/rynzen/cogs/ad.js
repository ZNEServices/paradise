const { SlashCommandBuilder, ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');

const configPath = path.join(process.cwd(), 'config.conf');
const inviteLink = fs.readFileSync(configPath, 'utf8').trim();

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ad')
        .setDescription('sends the rynzen advertisement')
        .addBooleanOption(option =>
            option.setName('noping')
                .setDescription("if you want to ping @everyone or not (defaults to true so no ping)")
                .setRequired(false))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async execute(interaction) {
        const noPing = interaction.options.getBoolean('noping') ?? true;

        await interaction.reply({
            content: 'hi',
            flags: [MessageFlags.Ephemeral],
        });

        const adContainer = new ContainerBuilder()
            .addTextDisplayComponents(td => 
                td.setContent(
                    '-# [rynzen.]\n' +
                    '♛ **rynzen — the ultimate r4id & utility bot** ♛'
                )
            )
            .addSeparatorComponents(sep => sep.setDivider(true))
            .addTextDisplayComponents(td =>
                td.setContent(
                    "tired of slow unreliable bots? **rynzen** is your answer. engineered for pure speed and control it’s built to outperform every possible r4id bot — and yeah it’s **free** ❤️‍🩹\n\n" +
                    "> `🚀` **unmatched speed:** faster than every possible r4id bot. instant execution no lag\n" +
                    "> `💥` **exclusive features:** powerful tools you won’t find anywhere else\n" +
                    "> `🔒` **24/7 reliability:** stable high-performance hosting with consistent uptime\n" +
                    "> `🆓` **100% free:** no paywalls no trials no bs"
                )
            )
            .addSeparatorComponents(sep => sep.setDivider(true))
            .addTextDisplayComponents(td =>
                td.setContent(
                    '**our arsenal includes:**\n' +
                    '> • `/r4id` — customizable high-volume channel pressure\n' +
                    '> • `/say` — anonymous messaging. no name no trace\n' +
                    '> • `/ip` — psychological trolling with fake breach alerts\n' +
                    '> • `/permcheck` — instantly assess server permissions\n' +
                    '> • `/femboyify` — make anyone a femboy. self-explanatory 🥀'
                )
            )
            .addSeparatorComponents(sep => sep.setDivider(true))
            .addTextDisplayComponents(td =>
                td.setContent(
                    "stop settling for mid bots. run something that actually works.\n\n" +
                    "**get access now:**"
                )
            )
            .addActionRowComponents(row =>
                row.addComponents(
                    new ButtonBuilder()
                        .setLabel('click me daddy!!!')
                        .setStyle(ButtonStyle.Link)
                        .setURL(inviteLink)
                )
            )
            .addSeparatorComponents(sep => sep.setDivider(true))
            .addTextDisplayComponents(td =>
                td.setContent('-# ||@everyone @here||')
            );

        const allowedMentions = noPing ? { parse: [] } : { parse: ['everyone'] };

        await interaction.followUp({
            components: [adContainer],
            flags: [MessageFlags.IsComponentsV2],
            allowedMentions: allowedMentions
        });

        await interaction.followUp({
            content: inviteLink,
            flags: [],
            allowedMentions: allowedMentions
        }).catch(() => {});
        
        await interaction.deleteReply();
    },
};
