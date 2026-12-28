const { Client, GatewayIntentBits, Events, PermissionsBitField } = require('discord.js');
const fs = require('fs').promises;
const { token } = require('./config.json');
const { validateAndParseCount } = require('./utils/mathEvaluator');
const { processMessage, processBacklog } = require('./utils/messageProcessor');
const {
    invalidFormatEmbed,
    resetEmbed,
    doubleCountEmbed,
    milestoneEmbed,
    currentCountEmbed,
    highScoreEmbed,
    leaderboardEmbed,
    channelConfirmEmbed
} = require('./utils/embedBuilder');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers
    ]
});

let countingChannelId = null;
let state = {
    currentCount: 0,
    lastUserId: null,
    highScore: 0,
    userCounts: {}
};

// Load state from file
async function loadState() {
    try {
        const data = await fs.readFile('./count.json', 'utf8');
        state = JSON.parse(data);
        console.log('State loaded successfully');
    } catch (error) {
        console.log('No existing state found, starting fresh');
        await saveState();
    }
}

// Save state to file
async function saveState() {
    try {
        await fs.writeFile('./count.json', JSON.stringify(state, null, 2));
    } catch (error) {
        console.error('Error saving state:', error);
    }
}

// Get milestone reaction
function getMilestoneReaction(number) {
    const milestoneMap = {
        67: '6️⃣7️⃣',
        69: '♋',
        100: '💯',
        1000: '🎊'
    };
    return milestoneMap[number] || null;
}

// Process messages on startup
async function processStartupMessages() {
    if (!countingChannelId) return;

    const channel = await client.channels.fetch(countingChannelId);
    if (!channel) return;

    try {
        // Fetch last 100 messages (adjust as needed)
        const messages = await channel.messages.fetch({ limit: 100 });
        const chronologicalMessages = Array.from(messages.values()).reverse();
        
        // Reset state for processing
        state.currentCount = 0;
        state.lastUserId = null;
        
        // Process each message
        for (const message of chronologicalMessages) {
            if (message.author.bot) continue;
            
            const result = await processMessage(message, state, true);
            state = result.newState;
        }
        
        await saveState();
        console.log(`Startup processing complete. Current count: ${state.currentCount}`);
    } catch (error) {
        console.error('Error processing startup messages:', error);
    }
}

client.once(Events.ClientReady, async () => {
    console.log(`✅ Logged in as ${client.user.tag}`);
    await loadState();
    await processStartupMessages();
});

// Slash command handler
client.on(Events.InteractionCreate, async interaction => {
    if (!interaction.isCommand()) return;

    const { commandName } = interaction;

    if (commandName === 'setcounting') {
        // Check admin permissions
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
            return interaction.reply({ 
                content: 'You need administrator permissions to use this command.', 
                ephemeral: true 
            });
        }

        const channel = interaction.options.getChannel('channel');
        countingChannelId = channel.id;
        
        await interaction.reply({ 
            embeds: [channelConfirmEmbed(channel)],
            ephemeral: true 
        });
    }

    if (commandName === 'count') {
        const lastUser = state.lastUserId ? `<@${state.lastUserId}>` : '—';
        await interaction.reply({ 
            embeds: [currentCountEmbed(state.currentCount, state.lastUserId)],
            ephemeral: true 
        });
    }

    if (commandName === 'highscore') {
        await interaction.reply({ 
            embeds: [highScoreEmbed(state.highScore)],
            ephemeral: true 
        });
    }

    if (commandName === 'leaderboard') {
        // Sort users by count and get top 10
        const leaderboard = Object.entries(state.userCounts)
            .map(([userId, count]) => ({ userId, count }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 10);
        
        await interaction.reply({ 
            embeds: [leaderboardEmbed(leaderboard)],
            ephemeral: true 
        });
    }
});

// Message handler
client.on(Events.MessageCreate, async message => {
    // Ignore bots and messages not in counting channel
    if (message.author.bot) return;
    if (message.channel.id !== countingChannelId) return;

    // Process the message
    const result = await processMessage(message, state, false);
    
    // Handle message deletion
    if (result.shouldDelete) {
        await message.delete().catch(console.error);
    }
    
    // Handle reactions
    if (result.shouldReact) {
        await message.react(result.shouldReact).catch(console.error);
        
        // Add milestone reaction if applicable
        const milestoneReaction = getMilestoneReaction(state.currentCount);
        if (milestoneReaction) {
            await message.react(milestoneReaction).catch(console.error);
        }
    }
    
    // Handle embeds
    if (result.embed) {
        let embed;
        switch (result.embed.type) {
            case 'invalidFormat':
                embed = invalidFormatEmbed(message.author, result.embed.violation);
                break;
            case 'doubleCount':
                embed = doubleCountEmbed(message.author);
                break;
            case 'reset':
                embed = resetEmbed(
                    message.author,
                    result.embed.submittedNumber,
                    result.embed.expectedNumber,
                    result.embed.highScore
                );
                break;
            case 'milestone':
                embed = milestoneEmbed(result.embed.number);
                break;
        }
        
        if (embed) {
            await message.channel.send({ embeds: [embed] }).catch(console.error);
        }
    }
    
    // Update state if changed
    if (JSON.stringify(state) !== JSON.stringify(result.newState)) {
        state = result.newState;
        await saveState();
    }
});

// Error handling
process.on('unhandledRejection', error => {
    console.error('Unhandled promise rejection:', error);
});

client.login(token);