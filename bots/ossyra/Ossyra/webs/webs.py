import discord
from discord.ext import commands
from discord.ui import Modal, TextInput, Button, View
import aiohttp
import asyncio
import json
import os
import re
import time
from collections import defaultdict

token = "bot token here"
ft = "msg spammed w webhook spam custom msg."
gid = guild id here
vid = verified role id 
rid = if u wanna give another role when someone gets the vid 
LV = "https://i.postimg.cc/13kyVR3Y/ossyra.gif"
TCID = 1502005710383349831
pspfp = "baseline pfp for most filtering" 
checkin = "checkin_views.json"
webhook_cache = defaultdict(dict)
webhook_cache_lock = asyncio.Lock()
avatar_cache = {}
avatar_cache_lock = asyncio.Lock()
AVATAR_CACHE_TTL = 3600
session = None
session_lock = asyncio.Lock()
intents = discord.Intents.all()
bot = commands.Bot(command_prefix="!", intents=intents, help_command=None)
active_sessions = {}

def load_persistent_views():
    if os.path.exists(checkin):
        try:
            with open(checkin, 'r') as f:
                return json.load(f)
        except json.JSONDecodeError:
            return {}
    return {}

def save_persistent_views(views_data):
    with open(checkin, 'w') as f:
        json.dump(views_data, f, indent=4)

def add_persistent_view(session_id, channel_id, message_id):
    views_data = load_persistent_views()
    views_data[str(session_id)] = {
        "channel_id": channel_id,
        "message_id": message_id,
        "timestamp": time.time()
    }
    save_persistent_views(views_data)

def remove_persistent_view(session_id):
    views_data = load_persistent_views()
    if str(session_id) in views_data:
        del views_data[str(session_id)]
        save_persistent_views(views_data)

def get_all_persistent_views():
    return load_persistent_views()

async def get_session():
    global session
    async with session_lock:
        if session is None or session.closed:
            connector = aiohttp.TCPConnector(
                limit=100,
                limit_per_host=0,
                ttl_dns_cache=300,
                force_close=False,
                enable_cleanup_closed=True
            )
            timeout = aiohttp.ClientTimeout(total=30, connect=10, sock_read=10)
            session = aiohttp.ClientSession(connector=connector, timeout=timeout)
        return session

async def get_user_avatar_url(member: discord.Member):
    cache_key = member.id
    async with avatar_cache_lock:
        if cache_key in avatar_cache:
            cached = avatar_cache[cache_key]
            if time.time() - cached['timestamp'] < AVATAR_CACHE_TTL:
                return cached['url']
    if member.guild_avatar:
        url = str(member.guild_avatar.url)
    elif member.avatar:
        url = str(member.avatar.url)
    else:
        url = pspfp
    async with avatar_cache_lock:
        avatar_cache[cache_key] = {'url': url, 'bytes': None, 'timestamp': time.time()}
    return url

async def get_user_avatar_bytes(member: discord.Member):
    cache_key = member.id
    async with avatar_cache_lock:
        if cache_key in avatar_cache and avatar_cache[cache_key].get('bytes'):
            return avatar_cache[cache_key]['bytes']
    url = await get_user_avatar_url(member)
    try:
        s = await get_session()
        async with s.get(url, headers={'Accept-Encoding': 'gzip, deflate'}) as resp:
            if resp.status == 200:
                bytes_data = await resp.read()
                async with avatar_cache_lock:
                    if cache_key not in avatar_cache:
                        avatar_cache[cache_key] = {'url': url, 'timestamp': time.time()}
                    avatar_cache[cache_key]['bytes'] = bytes_data
                return bytes_data
    except:
        try:
            s = await get_session()
            async with s.get(pspfp, headers={'Accept-Encoding': 'gzip, deflate'}) as resp:
                if resp.status == 200:
                    return await resp.read()
        except:
            pass
    return None

async def create_temp_webhook(channel, username, avatar_bytes=None):
    return await channel.create_webhook(name=username, avatar=avatar_bytes, reason="filter")

async def send_via_webhook_url(webhook_url, content, username, avatar_url):
    s = await get_session()
    payload = {
        "content": content,
        "username": username,
        "avatar_url": avatar_url,
        "allowed_mentions": {"parse": []}
    }
    for _ in range(5):
        async with s.post(f"{webhook_url}?wait=false", json=payload) as resp:
            if resp.status in (200, 204):
                return True
            elif resp.status == 429:
                retry_after = (await resp.json()).get("retry_after", 1)
                await asyncio.sleep(retry_after)
            else:
                return False
    return False

