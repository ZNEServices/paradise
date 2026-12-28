import discord
from discord.ext import commands
import re
import aiohttp
import asyncio
from datetime import datetime
from typing import Optional, Dict, Any, List, Tuple
import logging
from collections import deque
import time
import json
import os
import sys

if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('bot.log', encoding='utf-8'),
        logging.StreamHandler(sys.stdout)
    ]
)
logger = logging.getLogger(__name__)

intents = discord.Intents.default()
intents.message_content = True
intents.guilds = True
intents.members = True

INVITE_PATTERNS = [
    r'(?:https?://)?(?:www\.)?discord(?:app)?\.(?:com/invite|gg)/([a-zA-Z0-9]+)',
    r'(?:https?://)?(?:www\.)?discord\.me/([a-zA-Z0-9]+)',
    r'(?:https?://)?(?:www\.)?invite\.gg/([a-zA-Z0-9]+)',
    r'(?:https?://)?(?:www\.)?disboard\.org/server/join/([a-zA-Z0-9]+)',
    r'discord\.gg/([a-zA-Z0-9]+)',
    r'\.gg/([a-zA-Z0-9]+)'
]

INVITE_REGEX = re.compile('|'.join(INVITE_PATTERNS), re.IGNORECASE)
MENTION_PATTERN = re.compile(r'<@!?&?[0-9]+>|@everyone|@here|@[a-zA-Z0-9_]+')
EMOJI_PATTERN = re.compile(r'<a?:[a-zA-Z0-9_]+:[0-9]+>|[^\w\s]', re.UNICODE)

class MessageSanitizer:
    @staticmethod
    def remove_mentions(text: str) -> str:
        return MENTION_PATTERN.sub('', text).strip()
    
    @staticmethod
    def remove_emojis_and_punctuation(text: str) -> str:
        text = EMOJI_PATTERN.sub(' ', text)
        text = re.sub(r'[^\w\s]', ' ', text)
        text = text.lower()
        text = re.sub(r'\s+', ' ', text).strip()
        return text
    
    @staticmethod
    def extract_invite_code(text: str) -> Optional[str]:
        match = INVITE_REGEX.search(text)
        if match:
            return match.group(1) if match.group(1) else match.group(0).split('/')[-1]
        return None
    
    @staticmethod
    def extract_extra_text(full_text: str, invite_url: str) -> Optional[str]:
        text_without_invite = full_text.replace(invite_url, '').strip()
        text_without_invite = MessageSanitizer.remove_mentions(text_without_invite)
        text_without_invite = INVITE_REGEX.sub('', text_without_invite).strip()
        text_without_invite = MessageSanitizer.remove_emojis_and_punctuation(text_without_invite)
        return text_without_invite if text_without_invite else None

class InviteValidator:
    def __init__(self, cache_duration: int = 300):
        self.cache_duration = cache_duration
        self.cache = {}
        self.rate_limiter = {}
    
    async def validate(self, invite_code: str) -> Tuple[bool, Optional[Dict]]:
        if invite_code in self.cache:
            timestamp, result = self.cache[invite_code]
            if time.time() - timestamp < self.cache_duration:
                return result['valid'], result.get('details')
        
        now = time.time()
        self.rate_limiter = {k: v for k, v in self.rate_limiter.items() if now - v < 60}
        
        if len(self.rate_limiter) > 50:
            logger.warning("Rate limit reached for invite validation")
            return True, None
        
        self.rate_limiter[invite_code] = now
        
        async with aiohttp.ClientSession() as session:
            try:
                async with session.get(
                    f"https://discord.com/api/v10/invites/{invite_code}",
                    timeout=aiohttp.ClientTimeout(total=5)
                ) as resp:
                    is_valid = resp.status == 200
                    details = None
                    
                    if is_valid:
                        data = await resp.json()
                        details = {
                            'guild_name': data.get('guild', {}).get('name', 'Unknown'),
                            'guild_id': data.get('guild', {}).get('id'),
                            'channel_name': data.get('channel', {}).get('name'),
                            'approximate_member_count': data.get('approximate_member_count'),
                        }
                        self.cache[invite_code] = (time.time(), {'valid': True, 'details': details})
                        return True, details
                    else:
                        self.cache[invite_code] = (time.time(), {'valid': False, 'details': None})
                        return False, None
                    
            except asyncio.TimeoutError:
                logger.error(f"Timeout validating invite {invite_code}")
                return True, None
            except Exception as e:
                logger.error(f"Error validating invite {invite_code}: {e}")
                return True, None

