const { SlashCommandBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('quick-say')
        .setDescription('quickly says something anonymously')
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

        const hasPing = messageContent.includes('@everyone') || messageContent.includes('@here') || /<@&\d+>/.test(messageContent);

        const sendPublicMessage = () => {
            return interaction.followUp({
                content: messageContent,
                files: files,
                flags: [],
                allowedMentions: { parse: ['users', 'roles', 'everyone'] }
            });
        };

        const isHomeGuild = interaction.guild && interaction.guild.id === interaction.client.config.HOME_GUILD_ID;

        if (hasPing && isHomeGuild) {
            const row = new ActionRowBuilder()
                .addComponents(
                    new ButtonBuilder().setCustomId('quick_say_confirm').setLabel('yes').setStyle(ButtonStyle.Danger),
                    new ButtonBuilder().setCustomId('quick_say_cancel').setLabel('no').setStyle(ButtonStyle.Secondary)
                );

            const res = await interaction.reply({
                content: "it'll ping alot of people r u sure mf",
                components: [row],
                flags: [MessageFlags.Ephemeral],
                withResponse: true
            });
            const response = res.resource.message;

            try {
                const confirmation = await response.awaitMessageComponent({
                    filter: i => i.user.id === interaction.user.id,
                    time: 60_000
                });

                if (confirmation.customId === 'quick_say_confirm') {
                    await confirmation.update({ content: 'ok sending...', components: [] });
                    await sendPublicMessage();
                } else {
                    await confirmation.update({ content: 'canceled', components: [] });
                }
            } catch (e) {
                await interaction.editReply({ content: 'confirmation timed out', components: [] }).catch(() => {});
            }
        } else {
            await interaction.reply({ content: 'hi ignore this', flags: [MessageFlags.Ephemeral] });
            await sendPublicMessage();
            await interaction.deleteReply();
        }
    },
};