async def delete_webhook_by_url(webhook_url):
    s = await get_session()
    try:
        async with s.delete(webhook_url) as resp:
            return resp.status == 204
    except:
        return False

word_mappings = {
    "raid": "r4id",
    "raider": "r4ider",
    "raiding": "r4iding",
    "nuke": "n#ke",
    "nuker": "n#ker",
    "spam": "sp4m",
    "spammer": "sp4mmer",
    "flood": "fl00d",
    "flooder": "fl00der",
    "nuking": "n#king",
    "termed": "t3rmed",
    "term": "t3rm",
    "faggot": "f@gg0t",
    "nigger": "n1gg3r",
    "nigga": "n1gg@",
    "retard": "r3t@rd",
    "dyke": "dyk3",
    "coon": "c00n",
    "chink": "ch1nk",
    "gook": "g00k",
    "slant": "sl@nt",
    "paki": "p@k1",
    "towelhead": "t0w3lh34d",
    "sandnigger": "s@ndn1gg3r",
    "whitey": "wh1t3y",
    "cracker": "cr@ck3r",
    "honky": "h0nky",
    "fag": "f@g",
    "homo": "h0m0",
    "queer": "qu33r",
    "tranny": "tr@nny",
    "kike": "k1k3",
    "raghead": "r@gh34d",
    "spic": "sp1c",
    "wop": "w0p",
    "guinea": "gu1n3@",
    "beaner": "b34n3r",
    "muzzie": "muzz13",
    "retarded": "r3t@rd3d",
    "spaz": "sp@z",
    "cripple": "cr1ppl3",
    "tard": "t@rd",
    "derp": "d3rp",
    "whore": "wh0r3",
    "slut": "sl#t",
    "bitch": "b1tch",
    "cunt": "c#nt",
    "twat": "tw@t",
    "hoe": "h03",
    "skank": "sk@nk",
    "thot": "th0t",
}

def preserve_case(original, replacement):
    if not original or not replacement:
        return replacement
    if original.isupper():
        return replacement.upper()
    elif original.islower():
        return replacement.lower()
    elif original[0].isupper():
        return replacement[0].upper() + replacement[1:].lower()
    return replacement.lower()

def apply_word_filter(content):
    has_everyone = "@everyone" in content
    has_here = "@here" in content
    if has_everyone:
        content = content.replace("@everyone", "\x00EVERYONE\x00")
    if has_here:
        content = content.replace("@here", "\x00HERE\x00")

    trigger_found = False
    for word, censored in word_mappings.items():
        pattern = r'\b' + re.escape(word) + r'\b'
        def make_replacer(c):
            def replacer(m):
                return preserve_case(m.group(0), c)
            return replacer
        new_content = re.sub(pattern, make_replacer(censored), content, flags=re.IGNORECASE)
        if new_content != content:
            trigger_found = True
            content = new_content

    if has_everyone:
        content = content.replace("\x00EVERYONE\x00", "@everyone")
    if has_here:
        content = content.replace("\x00HERE\x00", "@here")
    return trigger_found, content


