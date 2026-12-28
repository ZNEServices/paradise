const {
    SlashCommandBuilder,
    ContainerBuilder,
    MediaGalleryBuilder,
    MediaGalleryItemBuilder,
    TextDisplayBuilder,
    MessageFlags
} = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('good')
        .setDescription('rahh')
        .addSubcommand(sub =>
            sub.setName('boy')
                .setDescription('turns someone into a goodboy')
                .addUserOption(option =>
                    option.setName('target')
                        .setDescription('the user to make a goodboy')
                        .setRequired(true)))
        .addSubcommand(sub =>
            sub.setName('girl')
                .setDescription('turns someone into a goodgirl')
                .addUserOption(option =>
                    option.setName('target')
                        .setDescription('the user to make a goodgirl')
                        .setRequired(true)))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async execute(interaction) {
        const subcommand = interaction.options.getSubcommand();
        const targetUser = interaction.options.getUser('target');

        if (interaction.user.id === targetUser.id) {
            return interaction.reply({
                content: `haha imagine being so lonely you have to call yourself a good ${subcommand}`
            });
        }

        let text = '';
        let gif = '';

        if (subcommand === 'boy') {
            text = `# 🐶 goodboy\n\n## ${targetUser.toString()} is now a goodboy!`;
            gif = 'https://i.giphy.com/SQHQhlU9TMaMKHt0iX.webp';
        } else {
            text = `# 🐱 goodgirl\n\n## ${targetUser.toString()} is now a goodgirl!`;
            gif = 'https://i.giphy.com/FH0EiKkU2vjPHZ5op1.webp';
        }

        const container = new ContainerBuilder()
            .addTextDisplayComponents(td => td.setContent(text))
            .addMediaGalleryComponents(mg =>
                mg.addItems(item => item.setURL(gif))
            );

        await interaction.reply({
            components: [container],
            flags: [MessageFlags.IsComponentsV2],
            allowedMentions: { parse: [] }
        });
    }
};
