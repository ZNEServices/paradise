import { 
    Client, 
    GatewayIntentBits, 
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize,
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle, 
    ComponentType, 
    ModalBuilder, 
    TextInputBuilder, 
    TextInputStyle, 
    ActivityType,
    MessageFlags
} from 'discord.js';

import fs from 'fs';
import Kahoot from 'kahoot.js-latest';
import randomName from 'random-name';


const CONFIG = {
    TOKEN: 'token heerer',
    CLIENT_ID: 'client id', 
    PREFIX: 'os:', // like how cmds r used: os:kahoot <pin> for this prefix rn. 
    CHANNEL_ID: 'cid', // channel where bot listens for commands and sends panels
    PREMIUM_FILE: './premium-users.json',
    ADMIN_IDS: ['1453833865893249116'] //add ur id here if u wanna be able to manage premium users through commands 
};

const COLORS = {
    BG: 0x2b2d31,
    GREEN: 0x23a559,
    RED: 0xda373c,
    GOLD: 0xf0b232
};

let availableBots = Infinity;
const activeSessions = new Map();
let premiumUsers = [];

process.on('uncaughtException', (e) => {
    if(e && e.message && e.message.includes('quizQuestionAnswers')) return;
    console.error('[FATAL]', e);
    // intentionally keep alive
});
process.on('unhandledRejection', (reason) => {
    console.error('[UNHANDLED]', reason);
});

try {
    premiumUsers = JSON.parse(fs.readFileSync(CONFIG.PREMIUM_FILE, 'utf8'));
    console.log(`[SYS] Loaded ${premiumUsers.length} premium users.`);
} catch (err) {
    fs.writeFileSync(CONFIG.PREMIUM_FILE, '[]', 'utf8');
}

function savePremiumUsers() {
    fs.writeFileSync(CONFIG.PREMIUM_FILE, JSON.stringify(premiumUsers, null, 2), 'utf8');
}

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds, 
        GatewayIntentBits.GuildMessages, 
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers
    ],
});

client.on('error', (e) => console.error('[CLIENT ERROR]', e.message));
client.on('shardError', (e) => console.error('[SHARD ERROR]', e.message));
client.on('invalidated', () => {
    console.error('[SYS] Session invalidated — reconnecting in 10s...');
    setTimeout(() => loginWithRetry(), 10000);
});
client.on('disconnect', () => console.warn('[SYS] Disconnected from Discord.'));

client.once('ready', () => {
    console.log(`[SYS] Logged in as ${client.user.tag} (ID: ${CONFIG.CLIENT_ID})`);
    console.log(`[SYS] Pool: ${availableBots} bots ready.`);
    console.log(`[SYS] Premium users: ${premiumUsers.length}`);
    client.user.setActivity('Kahoot', { type: ActivityType.Playing });
});

client.on('messageCreate', async message => {
    if (message.author.bot || message.channel.id !== CONFIG.CHANNEL_ID || !message.content.toLowerCase().startsWith(CONFIG.PREFIX)) return;
    
    if (activeSessions.has(message.author.id)) {
        return message.reply({ content: "YOU ALREADY HAVE A FLOOD RUNNING." });
    }

    const args = message.content.slice(CONFIG.PREFIX.length).trim().split(/ +/);
    const command = args.shift().toLowerCase();
    
    if (command === 'kahoot') {
        await handleKahootCommand(message, args);
    }
    else if (command === 'ap') {
        await handleAdminPremiumCommand(message, args);
    }
});

async function handleAdminPremiumCommand(message, args) {
    if (!CONFIG.ADMIN_IDS.includes(message.author.id)) {
        return message.reply({ 
            components: [new ContainerBuilder().setAccentColor(COLORS.RED).addTextDisplayComponents(new TextDisplayBuilder().setContent("You don't have permission to use this command."))],
            flags: MessageFlags.IsComponentsV2
        });
    }

    const subCommand = args.shift()?.toLowerCase();
    
    if (!subCommand) {
        return showPremiumHelp(message);
    }

    if (subCommand === 'add') {
        await addPremiumUser(message, args);
    }
    else if (subCommand === 'remove') {
        await removePremiumUser(message, args);
    }
    else if (subCommand === 'list') {
        await listPremiumUsers(message);
    }
    else {
        showPremiumHelp(message);
    }
}

