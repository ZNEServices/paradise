const fs = require('node:fs');
const path = require('node:path');

module.exports = (client) => {
    const configPath = path.join(process.cwd(), 'config.json');
    let fileConfig = {};

    try {
        if (fs.existsSync(configPath)) {
            fileConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        }
    } catch (error) {
        console.error(error);
    }

    client.config = {
        BLOCKED_SERVERS: [],
        BLOCKED_CHANNELS: [],
        ALLOWED_COMMANDS_IN_BLOCKED: [],
        ...fileConfig
    };
    
};