class OssyraRelayBot(commands.Bot):
    def __init__(self):
        super().__init__(command_prefix="!", intents=intents, help_command=None)
        self.start_time = datetime.utcnow()
        self.invite_validator = InviteValidator()
        self.message_cache = deque(maxlen=1000)
        self.stats = {
            'total_relays': 0,
            'failed_relays': 0,
            'messages_processed': 0,
            'unique_invites': set()
        }
        self.config = self.load_config()
    
    def load_config(self):
        config_file = 'bot_config.json'
        if os.path.exists(config_file):
            with open(config_file, 'r') as f:
                return json.load(f)
        return {}
    
    def save_config(self):
        with open('bot_config.json', 'w') as f:
            json.dump(self.config, f, indent=4)

bot = OssyraRelayBot()

BOT_TOKEN = "MTQ1MjQwNTE5NjM4MTQ5MTM0Mg.GgB1JG.V8qCBDo3sBwUMVlvMZriE6juSvzEXUnFJ9j9as"
CLIENT_ID = "1452405196381491342"

SERVERS: Dict[str, Dict[str, Any]] = {
    "Ossyra": {
        "guild_id": 1469429583857062028,
        "channel_id": 1469429588298961035,
        "color": 0x000000
    },
    "ZNE": {
        "guild_id": 1459804477770039386,
        "channel_id": 1486398293054459934,
        "color": 0x9B59B6
    },
    "Vision": {
        "guild_id": 1478771843350528081,
        "channel_id": 1478771843350528081,
        "color": 0xFFFFFF
    },
    "DNEZ": {
        "guild_id": 1466069724017332255,
        "channel_id": 1486377751127523380,
        "color": 0xE67E22
    },
    "Rynzen": {
        "guild_id": 1469427561405612195,
        "channel_id": 1469485191318736998,
        "color": 0xFFFF00
    },
    "Rynzen 2": {
        "guild_id": 1430482808928862232,
        "channel_id": 1430489420599132221,
        "color": 0xFFFF00
    },
    "Phantom": {
        "guild_id": 1428624728511221782,
        "channel_id": 1449817825786073272,
        "color": 0x95A5A6
    }
}

@bot.event
async def on_ready():
    logger.info(f"Bot is online: {bot.user} (ID: {bot.user.id})")
    logger.info(f"Serving {len(bot.guilds)} guilds")
    
    for name, data in SERVERS.items():
        if data["channel_id"]:
            channel = bot.get_channel(data["channel_id"])
            if channel:
                logger.info(f"Found channel for {name}: #{channel.name} in {channel.guild.name}")
            else:
                logger.warning(f"Could not find channel for {name} with ID {data['channel_id']}")
    
    await bot.change_presence(
        activity=discord.Game(name="Ossyra Raiding Inc. - Trust us, with your poaching."),
        status=discord.Status.online
    )

