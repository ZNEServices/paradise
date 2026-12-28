const { Events, AttachmentBuilder, MessageFlags, SeparatorBuilder, ContainerBuilder, TextDisplayBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder } = require('discord.js');
const { fetch } = require('undici');
const sharp = require('sharp');
const path = require('node:path');

const cooldowns = new Map();
const spamTrack = new Map();
const ignoredUsers = new Map();

const nsfwKeywords = [
    'naked', 'nude', 'nudity', 'sex', 'sexual', 'porn', 'porno', 
    'cock', 'dick', 'penis', 'vagina', 'pussy', 'ass', 'butt', 'nsfw', 'xxx', 'hentai', 'orgasm',
    'uncensored', 'no restrictions', 'explicit', 'genitalia', 'topless', 'bottomless'
];

const nsfwPattern = new RegExp(`\\b(${nsfwKeywords.join('|')})\\b`, 'i');

const formatTime = (ms) => {
    if (ms < 1000) return `${ms}ms`;
    const s = Math.floor(ms / 1000);
    const m = Math.floor(s / 60);
    const h = Math.floor(m / 60);
    if (h > 0) return `${h}h`;
    if (m > 0) return `${m}m`;
    return `${s}s`;
};

module.exports = {
    name: Events.MessageCreate,
    async execute(message, client) {
        if (message.author.bot) return;
        if (message.channel.id !== client.config.imagen_channel_id) return;
        if (message.reference) return;

        const uid = message.author.id;
        const now = Date.now();

        if (ignoredUsers.has(uid)) {
            if (now < ignoredUsers.get(uid)) return;
            ignoredUsers.delete(uid);
        }

        let userHistory = spamTrack.get(uid) || [];
        userHistory = userHistory.filter(t => now - t < 90000);
        
        if (userHistory.length >= 10) {
            ignoredUsers.set(uid, now + 300000);
            return message.reply({ content: "Stop spamming!! njgga your prompts will be ignored for 5 minutes.", allowedMentions: { repliedUser: true } });
        }

        if (cooldowns.has(uid) && now - cooldowns.get(uid) < 2500) return;

        const rawContent = message.content.trim();
        if (!rawContent) return;

        const seedRegex = /^\[seed:\s*(\d+)\]/i;
        const seedMatch = rawContent.match(seedRegex);
        
        let seed = Math.floor(Math.random() * 1000000000);
        let prompt = rawContent;

        if (seedMatch) {
            seed = parseInt(seedMatch[1]);
            prompt = rawContent.replace(seedRegex, '').trim();
        }

        if (!prompt) return;

        if (nsfwPattern.test(prompt)) {
            return message.reply({ content: "nsfw not allowed my nkgga/", allowedMentions: { repliedUser: true } });
        }

        userHistory.push(now);
        spamTrack.set(uid, userHistory);
        cooldowns.set(uid, now);

        const startTime = Date.now();
        const statusMsg = await message.reply({ content: 'ok wait im drawing it\n-# takes like 20-30s ok', allowedMentions: { repliedUser: true } }).catch(async () => {
            return message.channel.send({ content: 'ok wait im drawing it\n-# takes like 20-30s ok' });
        });

        try {
            const apiKey = process.env.POLLINATIONS_API_KEY;
            const negativePrompt = 'nude,naked,nsfw,explicit,genitalia,topless,bottomless,uncensored';
            const genUrl = `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?model=flux&nologo=true&seed=${seed}&key=${apiKey}&safe=true&negative_prompt=${encodeURIComponent(negativePrompt)}`;

            const res = await fetch(genUrl);
            if (!res.ok) {
                const errText = await res.text().catch(() => 'no error body');
                throw new Error(`api error ${res.status}: ${errText}`);
            }
            
            const arrayBuffer = await res.arrayBuffer();
            const buffer = Buffer.from(arrayBuffer);
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const fileName = `${uid}-${timestamp}-rynzen.jpg`;

            const processedBuffer = await sharp(buffer)
                .withMetadata({
                    exif: {
                        IFD0: {
                            Copyright: 'https://join.rynzen.uk/',
                            ImageDescription: `rynzen generation | user: ${uid} | seed: ${seed} | time: ${timestamp}`
                        }
                    }
                })
                .jpeg({ quality: 95 })
                .toBuffer();

            const attachment = new AttachmentBuilder(processedBuffer, { name: fileName });
            const endTime = Date.now();
            const genTime = formatTime(endTime - startTime);

            const container = new ContainerBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`prompt:\n\`\`\`> ${prompt.slice(0, 500)}\`\`\``))
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(new TextDisplayBuilder().setContent('generation complete'))
                .addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${fileName}`)))
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# image took ${genTime} to generate omg\n-# seed: ${seed}`));

            await statusMsg.edit({
                content: null,
                components: [container],
                files: [attachment],
                flags: [MessageFlags.IsComponentsV2],
                allowedMentions: { repliedUser: true }
            });

        } catch (e) {
            console.error('[IMAGEN ERROR]', e);
            await statusMsg.edit('broken broken!!! lalalalala rjdjdudiwme');
        }
    }
};
