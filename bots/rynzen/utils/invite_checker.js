const { fetch } = require('undici');

const DISCORD_INVITE_REGEX = /(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord\.com\/invite|discordapp\.com\/invite|dsc\.gg|invite\.gg|discord\.link)\/[a-zA-Z0-9-]+/i;
const URL_REGEX = /https?:\/\/[^\s]+/g;

async function processContent(content, botInvite) {
    if (!content) return content;
    
    let hasInvite = DISCORD_INVITE_REGEX.test(content);
    
    if (!hasInvite) {
        const links = content.match(URL_REGEX) ||[];
        for (const link of links) {
            try {
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 1500);
                const res = await fetch(link, { method: 'HEAD', redirect: 'follow', signal: controller.signal });
                clearTimeout(timeoutId);
                if (DISCORD_INVITE_REGEX.test(res.url)) {
                    hasInvite = true;
                    break;
                }
            } catch (e) {}
        }
    }

    if (hasInvite && botInvite && !content.includes(botInvite)) {
        return `${content}\n-# bot by rynzen, ${botInvite}`;
    }
    return content;
}

module.exports = { processContent };