async function showPremiumHelp(message) {
    const container = new ContainerBuilder()
        .setAccentColor(COLORS.GOLD)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent('## premium\nmanage premium shit'))
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
            '**to add premium**\n`os:ap add <userid>` or `os:ap add @mention`\n\n' +
            '**to remove premium**\n`os:ap remove <userid>` or `os:ap remove @mention`\n\n' +
            '**list premium**\n`os:ap list`'
        ))
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
            `-# current users: \`${premiumUsers.length}\`  ·  free limit: \`750\` bots  ·  premium limit: \`10000\` bots\n-# Ossyra Raiding Inc. - Trust us, with your kahoot flooding.`
        ));

    message.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
}

async function addPremiumUser(message, args) {
    let targetId = args.join(' ').replace(/[<@!>]/g, '').trim();
    
    if (!targetId) {
        return message.reply({ 
            components: [new ContainerBuilder().setAccentColor(COLORS.RED).addTextDisplayComponents(new TextDisplayBuilder().setContent("i need a userid or mention fucking idiot <:exhausted:1469603776921997468>"))],
            flags: MessageFlags.IsComponentsV2
        });
    }

    if (!/^\d+$/.test(targetId)) {
        return message.reply({ 
            components: [new ContainerBuilder().setAccentColor(COLORS.RED).addTextDisplayComponents(new TextDisplayBuilder().setContent("invalid userid <:MMMilkSweat:1474531766315515964>"))],
            flags: MessageFlags.IsComponentsV2
        });
    }

    if (premiumUsers.includes(targetId)) {
        return message.reply({ 
            components: [new ContainerBuilder().setAccentColor(COLORS.RED).addTextDisplayComponents(new TextDisplayBuilder().setContent("this user is premium already gng <:exhausted:1469603776921997468>"))],
            flags: MessageFlags.IsComponentsV2
        });
    }

    premiumUsers.push(targetId);
    savePremiumUsers();

    let userTag = targetId;
    try {
        const user = await client.users.fetch(targetId);
        userTag = user.tag;
    } catch (e) {
    }

    const container = new ContainerBuilder()
        .setAccentColor(COLORS.GOLD)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
            `## premium user added\n**user:** ${userTag}\n**uid:** \`${targetId}\``
        ))
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
            `-# total premium users: \`${premiumUsers.length}\`  ·  bot limit: \`10000\`\n-# Ossyra Raiding Inc.`
        ));

    message.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
}

async function removePremiumUser(message, args) {
    let targetId = args.join(' ').replace(/[<@!>]/g, '').trim();
    
    if (!targetId) {
        return message.reply({ 
            components: [new ContainerBuilder().setAccentColor(COLORS.RED).addTextDisplayComponents(new TextDisplayBuilder().setContent("i need a uid or mention the fucking idiot idc <:exhausted:1469603776921997468>"))],
            flags: MessageFlags.IsComponentsV2
        });
    }

    if (!/^\d+$/.test(targetId)) {
        return message.reply({ 
            components: [new ContainerBuilder().setAccentColor(COLORS.RED).addTextDisplayComponents(new TextDisplayBuilder().setContent("invalid uid <:MMMilkSweat:1474531766315515964>"))],
            flags: MessageFlags.IsComponentsV2
        });
    }

    const index = premiumUsers.indexOf(targetId);
    if (index === -1) {
        return message.reply({ 
            components: [new ContainerBuilder().setAccentColor(COLORS.RED).addTextDisplayComponents(new TextDisplayBuilder().setContent("this user isnt premium <:11_sweat:1483554761780236319>"))],
            flags: MessageFlags.IsComponentsV2
        });
    }

    premiumUsers.splice(index, 1);
    savePremiumUsers();

    let userTag = targetId;
    try {
        const user = await client.users.fetch(targetId);
        userTag = user.tag;
    } catch (e) {
    }

    const container = new ContainerBuilder()
        .setAccentColor(COLORS.RED)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
            `## premium user removed\n**user:** ${userTag}\n**uid:** \`${targetId}\``
        ))
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
            `-# remaining premium users: \`${premiumUsers.length}\`\n-# Ossyra Raiding Inc. - Trust us, with your kahoot flooding.`
        ));

    message.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
}