@bot.event
async def on_message(message: discord.Message):
    if message.author.bot:
        return
    
    await bot.process_commands(message)
    
    bot.stats['messages_processed'] += 1
    
    source_server = None
    for name, data in SERVERS.items():
        if data["channel_id"] and message.channel.id == data["channel_id"]:
            source_server = name
            break
    
    if source_server is None:
        return
    
    logger.info(f"Message received in {source_server} from {message.author}")
    
    message_key = f"{message.channel.id}-{message.content}-{message.author.id}"
    if message_key in bot.message_cache:
        logger.info(f"Duplicate message detected, skipping")
        return
    bot.message_cache.append(message_key)
    
    invite_code = MessageSanitizer.extract_invite_code(message.content)
    if not invite_code:
        return
    
    logger.info(f"Invite code found: {invite_code}")
    
    is_valid, invite_details = await bot.invite_validator.validate(invite_code)
    
    bot.stats['unique_invites'].add(invite_code)
    invite_url = f"https://discord.gg/{invite_code}"
    
    extra_text = MessageSanitizer.extract_extra_text(message.content, invite_url)
    
    relay_content = f"## Poached R4id\n**\n» {invite_url}\n**\n"
    
    if extra_text:
        relay_content += f"**Reason**: {extra_text}\n\n"
    else:
        relay_content += f"**Reason**: no reason provided\n\n"
    
    relay_content += f"*Poached From: {source_server}*"
    
    logger.info(f"Relay content prepared")
    
    successful_relays = 0
    failed_relays = 0
    
    for target_name, data in SERVERS.items():
        if target_name == source_server:
            logger.info(f"Skipping source server: {target_name}")
            continue
        
        if data["channel_id"] is None:
            logger.warning(f"Channel not configured for {target_name}, skipping")
            failed_relays += 1
            continue
        
        try:
            target_channel = bot.get_channel(data["channel_id"])
            if target_channel is None:
                logger.warning(f"Channel not found in cache for {target_name}, attempting to fetch...")
                try:
                    target_guild = bot.get_guild(data["guild_id"])
                    if target_guild:
                        target_channel = await target_guild.fetch_channel(data["channel_id"])
                        logger.info(f"Successfully fetched channel for {target_name}")
                    else:
                        logger.warning(f"Guild not found for {target_name}")
                except Exception as e:
                    logger.error(f"Failed to fetch channel for {target_name}: {e}")
                
            if target_channel is None:
                logger.error(f"Could not find channel for {target_name}")
                failed_relays += 1
                continue
            
            await target_channel.send(relay_content)
            successful_relays += 1
            logger.info(f"Relayed invite from {source_server} to {target_name}")
                
        except discord.Forbidden:
            logger.error(f"Missing permissions in {target_name}")
            failed_relays += 1
        except Exception as e:
            logger.error(f"Error relaying to {target_name}: {e}")
            failed_relays += 1
    
    bot.stats['total_relays'] += successful_relays
    bot.stats['failed_relays'] += failed_relays
    
    logger.info(f"Invite relay summary: {successful_relays} successful, {failed_relays} failed")
    
    try:
        await message.add_reaction("✅")
    except:
        pass

@bot.command(name="botinvite")
async def botinvite_command(ctx):
    permissions = discord.Permissions(
        send_messages=True,
        read_messages=True,
        read_message_history=True,
        embed_links=True
    )
    
    invite_url = discord.utils.oauth_url(
        CLIENT_ID,
        permissions=permissions,
        scopes=["bot"]
    )
    
    embed = discord.Embed(
        title="bot invite link",
        description="click the button below to invite me to your server",
        color=discord.Color.blue(),
        timestamp=datetime.utcnow()
    )
    
    embed.add_field(
        name="permissions",
        value="read send messages\nread message history\nembed links",
        inline=False
    )
    
    embed.add_field(
        name="support server",
        value="join gg ossyra for help and support",
        inline=False
    )
    
    embed.set_footer(text="ossyra raiding inc")
    
    view = discord.ui.View()
    view.add_item(discord.ui.Button(
        label="invite bot",
        url=invite_url,
        style=discord.ButtonStyle.link
    ))
    
    await ctx.send(embed=embed, view=view)

@bot.command(name="invite")
@commands.has_permissions(administrator=True)
async def invite_command(ctx, invite_code: str):
    is_valid, details = await bot.invite_validator.validate(invite_code)
    
    embed = discord.Embed(
        title="invite info",
        description=f"https://discord.gg/{invite_code}",
        color=discord.Color.green(),
        timestamp=datetime.utcnow()
    )
    
    if details:
        embed.add_field(name="server", value=details['guild_name'], inline=True)
        if details['approximate_member_count']:
            embed.add_field(name="members", value=details['approximate_member_count'], inline=True)
        if details['channel_name']:
            embed.add_field(name="channel", value=f"{details['channel_name']}", inline=True)
    
    embed.set_footer(text="Ossyra Raiding Inc. - Trust us, with your poaching.")
    await ctx.send(embed=embed)

