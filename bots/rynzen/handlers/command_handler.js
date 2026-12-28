const fs = require('fs');
const path = require('path');

function getFiles(dir, files = []) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
        const res = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            getFiles(res, files);
        } else if (entry.isFile() && entry.name.endsWith('.js')) {
            files.push(res);
        }
    }
    return files;
}

module.exports = (client) => {
    const commands = [];
    const cogsPath = path.join(__dirname, '..', 'cogs');
    const commandFiles = getFiles(cogsPath);

    const contextMap = { 0: 'Guild', 1: 'Bot DM', 2: 'Private Channel' };
    const installMap = { 0: 'Guild Install', 1: 'User Install' };

    for (const filePath of commandFiles) {
        try {
            delete require.cache[require.resolve(filePath)];
            const command = require(filePath);
            if (!('data' in command) || !('execute' in command)) {
                console.warn(`[WARNING] The command at ${filePath} is missing a required "data" or "execute" property.`);
                continue;
            }
            if (client.commands.has(command.data.name)) {
                console.warn(`[WARNING] Duplicate command name "${command.data.name}" found in ${filePath}. Skipping.`);
                continue;
            }
            client.commands.set(command.data.name, command);
            commands.push(command.data.toJSON());
            
            const commandJson = command.data.toJSON();
            const contexts = commandJson.contexts?.map(c => contextMap[c] || c).join(', ') || 'N/A';
            const installs = commandJson.integration_types?.map(i => installMap[i] || i).join(', ') || 'N/A';

            console.log(`Command '${command.data.name}' loaded from '${path.relative(cogsPath, filePath)}' | Contexts: [${contexts}] | Installs: [${installs}]`);
        } catch (error) {
            console.error(`[ERROR] Failed to load command ${filePath}:`, error);
        }
    }
    client.commandData = commands;
    console.log(`[COMMANDS] Loaded ${client.commands.size} commands.`);
};
