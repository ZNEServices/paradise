from discord.ext import commands

from core.config import cfg


def require_admin():
    async def predicate(ctx):
        guild = ctx.bot.get_guild(cfg.admin_guild_id)
        if not guild:
            return False
        member = guild.get_member(ctx.author.id)
        if not member:
            try:
                member = await guild.fetch_member(ctx.author.id)
            except Exception:
                return False
        return any(role.id == cfg.admin_role_id for role in member.roles)

    return commands.check(predicate)