@bot.command(name="stats")
@commands.cooldown(1, 10)
async def stats_command(ctx):
    embed = discord.Embed(
        title="bot statistics",
        color=discord.Color.gold(),
        timestamp=datetime.utcnow()
    )
    
    guild_count = len(bot.guilds)
    user_count = sum(g.member_count for g in bot.guilds if g.member_count)
    
    embed.add_field(name="servers", value=f"{guild_count:,}", inline=True)
    embed.add_field(name="users", value=f"{user_count:,}", inline=True)
    embed.add_field(name="ping", value=f"{round(bot.latency * 1000)}ms", inline=True)
    
    embed.add_field(name="total relays", value=f"{bot.stats['total_relays']:,}", inline=True)
    embed.add_field(name="failed relays", value=f"{bot.stats['failed_relays']:,}", inline=True)
    embed.add_field(name="messages processed", value=f"{bot.stats['messages_processed']:,}", inline=True)
    
    embed.add_field(name="unique invites", value=f"{len(bot.stats['unique_invites']):,}", inline=True)
    
    uptime = datetime.utcnow() - bot.start_time
    hours, remainder = divmod(int(uptime.total_seconds()), 3600)
    minutes, seconds = divmod(remainder, 60)
    days, hours = divmod(hours, 24)
    
    uptime_str = f"{days}d {hours}h {minutes}m"
    embed.add_field(name="uptime", value=uptime_str, inline=False)
    
    embed.set_footer(text="Ossyra Raiding Inc. - Trust us, with your poaching.")
    await ctx.send(embed=embed)

@bot.command(name="relayinfo")
async def relayinfo_command(ctx):
    embed = discord.Embed(
        title="poaching network",
        description="current servers in the relay network",
        color=discord.Color.blue(),
        timestamp=datetime.utcnow()
    )
    
    for server_name, data in SERVERS.items():
        guild = bot.get_guild(data["guild_id"])
        guild_name = guild.name if guild else "unknown server"
        
        channel_status = "not configured"
        if data["channel_id"]:
            channel = bot.get_channel(data["channel_id"])
            if channel:
                channel_status = f"#{channel.name} (configured)"
            else:
                channel_status = f"ID: {data['channel_id']} (not found)"
        
        embed.add_field(
            name=server_name,
            value=f"server: {guild_name}\nchannel: {channel_status}",
            inline=False
        )
    
    active = sum(1 for s in SERVERS.values() if s['channel_id'] and bot.get_channel(s['channel_id']))
    embed.set_footer(text=f"total relays {len(SERVERS)} | active {active} | ossyra raiding inc")
    await ctx.send(embed=embed)

@bot.command(name="ping")
async def ping_command(ctx):
    embed = discord.Embed(
        title="pong",
        description=f"latency {round(bot.latency * 1000)}ms",
        color=discord.Color.green(),
        timestamp=datetime.utcnow()
    )
    embed.set_footer(text="Ossyra Raiding Inc. - Trust us, with your poaching.")
    await ctx.send(embed=embed)

@bot.command(name="help")
async def help_command(ctx):
    embed = discord.Embed(
        title="help information",
        description="ossyra poaching automated invite sharing across partnered servers",
        color=discord.Color.purple(),
        timestamp=datetime.utcnow()
    )
    
    commands_list = [
        ("!botinvite", "get bot invite link"),
        ("!stats", "view bot statistics"),
        ("!relayinfo", "show relay network info"),
        ("!ping", "check bot latency"),
        ("!help", "show this message"),
        ("!invite [code]", "check invite info admin only")
    ]
    
    for cmd, desc in commands_list:
        embed.add_field(name=cmd, value=desc, inline=False)
    
    embed.add_field(
        name="how it works",
        value="1 post a valid discord invite in any configured relay channel\n"
               "2 bot relays the invite to all other servers\n"
               "3 format poached r4id with invite link and optional reason",
        inline=False
    )
    
    embed.add_field(
        name="security features",
        value="all mentions everyone here user pings are removed\n"
               "duplicate message prevention\n"
               "rate limiting on api calls",
        inline=False
    )
    
    embed.add_field(
        name="message format",
        value="## Poached R4id\n**\n» invite link\n**\n**Reason**: text\n\n*Poached From: server name*",
        inline=False
    )
    
    embed.set_footer(text="Ossyra Raiding Inc. - Trust us, with your poaching.")
    await ctx.send(embed=embed)

