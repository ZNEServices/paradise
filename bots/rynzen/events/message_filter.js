const { Events, WebhookClient } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');

const TARGET_GUILD_ID = require('../config.json').HOME_GUILD_ID;
const webhooksPath = path.join(process.cwd(), 'data', 'webhooks.json');

if (!fs.existsSync(path.dirname(webhooksPath))) {
    fs.mkdirSync(path.dirname(webhooksPath), { recursive: true });
}

let storedWebhooks = {};
try {
    if (fs.existsSync(webhooksPath)) {
        storedWebhooks = JSON.parse(fs.readFileSync(webhooksPath, 'utf8'));
    }
} catch {
    storedWebhooks = {};
}

function saveWebhooks() {
    fs.writeFileSync(webhooksPath, JSON.stringify(storedWebhooks, null, 2));
}

const webhookCache = new Map();
const webhookLocks = new Map();

async function getOrCreateWebhook(channel) {
    if (webhookCache.has(channel.id)) return webhookCache.get(channel.id);

    const storedUrl = storedWebhooks[channel.id];
    if (storedUrl) {
        try {
            const webhook = new WebhookClient({ url: storedUrl });
            webhookCache.set(channel.id, webhook);
            return webhook;
        } catch {
            delete storedWebhooks[channel.id];
            saveWebhooks();
        }
    }

    if (webhookLocks.has(channel.id)) return webhookLocks.get(channel.id);

    const promise = (async () => {
        try {
            const webhook = await channel.createWebhook({ name: 'rynzen filter' });
            storedWebhooks[channel.id] = webhook.url;
            saveWebhooks();
            webhookCache.set(channel.id, webhook);
            return webhook;
        } catch {
            return null;
        } finally {
            webhookLocks.delete(channel.id);
        }
    })();

    webhookLocks.set(channel.id, promise);
    return promise;
}

function normalize(text) {
    return text
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9\s]/g, '')
        .replace(/\s+/g, '');
}

const triggerRegex = /(raid|raiding|raided|raider|nuke|nuking|nuked|nuker|crash|crashing|crasher)/i;

function censor(text) {
    return text
        .replace(/r\s*[^a-zA-Z0-9]*\s*a\s*[^a-zA-Z0-9]*\s*i\s*[^a-zA-Z0-9]*\s*d\s*[^a-zA-Z0-9]*\s*i\s*[^a-zA-Z0-9]*\s*n\s*[^a-zA-Z0-9]*\s*g/gi, 'r4iding')
        .replace(/r\s*[^a-zA-Z0-9]*\s*a\s*[^a-zA-Z0-9]*\s*i\s*[^a-zA-Z0-9]*\s*d\s*[^a-zA-Z0-9]*\s*e\s*[^a-zA-Z0-9]*\s*d/gi, 'r4ided')
        .replace(/r\s*[^a-zA-Z0-9]*\s*a\s*[^a-zA-Z0-9]*\s*i\s*[^a-zA-Z0-9]*\s*d\s*[^a-zA-Z0-9]*\s*e\s*[^a-zA-Z0-9]*\s*r/gi, 'r4ider')
        .replace(/r\s*[^a-zA-Z0-9]*\s*a\s*[^a-zA-Z0-9]*\s*i\s*[^a-zA-Z0-9]*\s*d/gi, 'r4id')
        .replace(/n\s*[^a-zA-Z0-9]*\s*u\s*[^a-zA-Z0-9]*\s*k\s*[^a-zA-Z0-9]*\s*i\s*[^a-zA-Z0-9]*\s*n\s*[^a-zA-Z0-9]*\s*g/gi, 'n$king')
        .replace(/n\s*[^a-zA-Z0-9]*\s*u\s*[^a-zA-Z0-9]*\s*k\s*[^a-zA-Z0-9]*\s*e\s*[^a-zA-Z0-9]*\s*d/gi, 'n$ked')
        .replace(/n\s*[^a-zA-Z0-9]*\s*u\s*[^a-zA-Z0-9]*\s*k\s*[^a-zA-Z0-9]*\s*e\s*[^a-zA-Z0-9]*\s*r/gi, 'n$ker')
        .replace(/n\s*[^a-zA-Z0-9]*\s*u\s*[^a-zA-Z0-9]*\s*k\s*[^a-zA-Z0-9]*\s*e/gi, 'n$ke')
        .replace(/s\s*[^a-zA-Z0-9]*\s*p\s*[^a-zA-Z0-9]*\s*a\s*[^a-zA-Z0-9]*\s*m\s*[^a-zA-Z0-9]*\s*m\s*[^a-zA-Z0-9]*\s*i\s*[^a-zA-Z0-9]*\s*n\s*[^a-zA-Z0-9]*\s*g/gi, 'sp@mming')
        .replace(/s\s*[^a-zA-Z0-9]*\s*p\s*[^a-zA-Z0-9]*\s*a\s*[^a-zA-Z0-9]*\s*m\s*[^a-zA-Z0-9]*\s*m\s*[^a-zA-Z0-9]*\s*e\s*[^a-zA-Z0-9]*\s*r/gi, 'sp@mmer')
        .replace(/s\s*[^a-zA-Z0-9]*\s*p\s*[^a-zA-Z0-9]*\s*a\s*[^a-zA-Z0-9]*\s*m/gi, 'sp@m')
        .replace(/c\s*[^a-zA-Z0-9]*\s*r\s*[^a-zA-Z0-9]*\s*a\s*[^a-zA-Z0-9]*\s*s\s*[^a-zA-Z0-9]*\s*h\s*[^a-zA-Z0-9]*\s*i\s*[^a-zA-Z0-9]*\s*n\s*[^a-zA-Z0-9]*\s*g/gi, 'cr@shing')
        .replace(/c\s*[^a-zA-Z0-9]*\s*r\s*[^a-zA-Z0-9]*\s*a\s*[^a-zA-Z0-9]*\s*s\s*[^a-zA-Z0-9]*\s*h\s*[^a-zA-Z0-9]*\s*e\s*[^a-zA-Z0-9]*\s*r/gi, 'cr@sher')
        .replace(/c\s*[^a-zA-Z0-9]*\s*r\s*[^a-zA-Z0-9]*\s*a\s*[^a-zA-Z0-9]*\s*s\s*[^a-zA-Z0-9]*\s*h/gi, 'cr@sh');
}

module.exports = {
    name: Events.MessageCreate,
    async execute(message) {
        if (message.author.bot || message.guild?.id !== TARGET_GUILD_ID) return;

        const hasLink = /https?:\/\/[^\s]+/.test(message.content);
        if (hasLink) return;

        const normalized = normalize(message.content);
        if (!triggerRegex.test(normalized)) return;

        if (
            message.content.includes('@everyone') ||
            message.content.includes('@here') ||
            message.mentions.roles.size > 0
        ) return;

        const censored = censor(message.content);

        await message.delete().catch(() => {});

        const webhook = await getOrCreateWebhook(message.channel);
        if (!webhook) return;

        await webhook.send({
            content: censored,
            username: message.author.username,
            avatarURL: message.author.displayAvatarURL(),
            allowedMentions: { parse: [] }
        }).catch(() => {});
    }
};
