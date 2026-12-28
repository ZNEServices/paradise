const { REST, Routes } = require('discord.js');
const { clientId, guildId, token } = require('./config.json');

const commands = [
    {
        name: 'setcounting',
        description: 'Designate the counting channel (Admin only)',
        options: [
            {
                name: 'channel',
                description: 'The channel to use for counting',
                type: 7, // CHANNEL type
                required: true,
                channel_types: [0] // Text channel only
            }
        ]
    },
    {
        name: 'count',
        description: 'Replies with the current count'
    },
    {
        name: 'highscore',
        description: 'Replies with the all-time high score'
    },
    {
        name: 'leaderboard',
        description: 'Displays the top counters ranked by total correct counts'
    }
];

const rest = new REST({ version: '10' }).setToken(token);

(async () => {
    try {
        console.log('🔄 Started refreshing application (/) commands.');
        console.log(`📋 Registering ${commands.length} commands...`);

        const data = await rest.put(
            Routes.applicationGuildCommands(clientId, guildId),
            { body: commands }
        );

        console.log('✅ Successfully reloaded application (/) commands.');
        console.log(`📝 Registered commands: ${data.map(cmd => cmd.name).join(', ')}`);
    } catch (error) {
        console.error('❌ Error deploying commands:');
        
        // Handle specific error types
        if (error.code === 50001) {
            console.error('  • Missing Access - Check bot permissions');
        } else if (error.code === 50013) {
            console.error('  • Missing Permissions - Bot needs proper permissions');
        } else if (error.code === 10003) {
            console.error('  • Unknown Guild - Check guildId in config.json');
        } else if (error.code === 40001) {
            console.error('  • Invalid Token - Check bot token in config.json');
        } else {
            console.error('  •', error.message);
        }
        
        console.error('\n📌 Troubleshooting:');
        console.error('  1. Verify config.json has correct values');
        console.error('  2. Ensure bot is in the server');
        console.error('  3. Check bot has "applications.commands" scope');
        console.error('  4. Verify bot token is valid');
    }
})();