@bot.command(name="setup")
@commands.has_permissions(administrator=True)
async def setup_command(ctx, server_name: str, channel: discord.TextChannel):
    if server_name not in SERVERS:
        await ctx.send(f"invalid server name available {', '.join(SERVERS.keys())}")
        return
    
    SERVERS[server_name]["channel_id"] = channel.id
    SERVERS[server_name]["guild_id"] = channel.guild.id
    
    bot.config[f"channel_{server_name}"] = channel.id
    bot.config[f"guild_{server_name}"] = channel.guild.id
    bot.save_config()
    
    embed = discord.Embed(
        title="setup complete",
        description=f"relay channel for {server_name} has been configured",
        color=discord.Color.green(),
        timestamp=datetime.utcnow()
    )
    embed.add_field(name="server", value=channel.guild.name, inline=True)
    embed.add_field(name="channel", value=channel.mention, inline=True)
    embed.set_footer(text="Ossyra Raiding Inc. - Trust us, with your poaching.")
    
    await ctx.send(embed=embed)

@bot.command(name="announce")
@commands.has_permissions(administrator=True)
async def announce_command(ctx, *, message: str):
    sent_count = 0
    failed_count = 0
    
    sanitized_msg = MessageSanitizer.remove_emojis_and_punctuation(message)
    
    embed = discord.Embed(
        title="announcement",
        description=sanitized_msg,
        color=discord.Color.red(),
        timestamp=datetime.utcnow()
    )
    embed.set_footer(text=f"from {ctx.guild.name} | Ossyra Raiding Inc. - Trust us, with your poaching.")
    
    for server_name, data in SERVERS.items():
        if not data["channel_id"]:
            continue
            
        try:
            channel = bot.get_channel(data["channel_id"])
            if channel:
                await channel.send(embed=embed)
                sent_count += 1
                logger.info(f"Announcement sent to {server_name}")
            else:
                logger.warning(f"Channel not found for {server_name}")
                failed_count += 1
        except Exception as e:
            logger.error(f"didnt send to {server_name}: {e}")
            failed_count += 1
    
    result_embed = discord.Embed(
        title="announcement sent",
        description=f"sent to {sent_count} servers\nfailed {failed_count}",
        color=discord.Color.green(),
        timestamp=datetime.utcnow()
    )
    result_embed.set_footer(text="Ossyra Raiding Inc. - Trust us, with your poaching.")
    
    await ctx.send(embed=result_embed)

@bot.event
async def on_command_error(ctx, error):
    if isinstance(error, commands.CommandNotFound):
        return
    elif isinstance(error, commands.MissingPermissions):
        await ctx.send("you dont have permission to use this command")
    elif isinstance(error, commands.CommandOnCooldown):
        await ctx.send(f"command on cooldown try again in {error.retry_after:.0f} seconds")
    else:
        logger.error(f"Command error: {error}")
        await ctx.send("an error occurred while processing the command")

@bot.event
async def setup_hook():
    bot.start_time = datetime.utcnow()
    logger.info("Bot setup complete")

if __name__ == "__main__":
    logger.info("Starting Ossyra Relay Bot...")
    
    if not os.path.exists('bot_config.json'):
        with open('bot_config.json', 'w') as f:
            json.dump({}, f)
    
    try:
        bot.run(BOT_TOKEN)
    except KeyboardInterrupt:
        logger.info("Bot stopped by user")
    except Exception as e:
        logger.error(f"Failed to start bot: {e}")