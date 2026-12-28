const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('getcummed')
        .setDescription('cum on someone')
        .addUserOption(option =>
            option.setName('target')
                .setDescription('who to cum on')
                .setRequired(true))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async execute(interaction) {
        const target = interaction.options.getUser('target');
        const user = interaction.user;

        const embed = new EmbedBuilder()
            .setTitle(`${target.username} got cummed by ${user.username}`)
            .setImage('https://gifconvert.vxtwitter.com/convert.avif?url=https://video.twimg.com/tweet_video/HE1xT1DWcAAYxjL.mp4')
            .setColor(0xFFFFFF);

        await interaction.reply({ embeds: [embed] });
    },
};