class WebhookSpamModal(Modal, title="Webhook Spammer"):
    webhook_url = TextInput(label="Webhook URL", placeholder="Enter webhook URL")
    message_content = TextInput(label="Message", placeholder="Enter the message", style=discord.TextStyle.paragraph)
    amount = TextInput(label="Amount", placeholder="Number of messages (1-10000)", default="100")
    delay = TextInput(label="Delay (seconds)", placeholder="Delay between messages", default="3")

    async def on_submit(self, interaction: discord.Interaction):
        try:
            amount = int(self.amount.value)
            amount = min(max(amount, 1), 10000)
        except:
            await interaction.response.send_message("Amount must be a number", ephemeral=True)
            return
        try:
            delay = float(self.delay.value)
            delay = max(delay, 0)
        except:
            await interaction.response.send_message("Delay must be a number", ephemeral=True)
            return

        await interaction.response.defer(ephemeral=True)
        status_msg = await interaction.followup.send(f"Starting to send **{amount}** messages...", ephemeral=True)
        s = await get_session()
        sent = 0
        start_time = time.time()

        for i in range(amount):
            success = False
            retries = 0
            while not success and retries < 5:
                try:
                    data = {"content": f"{self.message_content.value}\n\n{ft}"}
                    async with s.post(self.webhook_url.value, json=data) as resp:
                        if resp.status in (200, 204):
                            success = True
                            sent += 1
                        elif resp.status == 429:
                            retry_after = (await resp.json()).get("retry_after", 1)
                            await asyncio.sleep(retry_after)
                        else:
                            retries += 1
                            await asyncio.sleep(1)
                except:
                    retries += 1
                    await asyncio.sleep(1)

            if delay > 0 and i < amount - 1:
                await asyncio.sleep(delay)
            if (i + 1) % 10 == 0:
                await status_msg.edit(content=f"Progress: **{i+1}/{amount}** | Sent: **{sent}**")

        elapsed = time.time() - start_time
        embed = discord.Embed(
            title="Spam Complete",
            color=discord.Color.green(),
            description=f"**Results:**\n• Sent: **{sent}/{amount}**\n• Time: **{elapsed:.2f}s**"
        )
        embed.set_footer(text="Ossyra Raiding Inc.")
        await interaction.followup.send(embed=embed, ephemeral=True)


class WebhookInfoModal(Modal, title="Webhook Info"):
    webhook_url = TextInput(label="Webhook URL", placeholder="Enter webhook URL")

    async def on_submit(self, interaction: discord.Interaction):
        await interaction.response.defer(ephemeral=True)
        s = await get_session()
        url = self.webhook_url.value.strip()
        match = re.match(r"https://(?:canary\.|ptb\.)?discord(?:app)?\.com/api/webhooks/([0-9]+)/([\w-]+)", url)
        if not match:
            match = re.match(r"https://discord\.com/api/v\d+/webhooks/([0-9]+)/([\w-]+)", url)
        if not match:
            await interaction.followup.send("Invalid webhook URL format!", ephemeral=True)
            return
        webhook_id, webhook_token = match.group(1), match.group(2)
        api_url = f"https://discord.com/api/v10/webhooks/{webhook_id}/{webhook_token}"
        try:
            async with s.get(api_url) as resp:
                if resp.status == 200:
                    data = await resp.json()
                    embed = discord.Embed(title="Webhook Information", color=discord.Color.blue())
                    embed.add_field(name="Name", value=data.get('name', 'N/A'), inline=True)
                    embed.add_field(name="Channel ID", value=data.get('channel_id', 'N/A'), inline=True)
                    embed.add_field(name="Guild ID", value=data.get('guild_id', 'N/A'), inline=True)
                    embed.add_field(name="Has Avatar", value="Yes" if data.get('avatar') else "No", inline=True)
                    embed.add_field(name="Type", value=str(data.get('type', 'N/A')), inline=True)
                    token_val = data.get('token', 'N/A')
                    if token_val != 'N/A':
                        embed.add_field(name="Token", value=f"||{token_val[:15]}...||", inline=False)
                    embed.add_field(name="URL", value=f"[Click Here]({url})", inline=False)
                    avatar_hash = data.get('avatar')
                    if avatar_hash:
                        embed.set_thumbnail(url=f"https://cdn.discordapp.com/avatars/{webhook_id}/{avatar_hash}.png")
                    else:
                        embed.set_thumbnail(url=pspfp)
                    embed.set_footer(text="Ossyra Raiding Inc.")
                    await interaction.followup.send(embed=embed, ephemeral=True)
                else:
                    await interaction.followup.send(f"Failed to fetch webhook info. Status: {resp.status}", ephemeral=True)
        except Exception as e:
            await interaction.followup.send(f"Error: {str(e)}", ephemeral=True)


class DeleteWebhookModal(Modal, title="Delete Webhook"):
    webhook_url = TextInput(label="Webhook URL", placeholder="Enter webhook URL to delete")

    async def on_submit(self, interaction: discord.Interaction):
        await interaction.response.defer(ephemeral=True)
        try:
            s = await get_session()
            async with s.delete(self.webhook_url.value) as resp:
                if resp.status == 204:
                    await interaction.followup.send("Webhook successfully deleted!", ephemeral=True)
                else:
                    await interaction.followup.send(f"Failed to delete webhook. Status: {resp.status}", ephemeral=True)
        except Exception as e:
            await interaction.followup.send(f"Error: {str(e)}", ephemeral=True)


