// make it so if a user is banned in 1 srv, its banned in 2 others.

const { Client, Events, IntentsBitField } = require('discord.js');
require('dotenv').config();

const client = new Client({
  intents: [
    IntentsBitField.Flags.Guilds,
    IntentsBitField.Flags.DirectMessages,
    IntentsBitField.Flags.GuildMembers,
    IntentsBitField.Flags.GuildModeration,
  ],
});

// Server IDs
const OSSYRA_SERVER_ID = '1469429583857062028';
const RYNZEN_SERVER_ID = '1469427561405612195';
const DNEZ_SERVER_ID = '1466069724017332255';

// Ban message
const BAN_MESSAGE = `You have been banned from ossyra- as stated [here](https://discord.com/channels/1469429583857062028/1469429585199497256/1497569082977943552) u will now be banned from dnez AND rynzen.

if this is a mistake, appeal here: https://discord.gg/AdHmdxQ5DA <:lilith_happy:1493597620143263981>`;

client.once(Events.ClientReady, () => {
  console.log(`✅ Bot is ready! Logged in as ${client.user.tag}`);
  console.log(`📡 Monitoring ban events from Ossyra (${OSSYRA_SERVER_ID})`);
});

client.on(Events.GuildBanAdd, async (ban) => {
  try {
    // Only process bans from the Ossyra server
    if (ban.guild.id !== OSSYRA_SERVER_ID) {
      return;
    }

    const user = ban.user;
    const guild = ban.guild;

    console.log(`🚫 Ban detected: ${user.tag} (${user.id}) was banned from ${guild.name}`);

    // Step 1: Send DM to the banned user
    try {
      await user.send(BAN_MESSAGE);
      console.log(`📨 DM sent to ${user.tag}`);
    } catch (dmError) {
      console.error(`⚠️ Failed to send DM to ${user.tag}:`, dmError.message);
    }

    // Step 2: Ban from Rynzen server
    try {
      const rynzenGuild = await client.guilds.fetch(RYNZEN_SERVER_ID);
      await rynzenGuild.members.ban(user.id, { reason: 'Banned from Ossyra' });
      console.log(`✅ User ${user.tag} banned from Rynzen`);
    } catch (rynzenError) {
      console.error(`⚠️ Failed to ban ${user.tag} from Rynzen:`, rynzenError.message);
    }

    // Step 3: Ban from Dnez server
    try {
      const dnezGuild = await client.guilds.fetch(DNEZ_SERVER_ID);
      await dnezGuild.members.ban(user.id, { reason: 'Banned from Ossyra' });
      console.log(`✅ User ${user.tag} banned from Dnez`);
    } catch (dnezError) {
      console.error(`⚠️ Failed to ban ${user.tag} from Dnez:`, dnezError.message);
    }

    console.log(`🎯 Complete: ${user.tag} has been banned from all three servers`);
  } catch (error) {
    console.error('❌ Error processing ban:', error);
  }
});

client.on(Events.GuildBanRemove, async (ban) => {
  try {
    // Only process unbans from the Ossyra server
    if (ban.guild.id !== OSSYRA_SERVER_ID) {
      return;
    }

    const user = ban.user;
    const guild = ban.guild;

    console.log(`✅ Unban detected: ${user.tag} (${user.id}) was unbanned from ${guild.name}`);

    // Step 1: Unban from Rynzen server
    try {
      const rynzenGuild = await client.guilds.fetch(RYNZEN_SERVER_ID);
      await rynzenGuild.bans.remove(user.id, 'Unbanned from Ossyra');
      console.log(`✅ User ${user.tag} unbanned from Rynzen`);
    } catch (rynzenError) {
      console.error(`⚠️ Failed to unban ${user.tag} from Rynzen:`, rynzenError.message);
    }

    // Step 2: Unban from Dnez server
    try {
      const dnezGuild = await client.guilds.fetch(DNEZ_SERVER_ID);
      await dnezGuild.bans.remove(user.id, 'Unbanned from Ossyra');
      console.log(`✅ User ${user.tag} unbanned from Dnez`);
    } catch (dnezError) {
      console.error(`⚠️ Failed to unban ${user.tag} from Dnez:`, dnezError.message);
    }

    console.log(`🎯 Complete: ${user.tag} has been unbanned from all three servers`);
  } catch (error) {
    console.error('❌ Error processing unban:', error);
  }
});

client.on(Events.ClientError, (error) => {
  console.error('❌ Client error:', error);
});

process.on('unhandledRejection', (error) => {
  console.error('❌ Unhandled promise rejection:', error);
});

const TOKEN = process.env.DISCORD_TOKEN;

if (!TOKEN) {
  console.error('❌ Error: DISCORD_TOKEN environment variable is not set');
  process.exit(1);
}

client.login(TOKEN);
