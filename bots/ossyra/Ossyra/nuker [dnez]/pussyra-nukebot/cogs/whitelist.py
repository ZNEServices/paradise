from discord.ext import commands

from core.config import cfg
from data.cache import cache
from utils.embeds import make_embed
from utils.messaging import send_and_delete, dm_user
from utils.permissions import require_admin


class WhitelistCog(commands.Cog):
    def __init__(self, bot):
        self.bot = bot

    @commands.command()
    @require_admin()
    @commands.cooldown(1, cfg.default_cooldown, commands.BucketType.guild)
    async def whitelist(self, ctx, guild_id: int):
        cache.add_whitelist(guild_id)
        embed = make_embed(
            title="whitelist",
            description=f"guild {guild_id} has been added to the whitelist",
        )
        await send_and_delete(ctx, embed)
        await dm_user(ctx.author, embed)

        # if the bot is in that guild and it is not a default guild, leave
        target_guild = self.bot.get_guild(guild_id)
        if target_guild and guild_id not in cfg.default_whitelist_guilds:
            try:
                await target_guild.leave()
            except Exception:
                pass

    @commands.command()
    @require_admin()
    @commands.cooldown(1, cfg.default_cooldown, commands.BucketType.guild)
    async def blacklist(self, ctx, guild_id: int):
        if guild_id in cfg.default_whitelist_guilds:
            embed = make_embed(
                title="blacklist denied",
                description="cannot remove default whitelisted guilds",
            )
            await send_and_delete(ctx, embed)
            await dm_user(ctx.author, embed)
            return

        removed = cache.remove_whitelist(guild_id)
        if removed:
            embed = make_embed(
                title="blacklist",
                description=f"guild {guild_id} has been removed from the whitelist",
            )
        else:
            embed = make_embed(
                title="blacklist",
                description=f"guild {guild_id} was not in the whitelist",
            )
        await send_and_delete(ctx, embed)
        await dm_user(ctx.author, embed)

    @commands.command()
    @commands.cooldown(1, cfg.default_cooldown, commands.BucketType.guild)
    async def ls(self, ctx):
        guilds_to_leave = [
            g for g in self.bot.guilds if not cache.is_whitelisted(g.id)
        ]
        embed = make_embed(
            title="ls", description=f"leaving {len(guilds_to_leave)} guilds..."
        )
        await send_and_delete(ctx, embed)

        left = 0
        for g in guilds_to_leave:
            try:
                await g.leave()
                left += 1
            except Exception:
                pass

        result = make_embed(title="ls complete", description=f"left {left} guilds")
        await dm_user(ctx.author, result)


async def setup(bot):
    await bot.add_cog(WhitelistCog(bot))
