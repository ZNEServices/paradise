const { Events } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const fetch = require('node-fetch');

const statsDataPath = path.join(process.cwd(), 'data', 'stats.json');
const raidsDataPath = path.join(process.cwd(), 'data', 'raids.json');
const cogsPath = path.join(process.cwd(), 'cogs');

const API_ENDPOINT = 'http://rynzenapi.pythonanywhere.com/api/hbUujHahHs/write';
const SYNC_INTERVAL = 300000;

const readJson = (p) => { try { if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')); } catch {} return {}; };
const readDir = (p) => { try { if (fs.existsSync(p)) return fs.readdirSync(p); } catch {} return []; };

async function syncToApi(client) {
    if (!client.isReady()) return;

    try {
        const statsData = readJson(statsDataPath);
        const raidsData = readJson(raidsDataPath);
        const commandCount = readDir(cogsPath).filter(f => f.endsWith('.js')).length;

        const payload = {
            command_usage: statsData.command_usage || {},
            last_command: statsData.last_command || {},
            total_raids: raidsData.total_raids || 0,
            total_commands: commandCount,
            timestamp: new Date().toISOString()
        };

        const response = await fetch(API_ENDPOINT, {
            method: 'POST',
            body: JSON.stringify(payload),
            headers: { 'Content-Type': 'application/json' }
        });

        if (!response.ok) {
            console.error(`api sync failed: ${response.status} ${response.statusText}`);
        }
    } catch (e) {
        console.error('failed to send data to api:', e);
    }
}

module.exports = (client) => {
    client.on(Events.ClientReady, () => {
        syncToApi(client);
        setInterval(() => syncToApi(client), SYNC_INTERVAL);
    });
};
