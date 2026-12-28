const { SlashCommandBuilder, ContainerBuilder, MessageFlags } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('blame')
        .setDescription('blames a user')
        .addUserOption(option =>
            option.setName('target')
                .setDescription('the user to blame')
                .setRequired(true))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async execute(interaction) {
        await interaction.reply({ content: 'blaming quietly...', flags: [MessageFlags.Ephemeral] });

        const targetUser = interaction.options.getUser('target');
        const randomRaids = Math.floor(Math.random() * 4001) + 1000;

        const blameEmbed = new ContainerBuilder()
            .setAccentColor(0x9900FF)
            .addSectionComponents(section =>
                section
                    .setThumbnailAccessory(thumbnail =>
                        thumbnail.setURL('https://images.weserv.nl/?url=rynzen.is-cool.dev/reze.jpg')
                    )
                    .addTextDisplayComponents(textDisplay =>
                        textDisplay.setContent(
                            'thanks for using\n' +
                            'rynzen\n\n' +
                            `user: ${targetUser.toString()}\n\n` +
                            'amount of r4ids done using\n' +
                            `RynZen: ${randomRaids}\n\n` +
                            'we LOVE r4iding :3'
                        )
                    )
            );
            
        await interaction.followUp({
            components: [blameEmbed],
            flags: [MessageFlags.IsComponentsV2],
        });
    },
};
