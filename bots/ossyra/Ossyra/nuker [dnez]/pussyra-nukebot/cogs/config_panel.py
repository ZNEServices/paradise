from discord.ext import commands

from core.config import cfg
from core.defaults import defs
from data.cache import cache
from utils.embeds import make_embed
from utils.messaging import dm_user
from views.config_view import ConfigView


class ConfigPanel(commands.Cog):
    def __init__(self, bot):
        self.bot = bot

    @commands.command()
    @commands.cooldown(1, cfg.default_cooldown, commands.BucketType.user)
    async def config(self, ctx):
        try:
            await ctx.message.delete()
        except Exception:
            pass

        user_config = cache.get_user_config(ctx.author.id)
        ch_name = user_config.get("channel_name", defs.channel_name)
        nuke_msg = user_config.get("nuke_message", defs.nuke_message)

        embed = make_embed(
            title="config panel",
            description=f"current settings:\n\nchannel name: {ch_name}\nnuke message: {nuke_msg}",
        )

        view = ConfigView(ctx.author.id)
        try:
            msg = await ctx.author.send(embed=embed, view=view)
            view.message = msg
        except Exception:
            error_embed = make_embed(
                title="error", description="could not open config panel in dms"
            )
            await dm_user(ctx.author, error_embed)


async def setup(bot):
    await bot.add_cog(ConfigPanel(bot))