class WebhookSpamButton(Button):
    def __init__(self):
        super().__init__(label="sp4m a webhook :P", style=discord.ButtonStyle.primary, custom_id="persistent:spam_delay")

    async def callback(self, interaction: discord.Interaction):
        await interaction.response.send_modal(WebhookSpamModal())


class WebhookInfoButton(Button):
    def __init__(self):
        super().__init__(label="webhook info", style=discord.ButtonStyle.secondary, custom_id="persistent:webhook_info")

    async def callback(self, interaction: discord.Interaction):
        await interaction.response.send_modal(WebhookInfoModal())


class DeleteWebhookButton(Button):
    def __init__(self):
        super().__init__(label="del a webhook", style=discord.ButtonStyle.danger, custom_id="persistent:delete_webhook")

    async def callback(self, interaction: discord.Interaction):
        await interaction.response.send_modal(DeleteWebhookModal())


class CheckInView(View):
    def __init__(self, session_id, message=None):
        super().__init__(timeout=None)
        self.session_id = session_id
        self.message = message

    @discord.ui.button(label="Check In", style=discord.ButtonStyle.success, custom_id="persistent:check_in")
    async def check_in_button(self, interaction: discord.Interaction, button: Button):
        session = active_sessions.get(self.session_id)
        if not session:
            await interaction.response.send_message("expired <:exhausted:1469603776921997468>", ephemeral=True)
            return
        if session.get("unraidable"):
            await interaction.response.send_message("Server is not r4idable <:exhausted:1469603776921997468>", ephemeral=True)
            return
        if interaction.user.id in session["checked_in"]:
            await interaction.response.send_message("youre already checked in nigga <:exhausted:1469603776921997468>", ephemeral=True)
            return
        session["checked_in"].append(interaction.user.id)
        await self.message.edit(embed=self.create_embed(session))
        await interaction.response.send_message("ok i checked u in!! <:lilith_cheer:1493597665726955540>", ephemeral=True)

    @discord.ui.button(label="Mark as R4ided", style=discord.ButtonStyle.danger, custom_id="persistent:mark_raided")
    async def mark_raided_button(self, interaction: discord.Interaction, button: Button):
        session = active_sessions.get(self.session_id)
        if not session:
            await interaction.response.send_message("expired <:exhausted:1469603776921997468>", ephemeral=True)
            return
        if interaction.user.id != session["creator_id"] and not interaction.user.guild_permissions.administrator:
            await interaction.response.send_message("Only the session creator or admins can mark as r4ided.", ephemeral=True)
            return
        session["raided"] = True
        session["unraidable"] = False
        await self.message.edit(embed=self.create_embed(session))
        await interaction.response.send_message("Session marked as r4ided!", ephemeral=True)

    @discord.ui.button(label="Mark as Unr4idable", style=discord.ButtonStyle.secondary, custom_id="persistent:mark_unraidable")
    async def mark_unraidable_button(self, interaction: discord.Interaction, button: Button):
        session = active_sessions.get(self.session_id)
        if not session:
            await interaction.response.send_message("expired <:exhausted:1469603776921997468>", ephemeral=True)
            return
        if interaction.user.id != session["creator_id"] and not interaction.user.guild_permissions.administrator:
            await interaction.response.send_message("Only the session creator or admins can mark as unr4idable.", ephemeral=True)
            return
        session["unraidable"] = True
        session["raided"] = False
        await self.message.edit(embed=self.create_embed(session))
        await interaction.response.send_message("Session marked as unr4idable!", ephemeral=True)

    def create_embed(self, session):
        if session.get("unraidable"):
            embed = discord.Embed(
                title="",
                color=discord.Color.from_rgb(0, 0, 0),
                description="Server is not r4idable"
            )
            embed.set_footer(text="Ossyra Raiding Inc. - Trust us, with your raiding.")
            return embed
        
        user_mentions = [f"<@{uid}>" for uid in session["checked_in"]]
        user_list = "\n".join(user_mentions) if user_mentions else "No one checked in yet"
        raided_indicator = "**R4IDED**" if session["raided"] else "**SAFE**"
        user_count = len(session["checked_in"])
        embed = discord.Embed(
            title="R4ID SESSION",
            color=discord.Color.red() if session["raided"] else discord.Color.green(),
            description=(
                f"━━━━━━━━━━━━━━━━━━━━━━━━━━━\n"
                f"**Members Checked In:** `{user_count}`\n\n"
                f"{user_list}\n\n"
                f"━━━━━━━━━━━━━━━━━━━━━━━━━━━\n"
                f"**Status:** {raided_indicator}\n"
                f"━━━━━━━━━━━━━━━━━━━━━━━━━━━"
            )
        )
        embed.set_footer(text="Ossyra Raiding Inc. - Trust us, with your raiding.")
        embed.set_thumbnail(url=pspfp)
        return embed


