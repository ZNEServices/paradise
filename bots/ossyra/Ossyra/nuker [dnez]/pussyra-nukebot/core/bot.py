import discord
from discord.ext import commands

from core.config import cfg

# Minimal intents for maximum performance
intents = discord.Intents.default()
intents.message_content = True
intents.guilds = True

bot = commands.Bot(
    command_prefix=cfg.prefix,
    intents=intents,
    help_command=None,
)
