const { Client, GatewayIntentBits } = require('discord.js');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

client.once('ready', async () => {
    console.log('Bot is ready!');

    try {
        // Fetch the source and target channels
        const sourceChannel = await client.channels.fetch('1491935681860075702');
        const targetChannel = await client.channels.fetch('1469429588298961033');

        // Fetch all messages from the source channel
        let allMessages = [];
        let lastId;

        while (true) {
            const options = { limit: 100 };
            if (lastId) options.before = lastId;

            const messages = await sourceChannel.messages.fetch(options);
            if (messages.size === 0) break;

            allMessages.push(...messages.values());
            lastId = messages.last().id;
        }

        console.log(`Fetched ${allMessages.length} messages.`);

        // Extract unique custom emojis
        const emojiSet = new Set();
        const emojiRegex = /<a?:\w+:\d+>/g;

        for (const msg of allMessages) {
            const matches = msg.content.match(emojiRegex);
            if (matches) {
                matches.forEach(emoji => emojiSet.add(emoji));
            }
        }

        console.log(`Found ${emojiSet.size} unique emojis.`);

        // Prepare the emoji string
        const emojiArray = Array.from(emojiSet);
        let emojiString = emojiArray.join(' ');

        // If the string is over 2000 characters, split into chunks
        if (emojiString.length > 2000) {
            const chunks = [];
            let currentChunk = '';

            for (const emoji of emojiArray) {
                if ((currentChunk + ' ' + emoji).length > 2000) {
                    if (currentChunk) chunks.push(currentChunk.trim());
                    currentChunk = emoji;
                } else {
                    currentChunk += ' ' + emoji;
                }
            }
            if (currentChunk) chunks.push(currentChunk.trim());

            // Send each chunk as a separate message
            for (const chunk of chunks) {
                await targetChannel.send(chunk);
            }
            console.log(`Sent emojis in ${chunks.length} messages.`);
        } else {
            // Send in one message
            await targetChannel.send(emojiString);
            console.log('Sent all emojis in one message.');
        }

    } catch (error) {
        console.error('Error:', error);
    } finally {
        // Exit the process after completion
        process.exit();
    }
});

// Replace 'YOUR_BOT_TOKEN' with your actual bot token
client.login('MTQ1MzU0ODM4NTE5MjkwMjY1Ng.GJGcSn.eM-dL7MA4YSe3eTzOHF4SnK5r2gTpMvE2H8c1M');