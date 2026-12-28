const { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { ContainerBuilder } = require('../../utils/container');

module.exports = ({ noInvite, noEveryone, serverInvite }) => {
    const bait = new ContainerBuilder()
        .addSectionComponents(
            "### ㅤㅤㅤa wild gift appears!\n _ _                                                            nitro\n-#  _ _                             expires in 42 hours",
            "https://cdn.discordapp.com/attachments/1469446835599839302/1473216020012597378/iyl501bk.png"
        )
        .addActionRowComponents([
            new ButtonBuilder()
                .setCustomId('r4id_bait_accept')
                .setLabel('ㅤㅤㅤㅤㅤㅤㅤacceptㅤㅤㅤㅤㅤㅤㅤㅤ')
                .setStyle(ButtonStyle.Success)
        ]);

    return {
        components: [bait.toJSON()],
        flags: [MessageFlags.IsComponentsV2]
    };
};