class ToolsView(View):
    def __init__(self):
        super().__init__(timeout=None)
        self.add_item(WebhookSpamButton())
        self.add_item(WebhookInfoButton())
        self.add_item(DeleteWebhookButton())


@bot.event
async def on_ready():
    bot.add_view(ToolsView())
    persistent_views = get_all_persistent_views()
    for session_id, view_data in persistent_views.items():
        try:
            channel = bot.get_channel(view_data["channel_id"])
            if channel:
                try:
                    message = await channel.fetch_message(view_data["message_id"])
                    if session_id in active_sessions:
                        view = CheckInView(session_id, message)
                        await message.edit(view=view)
                        bot.add_view(view, message_id=view_data["message_id"])
                        print(f"[+] restored check-in view: {session_id}")
                except discord.NotFound:
                    remove_persistent_view(session_id)
                except Exception as e:
                    print(f"[-] failed to restore check-in view: {session_id}: {e}")
        except Exception as e:
            print(f"[-] error restoring view {session_id}: {e}")

    await bot.change_presence(activity=discord.Activity(type=discord.ActivityType.playing, name=">///< | Ossyra Raiding Inc."))
    print(f"[+] online as {bot.user}")
    print(f"[+] restored {len(persistent_views)} check-in views")
    print(f"[+] use !>.< for tools menu")
    await get_session()


@bot.event
async def on_member_join(member: discord.Member):
    if member.guild.id != gid:
        return
    channel = member.guild.get_channel(1504963819280273448)
    if not channel:
        return
    await channel.send(f"<@{member.id}> joined.")
    embed = discord.Embed(
        title="Ossyra Raiding Inc. — TRUST US WITH YOUR RAIDING!",
        description=(
            "**NEWER, BIGGER, BRIGHTER!**\n\n"
            "**Verify Here:** https://discord.com/channels/1469429583857062028/1469429585199497254/1474085834159292499\n"
            "**Read Rules:** https://discord.com/channels/1469429583857062028/1469429585199497254/1469568344947429510\n"
            "**Terms: https://ossyra.rynzen.uk/**\n\n"
            "**R4ider Here:** https://discord.com/channels/1469429583857062028/1469429587778998450/1473101246360719393\n"
            "-# **By using ossyra, you consent to everything stated in the rules, and agree to ossyra's terms.**"
        ),
        color=discord.Color.from_rgb(0, 0, 0)
    )
    embed.set_image(url="https://i.postimg.cc/y85qMXRC/poppy-playtime-poppy-playtime-chapter-4.gif")
    embed.set_footer(text="Ossyra Raiding Inc. — Trust Us With Your Raiding.")
    await channel.send(embed=embed)


@bot.event
async def on_member_update(before: discord.Member, after: discord.Member):
    if after.guild.id != gid:
        return
    
    # Simple check: does the member have the trigger role right now?
    if not any(role.id == vid for role in after.roles):
        return
    
    # Do they already have the target role?
    if any(role.id == rid for role in after.roles):
        return
    
    target_role = after.guild.get_role(rid)
    if not target_role:
        print(f"[-] target role {rid} not found")
        return
    
    if not after.guild.me.guild_permissions.manage_roles:
        print(f"[-] bot missing manage_roles permission")
        return
    
    if target_role >= after.guild.me.top_role:
        print(f"[-] role hierarchy issue: {target_role.name} >= {after.guild.me.top_role.name}")
        return
    
    try:
        await after.add_roles(target_role, reason="Auto-role assignment by Ossyra")
        print(f"[+] gave {target_role.name} to {after}")
    except Exception as e:
        print(f"[-] failed to give role: {e}")


