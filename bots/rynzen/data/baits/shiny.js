const { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { ContainerBuilder } = require('../../utils/container');

module.exports = ({ noInvite, noEveryone, serverInvite }) => {
    const bait = new ContainerBuilder()
        .addTextDisplayComponents('ooooohhh i see a shiny button!!')
        .addActionRowComponents([
            new ButtonBuilder()
                .setCustomId('r4id_bait_accept')
                .setLabel('im sooooo tuff, click me omggg')
                .setStyle(ButtonStyle.Success)
        ]);

    return {
        components: [bait.toJSON()],
        flags: [MessageFlags.IsComponentsV2]
    };
};
