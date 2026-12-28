require('dotenv').config();
const { Client, Collection, GatewayIntentBits } = require('discord.js');
const fs = require('fs');
const path = require('path');

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMessages, GatewayIntentBits.GuildMessagePolls ] });
client.commands = new Collection();

const handlersPath = path.join(__dirname, 'handlers');
const handlerFiles = fs.readdirSync(handlersPath).filter(file => file.endsWith('.js'));

for (const file of handlerFiles) {
    const filePath = path.join(handlersPath, file);

    if (file === 'blacklist_handler.js') {
        client.blacklist = require(filePath);
        continue;
    }
    if (file === 'command_log_handler.js') {
        continue;
    }

    try {
        const handler = require(filePath);
        if (typeof handler === 'function') {
            handler(client);
        } else {
            console.warn(`[WARNING] handler file ${file} does not export a function, skipping initialization.`);
        }
    } catch (e) {
        console.error(`[ERROR] failed to load handler ${file}:`, e);
    }
}

client.login(process.env.DISCORD_TOKEN);
