const { SlashCommandBuilder, ContainerBuilder, MessageFlags } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');

const dataBreaches = [ "cutout.pro", "Twitter", "Facebook", "Adobe", "Canva", "LinkedIn", "MyFitnessPal", "Zynga", "Wattpad", "MyHeritage" ];
const userSpecificIPs = {
    '1163938399766450226': '82.17.172.219',
    '1443749553864966315': 'no.lol.67.69.420',
    '1335868095365120061': 'fuck off nigga',
    '1441946350794309803': '2600:6c5a:47f:7e56:ad0e:fb07:635d:816a',
     '905047713903689768': '162.120.184.30'
};

const ipsFilePath = path.join(process.cwd(), 'data', 'valid_ips.txt');
let validIPs = [];
try {
    if (fs.existsSync(ipsFilePath)) {
        validIPs = fs.readFileSync(ipsFilePath, 'utf-8').split('\n').filter(Boolean);
    }
} catch (e) {
    console.error('Failed to load valid_ips.txt:', e);
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ip')
        .setDescription('displays security information about a user')
        .addUserOption(option =>
            option.setName('user')
                .setDescription('the user to target')
                .setRequired(true))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async execute(interaction) {
        const targetUser = interaction.options.getUser('user');

        if (targetUser.bot) {
            return interaction.reply({ content: 'u cannot target bots with this command', flags: [MessageFlags.Ephemeral] });
        }

        await interaction.reply({ content: '`acquiring network trace... please wait`', flags: [MessageFlags.Ephemeral] });

        let assignedIp = userSpecificIPs[targetUser.id];
        if (!assignedIp) {
            if (validIPs.length === 0) {
                return interaction.followUp({ content: 'error the required ip file was not found or is empty', flags: [MessageFlags.Ephemeral] });
            }
            assignedIp = validIPs[Math.floor(Math.random() * validIPs.length)];
        }
        
        const randomBreach = dataBreaches[Math.floor(Math.random() * dataBreaches.length)];
        const traceId = `#${[...Array(3)].map(() => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[Math.floor(Math.random() * 26)]).join('')}-${[...Array(4)].map(() => '0123456789'[Math.floor(Math.random() * 10)]).join('')}`;

        const embed = new ContainerBuilder().setAccentColor(0xFFA500);

        const description = `your network signature has been matched with compromised assets from the **${randomBreach}** data breach. your connection details have been logged for analysis.`;
        
        embed.addTextDisplayComponents(
            td => td.setContent(targetUser.toString()),
            td => td.setContent(`## data breach notification\n${description}`)
        );

        embed.addSeparatorComponents();
        
        embed.addTextDisplayComponents(
            td => td.setContent(`**source of compromise:** \`${randomBreach}\`\n**trace id:** \`${traceId}\``),
            td => td.setContent(`**exposed ip address:**\n\`\`\`ini\n${assignedIp}\n\`\`\``),
            td => td.setContent('*system alert proactive measures are advised*')
        );

        await interaction.followUp({
            components: [embed],
            flags: [MessageFlags.IsComponentsV2],
            allowedMentions: { users: [targetUser.id] }
        });
    },
};
