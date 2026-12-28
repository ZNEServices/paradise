const { Events, ContainerBuilder, TextDisplayBuilder, MessageFlags, WebhookClient } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const si = require('systeminformation');
const os = require('node:os');
const fetch = require('node-fetch');

const statsMsgPath = path.join(process.cwd(), 'data', 'stats_message.json');
const statsDataPath = path.join(process.cwd(), 'data', 'stats.json');

const readJson = (p) => { try { if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')); } catch {} return {}; };
const writeJson = (p, d) => { try { fs.writeFileSync(p, JSON.stringify(d, null, 2)); } catch(e) { console.error(`failed to write to ${p}:`, e); }};

async function updateStats(client) {
    if (!client.isReady()) return;
    if (!client.config.STATS_CHANNEL_ID) return;

    try {
        const statsData = readJson(statsDataPath) || { command_usage: {}, last_command: {}, errors_logged: 0, deprecations_logged: 0 };
        const commandUsage = statsData.command_usage || {};
        const lastCommand = statsData.last_command || {};
        const errorsLogged = statsData.errors_logged || 0;
        const depsLogged = statsData.deprecations_logged || 0;
        
        const sortedCommands = Object.entries(commandUsage).sort(([,a],[,b]) => b - a).slice(0, 5);
        const topCommands = sortedCommands.map(([name, count]) => `> • **/${name}**: ${count} uses`).join('\n') || '> none';
        
        let authorizedCount = 0;
        try {
            const res = await fetch('http://rynzenapi.pythonanywhere.com/api/auth/count');
            if (res.ok) {
                const data = await res.json();
                authorizedCount = data.count || 0;
            }
        } catch (e) {
            authorizedCount = 0;
        }

        const ping = client.ws.ping;
        const mem = await si.mem();
        const disk = (await si.fsSize())[0];
        const usedRam = (mem.used / 1024 / 1024 / 1024).toFixed(2);
        const freeRam = (mem.available / 1024 / 1024 / 1024).toFixed(2);
        const usedDisk = (disk.used / 1024 / 1024 / 1024).toFixed(2);
        const freeDisk = (disk.size / 1024 / 1024 / 1024 - usedDisk).toFixed(2);
        
        const formatUptime = (seconds) => {
            const d = Math.floor(seconds / 86400); const h = Math.floor((seconds % 86400) / 3600); const m = Math.floor(((seconds % 86400) % 3600) / 60); const s = Math.floor(((seconds % 86400) % 3600) % 60);
            return `${d}d ${h}h ${m}m ${s}s`;
        };
        const botUptime = formatUptime(process.uptime());
        const serverUptime = formatUptime(os.uptime());
        
        let lastUserString = '> none';
        if (lastCommand.user) {
            try {
                const user = await client.users.fetch(lastCommand.user);
                lastUserString = `> <@${user.id}> (${user.tag})`;
            } catch { lastUserString = `> unknown user (${lastCommand.user})`; }
        }
        

        const procs = await si.processes();
        const processCount = procs.all;
        
        let presetsCount = 0;
        const presetsPath = path.join(process.cwd(), 'data', 'user', 'presets');
        if (fs.existsSync(presetsPath)) {
            const userDirs = fs.readdirSync(presetsPath);
            for (const dir of userDirs) {
                try {
                    const files = fs.readdirSync(path.join(presetsPath, dir));
                    presetsCount += files.filter(f => f.endsWith('.txt')).length;
                } catch {}
            }
        }
        
        let templatesCount = 0;
        const templatesPath = path.join(process.cwd(), 'templates');
        if (fs.existsSync(templatesPath)) {
            templatesCount = fs.readdirSync(templatesPath).filter(f => f.endsWith('.txt')).length;
        }
        
        let tokensCount = 0;
        const tokensPath = path.join(process.cwd(), 'data', 'user', 'tokens');
        if (fs.existsSync(tokensPath)) {
            tokensCount = fs.readdirSync(tokensPath).filter(f => f.endsWith('.rnze')).length;
        }

        const statsContent = `## rynzen bot statistics
**most used commands:**
${topCommands}
**last command used by:**
${lastUserString}
**last command used:**
> \`${lastCommand.name ? `/${lastCommand.name}` : 'none'}\`
**authorized users:**
> ${authorizedCount}
**ping:** \`${ping === -1 ? '...' : `${ping}ms`}\`
**ram:** \`${usedRam}GB\` used / \`${freeRam}GB\` free
**storage:** \`${usedDisk}GB\` used / \`${freeDisk}GB\` free
**uptime:**
> **bot:** ${botUptime}
> **server:** ${serverUptime}
**processes:**
> running: ${processCount}
**data stats:**
> presets made: ${presetsCount}
> templates available: ${templatesCount}
> auto-r4id tokens: ${tokensCount}
**extras:**
> deps logged: ${depsLogged}
> errors logged: ${errorsLogged}`;

        const statsContainer = new ContainerBuilder()
        .addTextDisplayComponents(td => td.setContent(statsContent));
        
        const channel = await client.channels.fetch(client.config.STATS_CHANNEL_ID);
        if (!channel) return;
        
        let msgState = readJson(statsMsgPath);
        try {
            if (msgState.webhookUrl && msgState.messageId) {
                const webhook = new WebhookClient({ url: msgState.webhookUrl });
                await webhook.editMessage(msgState.messageId, {
                    components: [statsContainer],
                    flags: [MessageFlags.IsComponentsV2],
                    allowedMentions: { parse: [] }
                });
            } else {
                throw new Error('no webhook or message id saved');
            }
        } catch (err) {
            // Only recreate if message/webhook doesn't exist anymore
            if (err.code === 10008 || err.code === 10015 || err.message === 'no webhook or message id saved') {
                try {
                    const webhooks = await channel.fetchWebhooks();
                    let webhook = webhooks.find(wh => wh.owner.id === client.user.id);
                    if (!webhook) {
                        webhook = await channel.createWebhook({ name: 'rynzen stats', reason: 'for stats panel' });
                    }
                    const newMessage = await webhook.send({
                        components: [statsContainer],
                        flags: [MessageFlags.IsComponentsV2],
                        allowedMentions: { parse: [] }
                    });
                    writeJson(statsMsgPath, { messageId: newMessage.id, webhookUrl: webhook.url });
                } catch (sendErr) {
                    console.error('failed to send new stats message:', sendErr);
                }
            } else {
                // Ignore other errors (like rate limits) and don't resend
                console.error('stats update network/other error:', err.message);
            }
        }
    } catch (e) {
        console.error('failed to update stats:', e);
    }
}

module.exports = (client) => {
    client.on(Events.ClientReady, () => {
        updateStats(client);
        setInterval(() => updateStats(client), 30000);
    });
};
