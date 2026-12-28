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
    const eventsPath = path.join(__dirname, '..', 'events');
    const eventFiles = getFiles(eventsPath);

    for (const filePath of eventFiles) {
        try {
            delete require.cache[require.resolve(filePath)];
            const event = require(filePath);
            if (!event.name || typeof event.execute !== 'function') continue;

            const listener = (...args) => {
                Promise.resolve(event.execute(...args, client)).catch(console.error);
            };

            if (event.once) {
                client.once(event.name, listener);
            } else {
                client.on(event.name, listener);
            }
        } catch (error) {
            console.error(`Failed to load event ${filePath}:`, error);
        }
    }
};
