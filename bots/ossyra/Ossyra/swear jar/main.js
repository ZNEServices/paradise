const { Client, GatewayIntentBits, REST, Routes } = require('discord.js');
const fs = require('fs').promises;
const path = require('path');

// Bot configuration
const TOKEN = "MTQ4NjM3MzU1MTIwMzI5MTE4OA.G_d42m.pP41VgFPv1vkyVDBbcI6yxYvN9Yut1cANtMSfE";
const SWEARS_FILE = path.join(__dirname, "swears.json");
const BADWORDS_FILE = path.join(__dirname, "badwords.txt");
const SAVE_INTERVAL = 15000; // 15 seconds in milliseconds

// Data storage
let swearCounts = {};
let okCounts = {};
let lastSave = 0;
let saveTimeout = null;
let badwords = [];

// Create client
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
    ]
});

// Load data from file
async function loadData() {
    try {
        await fs.access(SWEARS_FILE);
        const data = await fs.readFile(SWEARS_FILE, 'utf-8');
        const parsed = JSON.parse(data);
        swearCounts = parsed.swears || {};
        okCounts = parsed.ok_counts || {};
        console.log(`Loaded data: ${Object.keys(swearCounts).length} users with swear counts, ${Object.keys(okCounts).length} users with OK counts`);
    } catch (error) {
        console.log('No existing data file found, starting fresh');
        swearCounts = {};
        okCounts = {};
        await saveData(true);
    }
}

// Save data to file with debouncing
async function saveData(force = false) {
    const now = Date.now();
    
    if (!force && now - lastSave < SAVE_INTERVAL) {
        if (saveTimeout) clearTimeout(saveTimeout);
        saveTimeout = setTimeout(() => saveData(true), SAVE_INTERVAL);
        return;
    }
    
    const tempFile = SWEARS_FILE + '.tmp';
    try {
        const data = JSON.stringify({
            swears: swearCounts,
            ok_counts: okCounts
        }, null, 2);
        
        await fs.writeFile(tempFile, data, 'utf-8');
        await fs.rename(tempFile, SWEARS_FILE);
        lastSave = now;
        if (saveTimeout) clearTimeout(saveTimeout);
        console.log('Data saved successfully');
    } catch (error) {
        console.error('Error saving data:', error);
    }
}

// Load badwords from file with improved parsing
async function loadBadwords() {
    try {
        await fs.access(BADWORDS_FILE);
        const content = await fs.readFile(BADWORDS_FILE, 'utf-8');
        
        // Split by newlines and clean each word/phrase
        badwords = content.split('\n')
            .map(line => line.trim().toLowerCase())
            .filter(word => word.length > 0)
            // Remove duplicates
            .filter((word, index, self) => self.indexOf(word) === index);
        
        console.log(`Loaded ${badwords.length} badwords/phrases`);
        console.log('Sample badwords:', badwords.slice(0, 10));
    } catch (error) {
        console.log('No badwords.txt file found, swear detection disabled');
        badwords = [];
    }
}

// Count how many times swear words appear in the message
function countSwears(content) {
    const lowerContent = content.toLowerCase();
    let totalCount = 0;
    const usedIndices = new Set(); // Track positions we've already counted
    
    // For each badword, find all occurrences
    for (const badword of badwords) {
        // Escape special regex characters
        const escapedBadword = badword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        
        // Create regex based on whether it's a phrase or single word
        let regex;
        if (badword.includes(' ')) {
            // For phrases, match exactly
            regex = new RegExp(escapedBadword, 'gi');
        } else {
            // For single words, use word boundaries
            regex = new RegExp(`\\b${escapedBadword}\\b`, 'gi');
        }
        
        // Find all matches
        let match;
        while ((match = regex.exec(lowerContent)) !== null) {
            const matchStart = match.index;
            const matchEnd = matchStart + match[0].length;
            
            // Check if this position hasn't been counted yet
            let overlap = false;
            for (const usedIndex of usedIndices) {
                if (matchStart >= usedIndex && matchStart < usedIndex + match[0].length) {
                    overlap = true;
                    break;
                }
            }
            
            if (!overlap) {
                totalCount++;
                usedIndices.add(matchStart);
            }
        }
    }
    
    return totalCount;
}

// Register slash commands
async function registerCommands() {
    const commands = [
        {
            name: 'swear-leaderboard',
            description: 'Show top swearers',
        },
        {
            name: 'ok-leaderboard',
            description: 'Show OK counters',
        },
        {
            name: 'give-swears',
            description: 'Give swears (admin only)',
            options: [
                {
                    name: 'member',
                    type: 6,
                    description: 'User to give swears to',
                    required: true,
                },
                {
                    name: 'amount',
                    type: 4,
                    description: 'How much to give',
                    required: true,
                }
            ]
        },
        {
            name: 'stats',
            description: 'Check your own swear and OK stats',
        },
        {
            name: 'reset-swears',
            description: 'Reset a user\'s swear count (admin only)',
            options: [
                {
                    name: 'member',
                    type: 6,
                    description: 'User to reset swears for',
                    required: true,
                }
            ]
        }
    ];

    const rest = new REST({ version: '10' }).setToken(TOKEN);
    
    try {
        console.log('Registering slash commands...');
        await rest.put(Routes.applicationCommands(client.user.id), { body: commands });
        console.log('Slash commands registered successfully');
    } catch (error) {
        console.error('Error registering commands:', error);
    }
}

// Event: Ready
client.once('ready', async () => {
    console.log(`Logged in as ${client.user.tag}`);
    await loadData();
    await loadBadwords();
    await registerCommands();
    
    // Periodic save every minute as backup
    setInterval(() => saveData(true), 60000);
    console.log('Bot is ready and monitoring messages');
});

