# Ossyra Ban Syncer Bot

This Discord bot automatically bans users across multiple servers when they're banned from the main Ossyra server.

## Features
- 🚫 Detects bans in the Ossyra server
- 📨 Sends a DM to the banned user
- 🔗 Automatically bans them from Rynzen and Dnez servers

## Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Create .env file
Copy `.env.example` to `.env` and add your bot token:
```bash
DISCORD_TOKEN=your_bot_token_here
```

Get your bot token from: https://discord.com/developers/applications

### 3. Set Bot Permissions
Make sure your bot has these permissions in all three servers:
- Ban Members
- Send Messages (for DMs)

### 4. Run the Bot
```bash
npm start
```

## How it Works
1. When a user is banned from Ossyra (`1469429583857062028`)
2. They receive a DM with the ban message
3. They are automatically banned from Rynzen (`1469427561405612195`)
4. They are automatically banned from Dnez (`1466069724017332255`)

## Server IDs
- **Ossyra**: 1469429583857062028
- **Rynzen**: 1469427561405612195
- **Dnez**: 1466069724017332255