@bot.event
async def on_message(message: discord.Message):
    if message.author.bot:
        return

    if message.guild and message.guild.id == gid:
        if message.channel.id == TCID:
            if "discord.gg/" in message.content or "discord.com/invite/" in message.content:
                session_id = str(message.id)
                active_sessions[session_id] = {
                    "creator_id": message.author.id,
                    "checked_in": [],
                    "raided": False,
                    "unraidable": False
                }
                view = CheckInView(session_id, None)
                embed = discord.Embed(
                    title=" R4ID SESSION ",
                    color=discord.Color.from_rgb(255, 255, 255),
                    description=(
                        f"━━━━━━━━━━━━━━━━━━━━━━━━━━━\n"
                        f"**users that checked in:** `0`\n\n"
                        f"no one yet\n\n"
                        f"━━━━━━━━━━━━━━━━━━━━━━━━━━━\n"
                        f"**Status:**  **r4idable**\n"
                        f"━━━━━━━━━━━━━━━━━━━━━━━━━━━"
                    )
                )
                embed.set_footer(text="Ossyra Raiding Inc. - Trust us, with your raiding.")
                embed.set_thumbnail(url=pspfp)
                sent_msg = await message.reply(embed=embed, view=view)
                view.message = sent_msg
                add_persistent_view(session_id, message.channel.id, sent_msg.id)
                bot.add_view(view, message_id=sent_msg.id)

        trigger_found, modified_content = apply_word_filter(message.content)

        if trigger_found:
            try:
                await message.delete()
            except:
                pass

            try:
                display_name = message.author.display_name
                avatar_bytes = await get_user_avatar_bytes(message.author)
                avatar_url = await get_user_avatar_url(message.author)

                webhook = await create_temp_webhook(message.channel, display_name, avatar_bytes)
                webhook_url = f"https://discord.com/api/webhooks/{webhook.id}/{webhook.token}"

                await send_via_webhook_url(webhook_url, modified_content, display_name, avatar_url)
                print(f"[+] webhook sent: {message.channel.name} / {display_name}")

                await delete_webhook_by_url(webhook_url)
                print(f"[+] deleted webhook {display_name}")
            except Exception as e:
                print(f"Webhook error in {message.channel.name}: {e}")
                try:
                    await message.channel.send(f"**{message.author.display_name}:** {modified_content}")
                except:
                    pass

    await bot.process_commands(message)


@bot.command(name=">.<")
async def tools_menu(ctx):
    embed = discord.Embed(
        title="Ossyra Tools Panel",
        description=(
            "**Select a tool below to get started:**\n\n"
            "Spam Webhook - Send messages with delay\n"
            "Webhook Info - Get detailed webhook information\n"
            "Delete Webhook - delete a webhook"
        ),
        color=discord.Color.red()
    )
    embed.set_footer(text="Ossyra Raiding Inc. - Trust us, with your raiding.")
    embed.set_thumbnail(url=pspfp)
    await ctx.send(embed=embed, view=ToolsView())
    print(f"Tools menu sent to {ctx.author}")


@bot.command()
async def ping(ctx):
    await ctx.send(f"Pong! Latency: {round(bot.latency * 1000)}ms")


@bot.command()
async def cleanup_views(ctx):
    if not ctx.author.guild_permissions.administrator:
        await ctx.send("You need administrator permissions to use this command.")
        return
    persistent_views = get_all_persistent_views()
    current_time = time.time()
    removed = 0
    for session_id, view_data in list(persistent_views.items()):
        if current_time - view_data["timestamp"] > 86400:
            remove_persistent_view(session_id)
            if session_id in active_sessions:
                del active_sessions[session_id]
            removed += 1
    await ctx.send(f"Cleaned up {removed} expired check-in views.")


@bot.event
async def on_member_remove(member):
    if member.guild.id != gid:
        return
    channel = member.guild.get_channel(1504963819280273448)
    if not channel:
        return
    await channel.send(f"<@{member.id}> left.")
    embed = discord.Embed(
        title="Ossyra Raiding Inc. — Support Team",
        description=(
            "**-Ossyra no longer needs your services-**\n\n"
            "Hope you had fun, but we are done with you, your run is over.\n"
            "We're finished, I'm not kidding! **Get the fuck out of my building.**\n"
            "**__GET THE FUCK OUT OF MY BUILDING!__**\n\n"
            "**Trust us, with your raiding. - Ossyra Raiding Inc.**"
        ),
        color=discord.Color.from_rgb(0, 0, 0)
    )
    embed.set_image(url=LV)
    await channel.send(embed=embed)


if __name__ == "__main__":
    bot.run(token)
