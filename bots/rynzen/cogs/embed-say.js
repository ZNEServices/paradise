const { SlashCommandBuilder, ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SectionBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder, ThumbnailBuilder, MessageFlags } = require('discord.js');
const pako = require('pako');

const MAX_EMBED_CHARS = 4000;

async function logEmbed(interaction, embedContainer) {
    if (!interaction.client.isReady() || !interaction.client.config.EMBED_LOG_CHANNEL_ID) return;
    try {
        const logChannel = await interaction.client.channels.fetch(interaction.client.config.EMBED_LOG_CHANNEL_ID);
        if (logChannel && logChannel.isTextBased()) {
            const infoComponent = new TextDisplayBuilder()
                .setContent(`embed sent by ${interaction.user.tag} (${interaction.user.id}) in ${interaction.guild?.name || 'DM'} (#${interaction.channel?.name || 'DM'})`);

            await logChannel.send({ 
                components: [infoComponent, new SeparatorBuilder(), embedContainer],
                flags: [MessageFlags.IsComponentsV2],
                allowedMentions: { parse: [] }
            });
        }
    } catch (e) {
        console.error('failed to log embed:', e);
    }
}

function buildEmbedFromData(data) {
    if (!data) throw new Error('invalid data');
    const container = new ContainerBuilder();
    let totalChars = 0;
    let wasTruncated = false;

    if (data.accentColor) {
        const colorInt = parseInt(data.accentColor.replace('#', ''), 16);
        if (!isNaN(colorInt)) container.setAccentColor(colorInt);
    }

    if (data.components) {
        for (let i = 0; i < data.components.length; i++) {
            const comp = data.components[i];
            if (!comp || wasTruncated) continue;

            if (comp.type === 'text') {
                const textGroup = [];
                let groupChars = 0;
                while (i < data.components.length && data.components[i]?.type === 'text') {
                    const currentContent = data.components[i].content;
                    if (currentContent?.trim()) {
                        if (totalChars + groupChars + currentContent.length > MAX_EMBED_CHARS) {
                            const remaining = MAX_EMBED_CHARS - (totalChars + groupChars);
                            if (remaining > 3) textGroup.push(currentContent.substring(0, remaining - 3) + '...');
                            wasTruncated = true;
                            groupChars += remaining;
                            i++;
                            break;
                        }
                        textGroup.push(currentContent);
                        groupChars += currentContent.length;
                    }
                    i++;
                }
                i--;
                if (textGroup.length > 0) {
                    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(textGroup.join('\n')));
                    totalChars += groupChars;
                }
            } else {
                switch (comp.type) {
                    case 'separator':
                        container.addSeparatorComponents(new SeparatorBuilder().setDivider(true));
                        break;
                    case 'section':
                        if (comp.text?.trim() || comp.thumbnailUrl) {
                            const section = new SectionBuilder();
                            if (totalChars + (comp.text?.length || 0) > MAX_EMBED_CHARS) {
                                wasTruncated = true;
                                break;
                            }
                            if (comp.text?.trim()) {
                                section.addTextDisplayComponents(new TextDisplayBuilder().setContent(comp.text));
                                totalChars += comp.text.length;
                            }
                            if (comp.thumbnailUrl) {
                                try { new URL(comp.thumbnailUrl); section.setThumbnailAccessory(new ThumbnailBuilder().setURL(comp.thumbnailUrl)); } catch (_) {}
                            }
                            container.addSectionComponents(section);
                        }
                        break;
                    case 'gallery':
                        const validUrls = comp.urls?.filter(url => { try { new URL(url); return true; } catch { return false; } });
                        if (validUrls?.length > 0) {
                            const gallery = new MediaGalleryBuilder();
                            validUrls.forEach(url => gallery.addItems(new MediaGalleryItemBuilder().setURL(url)));
                            container.addMediaGalleryComponents(gallery);
                        }
                        break;
                }
            }
        }
    }
    return { container, wasTruncated };
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('embed-say')
        .setDescription('sends a v2 container(embed) https://rnze-embd.pages.dev')
        .addStringOption(option =>
            option.setName('code')
                .setDescription('https://rnze-embd.pages.dev/')
                .setRequired(true))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),
    async execute(interaction) {
        const code = interaction.options.getString('code');
        try {
            await interaction.reply({ content: 'hi', flags: [MessageFlags.Ephemeral] });
            const base64 = code.replace(/-/g, '+').replace(/_/g, '/');
            const compressed = Buffer.from(base64, 'base64');
            const jsonString = pako.inflate(compressed, { to: 'string' });
            const embedData = JSON.parse(jsonString);
            const { container: embedContainer, wasTruncated } = buildEmbedFromData(embedData);
            
            if (embedContainer.components.length === 0) {
                return interaction.editReply({ content: 'this code results in an empty embed' });
            }

            const followupOptions = {
                components: [embedContainer],
                flags: [MessageFlags.IsComponentsV2],
                allowedMentions: { parse: [] }
            };

            if (wasTruncated) {
                const warningText = new TextDisplayBuilder().setContent("⚠️ warning: the embed content was too long and has been truncated.");
                followupOptions.components.unshift(warningText, new SeparatorBuilder());
            }

            await interaction.followUp(followupOptions);
            await interaction.deleteReply();
            logEmbed(interaction, embedContainer);

        } catch (error) {
            console.error('embed-say error:', error.name, error.message);
            if (interaction.replied || interaction.deferred) {
                await interaction.editReply({ content: 'that .rnze code is fucked up or invalid go to https://rnze-embd.pages.dev/', components: [] }).catch(()=>{});
            }
        }
    },
};
