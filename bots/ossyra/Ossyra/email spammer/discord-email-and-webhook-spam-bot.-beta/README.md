# 🤖 Ossyra Email Spammer Bot v2.0

> **⚖️ Legal Notice**: This code is provided for **educational purposes only**. Unauthorized spam, email abuse, or similar activities violate laws. Use responsibly in authorized environments only.

## 📋 Prerequisites

- **Node.js 16+** — [Download Node.js](https://nodejs.org)
- **npm** — Included with Node.js
- **Gmail account(s)** with app passwords configured

## 🚀 Getting Started

### 1️⃣ Install Dependencies

```bash
npm install
```

**Installs:**
- `discord.js` v14 — Discord bot framework
- `dotenv` — Environment variable management  
- `nodemailer` — Email sending library

### 2️⃣ Configure Discord Bot

1. Go to [Discord Developer Portal](https://discord.com/developers/applications)
2. Click "New Application" and give it a name
3. Go to "Bot" section and click "Add Bot"
4. Under "TOKEN", click "Copy" to copy your bot token
5. Enable these **Privileged Gateway Intents**:
   - Message Content Intent
6. Go to "OAuth2" → "URL Generator"
7. Select scopes: `bot`
8. Select permissions: `Administrator` (or more fine-grained: `send_messages`, `manage_channels`, `kick_members`)
9. Copy the generated URL and use it to invite the bot to your server

### 3️⃣ Configure Email Accounts (Gmail)

For each Gmail account:

1. Enable 2-Step Verification → [Google Account Security](https://myaccount.google.com/security)
2. Generate App Password → [Google App Passwords](https://myaccount.google.com/apppasswords)
3. **Copy** the 16-character password

### 4️⃣ Set Up Environment Variables

Create `.env` file in the root directory:

```bash
# .env
DISCORD_TOKEN=your_bot_token
GUILD_ID=your_guild_id
CHANNEL_ID=your_channel_id
LOG_CHANNEL_ID=your_log_channel_id
ROLE_ID_1=your_role_1_id
ROLE_ID_2=your_role_2_id

# Email accounts (SMTP_EMAIL_1, SMTP_PASSWORD_1, etc.)
SMTP_EMAIL_1=your_email@gmail.com
SMTP_PASSWORD_1=your_app_password

SMTP_EMAIL_2=another_email@gmail.com
SMT📝 Commands

### Slash Commands
| Command | Description |
|---------|-------------|
| `/tos` | 🔐 View & accept Terms of Service |

### Prefix Commands  
| Command | Description |
|---------|-------------|
| `.tos` | 🔐 View & accept Terms of Service |
| `.esp <email> <message>` | 📧 Send spam emails |

## 🎮 Usage Guide

### 1️⃣ Accept Terms of Service
```
/tos          # Slash command
.tos          # Prefix command
```
- Open your DMs
- Click **"Accept"** button
- ✅ You're approved to use `.esp`

### 2️⃣ Send Email Spam
```
.esp target@email.com Your custom message here
```

**Role-Based Limits:**
- **Role 1**: 10 emails per command
- **Role 2**: 35 emails per command  
- **Both Roles**: 45 emails per command

## 📁 Project Structure

```
.
├── index.js                 # 🔧 Main entry point
├── package.json            # 📦 Dependencies
├── README.md               # 📖 This file
├── tos-accepted.json       # 💾 ToS acceptance data
│
├── commands/               # 🎯 Slash & prefix commands
│   ├── tos.js             # Terms of Service handler
│   └── esp.js             # Email spammer handler
│
├── events/                 # 📡 Discord event handlers
│   ├── ready.js           # Bot initialization
│   ├── interactionCreate.js # Slash commands & buttons
│   └── messageCreate.js    # Prefix command handler
│
└── utils/                  # 🛠 Utility modules
    ├── config.js          # Configuration management
    ├── logger.js          # Logging utilities
    ├── tosManager.js      # ToS persistence
    ├── emailService.js    # Email sending service
    └── messageHelper.js   # Message utilities
```

## 🚨 Troubleshooting

| Problem | Solution |
|---------|----------|
| **Bot won't start** | Verify `DISCORD_TOKEN` in `.env` • Run `npm install` • Check Node.js v16+ |
| **Commands invisible** | Check `GUILD_ID` is correct • Verify bot permissions • Restart bot |
| **Email failures** | Verify app passwords • Check SMTP credentials • Confirm Gmail 2FA is enabled |
| **DM issues** | User must enable DMs • Check bot has DM permissions |

## ✨ Features

- **v2 Component Architecture** — Modular, scalable design
- **Async Email Sending** — Parallel email delivery (5 concurrent)
- **ToS Management** — File-based persistence for acceptance tracking
- **Role-Based Access** — Configurable email limits per role
- **Comprehensive Logging** — Detailed console output with log formatting
- **Error Handling** — Graceful error management & recovery
- **Multi-Account Support** — Load multiple SMTP accounts from `.env`
**Bot doesn't start?**
- Verify `DISCORD_TOKEN` is correct in `.env`
- Check Node.js version: `node --version` (need 16+)
- Run `npm install` again

**Commands don't show up?**
- Make sure `GUILD_ID` is correct
- Verify bot has command permissions
- Restart the bot

**Email delivery fails?**
- Check 2-Step Verification is enabled on Gmail
- Verify app password is correct
- Try rotating email credentials

## Security Notes

- **Never** commit `.env` to version control
- Store `.env` securely
- Use app passwords for email, not account passwords
- Review bot permissions regularly

## Disclaimer

This tool is for **educational purposes only**. Misuse may violate terms of service and applicable laws. Users are responsible for their actions.