async function listPremiumUsers(message) {
    if (premiumUsers.length === 0) {
        return message.reply({ 
            components: [new ContainerBuilder().setAccentColor(COLORS.GOLD).addTextDisplayComponents(new TextDisplayBuilder().setContent("no prem users found <:cute_eye_water_or_smth:1469742109924790466>"))],
            flags: MessageFlags.IsComponentsV2
        });
    }

    const userList = [];
    for (let i = 0; i < Math.min(premiumUsers.length, 10); i++) {
        const id = premiumUsers[i];
        try {
            const user = await client.users.fetch(id);
            userList.push(`${i + 1}. **${user.tag}** (\`${id}\`)`);
        } catch (e) {
            userList.push(`${i + 1}. Unknown User (\`${id}\`)`);
        }
    }

    const container = new ContainerBuilder()
        .setAccentColor(COLORS.GOLD)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent('## Premium Users List'))
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
            userList.join('\n') + (premiumUsers.length > 10 ? `\n\n*... and ${premiumUsers.length - 10} more*` : '')
        ))
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
            `-# total: \`${premiumUsers.length}\` users  ·  free limit: \`750\` bots  ·  premium: \`10000\` bots\n-# Ossyra Raiding Inc.`
        ));

    message.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
}

// --- Validation using kahoot.js-latest ---
async function isValidPin(pin) {
    const checker = new Kahoot();
    try {
        await Promise.race([
            checker.join(pin, `check-${Date.now()}`),
            new Promise((_, reject) => setTimeout(() => reject(new Error('Validation timeout')), 8000))
        ]);
        return { valid: true, settings: checker.settings };
    } catch (error) {
        console.log(`[PIN CHECK] Failed for ${pin}: ${error.message || error}`);
        return { valid: false, settings: null };
    } finally {
        try { checker.leave(); } catch (_) {}
    }
}

// --- Pre-fetch correct answers from Kahoot's public quiz API ---
async function fetchQuizAnswers(settings) {
    if (!settings) return {};

    // The quiz UUID can be under several field names depending on Kahoot API version
    const quizId = settings.quizId ?? settings.kahootId ?? settings.kahootUUID ??
                   settings.quiz?.uuid ?? settings.quiz?.id ?? settings.quizType?.id;
    if (!quizId) return {};

    try {
        const res = await fetch(`https://kahoot.it/rest/kahoots/${quizId}`, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Origin': 'https://kahoot.it',
                'Referer': 'https://kahoot.it/'
            }
        });
        if (!res.ok) return {};
        const data = await res.json();
        const questions = data.questions;
        if (!Array.isArray(questions)) return {};

        const answers = {};
        questions.forEach((q, idx) => {
            const choices = q.choices ?? [];
            const correctIdx = choices.findIndex(c => c.correct === true);
            if (correctIdx !== -1) answers[idx] = correctIdx;
        });
        console.log(`[ANSWERS] Pre-fetched ${Object.keys(answers).length} / ${questions.length} correct answers`);
        return answers;
    } catch (_) {
        return {};
    }
}

