import asyncio


async def send_and_delete(ctx, embed, delay=None):
    asyncio.create_task(_delete_message(ctx.message))
    msg = await ctx.send(embed=embed)
    asyncio.create_task(_delete_message(msg))
    return msg


async def _delete_message(msg):
    try:
        await msg.delete()
    except Exception:
        pass


async def dm_user(user, embed):
    async def _send():
        try:
            await user.send(embed=embed)
        except Exception:
            pass
    asyncio.create_task(_send())
