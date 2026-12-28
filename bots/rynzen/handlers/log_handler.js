const util = require('node:util');
const fs = require('node:fs');
const path = require('node:path');

const statsDataPath = path.join(process.cwd(), 'data', 'stats.json');

const incrementStat = (key) => {
    try {
        let data = {};
        if (fs.existsSync(statsDataPath)) {
            data = JSON.parse(fs.readFileSync(statsDataPath, 'utf8'));
        }
        data[key] = (data[key] || 0) + 1;
        fs.writeFileSync(statsDataPath, JSON.stringify(data, null, 2));
    } catch (e) {
    }
};

module.exports = (client) => {
    const originalError = console.error;
    let logChannel = null;
    
    const getLogChannel = async () => {
        if (logChannel) return logChannel;
        if (!client.isReady() || !client.config.LOG_CHANNEL_ID) return null;
        try {
            const channel = await client.channels.fetch(client.config.LOG_CHANNEL_ID);
            if (channel && channel.isTextBased()) {
                logChannel = channel;
                return logChannel;
            }
        } catch (error) {
            originalError(`[Logger] could not fetch log channel:`, error);
        }
        return null;
    };

    const sendLog = async (message, level) => {
        if (!client.isReady()) return;
        const channel = await getLogChannel();
        if (!channel) return;
        const formattedMessage = (typeof message === 'string') ? message : util.inspect(message, { depth: null });
        const fullMessage = `[${level.toUpperCase()}] ${new Date().toISOString()}\n${formattedMessage}`;
        for (const chunk of fullMessage.match(/[\s\S]{1,1990}/g) || []) {
            try {
                await channel.send({ content: `\`\`\`\n${chunk}\n\`\`\``, allowedMentions: { parse: [] } });
            } catch (error) {
                originalError(`[Logger] failed to send log to discord:`, error);
            }
        }
    };

    const originalLog = console.log;
    const originalWarn = console.warn;
    const originalDebug = console.debug;

    console.log = (...args) => {
        originalLog.apply(console, args);
        sendLog(args.map(a => util.inspect(a)).join(' '), 'INFO');
    };

    console.warn = (...args) => {
        originalWarn.apply(console, args);
        incrementStat('deprecations_logged');
        sendLog(args.map(a => util.inspect(a)).join(' '), 'WARN');
    };

    console.error = (...args) => {
        originalError.apply(console, args);
        incrementStat('errors_logged');
        sendLog(args.map(a => a instanceof Error ? a.stack : util.inspect(a)).join(' '), 'ERROR');
    };

    console.debug = (...args) => {
        originalDebug.apply(console, args);
        sendLog(args.map(a => util.inspect(a)).join(' '), 'DEBUG');
    };

    process.on('uncaughtException', (err, origin) => console.error('uncaught exception:', err, 'origin:', origin));
    process.on('unhandledRejection', (reason, promise) => console.error('unhandled rejection at:', promise, 'reason:', reason));
};
