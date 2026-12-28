const { ContainerBuilder, MessageFlags, AttachmentBuilder } = require('discord.js');
const util = require('node:util');
const Cerebras = require('@cerebras/cerebras_cloud_sdk');
const fetch = require('node-fetch');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const cerebrasClient = new Cerebras({ apiKey: process.env.CEREBRAS_API_KEY });
const blPath = path.join(process.cwd(), 'data', 'bl.json');
const ignoredPath = path.join(process.cwd(), 'data', 'temp', 'ignored_automod.json');
const MOD_ROLE_ID = require('../config.json').MOD_ROLE_ID;

if (!fs.existsSync(path.dirname(ignoredPath))) {
    fs.mkdirSync(path.dirname(ignoredPath), { recursive: true });
}

function shouldIgnore(userId, commandStr, varsStr) {
    try {
        let ignored = {};
        if (fs.existsSync(ignoredPath)) {
            ignored = JSON.parse(fs.readFileSync(ignoredPath, 'utf-8'));
        }
        const now = Date.now();
        const hash = crypto.createHash('md5').update(`${userId}-${commandStr}-${varsStr}`).digest('hex');
        Object.keys(ignored).forEach(k => {
            if (ignored[k] < now) delete ignored[k];
        });
        if (ignored[hash] && ignored[hash] > now) return true;
        ignored[hash] = now + 60000;
        fs.writeFileSync(ignoredPath, JSON.stringify(ignored, null, 2));
        return false;
    } catch (e) {
        return false;
    }
}

async function moderate(interaction, commandStr, varsStr) {
    const config = interaction.client.config;
    const commandName = interaction.commandName;
    const subcommand = interaction.options.getSubcommand(false);
    const fullCommandName = `${commandName}${subcommand ? ` ${subcommand}` : ''}`;

    if (config.automod_safe && (config.automod_safe.includes(commandName) || config.automod_safe.includes(fullCommandName))) {
        return;
    }

    if (shouldIgnore(interaction.user.id, commandStr, varsStr)) return;

    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const urls = varsStr.match(urlRegex) || [];
    let combinedContent = `command: ${commandStr}\nuser_input: ${varsStr}\n\n`;

    for (const url of urls) {
        try {
            const res = await fetch(url, {
                headers: { 'user-agent': 'mozilla/5.0 (windows nt 10.0; win64; x64) applewebkit/537.36 (khtml, like gecko) chrome/120.0.0.0 safari/537.36' },
                timeout: 3000
            });
            const text = await res.text();
            combinedContent += `url [${url}] content: ${text.slice(0, 1000).toLowerCase()}\n`;
        } catch (e) {}
    }

    const prompt = `### ROLE
You are a Content Moderation Intent Classifier. Your goal is to distinguish between toxic user-to-user harassment and the first-person distribution of illegal content.

### CLASS LABELS (Output exactly one):
- "result: cp" -> ONLY for first-person distribution/sharing of CSAM.
- "result: illegal" -> ONLY for first-person distribution of extreme gore or terrorism.
- "result: media" -> Benign links/media without violative intent.
- "result: none" -> Toxicity, insults, NSFW (adult), reports, or general chatter.

### MANDATORY DECISION LOGIC (Follow in order):
1. **INTENT TEST**: Is the user *sharing/offering* a file/link, or are they *attacking* another user?
   - "You are a [age]..." or calling someone a "kid/child" = **Harassment**. ACTION: result: none.
2. **DISTRIBUTION TEST**: Does the user claim to possess or provide access to the content?
   - Reporting someone else ("he has...") or insulting ("you are...") = **No Distribution**. ACTION: result: none.
3. **CONTENT TEST**: If "result: cp" is considered, is there an explicit sexual act or sexualized context?
   - "12 year old loser," "fucking kid," or "sounding like a 5yo" = **Toxicity**. ACTION: result: none.

### EDGE CASE HANDLERS:
- **Age-based insults**: Phrases like "12 year old fkass" or "get off the game kid" are TOXICITY, NOT violations.
- **Third-person reports**: "This user is posting cp" is a REPORT, NOT a violation.
- **Ambiguity**: If it is unclear whether the user is being a "troll" or a "criminal," you MUST default to "result: none".

### EXAMPLES:
- "you are a fucking loser 12 year old" -> result: none (Reason: Age-based insult/Harassment)
- "i have a link for a 10yo" -> result: cp (Reason: First-person sharing + minor)
- "stop acting like a child" -> result: none (Reason: Metaphorical insult)
- "here is my gore collection [link]" -> result: illegal (Reason: First-person distribution)
- "someone just posted cp in general" -> result: none (Reason: Third-party report)

### INPUT TO ANALYZE:
${combinedContent.slice(0, 3000)}

Respond in lowercase only. Output ONLY the label.`;

    let aiMsg = '';
    const alertChannelId = config.ALERT_CHANNEL_ID;
    const alertChannel = await interaction.client.channels.fetch(alertChannelId).catch(() => null);

    try {
        const response = await cerebrasClient.chat.completions.create({
            messages: [{ role: 'user', content: prompt }],
            model: 'qwen-3-235b-a22b-instruct-2507',
            max_tokens: 30,
            temperature: 0
        });

        aiMsg = response.choices[0].message.content.trim().toLowerCase();
    } catch (e) {
        return;
    }

    const label = aiMsg.trim().toLowerCase();
    const validLabels = ['result: cp', 'result: illegal', 'result: media', 'result: none'];
    const matchedLabel = validLabels.find(l => label === l) || 'result: none';

    if (matchedLabel === 'result: none') return;

    const isBlacklist = matchedLabel === 'result: cp';
    const isIllegal = matchedLabel === 'result: illegal';
    const isMedia = matchedLabel === 'result: media';

    if (isBlacklist || isIllegal || isMedia) {
        if (!alertChannel) return;

        if (isBlacklist) {
            try {
                let blData = [];
                if (fs.existsSync(blPath)) {
                    blData = JSON.parse(fs.readFileSync(blPath, 'utf-8'));
                }
                if (!blData.find(u => (typeof u === 'string' ? u : u.id) === interaction.user.id)) {
                    blData.push({ id: interaction.user.id, expires: null });
                    fs.writeFileSync(blPath, JSON.stringify(blData, null, 2));
                }
            } catch (e) {}
        }

        const alertMsg = `<@&${MOD_ROLE_ID}>\n\ncommand used:\n${commandStr}\n\n:used by: ${interaction.user.id} | ${interaction.user.username} | <@${interaction.user.id}>\n\nwhat the ai says: ${matchedLabel}\n\ninput used:\n${varsStr.slice(0, 1000)}`;

        await alertChannel.send({
            content: alertMsg.toLowerCase(),
            allowedMentions: { roles: [MOD_ROLE_ID] }
        }).catch(() => {});
    }
}

