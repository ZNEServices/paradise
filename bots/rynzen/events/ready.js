const { Events, REST, Routes, ActivityType, PresenceUpdateStatus } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');

const raidsDbPath = path.join(process.cwd(), 'data', 'raids.json');
let activityIndex = 0;

async function updatePresence(client) {
    if (!client.isReady()) return;

    let raidCount = '...';
    try {
        if (fs.existsSync(raidsDbPath)) {
            const raidData = JSON.parse(fs.readFileSync(raidsDbPath, 'utf-8'));
            raidCount = raidData.total_raids?.toLocaleString() || '...';
        }
    } catch (e) {}

    let memberCount = '...';
    try {
        if (client.config.HOME_GUILD_ID) {
            const guild = await client.guilds.fetch(client.config.HOME_GUILD_ID);
            await guild.members.fetch();
            memberCount = guild.memberCount.toLocaleString();
        }
    } catch (e) {}

    const activities =[
        { name: `${raidCount} raids`, type: ActivityType.Watching },
        { name: `${memberCount} users`, type: ActivityType.Watching },
    ];

    const currentActivity = activities[activityIndex];
    
    client.user.setPresence({
        activities: [currentActivity],
        status: PresenceUpdateStatus.DoNotDisturb,
    });

    activityIndex = (activityIndex + 1) % activities.length;
}

module.exports = {
    name: Events.ClientReady,
    once: true,
    async execute(client) {
        console.log(`logged in as ${client.user.tag} | ${client.user.id}`);

        const rest = new REST().setToken(client.token);
        try {
            const currentCommands = await rest.get(Routes.applicationCommands(process.env.CLIENT_ID));
            const entryPointCommand = currentCommands.find(c => c.type === 4);
            
            const payload = [...client.commandData];
            if (entryPointCommand) {
                payload.push(entryPointCommand);
            }

            await rest.put(
                Routes.applicationCommands(process.env.CLIENT_ID),
                { body: payload },
            );
            console.log('successfully deployed application commands.');
        } catch (error) {
            console.error(error);
        }

        updatePresence(client);
        setInterval(() => updatePresence(client), 60000);
    },
};
