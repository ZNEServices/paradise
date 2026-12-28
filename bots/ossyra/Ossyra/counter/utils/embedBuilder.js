const { EmbedBuilder } = require('discord.js');

const FOOTER_TEXT = 'Ossyra Raiding Inc. — Trust us, with your counting.';
const EMBED_COLOR = '#000000';

/**
 * Creates a styled embed with consistent branding
 * @param {Object} options - Embed options
 * @returns {EmbedBuilder}
 */
function createBaseEmbed(options = {}) {
    return new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setFooter({ text: FOOTER_TEXT })
        .setTimestamp(options.timestamp || Date.now());
}

/**
 * Warning embed for invalid message format
 */
function invalidFormatEmbed(user, violation) {
    const violationMessages = {
        'emoji': 'Message contains emojis',
        'caps': 'Message contains capital letters',
        'extra': 'Message contains extra text or invalid characters'
    };

    return createBaseEmbed()
        .setTitle('◆ Invalid Format')
        .setDescription(`╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌`)
        .addFields({
            name: 'Violation',
            value: `▸ ${violationMessages[violation] || 'Invalid message format'}`,
            inline: false
        }, {
            name: 'Guidelines',
            value: `▸ Numbers or math expressions only\n▸ No emojis • No caps • No extra text`,
            inline: false
        });
}

/**
 * Reset notification embed
 */
function resetEmbed(user, submittedNumber, expectedNumber, highScore) {
    return createBaseEmbed()
        .setTitle('⬥ Count Reset')
        .setDescription(`╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌`)
        .addFields({
            name: 'Offender',
            value: user.toString(),
            inline: true
        }, {
            name: 'Submitted',
            value: `\`${submittedNumber}\``,
            inline: true
        }, {
            name: 'Expected',
            value: `\`${expectedNumber}\``,
            inline: true
        }, {
            name: 'Previous High Score',
            value: `**${highScore}**`,
            inline: false
        })
        .setDescription(`${user.toString()} broke the count at **${expectedNumber - 1}**\n╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌`);
}

/**
 * Double count violation embed
 */
function doubleCountEmbed(user) {
    return createBaseEmbed()
        .setTitle('⬥ Double Count Violation')
        .setDescription(`╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌`)
        .addFields({
            name: 'Violation',
            value: `▸ ${user.toString()} tried to count twice in a row`,
            inline: false
        }, {
            name: 'Rule',
            value: `▸ No user may count twice consecutively`,
            inline: false
        });
}

/**
 * Milestone achievement embed
 */
function milestoneEmbed(number) {
    return createBaseEmbed()
        .setTitle(`◆ Milestone Reached — ${number}`)
        .setDescription(`╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌\n▸ The count continues to new heights\n╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌`);
}

/**
 * Current count embed
 */
function currentCountEmbed(count, lastUser) {
    return createBaseEmbed()
        .setTitle('◆ Current Count')
        .setDescription(`╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌`)
        .addFields({
            name: 'Number',
            value: `**${count}**`,
            inline: true
        }, {
            name: 'Last Counter',
            value: lastUser ? `<@${lastUser}>` : '—',
            inline: true
        });
}

/**
 * High score embed
 */
function highScoreEmbed(score) {
    return createBaseEmbed()
        .setTitle('◆ All-Time High Score')
        .setDescription(`╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌\n**${score}**\n╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌`);
}

/**
 * Leaderboard embed
 */
function leaderboardEmbed(entries) {
    const embed = createBaseEmbed()
        .setTitle('◆ Counting Leaderboard')
        .setDescription(`╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌`);

    let leaderboardText = '';
    entries.forEach((entry, index) => {
        const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '▸';
        leaderboardText += `${medal} <@${entry.userId}> — **${entry.count}**\n`;
    });

    embed.addFields({ name: 'Top Counters', value: leaderboardText || 'No data yet' });
    return embed;
}

/**
 * Channel confirmation embed
 */
function channelConfirmEmbed(channel) {
    return createBaseEmbed()
        .setTitle('◆ Counting Channel Configured')
        .setDescription(`╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌\n▸ Counting will now take place in ${channel}\n╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌`);
}

module.exports = {
    invalidFormatEmbed,
    resetEmbed,
    doubleCountEmbed,
    milestoneEmbed,
    currentCountEmbed,
    highScoreEmbed,
    leaderboardEmbed,
    channelConfirmEmbed
};