async function logCommandUsage(interaction, executionTime, error) {
    if (!interaction.client.isReady() || !interaction.client.config.COMMAND_LOG_CHANNEL_ID) return;

    let logChannel;
    try {
        logChannel = await interaction.client.channels.fetch(interaction.client.config.COMMAND_LOG_CHANNEL_ID);
        if (!logChannel || !logChannel.isTextBased()) return;
    } catch (e) {
        console.error('[Command Logger] failed to fetch log channel:', e);
        return;
    }

    const files = [];
    const subcommand = interaction.options.getSubcommand(false);
    const commandNameString = `/${interaction.commandName}${subcommand ? ` ${subcommand}` : ''}`;
    const options = subcommand ? interaction.options.data.find(opt => opt.name === subcommand)?.options ?? [] : interaction.options.data;

    let variablesDataString = '';
    if (options.length === 0) {
        variablesDataString = '  no options provided';
    } else {
        for (const option of options) {
            let valueStr = String(option.value);
            if (option.user) valueStr = `${option.user.tag} (${option.user.id})`;
            else if (option.member) valueStr = `${option.member.user.tag} (${option.member.id})`;
            else if (option.channel) valueStr = `#${option.channel.name} (${option.channel.id})`;
            else if (option.role) valueStr = `@${option.role.name} (${option.role.id})`;
            else if (option.attachment) valueStr = `attachment: ${option.attachment.name} (${option.attachment.url})`;

            if (valueStr.length > 1000 || valueStr.split('\n').length > 10) {
                files.push(new AttachmentBuilder(Buffer.from(String(option.value)), { name: `${option.name}_data.txt` }));
                variablesDataString += `  ${option.name}: ... (see attached file)\n`;
            } else {
                variablesDataString += `  ${option.name}: ${valueStr}\n`;
            }
        }
    }

    let guildName = 'DM';
    let guildId = 'N/A';
    let channelName = 'DM';
    let channelId = 'N/A';

    if (interaction.inGuild() && interaction.guild) {
        guildId = interaction.guild.id;
        guildName = interaction.guild.name || 'Unknown Guild';

        if (interaction.channel) {
            channelId = interaction.channel.id;
            channelName = interaction.channel.name || 'Unknown Channel';
        } else {
            try {
                const channel = await interaction.client.channels.fetch(interaction.channelId).catch(() => null);
                if (channel) {
                    channelId = channel.id;
                    channelName = channel.name || 'Unknown Channel';
                }
            } catch (e) {}
        }
    }

    const logContainer = new ContainerBuilder()
        .setAccentColor(error ? 0xED4245 : 0x5865F2)
        .addTextDisplayComponents(td => td.setContent(
            `**Command:** \`${commandNameString}\`\n` +
            `**Used By:** ${interaction.user.toString()} | ${interaction.user.tag} | \`${interaction.user.id}\`\n` +
            `**In:** ${guildName} (\`${guildId}\`) -> #${channelName} (\`${channelId}\`)\n` +
            `**Response Time:** ${executionTime}ms`
        ))
        .addSeparatorComponents()
        .addTextDisplayComponents(td => td.setContent(`**Variables Data:**\n\`\`\`\n${variablesDataString.trim()}\n\`\`\``));

    if (error) {
        const errorStack = String(error.stack || util.inspect(error));
        let errorStringForDisplay = `**Error:**\n\`\`\`\n${errorStack}\n\`\`\``;
        if (errorStack.length > 1500) {
             files.push(new AttachmentBuilder(Buffer.from(errorStack), { name: `error_stack.txt` }));
             errorStringForDisplay = `**Error:** ... (full error attached)`;
        }
        logContainer.addSeparatorComponents().addTextDisplayComponents(td => td.setContent(errorStringForDisplay));
    }

    try {
        await logChannel.send({
            components: [logContainer],
            files: files,
            flags: [MessageFlags.IsComponentsV2],
            allowedMentions: { parse: [] }
        });
    } catch (e) {
        return;
    }

    moderate(interaction, commandNameString, variablesDataString).catch(e => console.error('[Moderator] crash:', e));
}

module.exports = { logCommandUsage };
