module.exports = (client) => {
    const token = process.env.DISCORD_TOKEN;
    if (!token) {
        console.warn('[SECURITY] DISCORD_TOKEN not found unable to enable token censorship.');
        return;
    }

    const originalRequest = client.rest.request;
    const tokenPattern = new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');

    client.rest.request = async function(options) {
        try {
            if (options.body) {
                let bodyString = JSON.stringify(options.body);
                if (bodyString.includes(token)) {
                    console.warn('[SECURITY] detected discord token in outgoing payload censoring it now...');
                    bodyString = bodyString.replace(tokenPattern, '[REDACTED!!]');
                    options.body = JSON.parse(bodyString);
                }
            }
        } catch (e) {
            console.error('[SECURITY] failed to censor token:', e);
        }

        return originalRequest.call(client.rest, options);
    };

    console.log('[SECURITY] token censorship is active!1!1!');
};
