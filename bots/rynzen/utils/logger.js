const { EmbedBuilder, codeBlock } = require('discord.js');

async function logCommandUsage(interaction, duration, error) {
    if (!interaction.client.logChannel) return;

    const commandName = interaction.commandName;
    const user = interaction.user;
    const guild = interaction.guild;
    const channel = interaction.channel;

    const embed = new EmbedBuilder()
        .setColor(error ? 0xFF0000 : 0x00FF00)
        .setAuthor({ name: user.tag, iconURL: user.displayAvatarURL() })
        .setTitle('Command Usage')
        .addFields(
            { name: 'Command', value: `\`/${commandName}\``, inline: true },
            { name: 'User', value: `${user} (\`${user.id}\`)`, inline: true },
            { name: 'Status', value: error ? 'Failed' : 'Success', inline: true },
            { name: 'Context', value: guild ? `Guild: ${guild.name} (\`${guild.id}\`)\nChannel: #${channel.name} (\`${channel.id}\`)` : 'Direct Message', inline: false },
            { name: 'Duration', value: `${duration}ms`, inline: true }
        )
        .setTimestamp();

    try {
        await interaction.client.logChannel.send({ embeds: [embed] });
    } catch (e) {
        console.error("Failed to send command usage log:", e);
    }
}

async function logInteractionError(interaction, error) {
    if (!interaction.client.logChannel) return;

    const commandName = interaction.commandName;
    const user = interaction.user;

    const errorStack = error.stack || error.toString();
    const shortStack = errorStack.length > 1000 ? errorStack.substring(0, 1000) + '...' : errorStack;

    const embed = new EmbedBuilder()
        .setColor(0xFF0000)
        .setTitle('Interaction Error')
        .setDescription(`An error occurred while executing the \`/${commandName}\` command.`)
        .addFields(
            { name: 'User', value: `${user.tag} (\`${user.id}\`)`, inline: true },
            { name: 'Command', value: `\`/${commandName}\``, inline: true },
            { name: 'Error', value: codeBlock('js', shortStack) }
        )
        .setTimestamp();

    try {
        await interaction.client.logChannel.send({ embeds: [embed] });
    } catch (e) {
        console.error("Failed to send interaction error log:", e);
    }
}

module.exports = {
    logCommandUsage,
    logInteractionError,
};