async function handleKahootCommand(message, args) {
    const pin = args.join('').replace(/\s/g, '');
    if (!pin || !/^\d+$/.test(pin)) return message.reply("provide a fucking pin <:ML_bruhwtf:1487588151558934720>");

    const checkMsg = await message.reply("checking pin <:TT_yummy:1469741832677228564>");
    
    let pinSettings = null;
    try {
        const result = await isValidPin(pin);
        if (!result.valid) {
            return checkMsg.edit("**pin is invalid** <:11_shock:1476042193625153667> \n\n -# its either locked, has 2fa, or has max users");
        }
        pinSettings = result.settings;
    } catch (error) {
        return checkMsg.edit("**error** - 308 \n\n invalid checking for pin. <@1467343645786112142> fix it u useless bitch <:tt_angry:1469741970602594438>");
    }

    // Try to pre-fetch correct answers from Kahoot's API
    await checkMsg.edit("fetching quiz data... <:TT_yummy:1469741832677228564>");
    const correctAnswers = await fetchQuizAnswers(pinSettings);
    const hasCorrectAnswers = Object.keys(correctAnswers).length > 0;
    
    await checkMsg.delete().catch(()=>{});

    const isPremium = premiumUsers.includes(message.author.id);
    const session = {
        pin, 
        botCount: isPremium ? 750 : 75, 
        randomNames: true, 
        customName: null, 
        useBypass: true, 
        randomAnswers: true,
        correctAnswers,
        hasCorrectAnswers,
        isPremium, 
        maxBots: isPremium ? 10000 : 750, 
        timeLimit: (isPremium ? 20 : 10) * 60 * 1000,
        kahootClients: [], 
        botsJoined: 0, 
        status: "Configuring...", 
        interactionMessage: null, 
        timer: null,
        joinErrors: 0
    };

    // --- UI Builder ---
    const buildUI = () => {
        const row1 = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('set_bots').setLabel('Amount').setStyle(ButtonStyle.Secondary).setEmoji('🤖'),
            new ButtonBuilder().setCustomId('set_name').setLabel('Names').setStyle(ButtonStyle.Secondary).setEmoji('🏷️'),
            new ButtonBuilder().setCustomId('toggle_ans').setLabel('Answers').setStyle(session.randomAnswers ? ButtonStyle.Success : ButtonStyle.Secondary).setEmoji('🧠'),
            new ButtonBuilder().setCustomId('toggle_bypass').setLabel('Bypass').setStyle(session.useBypass ? ButtonStyle.Success : ButtonStyle.Secondary).setEmoji('🛡️')
        );

        const row2 = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('start').setLabel('LAUNCH').setStyle(ButtonStyle.Success).setEmoji('🚀'),
            new ButtonBuilder().setCustomId('cancel').setLabel('Cancel').setStyle(ButtonStyle.Danger).setEmoji('✖️'),
            new ButtonBuilder().setCustomId('premium').setLabel('Premium').setStyle(ButtonStyle.Primary).setEmoji('💎')
        );

        const container = new ContainerBuilder()
            .setAccentColor(COLORS.BG)
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(
                `## Kahoot Flooder <:emoji_116:1476361023391928411>\n` +
                `**target:** \`${session.pin}\`  ·  **pool:** \`${availableBots}\` bots <:v_1:1469603043262730347>`
            ))
            .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(
                `🤖 **amount:** \`${session.botCount}\`\n` +
                `🏷️ **names:** ${session.randomNames ? '`random`' : `\`${session.customName}\``}\n` +
                `🧠 **answers:** ${session.randomAnswers ? (session.hasCorrectAnswers ? '`correct (pre-fetched)`' : '`random`') : '`off`'}\n` +
                `🛡️ **bypass:** ${session.useBypass ? '`active`' : '`off`'}\n` +
                `⏱️ **time:** \`${session.timeLimit / 60000}m\`  ·  💎 **tier:** ${isPremium ? `\`Premium (${session.maxBots})\`` : `\`Free (${session.maxBots})\``}`
            ))
            .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
            .addActionRowComponents(row1)
            .addActionRowComponents(row2)
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(
                `-# Ossyra Raiding Inc. · for ${message.author.username}`
            ));

        return { components: [container], flags: MessageFlags.IsComponentsV2 };
    };

    const panel = await message.channel.send(buildUI());
    session.interactionMessage = panel;
    session.cleanExit = false;

    const collector = panel.createMessageComponentCollector({ componentType: ComponentType.Button });

    collector.on('collect', async i => {
        if (i.user.id !== message.author.id) return i.reply({ content: "Not your session.", ephemeral: true });

        try {
            switch (i.customId) {
                case 'set_bots':
                    await i.deferUpdate();
                    await handleBotInput(message.channel, message.author, session);
                    await panel.edit(buildUI());
                    break;
                case 'set_name':
                    await handleNameModal(i, session, buildUI);
                    break;
                case 'toggle_ans':
                    session.randomAnswers = !session.randomAnswers;
                    await i.update(buildUI());
                    break;
                case 'toggle_bypass':
                    session.useBypass = !session.useBypass;
                    await i.update(buildUI());
                    break;
                case 'premium': {
                    const premiumContainer = new ContainerBuilder()
                        .setAccentColor(COLORS.GOLD)
                        .addTextDisplayComponents(new TextDisplayBuilder().setContent('## premium benefits\n**premium users get:**'))
                        .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
                        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
                            '🤖 **bot limit:** `10000` bots *(Free users get 750)*\n' +
                            '🎯 **default amount:** `750` bots *(Free users default 75)*\n' +
                            '⏱️ **time limit:** `20` minutes *(Free users get 10)*'
                        ))
                        .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
                        .addTextDisplayComponents(new TextDisplayBuilder().setContent('-# ping arko · Ossyra Raiding Inc.'));

                    await i.reply({ components: [premiumContainer], flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2 });
                    break;
                }
                case 'start':
                    if (!session.randomNames && !session.customName) return i.reply({ content: "set a custom name first pls", ephemeral: true });
                    session.cleanExit = true;
                    await i.deferUpdate(); // must acknowledge within 3s before startFlood runs
                    collector.stop();
                    await startFlood(message.author, session);
                    break;
                case 'cancel':
                    session.cleanExit = true;
                    collector.stop();
                    await i.update({
                        components: [new ContainerBuilder().setAccentColor(COLORS.BG).addTextDisplayComponents(new TextDisplayBuilder().setContent('[Session cancelled]'))],
                        flags: MessageFlags.IsComponentsV2
                    });
                    break;
            }
        } catch (e) { console.error(e); }
    });

    collector.on('end', () => {
        if (!session.cleanExit) {
            panel.edit({
                components: [new ContainerBuilder().setAccentColor(COLORS.BG).addTextDisplayComponents(new TextDisplayBuilder().setContent('[Session expired]'))],
                flags: MessageFlags.IsComponentsV2
            }).catch(()=>{});
        }
    });
}

