const { Events } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');

const EMOJIS_TO_LOAD = [
    { name: 'hi67', file: 'laggif.gif' },
    { name: 'loadijg', file: 'loading.gif' },
    { name: 'tickkyy', file: 'tick.png' }
];

module.exports = {
    name: Events.ClientReady,
    once: true,
    async execute(client) {
        client.customEmojis = {};
        
        try {
            const guild = await client.guilds.fetch(client.config.HOME_GUILD_ID).catch(() => null);
            if (!guild) return;

            const existingEmojis = await guild.emojis.fetch().catch(() => null);
            
            for (const emojiData of EMOJIS_TO_LOAD) {
                const existing = existingEmojis?.find(e => e.name === emojiData.name);
                if (existing) {
                    client.customEmojis[emojiData.name] = existing.id;
                    continue;
                }

                const emojiPath = path.join(process.cwd(), 'data', emojiData.file);
                if (!fs.existsSync(emojiPath)) continue;

                const buffer = fs.readFileSync(emojiPath);
                const base64 = buffer.toString('base64');
                const isGif = emojiData.file.toLowerCase().endsWith('.gif');
                const mime = isGif ? 'image/gif' : 'image/png';
                
                const newEmoji = await guild.emojis.create({ 
                    attachment: `data:${mime};base64,${base64}`, 
                    name: emojiData.name 
                }).catch(() => null);
                
                if (newEmoji) {
                    client.customEmojis[emojiData.name] = newEmoji.id;
                }
            }
        } catch (e) {}
    }
};