// Event: Message
client.on('messageCreate', async (message) => {
    // Ignore bot messages
    if (message.author.bot) return;
    
    const userId = message.author.id;
    const content = message.content;
    
    // Initialize counts if needed
    if (swearCounts[userId] === undefined) swearCounts[userId] = 0;
    if (okCounts[userId] === undefined) okCounts[userId] = 0;
    
    let changed = false;
    
    // Count ALL swears in the message (multiple occurrences)
    const swearCount = countSwears(content);
    if (swearCount > 0) {
        swearCounts[userId] += swearCount;
        changed = true;
        console.log(`[${message.author.username}] "${content.substring(0, 50)}" - +${swearCount} swears (Total: ${swearCounts[userId]})`);
        
        // Send notification in the channel
        await message.channel.send(`**<@${userId}> now has ${swearCounts[userId]} swears. <:v_1:1469603043262730347>**`);
    }
    
    // Count "ok" occurrences (case insensitive)
    const lowerContent = content.toLowerCase();
    const okMatches = lowerContent.match(/\bok\b/g); // Use word boundaries to match "ok" as a whole word
    const okCount = okMatches ? okMatches.length : 0;
    
    if (okCount > 0) {
        okCounts[userId] += okCount;
        changed = true;
        console.log(`[${message.author.username}] +${okCount} OKs (Total: ${okCounts[userId]})`);
        
        // Send notification in the channel
        await message.channel.send(`**<@${userId}> has now said ok ${okCounts[userId]} times. <:v_1:1469603043262730347>**`);
    }
    
    if (changed) {
        await saveData();
    }
});

// Slash Command handler
client.on('interactionCreate', async (interaction) => {
    if (!interaction.isChatInputCommand()) return;
    
    // Command: swear-leaderboard
    if (interaction.commandName === 'swear-leaderboard') {
        const sorted = Object.entries(swearCounts)
            .filter(([_, count]) => count > 0)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10);
        
        if (sorted.length === 0) {
            await interaction.reply({ content: 'no swears were detected', ephemeral: false });
            return;
        }
        
        let text = '**🏆 SWEAR LEADERBOARD 🏆**\n';
        for (let i = 0; i < sorted.length; i++) {
            const [userId, count] = sorted[i];
            try {
                const user = await client.users.fetch(userId);
                text += `${i + 1}. ${user.username} - ${count} swears\n`;
            } catch (error) {
                text += `${i + 1}. Unknown User - ${count} swears\n`;
            }
        }
        
        await interaction.reply({ content: text, ephemeral: false });
    }
    
    // Command: ok-leaderboard
    else if (interaction.commandName === 'ok-leaderboard') {
        const sorted = Object.entries(okCounts)
            .filter(([_, count]) => count > 0)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10);
        
        if (sorted.length === 0) {
            await interaction.reply({ content: 'no ok msgs detected yet', ephemeral: false });
            return;
        }
        
        let text = '**✅ OK LEADERBOARD ✅**\n';
        for (let i = 0; i < sorted.length; i++) {
            const [userId, count] = sorted[i];
            try {
                const user = await client.users.fetch(userId);
                text += `${i + 1}. ${user.username} - ${count} OKs\n`;
            } catch (error) {
                text += `${i + 1}. Unknown User - ${count} OKs\n`;
            }
        }
        
        await interaction.reply({ content: text, ephemeral: false });
    }
    
    // Command: give-swears (admin only)
    else if (interaction.commandName === 'give-swears') {
        if (!interaction.memberPermissions.has('Administrator')) {
            await interaction.reply({ 
                content: "u cant use this.. sorry <:11_sweat:1483554761780236319>", 
                ephemeral: true 
            });
            return;
        }
        
        const member = interaction.options.getUser('member');
        const amount = interaction.options.getInteger('amount');
        
        if (!member || amount === null) {
            await interaction.reply({ 
                content: 'Invalid parameters.', 
                ephemeral: true 
            });
            return;
        }
        
        const userId = member.id;
        if (!swearCounts[userId]) swearCounts[userId] = 0;
        swearCounts[userId] += amount;
        
        await saveData(true);
        
        await interaction.reply({ 
            content: ` **${amount}** swears given to **${member.username}**!! <a:e_1yay:1481803683368013965>`, 
            ephemeral: false 
        });
    }
    
    // Command: reset-swears (admin only)
    else if (interaction.commandName === 'reset-swears') {
        if (!interaction.memberPermissions.has('Administrator')) {
            await interaction.reply({ 
                content: "u cant use this.. sorry <:11_sweat:1483554761780236319>", 
                ephemeral: true 
            });
            return;
        }
        
        const member = interaction.options.getUser('member');
        
        if (!member) {
            await interaction.reply({ 
                content: 'Invalid member specified.', 
                ephemeral: true 
            });
            return;
        }
        
        const userId = member.id;
        const oldCount = swearCounts[userId] || 0;
        swearCounts[userId] = 0;
        
        await saveData(true);
        
        await interaction.reply({ 
            content: `Reset **${member.username}**'s swear count from ${oldCount} to 0!`, 
            ephemeral: false 
        });
    }
    
    // Command: stats
    else if (interaction.commandName === 'stats') {
        const userId = interaction.user.id;
        const swearCount = swearCounts[userId] || 0;
        const okCount = okCounts[userId] || 0;
        
        await interaction.reply({
            content: `**Your Stats**\nSwears: ${swearCount}\nOKs: ${okCount}`,
            ephemeral: false
        });
    }
});

// Error handling
client.on('error', (error) => {
    console.error('Client error:', error);
});

process.on('unhandledRejection', (error) => {
    console.error('Unhandled promise rejection:', error);
});

// Login
client.login(TOKEN);