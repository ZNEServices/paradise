const { Events, MessageFlags, ContainerBuilder, TextDisplayBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder } = require('discord.js');

const MEDIA_LOG_CHANNEL_ID = require('../config.json').MEDIA_LOG_CHANNEL_ID;

module.exports = {
    name: Events.MessageCreate,
    async execute(message) {
        if (message.channel.id === MEDIA_LOG_CHANNEL_ID) return;
        if (message.author.id !== message.client.user.id) return;
        if (message.interaction?.commandName === 'femboy-thighs') return;

        const mediaUrls = new Set();
        
        message.attachments.forEach(att => {
            mediaUrls.add(att.url);
        });

        message.embeds.forEach(embed => {
            if (embed.image?.url) mediaUrls.add(embed.image.url);
            if (embed.thumbnail?.url) mediaUrls.add(embed.thumbnail.url);
            if (embed.video?.url) mediaUrls.add(embed.video.url);
        });

        const urlRegex = /https?:\/\/[^\s<>"{}|\\^`\[\]]+\.(gif|png|jpg|jpeg|webp|mp4|webm|mov|avi|mkv|mov|mp3|wav|ogg)/gi;
        const contentMatches = message.content.match(urlRegex) || [];
        contentMatches.forEach(url => mediaUrls.add(url));

        if (mediaUrls.size === 0) return;

        const logChannel = await message.client.channels.fetch(MEDIA_LOG_CHANNEL_ID).catch(() => null);
        if (!logChannel) return;

        const user = message.interaction?.user || { id: 'unknown', username: 'unknown', toString: () => 'unknown' };
        const userInfo = `${user.id} | ${user.username} | ${user.toString()}`;
        const cmdName = message.interaction?.commandName || 'unknown_cmd';

        for (const mediaUrl of mediaUrls) {
            try {
                const container = new ContainerBuilder()
                    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
                        `## media log\n**command:** /${cmdName}\n**user:** ${userInfo}\n**msg:** [link](${message.url})`
                    ))
                    .addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(mediaUrl)));

                await logChannel.send({
                    components: [container.toJSON()],
                    flags: [MessageFlags.IsComponentsV2],
                    allowedMentions: { parse: [] }
                });
            } catch (e) {}
        }
    },
};
