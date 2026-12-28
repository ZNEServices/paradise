const { ContextMenuCommandBuilder, ApplicationCommandType, ComponentType, MessageFlags, ContainerBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, SeparatorBuilder } = require('discord.js');
const pako = require('pako');

function reverseEngineerContainer(containerData) {
    const state = {
        accentColor: `#${(containerData.accent_color || 0).toString(16).padStart(6, '0')}`,
        components: []
    };

    if (containerData.components) {
        for (const comp of containerData.components) {
            if (comp.type === ComponentType.TextDisplay) {
                const lines = comp.content.split('\n');
                lines.forEach(line => {
                    if (line) state.components.push({ type: 'text', content: line });
                });
            } else if (comp.type === ComponentType.Separator) {
                state.components.push({ type: 'separator' });
            } else if (comp.type === ComponentType.Section) {
                state.components.push({
                    type: 'section',
                    text: comp.text_displays?.map(td => td.content).join('\n') || '',
                    thumbnailUrl: comp.thumbnail?.url || ''
                });
            } else if (comp.type === ComponentType.MediaGallery) {
                state.components.push({
                    type: 'gallery',
                    urls: comp.items?.map(item => item.media.url) || []
                });
            }
        }
    }
    return state;
}


module.exports = {
    data: new ContextMenuCommandBuilder()
        .setName('fetch embed code')
        .setType(ApplicationCommandType.Message)
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async execute(interaction) {
        await interaction.deferReply();

        const targetMessage = interaction.targetMessage;
        
        const v2Container = targetMessage.components.find(c => c.type === ComponentType.Container);

        if (v2Container) {
            try {
                const embedState = reverseEngineerContainer(v2Container.toJSON());
                const jsonString = JSON.stringify(embedState);
                const compressed = pako.deflate(jsonString);
                const base64 = Buffer.from(compressed).toString('base64');
                const base64url = base64.replace(/\+/g, '-').replace(/_/g, '_').replace(/=/g, '');
                
                const container = new ContainerBuilder()
                    .addTextDisplayComponents(td => td.setContent('here\'s the .rnze code for that embed:'))
                    .addSeparatorComponents(new SeparatorBuilder())
                    .addTextDisplayComponents(td => td.setContent(`\`\`\`${base64url}\`\`\``))
                    .addSeparatorComponents(new SeparatorBuilder())
                    .addActionRowComponents(row =>
                        row.addComponents(
                            new ButtonBuilder()
                                .setCustomId('fetch_embed_mobile_copy')
                                .setLabel('mobile copy')
                                .setStyle(ButtonStyle.Secondary)
                        )
                    );

                const responseMessage = await interaction.editReply({
                    components: [container],
                    flags: [MessageFlags.IsComponentsV2],
                });

                const collector = responseMessage.createMessageComponentCollector({
                    componentType: ComponentType.Button,
                    time: 600_000 // 10 mins
                });

                collector.on('collect', async i => {
                    if (i.customId === 'fetch_embed_mobile_copy') {
                        await i.reply({
                            content: base64url,
                            flags: [MessageFlags.Ephemeral]
                        });
                    }
                });

            } catch (error) {
                console.error('failed to reverse engineer embed:', error);
                await interaction.editReply({ content: 'shit broke trying to convert that embed' });
            }
        } else if (targetMessage.embeds.length > 0) {
            await interaction.editReply({
                content: 'this is a normal embed use this on a different looking embed gng',
            });
        } else {
            await interaction.editReply({
                content: 'no embed found on this message nigga',
            });
        }
    },
};
