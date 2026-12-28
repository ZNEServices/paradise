# do configs in core/config.py, not here. This file is for starting the bot and loading cogs.
import asyncio

from core.bot import bot
from core.config import cfg
import core.events  # noqa: F401 - registers event handlers
from utils.http import close_session

cog_extensions = [
    "cogs.nuke",
    "cogs.moderation",
    "cogs.whitelist",
    "cogs.config_panel",
]


async def main():
    async with bot:
        for ext in cog_extensions:
            await bot.load_extension(ext)
        try:
            await bot.start(cfg.token)
        finally:
            await close_session()


if __name__ == "__main__":
    asyncio.run(main())