async function handleBotInput(channel, author, config) {
    const msg = await channel.send(`**${author.username}**, enter amount (1-${config.maxBots}):`);
    try {
        const collected = await channel.awaitMessages({ 
            filter: m => m.author.id === author.id && !isNaN(parseInt(m.content)), 
            max: 1, 
            time: 15000 
        });
        const num = parseInt(collected.first().content);
        if (num > 0 && num <= config.maxBots) config.botCount = num;
        await collected.first().delete().catch(()=>{});
    } catch (err) {}
    await msg.delete().catch(()=>{});
}

async function handleNameModal(i, config, buildUIFn) {
    const modal = new ModalBuilder().setCustomId('n_mod').setTitle('bot naming');
    const input = new TextInputBuilder().setCustomId('n_val').setLabel('base name (empty = random names)').setStyle(TextInputStyle.Short).setRequired(false);
    modal.addComponents(new ActionRowBuilder().addComponents(input));
    await i.showModal(modal);
    try {
        const sub = await i.awaitModalSubmit({ time: 60000 });
        const val = sub.fields.getTextInputValue('n_val');
        if (val) { 
            config.randomNames = false; 
            config.customName = val; 
        } else { 
            config.randomNames = true; 
            config.customName = null; 
        }
        await sub.update(buildUIFn());
    } catch (err) {}
}

async function startFlood(author, config) {
    if (config.botCount > availableBots) {
        return config.interactionMessage.edit({ 
            components: [new ContainerBuilder().setAccentColor(COLORS.RED).addTextDisplayComponents(new TextDisplayBuilder().setContent("not enough bots [??](https://cdn.discordapp.com/stickers/1474898942671061084.png?size=512&lossless=true)"))],
            flags: MessageFlags.IsComponentsV2
        });
    }

    availableBots -= config.botCount;
    activeSessions.set(author.id, config);
    config.status = "Initializing...";
    config.joinErrors = 0;
    config.sessionEndTime = Math.floor((Date.now() + config.timeLimit) / 1000);

    const updateLive = async () => {
        const stopRow = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('stop').setLabel('TERMINATE').setStyle(ButtonStyle.Danger).setEmoji('🛑')
        );

        const liveContainer = new ContainerBuilder()
            .setAccentColor(COLORS.GREEN)
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(
                `## attacking rn <:emoji_116:1476361023391928411>\n` +
                `**target:** \`${config.pin}\`\n` +
                `**status:** ${config.status}`
            ))
            .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(
                `🤖 **joined:** \`${config.botsJoined} / ${config.botCount}\`\n` +
                `⏱️ **ends:** <t:${config.sessionEndTime}:R>`
            ))
            .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
            .addActionRowComponents(stopRow)
            .addTextDisplayComponents(new TextDisplayBuilder().setContent('-# Ossyra Raiding Inc. - Trust us, with your kahoot flooding.'));

        await config.interactionMessage.edit({ components: [liveContainer], flags: MessageFlags.IsComponentsV2 }).catch(()=>{});
    };

    await updateLive();
    config.timer = setTimeout(() => endSession(author.id, "Time Limit"), config.timeLimit);

    const stopColl = config.interactionMessage.createMessageComponentCollector({ componentType: ComponentType.Button });
    config.stopColl = stopColl;
    stopColl.on('collect', async i => {
        if (i.user.id === author.id) { 
            await i.deferUpdate(); 
            endSession(author.id, "User Stopped"); 
        }
    });

    for (let i = 0; i < config.botCount; i++) {
        if (!activeSessions.has(author.id)) break;
        await new Promise(r => setTimeout(r, 100));
        joinBot(author.id, i + 1, author, updateLive);
    }
}

