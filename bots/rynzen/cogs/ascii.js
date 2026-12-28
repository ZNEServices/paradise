const { SlashCommandBuilder, ContainerBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType, MessageFlags } = require('discord.js');
const figlet = require('figlet');
const fs = require('node:fs');
const path = require('node:path');

let figletFonts = [];
try {
    const fontDir = path.join(require.resolve('figlet'), '..', '..', 'fonts');
    if (fs.existsSync(fontDir)) {
        figletFonts = fs.readdirSync(fontDir).map(file => file.replace('.flf', ''));
    }
} catch (e) {
    console.error('could not load figlet fonts for autocomplete', e);
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ascii')
        .setDescription('generates ascii art from ur text')
        .addStringOption(option =>
            option.setName('text')
                .setDescription('the text to convert')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('style')
                .setDescription('the font style to use')
                .setAutocomplete(true)
                .setRequired(false))
        .addBooleanOption(option =>
            option.setName('anonymous')
                .setDescription('sends the result only for u to see')
                .setRequired(false))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async autocomplete(interaction) {
        const focusedValue = interaction.options.getFocused();
        if (figletFonts.length === 0) {
            await interaction.respond([]);
            return;
        }
        const filtered = figletFonts.filter(choice => choice.toLowerCase().includes(focusedValue.toLowerCase()));
        await interaction.respond(
            filtered.slice(0, 25).map(choice => ({ name: choice, value: choice }))
        );
    },

    async execute(interaction) {
        const isAnonymous = interaction.options.getBoolean('anonymous') ?? false;
        await interaction.deferReply({ flags: isAnonymous ? [MessageFlags.Ephemeral] : [] });

        const text = interaction.options.getString('text');
        const style = interaction.options.getString('style');

        if (style && !figletFonts.includes(style)) {
            await interaction.editReply({ content: 'that font style doesnt exist' });
            return;
        }

        figlet.text(text, { font: style || 'Standard' }, async (err, asciiArt) => {
            if (err) {
                console.error('figlet error:', err);
                await interaction.editReply({ content: 'failed to generate ascii art' });
                return;
            }

            const finalArt = asciiArt;
            const embedArt = finalArt.length > 3800 ? finalArt.slice(0, 3800) + '\n... (truncated)' : finalArt;

            const buildContainer = (isDisabled = false) => {
                return new ContainerBuilder()
                    .addTextDisplayComponents(td => td.setContent(`\`\`\`\n${embedArt}\n\`\`\``))
                    .addSeparatorComponents()
                    .addActionRowComponents(row => row.addComponents(
                        new ButtonBuilder()
                            .setCustomId('ascii_mobile_copy')
                            .setLabel('mobile copy')
                            .setStyle(ButtonStyle.Secondary)
                            .setDisabled(isDisabled)
                    ));
            };
            
            const initialContainer = buildContainer();

            const response = await interaction.editReply({
                components: [initialContainer],
                flags: [MessageFlags.IsComponentsV2],
                allowedMentions: { parse: [] }
            });

            const collector = response.createMessageComponentCollector({
                componentType: ComponentType.Button,
                time: 600_000,
            });

            collector.on('collect', async i => {
                if (i.user.id !== interaction.user.id) {
                    await i.reply({ content: `this button aint for u lol`, flags: [MessageFlags.Ephemeral] });
                    return;
                }
                if (i.customId === 'ascii_mobile_copy') {
                    await i.reply({
                        content: `\`\`\`\n${finalArt}\n\`\`\``,
                        flags: [MessageFlags.Ephemeral],
                        allowedMentions: { parse: [] }
                    });
                }
            });

            collector.on('end', () => {
                const expiredContainer = buildContainer(true);
                interaction.editReply({ components: [expiredContainer] }).catch(() => {});
            });
        });
    },
};
