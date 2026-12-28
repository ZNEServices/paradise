import discord

from core.config import cfg
from core.defaults import defs


def make_embed(title=None, description=None, color=None):
    embed = discord.Embed(
        title=title.lower() if title else None,
        description=description.lower() if description else None,
        color=color or defs.embed_color,
    )
    embed.set_footer(text=cfg.footer_text)
    return embed
