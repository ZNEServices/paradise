require('dotenv').config();
const { REST, Routes } = require('discord.js');

const rest = new REST().setToken(process.env.DISCORD_TOKEN);
const CLIENT_ID = process.env.CLIENT_ID;

async function resetCommands() {
    try {
        console.log('[rynzen] starting command wipe...');

        // fetch all global commands
        const commands = await rest.get(Routes.applicationCommands(CLIENT_ID));
        
        // filter out the entry point command (type 4)
        const nonEntryCommands = commands.filter(cmd => cmd.type !== 4);
        
        if (nonEntryCommands.length === 0) {
            console.log('[rynzen] no deletable commands found.');
            return;
        }

        // bulk update with the entry point command ONLY, effectively deleting the others
        const entryPointCommands = commands.filter(cmd => cmd.type === 4);
        
        await rest.put(
            Routes.applicationCommands(CLIENT_ID),
            { body: entryPointCommands },
        );
        
        console.log(`[rynzen] successfully wiped ${nonEntryCommands.length} commands. kept entry point.`);
        
    } catch (error) {
        console.error('[rynzen] failed to wipe commands:', error);
    }
}

resetCommands();
