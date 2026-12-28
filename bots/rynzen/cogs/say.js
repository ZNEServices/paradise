const { SlashCommandBuilder, ContainerBuilder, ButtonStyle, MessageFlags, ComponentType } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('say')
        .setDescription('say something anonymously (not fully anon tho)')
        .addStringOption(option =>
            option.setName('what')
                .setDescription('what to send')
                .setRequired(true))
        .addAttachmentOption(option => 
            option.setName('image1')
                .setDescription('optional image 1')
                .setRequired(false))
        .addAttachmentOption(option => 
            option.setName('image2')
                .setDescription('optional image 2')
                .setRequired(false))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async execute(interaction) {
        const messageContent = interaction.options.getString('what');
        const image1 = interaction.options.getAttachment('image1');
        const image2 = interaction.options.getAttachment('image2');
        const files = [image1, image2].filter(Boolean);

        const sayContainer = new ContainerBuilder()
            .addTextDisplayComponents(textDisplay =>
                textDisplay.setContent('uee the buttoj to send')
            )
            .addSectionComponents(section =>
                section
                    .addTextDisplayComponents(textDisplay =>
                        textDisplay.setContent(`**Message Preview:**\n${messageContent}`)
                    )
                    .setButtonAccessory(button =>
                        button
                            .setCustomId('rynzen_say_persistent_button')
                            .setLabel('Send Publicly')
                            .setStyle(ButtonStyle.Success)
                            .setEmoji({ name: '🚀' })
                    )
            );

        const response = await interaction.reply({
            components: [sayContainer],
            flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral],
        });

        const collector = response.createMessageComponentCollector({
            componentType: ComponentType.Button,
            time: 600_000
        });

        collector.on('collect', async i => {
            if (i.user.id !== interaction.user.id) {
                await i.reply({ content: `how u manage to click it lol`, flags: [MessageFlags.Ephemeral] });
                return;
            }

            if (i.customId === 'rynzen_say_persistent_button') {
                await i.reply({ content: 'sending...', flags: [MessageFlags.Ephemeral] });

                await i.followUp({
                    content: messageContent,
                    files: files,
                    flags: [],
                    allowedMentions: { parse: ['users', 'roles', 'everyone'] }
                });
            }
        });
    },
};
