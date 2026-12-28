from discord.ext import commands

from core.bot import bot
from core.config import cfg
from data.cache import cache
from utils.embeds import make_embed
from utils.messaging import send_and_delete, dm_user
from utils.http import warmup


@bot.event
async def on_ready():
    print(f"logged in as {bot.user}")
    await warmup()  # Pre-init all HTTP sessions so first +kill has zero cold-start delay


@bot.event
async def on_guild_join(guild):
    if cache.is_whitelisted(guild.id) and guild.id not in cfg.default_whitelist_guilds:
        await guild.leave()


@bot.check
async def global_guild_check(ctx):
    if ctx.guild and ctx.guild.id in cfg.default_whitelist_guilds:
        if ctx.guild.id == cfg.admin_guild_id:
            return True
        if ctx.command and ctx.command.name not in ("whitelist", "blacklist"):
            return False
    return True


@bot.event
async def on_command_error(ctx, error):
    if isinstance(error, commands.CommandNotFound):
        return
    if isinstance(error, commands.CommandOnCooldown):
        remaining = round(error.retry_after, 1)
        embed = make_embed(
            title="cooldown",
            description=f"this command is on cooldown. try again in {remaining}s",
        )
    elif isinstance(error, commands.CheckFailure):
        embed = make_embed(
            title="access denied",
            description="you do not have permission to use this command here",
        )
    else:
        embed = make_embed(title="error", description=str(error).lower())
    await send_and_delete(ctx, embed)
    await dm_user(ctx.author, embed)