async function joinBot(uid, idx, author, updateFn, attempt = 1) {
    const config = activeSessions.get(uid);
    if (!config) return;

    const bot = new Kahoot();
    const baseName = config.randomNames ? (randomName.first() + Math.floor(Math.random() * 999)) : `${config.customName}${idx}`;
    const finalName = config.useBypass ? applyBypass(baseName) : baseName;

    let answerTimeout = null;

    // kahoot.js-latest emits capitalized event names
    bot.on('QuestionStart', (question) => {
        if (answerTimeout) clearTimeout(answerTimeout);

        if (config.randomAnswers) {
            const qIdx = question.questionIndex;
            const preloaded = config.correctAnswers?.[qIdx];

            if (preloaded !== undefined) {
                // Use correct answer immediately (small delay to avoid detection)
                const delay = Math.random() * 600 + 100;
                answerTimeout = setTimeout(() => {
                    try { bot.answer(preloaded); } catch (_) {}
                }, delay);
            } else {
                // Fall back to random if API fetch didn't have this question
                const delay = Math.random() * 800 + 200;
                answerTimeout = setTimeout(() => {
                    try {
                        const answerCounts = bot.quiz && bot.quiz.quizQuestionAnswers;
                        const choiceCount = (Array.isArray(answerCounts) && answerCounts[qIdx] > 0)
                            ? answerCounts[qIdx]
                            : 4;
                        bot.answer(Math.floor(Math.random() * choiceCount));
                    } catch (_) {}
                }, delay);
            }
        }

        if (idx === 1) {
            config.status = "answering questions";
            updateFn();
        }
    });

    bot.on('QuestionEnd', () => {
        if (answerTimeout) { clearTimeout(answerTimeout); answerTimeout = null; }
    });

    bot.on('QuizEnd', () => {
        if (idx === 1) {
            endSession(uid, "it ended <:MMMilkSweat:1474531766315515964>");
        }
    });

    bot.on('Disconnect', () => {
        if (activeSessions.has(uid)) {
            config.botsJoined = Math.max(0, config.botsJoined - 1);
            updateFn();
        }
    });

    try {
        // Race against a timeout — bot.join() can silently hang if the handshake stalls
        await Promise.race([
            bot.join(config.pin, finalName),
            new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 12000))
        ]);
        config.kahootClients.push(bot);
        config.botsJoined++;
        // Update UI as each bot joins so progress is visible
        if (config.botsJoined === config.botCount) {
            config.status = "flood active";
        }
        updateFn();
    } catch (error) {
        config.joinErrors++;
        if (attempt < 5 && activeSessions.has(uid)) {
            const delay = Math.min(500 * attempt, 3000);
            setTimeout(() => joinBot(uid, idx, author, updateFn, attempt + 1), delay);
        }
    }
}

async function endSession(uid, reason) {
    const config = activeSessions.get(uid);
    if (!config) return;
    
    clearTimeout(config.timer);
    if (config.stopColl) { try { config.stopColl.stop(); } catch (_) {} }
    
    for (const bot of config.kahootClients) {
        try {
            bot.leave();
        } catch (e) {}
    }
    
    availableBots += config.botCount;
    activeSessions.delete(uid);

    await config.interactionMessage.edit({
        components: [new ContainerBuilder()
            .setAccentColor(COLORS.BG)
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(`## Session Ended\nReason: ${reason}`))
        ],
        flags: MessageFlags.IsComponentsV2
    }).catch(()=>{});
}

function applyBypass(text) {
    const map = {'a':'ᗩ','b':'ᗷ','c':'ᑕ','d':'ᗪ','e':'E','f':'ᖴ','g':'G','h':'ᕼ','i':'I','j':'ᒍ','k':'K','l':'ᒪ','m':'ᗰ','n':'ᑎ','o':'O','p':'ᑭ','q':'ᑫ','r':'ᖇ','s':'ᔕ','t':'T','u':'ᑌ','v':'ᐯ','w':'ᗯ','x':'᙭','y':'Y','z':'ᘔ'};
    return text.split('').map(c => map[c.toLowerCase()] || c).join('');
}

async function loginWithRetry(attempt = 1) {
    try {
        await client.login(CONFIG.TOKEN);
    } catch (e) {
        console.error(`[LOGIN] Failed (attempt ${attempt}): ${e.message}`);
        const delay = Math.min(5000 * attempt, 60000);
        console.log(`[LOGIN] Retrying in ${delay / 1000}s...`);
        setTimeout(() => loginWithRetry(attempt + 1), delay);
    }
}
loginWithRetry();