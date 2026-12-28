import discord
from discord.ext import commands
from discord.ui import View, Button, Modal, TextInput
import asyncio
import shlex
import os
import time
import re
import json
from datetime import datetime

intents = discord.Intents.all()

CONFIRM_BOT_ID = # put 1 of ur bots IDS here
CHECK_EMOJI = "" # if u want a check
ROLE_ID_ALLOWED_DM = # put a role id here if u want only people with that role to be able to use the dm command, otherwise put None
BLACKLIST_FILE = "blacklist.txt"
OSSYRA_IMAGE = "https://i.postimg.cc/Z0zyn59H/ossyra.gif"
PROTECTED_GIF = "https://i.postimg.cc/Y9K0f6fR/cat-blep.gif"
AUTHORIZED_ROLES = {
    role1,
    role2,
    role3
} # put role ids here that can use the commands, if u want everyone to be able to use them, put an empty set()

ALLOWED_CHANNEL_ID = channel id here # if you want the commands to only work in a specific channel, put the channel id here, otherwise put None
DM_COOLDOWN_SECONDS = 600  
dm_cooldowns = {}  

PROTECTED_ROLES = {
    role1,
    role2,
    role3
} # put role ids here that cannot be mass pinged, if you dont want that feature, put an empty set()

# Premium role IDs
PREMIUM_PLUS_ROLE = 1502005657384124447
PREMIUM_PLUS_PLUS_ROLE = 1502005656297934908

# Bypass cooldown role ID
BYPASS_COOLDOWN_ROLE = 1502005669019123896

# Admin panel file
ADMIN_PANEL_FILE = "admin_panel.json"
TOKENS_FILE = "tokens.txt"

# User premium data
premium_users = {}  # user_id: {"type": "plus" or "plusplus", "added_by": admin_id, "date": timestamp}
bypass_users = {}  # user_id: {"added_by": admin_id, "date": timestamp}

def load_premium_users():
    global premium_users, bypass_users
    if os.path.exists(ADMIN_PANEL_FILE):
        try:
            with open(ADMIN_PANEL_FILE, "r") as f:
                data = json.load(f)
                premium_users = data.get("premium_users", {})
                bypass_users = data.get("bypass_users", {})
        except:
            premium_users = {}
            bypass_users = {}
    else:
        premium_users = {}
        bypass_users = {}

def save_premium_users():
    data = {
        "premium_users": premium_users,
        "bypass_users": bypass_users
    }
    with open(ADMIN_PANEL_FILE, "w") as f:
        json.dump(data, f, indent=4)

def load_tokens():
    if not os.path.exists(TOKENS_FILE):
        return []
    with open(TOKENS_FILE, "r") as f:
        return [t.strip() for t in f if t.strip()]

def save_tokens(tokens):
    with open(TOKENS_FILE, "w") as f:
        for token in tokens:
            f.write(f"{token}\n")

def get_user_premium(user_id):
    user_id_str = str(user_id)
    if user_id_str in premium_users:
        return premium_users[user_id_str]["type"]
    return None

def has_bypass_cooldown(user_id):
    user_id_str = str(user_id)
    return user_id_str in bypass_users

def get_dm_config(user_id):
    premium_type = get_user_premium(user_id)
    if premium_type == "plusplus":
        return {"count": 100, "delay": 0}  # No delay
    elif premium_type == "plus":
        return {"count": 50, "delay": 0.5}
    else:
        return {"count": 25, "delay": 1.0}

def remove_mentions(text):
    """Remove @everyone and @here mentions from text"""
    text = re.sub(r'@everyone', '', text, flags=re.IGNORECASE)
    text = re.sub(r'@here', '', text, flags=re.IGNORECASE)
    text = re.sub(r'\s+', ' ', text).strip()
    return text

def load_blacklist():
    if not os.path.exists(BLACKLIST_FILE):
        return set()
    with open(BLACKLIST_FILE, "r") as f:
        return set(int(line.strip()) for line in f if line.strip().isdigit())

def save_blacklist(blacklist):
    with open(BLACKLIST_FILE, "w") as f:
        for uid in blacklist:
            f.write(f"{uid}\n")

class ConfirmView(View):
    def __init__(self, user, target_user, message_content, timeout=30):
        super().__init__(timeout=timeout)
        self.user = user
        self.target_user = target_user
        self.message_content = message_content
        self.value = None

    @discord.ui.button(label="yes", style=discord.ButtonStyle.green)
    async def yes(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.user:
            await interaction.response.send_message("ts isnt for u twin", ephemeral=True)
            return

        self.value = True
        self.stop()
        await interaction.response.edit_message(
            content=f"CONFIRMED: `{self.target_user}`.",
            view=None
        )

    @discord.ui.button(label="no", style=discord.ButtonStyle.red)
    async def no(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.user:
            await interaction.response.send_message("ts isnt for u twin", ephemeral=True)
            return

        self.value = False
        self.stop()
        await interaction.response.edit_message(
            content="okokok canceled :3",
            view=None
        )

class TokenModal(Modal):
    def __init__(self, action, token=None):
        super().__init__(title=f"{action} Bot Token")
        self.action = action
        self.token_to_remove = token
        
        if action == "Add":
            self.token_input = TextInput(
                label="Bot Token",
                placeholder="Enter the bot token...",
                style=discord.TextStyle.paragraph,
                required=True
            )
            self.add_item(self.token_input)
        elif action == "Remove":
            self.confirm_input = TextInput(
                label="Confirm Removal",
                placeholder="Type 'CONFIRM' to remove this token",
                style=discord.TextStyle.short,
                required=True
            )
            self.add_item(self.confirm_input)

    async def on_submit(self, interaction: discord.Interaction):
        if self.action == "Add":
            token = self.token_input.value.strip()
            tokens = load_tokens()
            if token not in tokens:
                tokens.append(token)
                save_tokens(tokens)
                embed = discord.Embed(
                    title="Token Added",
                    description=f"Successfully added token: `{token[:10]}...`",
                    color=0x00ff00
                )
                await interaction.response.send_message(embed=embed, ephemeral=True)
            else:
                embed = discord.Embed(
                    title="Error",
                    description="This token already exists!",
                    color=0xff0000
                )
                await interaction.response.send_message(embed=embed, ephemeral=True)
                
        elif self.action == "Remove":
            if self.confirm_input.value == "CONFIRM":
                tokens = load_tokens()
                if self.token_to_remove in tokens:
                    tokens.remove(self.token_to_remove)
                    save_tokens(tokens)
                    embed = discord.Embed(
                        title="Token Removed",
                        description=f"Successfully removed token: `{self.token_to_remove[:10]}...`",
                        color=0x00ff00
                    )
                    await interaction.response.send_message(embed=embed, ephemeral=True)
                else:
                    embed = discord.Embed(
                        title="Error",
                        description="Token not found!",
                        color=0xff0000
                    )
                    await interaction.response.send_message(embed=embed, ephemeral=True)
            else:
                embed = discord.Embed(
                    title="Cancelled",
                    description="Removal cancelled - confirmation text didn't match.",
                    color=0xff0000
                )
                await interaction.response.send_message(embed=embed, ephemeral=True)

class AdminPanelView(View):
    def __init__(self, admin_user):
        super().__init__(timeout=300)  # 5 minute timeout
        self.admin_user = admin_user
        
    @discord.ui.button(label="Add Token", style=discord.ButtonStyle.green, row=0)
    async def add_token(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("This panel isn't for you!", ephemeral=True)
            return
        await interaction.response.send_modal(TokenModal("Add"))
    
    @discord.ui.button(label="Remove Token", style=discord.ButtonStyle.red, row=0)
    async def remove_token(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("This panel isn't for you!", ephemeral=True)
            return
        
        tokens = load_tokens()
        if not tokens:
            embed = discord.Embed(
                title="No Tokens",
                description="There are no tokens to remove!",
                color=0xff0000
            )
            await interaction.response.send_message(embed=embed, ephemeral=True)
            return
        
        view = TokenListView(tokens, self.admin_user)
        embed = discord.Embed(
            title="Select Token to Remove",
            description="Choose a token from the list below to remove:",
            color=0x00ff00
        )
        await interaction.response.send_message(embed=embed, view=view, ephemeral=True)
    
    @discord.ui.button(label="Generate Invite", style=discord.ButtonStyle.blurple, row=0)
    async def generate_invite(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("This panel isn't for you!", ephemeral=True)
            return
        
        tokens = load_tokens()
        if not tokens:
            embed = discord.Embed(
                title="No Tokens",
                description="No bot tokens available to generate invites!",
                color=0xff0000
            )
            await interaction.response.send_message(embed=embed, ephemeral=True)
            return
        
        view = TokenInviteView(tokens, self.admin_user)
        embed = discord.Embed(
            title="Generate Invite",
            description="Select a bot to generate an invite link:",
            color=0x00ff00
        )
        await interaction.response.send_message(embed=embed, view=view, ephemeral=True)
    
    @discord.ui.button(label="Manage Premium", style=discord.ButtonStyle.blurple, row=1)
    async def manage_premium(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("This panel isn't for you!", ephemeral=True)
            return
        
        view = PremiumManageView(self.admin_user)
        embed = discord.Embed(
            title="Premium Management",
            description="Select an action:",
            color=0x9b59b6
        )
        await interaction.response.send_message(embed=embed, view=view, ephemeral=True)
    
    @discord.ui.button(label="Bypass Cooldown", style=discord.ButtonStyle.blurple, row=1)
    async def manage_bypass(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("This panel isn't for you!", ephemeral=True)
            return
        
        view = BypassManageView(self.admin_user)
        embed = discord.Embed(
            title="Bypass Cooldown Management",
            description="Manage users who can bypass the 10-minute DM cooldown:",
            color=0x3498db
        )
        await interaction.response.send_message(embed=embed, view=view, ephemeral=True)
    
    @discord.ui.button(label="View Stats", style=discord.ButtonStyle.gray, row=2)
    async def view_stats(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("This panel isn't for you!", ephemeral=True)
            return
        
        tokens = load_tokens()
        premium_plus = sum(1 for p in premium_users.values() if p["type"] == "plus")
        premium_plusplus = sum(1 for p in premium_users.values() if p["type"] == "plusplus")
        
        embed = discord.Embed(
            title="Admin Panel Statistics",
            color=0x00ff00
        )
        embed.add_field(name="Bot Tokens", value=str(len(tokens)), inline=True)
        embed.add_field(name="Premium+ Users", value=str(premium_plus), inline=True)
        embed.add_field(name="Premium++ Users", value=str(premium_plusplus), inline=True)
        embed.add_field(name="Bypass Cooldown Users", value=str(len(bypass_users)), inline=True)
        embed.add_field(name="Blacklisted Users", value=str(len(load_blacklist())), inline=True)
        embed.set_footer(text="Ossyra Raiding Inc. - Admin Panel")
        
        await interaction.response.send_message(embed=embed, ephemeral=True)
    
    @discord.ui.button(label="Close", style=discord.ButtonStyle.red, row=2)
    async def close_panel(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("This panel isn't for you!", ephemeral=True)
            return
        await interaction.response.edit_message(content="Panel closed.", view=None)

class TokenListView(View):
    def __init__(self, tokens, admin_user):
        super().__init__(timeout=60)
        self.tokens = tokens
        self.admin_user = admin_user
        self.add_items()
    
    def add_items(self):
        for i, token in enumerate(self.tokens[:10]):  # Max 10 buttons
            button = Button(label=f"Token {i+1}", style=discord.ButtonStyle.red, custom_id=f"token_{i}")
            button.callback = self.create_callback(token)
            self.add_item(button)
    
    def create_callback(self, token):
        async def callback(interaction: discord.Interaction):
            if interaction.user != self.admin_user:
                await interaction.response.send_message("This isn't for you!", ephemeral=True)
                return
            await interaction.response.send_modal(TokenModal("Remove", token))
        return callback

class TokenInviteView(View):
    def __init__(self, tokens, admin_user):
        super().__init__(timeout=60)
        self.tokens = tokens
        self.admin_user = admin_user
        self.add_items()
    
    def add_items(self):
        for i, token in enumerate(self.tokens[:10]):
            button = Button(label=f"Bot {i+1}", style=discord.ButtonStyle.blurple, custom_id=f"invite_{i}")
            button.callback = self.create_invite_callback(token)
            self.add_item(button)
    
    def create_invite_callback(self, token):
        async def callback(interaction: discord.Interaction):
            if interaction.user != self.admin_user:
                await interaction.response.send_message("This isn't for you!", ephemeral=True)
                return
            
            # Generate invite link
            client_id = None
            # Extract client ID from token (this is a simplified approach)
            # In practice, you'd need to fetch bot info via API
            parts = token.split('.')
            if len(parts) > 0 and parts[0].isdigit():
                client_id = parts[0]
            
            if client_id:
                invite_url = f"https://discord.com/oauth2/authorize?client_id={client_id}&permissions=8&scope=bot"
                embed = discord.Embed(
                    title="link",
                    description=f"[Click here to invite the bot]({invite_url})",
                    color=0x00ff00
                )
                embed.add_field(name="Client ID", value=client_id, inline=False)
                embed.add_field(name="Token Preview", value=f"`{token[:10]}...`", inline=False)
                await interaction.response.send_message(embed=embed, ephemeral=True)
            else:
                embed = discord.Embed(
                    title="errorzs",
                    description="couldnt make idk why",
                    color=0xff0000
                )
                await interaction.response.send_message(embed=embed, ephemeral=True)
        return callback

class PremiumAddModal(Modal):
    def __init__(self, premium_type, admin_user):
        super().__init__(title=f"Add Premium{'+' if premium_type == 'plus' else '++'}")
        self.premium_type = premium_type
        self.admin_user = admin_user
        
        self.user_id_input = TextInput(
            label="User ID",
            placeholder="Enter the user ID to add premium...",
            style=discord.TextStyle.short,
            required=True
        )
        self.add_item(self.user_id_input)

    async def on_submit(self, interaction: discord.Interaction):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("This isn't for you!", ephemeral=True)
            return
        
        try:
            user_id_int = int(self.user_id_input.value.strip())
            target_user = await interaction.client.fetch_user(user_id_int)
        except:
            await interaction.response.send_message("Invalid user ID!", ephemeral=True)
            return
        
        # Check if user already has premium
        user_id_str = str(user_id_int)
        if user_id_str in premium_users:
            await interaction.response.send_message(f"{target_user.mention} already has premium!", ephemeral=True)
            return
        
        # Add premium
        premium_users[user_id_str] = {
            "type": self.premium_type,
            "added_by": interaction.user.id,
            "date": time.time()
        }
        save_premium_users()
        
        # Try to add the role in the guild
        try:
            if interaction.guild:
                member = await interaction.guild.fetch_member(user_id_int)
                if member:
                    role_id = PREMIUM_PLUS_ROLE if self.premium_type == "plus" else PREMIUM_PLUS_PLUS_ROLE
                    role = interaction.guild.get_role(role_id)
                    if role:
                        await member.add_roles(role)
                        role_added = " (role added)"
                    else:
                        role_added = " (role not found)"
                else:
                    role_added = " (member not in server)"
            else:
                role_added = ""
        except:
            role_added = " (could not add role)"
        
        embed = discord.Embed(
            title="premium added",
            description=f"added **{self.premium_type.upper()}** premium to {target_user.mention}{role_added}",
            color=0x00ff00
        )
        embed.add_field(name="id", value=user_id_int, inline=True)
        embed.add_field(name="type:", value=f"**{self.premium_type.upper()}**", inline=True)
        embed.add_field(name="added by:", value=interaction.user.mention, inline=True)
        await interaction.response.send_message(embed=embed, ephemeral=True)

class PremiumRemoveModal(Modal):
    def __init__(self, admin_user):
        super().__init__(title="Remove Premium")
        self.admin_user = admin_user
        
        self.user_id_input = TextInput(
            label="User ID",
            placeholder="Enter the user ID to remove premium...",
            style=discord.TextStyle.short,
            required=True
        )
        self.add_item(self.user_id_input)

    async def on_submit(self, interaction: discord.Interaction):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("This isn't for you!", ephemeral=True)
            return
        
        try:
            user_id_int = int(self.user_id_input.value.strip())
            target_user = await interaction.client.fetch_user(user_id_int)
        except:
            await interaction.response.send_message("Invalid user ID!", ephemeral=True)
            return
        
        user_id_str = str(user_id_int)
        if user_id_str not in premium_users:
            await interaction.response.send_message(f"{target_user.mention} does not have premium!", ephemeral=True)
            return
        
        # Remove premium
        removed_type = premium_users[user_id_str]["type"]
        del premium_users[user_id_str]
        save_premium_users()
        
        # Try to remove roles
        try:
            if interaction.guild:
                member = await interaction.guild.fetch_member(user_id_int)
                if member:
                    role_plus = interaction.guild.get_role(PREMIUM_PLUS_ROLE)
                    role_plusplus = interaction.guild.get_role(PREMIUM_PLUS_PLUS_ROLE)
                    if role_plus:
                        await member.remove_roles(role_plus)
                    if role_plusplus:
                        await member.remove_roles(role_plusplus)
                    role_removed = " (roles removed)"
                else:
                    role_removed = " (member not in server)"
            else:
                role_removed = ""
        except:
            role_removed = " (could not remove roles)"
        
        embed = discord.Embed(
            title="premium removed",
            description=f"removed **{removed_type.upper()}** premium from {target_user.mention}{role_removed}",
            color=0xff0000
        )
        await interaction.response.send_message(embed=embed, ephemeral=True)

class PremiumManageView(View):
    def __init__(self, admin_user):
        super().__init__(timeout=60)
        self.admin_user = admin_user
    
    @discord.ui.button(label="Add Premium+", style=discord.ButtonStyle.green, row=0)
    async def add_premium_plus(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("This isn't for you!", ephemeral=True)
            return
        
        await interaction.response.send_modal(PremiumAddModal("plus", self.admin_user))
    
    @discord.ui.button(label="Add Premium++", style=discord.ButtonStyle.blurple, row=0)
    async def add_premium_plusplus(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("This isn't for you!", ephemeral=True)
            return
        
        await interaction.response.send_modal(PremiumAddModal("plusplus", self.admin_user))
    
    @discord.ui.button(label="Remove Premium", style=discord.ButtonStyle.red, row=0)
    async def remove_premium(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("This isn't for you!", ephemeral=True)
            return
        
        await interaction.response.send_modal(PremiumRemoveModal(self.admin_user))
    
    @discord.ui.button(label="List Premium Users", style=discord.ButtonStyle.gray, row=1)
    async def list_premium(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("This isn't for you!", ephemeral=True)
            return
        
        if not premium_users:
            embed = discord.Embed(
                title="premium list",
                description="No premium users",
                color=0xff0000
            )
            await interaction.response.send_message(embed=embed, ephemeral=True)
            return
        
        plus_users = []
        plusplus_users = []
        
        for user_id, data in premium_users.items():
            try:
                user = await interaction.client.fetch_user(int(user_id))
                username = user.name if user else f"User {user_id}"
            except:
                username = f"User {user_id}"
            
            if data["type"] == "plus":
                plus_users.append(f"• {username} (`{user_id}`)")
            else:
                plusplus_users.append(f"• {username} (`{user_id}`)")
        
        embed = discord.Embed(
            title="premium users list",
            color=0x9b59b6
        )
        
        if plus_users:
            embed.add_field(name="Premium+ Users", value="\n".join(plus_users[:15]), inline=False)
        if plusplus_users:
            embed.add_field(name="Premium++ Users", value="\n".join(plusplus_users[:15]), inline=False)
        
        await interaction.response.send_message(embed=embed, ephemeral=True)
    
    @discord.ui.button(label="Back", style=discord.ButtonStyle.secondary, row=1)
    async def back(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("This isn't for you!", ephemeral=True)
            return
        
        view = AdminPanelView(self.admin_user)
        embed = discord.Embed(
            title="admin panel",
            description="hi do:",
            color=0x00ff00
        )
        embed.add_field(name="add Token", value="add new bot tokens to the system", inline=False)
        embed.add_field(name="remove Token", value="remove bot tokens from the system", inline=False)
        embed.add_field(name="generate Invite", value="generate invite links from bot tokens", inline=False)
        embed.add_field(name="manage Premium", value="add or remove premium users", inline=False)
        embed.add_field(name="bypass Cooldown", value="manage users who bypass the 10-min cooldown", inline=False)
        embed.add_field(name="view stats", value="view system statistics", inline=False)
        await interaction.response.edit_message(embed=embed, view=view)

class BypassAddModal(Modal):
    def __init__(self, admin_user):
        super().__init__(title="Add Bypass Cooldown")
        self.admin_user = admin_user
        
        self.user_id_input = TextInput(
            label="User ID",
            placeholder="Enter the user ID to add bypass...",
            style=discord.TextStyle.short,
            required=True
        )
        self.add_item(self.user_id_input)

    async def on_submit(self, interaction: discord.Interaction):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("This isn't for you!", ephemeral=True)
            return
        
        try:
            user_id_int = int(self.user_id_input.value.strip())
            target_user = await interaction.client.fetch_user(user_id_int)
        except:
            await interaction.response.send_message("Invalid user ID!", ephemeral=True)
            return
        
        user_id_str = str(user_id_int)
        if user_id_str in bypass_users:
            await interaction.response.send_message(f"{target_user.mention} already has bypass cooldown!", ephemeral=True)
            return
        
        # Add bypass
        bypass_users[user_id_str] = {
            "added_by": interaction.user.id,
            "date": time.time()
        }
        save_premium_users()
        
        # Try to add the role in the guild
        try:
            if interaction.guild:
                member = await interaction.guild.fetch_member(user_id_int)
                if member:
                    role = interaction.guild.get_role(BYPASS_COOLDOWN_ROLE)
                    if role:
                        await member.add_roles(role)
                        role_added = " (role added)"
                    else:
                        role_added = " (role not found)"
                else:
                    role_added = " (member not in server)"
            else:
                role_added = ""
        except:
            role_added = " (could not add role)"
        
        embed = discord.Embed(
            title="bypass cooldown added",
            description=f"added bypass cooldown to {target_user.mention}{role_added}\nhave fun",
            color=0x00ff00
        )
        embed.add_field(name="User ID", value=user_id_int, inline=True)
        embed.add_field(name="Added by", value=interaction.user.mention, inline=True)
        await interaction.response.send_message(embed=embed, ephemeral=True)

class BypassRemoveModal(Modal):
    def __init__(self, admin_user):
        super().__init__(title="Remove Bypass Cooldown")
        self.admin_user = admin_user
        
        self.user_id_input = TextInput(
            label="User ID",
            placeholder="Enter the user ID to remove bypass...",
            style=discord.TextStyle.short,
            required=True
        )
        self.add_item(self.user_id_input)

    async def on_submit(self, interaction: discord.Interaction):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("This isn't for you!", ephemeral=True)
            return
        
        try:
            user_id_int = int(self.user_id_input.value.strip())
            target_user = await interaction.client.fetch_user(user_id_int)
        except:
            await interaction.response.send_message("Invalid user ID!", ephemeral=True)
            return
        
        user_id_str = str(user_id_int)
        if user_id_str not in bypass_users:
            await interaction.response.send_message(f"{target_user.mention} does not have bypass cooldown!", ephemeral=True)
            return
        
        # Remove bypass
        del bypass_users[user_id_str]
        save_premium_users()
        
        # Try to remove the role
        try:
            if interaction.guild:
                member = await interaction.guild.fetch_member(user_id_int)
                if member:
                    role = interaction.guild.get_role(BYPASS_COOLDOWN_ROLE)
                    if role:
                        await member.remove_roles(role)
                        role_removed = " (role removed)"
                    else:
                        role_removed = " (role not found)"
                else:
                    role_removed = " (member not in server)"
            else:
                role_removed = ""
        except:
            role_removed = " (could not remove role)"

        embed = discord.Embed(
            title="Bypass Cooldown Removed",
            description=f"Removed bypass cooldown from {target_user.mention}{role_removed}",
            color=0xff0000
        )
        await interaction.response.send_message(embed=embed, ephemeral=True)

class BypassManageView(View):
    def __init__(self, admin_user):
        super().__init__(timeout=60)
        self.admin_user = admin_user
    
    @discord.ui.button(label="add a bypass user", style=discord.ButtonStyle.green, row=0)
    async def add_bypass(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("no", ephemeral=True)
            return
        
        await interaction.response.send_modal(BypassAddModal(self.admin_user))
    
    @discord.ui.button(label="remove a bypass user", style=discord.ButtonStyle.red, row=0)
    async def remove_bypass(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("This isn't for you!", ephemeral=True)
            return
        
        await interaction.response.send_modal(BypassRemoveModal(self.admin_user))
    
    @discord.ui.button(label="list bypass users", style=discord.ButtonStyle.gray, row=1)
    async def list_bypass(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("not for u", ephemeral=True)
            return
        
        if not bypass_users:
            embed = discord.Embed(
                title="bypass users",
                description="userid",
                color=0xff0000
            )
            await interaction.response.send_message(embed=embed, ephemeral=True)
            return
        
        bypass_list = []
        for user_id, data in bypass_users.items():
            try:
                user = await interaction.client.fetch_user(int(user_id))
                username = user.name if user else f"User {user_id}"
            except:
                username = f"User {user_id}"
            
            bypass_list.append(f"• {username} (`{user_id}`) - added by <@{data['added_by']}>")
        
        embed = discord.Embed(
            title="bypass cooldown users",
            description="users:",
            color=0x3498db
        )
        
        # Split into multiple fields if needed
        chunk_size = 15
        for i in range(0, len(bypass_list), chunk_size):
            chunk = bypass_list[i:i+chunk_size]
            embed.add_field(name=f"Users {i+1}-{i+len(chunk)}", value="\n".join(chunk), inline=False)
        
        await interaction.response.send_message(embed=embed, ephemeral=True)
    
    @discord.ui.button(label="Back", style=discord.ButtonStyle.secondary, row=1)
    async def back(self, interaction: discord.Interaction, button: Button):
        if interaction.user != self.admin_user:
            await interaction.response.send_message("no", ephemeral=True)
            return
        
        view = AdminPanelView(self.admin_user)
        embed = discord.Embed(
            title="admin panel",
            description="ok",
            color=0x00ff00
        )
        embed.add_field(name="add Token", value="add new bot tokens to the system", inline=False)
        embed.add_field(name="remove Token", value="remove bot tokens from the system", inline=False)
        embed.add_field(name="generate Invite", value="generate invite links from bot tokens", inline=False)
        embed.add_field(name="manage Premium", value="add or remove premium users", inline=False)
        embed.add_field(name="bypass Cooldown", value="manage users who bypass the 10-min cooldown", inline=False)
        embed.add_field(name="view stats", value="view system statistics", inline=False)
        await interaction.response.edit_message(embed=embed, view=view)

async def start_bot(token):
    bot = commands.Bot(command_prefix='d-', intents=intents)
    
    # Load premium data for this bot instance
    load_premium_users()

    @bot.event
    async def on_ready():
        print(f"[ONLINE] {bot.user} is online.")
        activity = discord.Game(
            name="Ossyra Raiding Inc. - Trust us, with your dm flooding."
        )
        await bot.change_presence(
            status=discord.Status.online,
            activity=activity
        )

    def check_channel(ctx):
        return ctx.channel.id == ALLOWED_CHANNEL_ID

    @bot.command()
    async def ap(ctx, action: str = None, subaction: str = None, user_id: str = None, role_num: str = None):
        """Admin Panel Command - os:ap open, premium add <user> <1/2>"""
        if bot.user.id != CONFIRM_BOT_ID:
            return
        
        # Check if user has authorized role
        if not any(role.id in AUTHORIZED_ROLES for role in ctx.author.roles):
            await ctx.send("You don't have permission to use the admin panel!")
            return
        
        if action is None or action.lower() == "open":
            # Open the admin panel
            view = AdminPanelView(ctx.author)
            embed = discord.Embed(
                title="admin panel",
                description="hi do:",
                color=0x00ff00
            )
            embed.add_field(name="add Token", value="add new bot tokens to the system", inline=False)
            embed.add_field(name="remove Token", value="remove bot tokens from the system", inline=False)
            embed.add_field(name="generate Invite", value="generate invite links from bot tokens", inline=False)
            embed.add_field(name="manage Premium", value="add or remove premium users", inline=False)
            embed.add_field(name="bypass Cooldown", value="manage users who bypass the 10-min cooldown", inline=False)
            embed.add_field(name="view stats", value="view system statistics", inline=False)
            await ctx.send(embed=embed, view=view)
            
        elif action.lower() == "premium":
            if subaction and subaction.lower() == "add":
                if not user_id or not role_num:
                    await ctx.send("Usage: `os:ap premium add <userid> 1` or `os:ap premium add <userid> 2`")
                    return
                
                try:
                    user_id_int = int(user_id)
                    target_user = await bot.fetch_user(user_id_int)
                except:
                    await ctx.send("Invalid user ID!")
                    return
                
                if role_num == "1":
                    premium_type = "plus"
                elif role_num == "2":
                    premium_type = "plusplus"
                else:
                    await ctx.send("Use `1` for DM Flooder+ or `2` for DM Flooder++")
                    return
                
                # Check if user already has premium
                user_id_str = str(user_id_int)
                if user_id_str in premium_users:
                    await ctx.send(f"{target_user.mention} already has premium! Use `os:ap premium remove {user_id}` first.")
                    return
                
                # Add premium
                premium_users[user_id_str] = {
                    "type": premium_type,
                    "added_by": ctx.author.id,
                    "date": time.time()
                }
                save_premium_users()
                
                # Try to add the role in the guild
                try:
                    if ctx.guild:
                        member = await ctx.guild.fetch_member(user_id_int)
                        if member:
                            role_id = PREMIUM_PLUS_ROLE if premium_type == "plus" else PREMIUM_PLUS_PLUS_ROLE
                            role = ctx.guild.get_role(role_id)
                            if role:
                                await member.add_roles(role)
                                role_added = " (role added)"
                            else:
                                role_added = " (role not found)"
                        else:
                            role_added = " (member not in server)"
                    else:
                        role_added = ""
                except:
                    role_added = " (could not add role)"
                
                embed = discord.Embed(
                    title="premium added",
                    description=f"added **{premium_type.upper()}** premium to {target_user.mention}{role_added}",
                    color=0x00ff00
                )
                embed.add_field(name="id", value=user_id_int, inline=True)
                embed.add_field(name="type:", value=f"**{premium_type.upper()}**", inline=True)
                embed.add_field(name="added by:", value=ctx.author.mention, inline=True)
                await ctx.send(embed=embed)
                
            elif subaction and subaction.lower() == "remove":
                if not user_id:
                    await ctx.send("Usage: `os:ap premium remove <userid>`")
                    return
                
                try:
                    user_id_int = int(user_id)
                    target_user = await bot.fetch_user(user_id_int)
                except:
                    await ctx.send("Invalid user ID!")
                    return
                
                user_id_str = str(user_id_int)
                if user_id_str not in premium_users:
                    await ctx.send(f"{target_user.mention} does not have premium!")
                    return
                
                # Remove premium
                removed_type = premium_users[user_id_str]["type"]
                del premium_users[user_id_str]
                save_premium_users()
                
                # Try to remove roles
                try:
                    if ctx.guild:
                        member = await ctx.guild.fetch_member(user_id_int)
                        if member:
                            role_plus = ctx.guild.get_role(PREMIUM_PLUS_ROLE)
                            role_plusplus = ctx.guild.get_role(PREMIUM_PLUS_PLUS_ROLE)
                            if role_plus:
                                await member.remove_roles(role_plus)
                            if role_plusplus:
                                await member.remove_roles(role_plusplus)
                            role_removed = " (roles removed)"
                        else:
                            role_removed = " (member not in server)"
                    else:
                        role_removed = ""
                except:
                    role_removed = " (could not remove roles)"
                
                embed = discord.Embed(
                    title="premium removed",
                    description=f"removed **{removed_type.upper()}** premium from {target_user.mention}{role_removed}",
                    color=0xff0000
                )
                await ctx.send(embed=embed)
            
            else:
                await ctx.send("Usage: `os:ap premium add <userid> 1/2` or `os:ap premium remove <userid>`")
                return
            
        elif action.lower() == "bypass":
            if not subaction:
                await ctx.send("usage: `d-ap bypass add <userid>` or `os:ap bypass remove <userid>`")
                return
            
            if not user_id:
                await ctx.send("give userid idiot")
                return
            
            try:
                user_id_int = int(user_id)
                target_user = await bot.fetch_user(user_id_int)
            except:
                await ctx.send("Invalid user ID!")
                return
            
            user_id_str = str(user_id_int)
            
            if subaction.lower() == "add":
                if user_id_str in bypass_users:
                    await ctx.send(f"{target_user.mention} already has bypass cooldown!")
                    return
                
                # Add bypass
                bypass_users[user_id_str] = {
                    "added_by": ctx.author.id,
                    "date": time.time()
                }
                save_premium_users()
                
                # Try to add the role in the guild
                try:
                    if ctx.guild:
                        member = await ctx.guild.fetch_member(user_id_int)
                        if member:
                            role = ctx.guild.get_role(BYPASS_COOLDOWN_ROLE)
                            if role:
                                await member.add_roles(role)
                                role_added = " (role added)"
                            else:
                                role_added = " (role not found)"
                        else:
                            role_added = " (member not in server)"
                    else:
                        role_added = ""
                except:
                    role_added = " (could not add role)"
                
                embed = discord.Embed(
                    title="bypass cooldown added",
                    description=f"added bypass cooldown to {target_user.mention}{role_added}\nhave fun",
                    color=0x00ff00
                )
                embed.add_field(name="User ID", value=user_id_int, inline=True)
                embed.add_field(name="Added by", value=ctx.author.mention, inline=True)
                await ctx.send(embed=embed)
                
            elif subaction.lower() == "remove":
                if user_id_str not in bypass_users:
                    await ctx.send(f"{target_user.mention} does not have bypass cooldown!")
                    return
                
                # Remove bypass
                del bypass_users[user_id_str]
                save_premium_users()
                
                # Try to remove the role
                try:
                    if ctx.guild:
                        member = await ctx.guild.fetch_member(user_id_int)
                        if member:
                            role = ctx.guild.get_role(BYPASS_COOLDOWN_ROLE)
                            if role:
                                await member.remove_roles(role)
                                role_removed = " (role removed)"
                            else:
                                role_removed = " (role not found)"
                        else:
                            role_removed = " (member not in server)"
                    else:
                        role_removed = ""
                except:
                    role_removed = " (could not remove role)"
                
                embed = discord.Embed(
                    title="Bypass Cooldown Removed",
                    description=f"Removed bypass cooldown from {target_user.mention}{role_removed}",
                    color=0xff0000
                )
                await ctx.send(embed=embed)
            
            else:
                await ctx.send("Invalid subaction! Use `add` or `remove`")

    @bot.command()
    async def bl(ctx, user_id: int):
        if bot.user.id != CONFIRM_BOT_ID:
            return
        if not check_channel(ctx):
            await ctx.send(f"use this in <#{ALLOWED_CHANNEL_ID}>")
            return
        if not any(role.id in AUTHORIZED_ROLES for role in ctx.author.roles):
            await ctx.send("you dont have the authorized role \n\n please [verify](https://discord.com/channels/1491935680689868973/1495983578230820974/1499843986314104842) to use.")
            return

        blacklist = load_blacklist()

        try:
            target = await ctx.guild.fetch_member(user_id)
        except:
            target = None

        if target and any(r.id in AUTHORIZED_ROLES for r in target.roles):
            embed = discord.Embed(
                description=f"<@{user_id}> is protected u dumbass ...",
                color=0x000000
            )
            embed.set_thumbnail(url=OSSYRA_IMAGE)
            embed.set_footer(text="Ossyra Raiding Inc. - Trust us, with your dm fl00ding.")
            await ctx.send(embed=embed)
            return

        if user_id in blacklist:
            embed = discord.Embed(
                description=f"<@{user_id}> IS ALREADY BLACKLISTED DUM DUM",
                color=0x000000
            )
            embed.set_thumbnail(url=OSSYRA_IMAGE)
            embed.set_footer(text="Ossyra Raiding Inc. - Trust us, with your dm fl00ding.")
            await ctx.send(embed=embed)
            return

        blacklist.add(user_id)
        save_blacklist(blacklist)

        embed = discord.Embed(
            description=f"<@{user_id}> was blacklisted - YAYAY",
            color=0x000000
        )
        embed.set_thumbnail(url=OSSYRA_IMAGE)
        embed.set_footer(text="Ossyra Raiding Inc. - Trust us, with your dm fl00ding.")
        await ctx.send(embed=embed)

    @bot.command()
    async def unbl(ctx, user_id: int):
        if bot.user.id != CONFIRM_BOT_ID:
            return
        if not check_channel(ctx):
            await ctx.send(f"use this in <#{ALLOWED_CHANNEL_ID}>")
            return
        if not any(role.id in AUTHORIZED_ROLES for role in ctx.author.roles):
            await ctx.send("U DONT HAVE PERMS FUCK OFF")
            return

        blacklist = load_blacklist()

        try:
            target = await ctx.guild.fetch_member(user_id)
        except:
            target = None

        if target and any(r.id in AUTHORIZED_ROLES for r in target.roles):
            embed = discord.Embed(
                description=f"cannot unbl <@{user_id}> bc protected role, srry tits :P.",
                color=0x000000
            )
            embed.set_thumbnail(url=OSSYRA_IMAGE)
            embed.set_footer(text="Ossyra Raiding Inc. - Trust us, with your dm fl00ding.")
            await ctx.send(embed=embed)
            return

        if user_id not in blacklist:
            embed = discord.Embed(
                description=f"<@{user_id}> ISNT BLACKLISTEDDDDDD",
                color=0x000000
            )
            embed.set_thumbnail(url=OSSYRA_IMAGE)
            embed.set_footer(text="Ossyra Raiding Inc. - Trust us, with your dm fl00ding.")
            await ctx.send(embed=embed)
            return

        blacklist.remove(user_id)
        save_blacklist(blacklist)

        embed = discord.Embed(
            description=f"<@{user_id}> is not blacklisted anymore have fun :3",
            color=0x000000
        )
        embed.set_thumbnail(url=OSSYRA_IMAGE)
        embed.set_footer(text="Ossyra Raiding Inc. - Trust us, with your dm fl00ding.")
        await ctx.send(embed=embed)

    @bot.command()
    async def dm(ctx, user_identifier: str, *, message):
        if bot.user.id != CONFIRM_BOT_ID:
            return
        if not check_channel(ctx):
            await ctx.send(f"use this in <#{ALLOWED_CHANNEL_ID}>")
            return

        # Check if user has bypass cooldown
        has_bypass = has_bypass_cooldown(ctx.author.id)
        
        if not has_bypass:
            now = time.time()
            last_used = dm_cooldowns.get(ctx.author.id, 0)
            remaining = DM_COOLDOWN_SECONDS - (now - last_used)

            if remaining > 0:
                await ctx.send(f"WAIT {int(remaining)} SECONDS BEFORE USING THIS AGAIN.")
                return

        blacklist = load_blacklist()

        if ctx.author.id in blacklist:
            await ctx.send("YOURE BLACKLISTED FUCK OFF")
            return

        if not isinstance(ctx.author, discord.Member):
            await ctx.send("only use it in a server smartass")
            return

        if not any(role.id == ROLE_ID_ALLOWED_DM for role in ctx.author.roles):
            await ctx.send("YOU DONT HAVE PERMS TO USE HAHAHAHAHHA IMAGINEEEE")
            return

        message = remove_mentions(message)

        user = None

        if user_identifier.isdigit():
            try:
                user = await ctx.guild.fetch_member(int(user_identifier))
            except:
                await ctx.send("**__Target isn't found, make sure they r in the server, and they verified:P __**")
                return
        else:
            if "#" in user_identifier:
                name, discriminator = user_identifier.split("#")
                for member in ctx.guild.members:
                    if member.name == name and member.discriminator == discriminator:
                        user = member
                        break
                if not user:
                    await ctx.send("what.. its like he doest exist! (couldnt fucking find the user jackass)")
                    return
            else:
                await ctx.send("pings dont work sorryyyyy")
                return

        if any(role.id in PROTECTED_ROLES for role in user.roles):
            embed = discord.Embed(
                title="NO.",
                description=f"You cannot DM flood {user.mention} because they have a protected role.",
                color=0x000000
            )
            embed.set_image(url=PROTECTED_GIF)
            embed.set_footer(text="Ossyra Raiding Inc. - Trust us, with your dm fl00ding.")
            await ctx.send(embed=embed)
            return

        if not message:
            await ctx.send("Cannot send empty message (after removing @everyone/@here)")
            return

        # Get premium config
        config = get_dm_config(ctx.author.id)
        flood_count = config["count"]
        flood_delay = config["delay"]
        
        # Show premium info
        premium_type = get_user_premium(ctx.author.id)
        premium_text = ""
        if premium_type == "plus":
            premium_text = f"\n**prem+ active:** {flood_count} messages with {flood_delay}s delay"
        elif premium_type == "plusplus":
            premium_text = f"\n**prem++ active:** {flood_count} messages with 0 delay"
        else:
            premium_text = f"\n**regular user:** {flood_count} messages with {flood_delay}s delay"
        
        # Show bypass info if applicable
        if has_bypass:
            premium_text += f"\n**bypass active:** No cooldown on this command"

        view = ConfirmView(ctx.author, user, message)
        confirm_msg = await ctx.send(
            embed=discord.Embed(
                title="DM Flood Confirmation",
                description=f"Are you sure you want to dm flood {user.mention}?{premium_text}",
                color=0x000000
            ).set_thumbnail(url=OSSYRA_IMAGE).set_footer(text="Ossyra Raiding Inc. - Trust us, with your dm fl00ding."),
            view=view
        )

        await view.wait()

        if view.value is None:
            await ctx.send("NO RESPONSE, CANCELLED :<")
            return

        if view.value is False:
            return

        # Only set cooldown if user doesn't have bypass
        if not has_bypass:
            dm_cooldowns[ctx.author.id] = time.time()

        safe_message = message.replace('"', '\\"')
        broadcast_content = f'!start_flood {user.id} "{safe_message}" {flood_count} {ctx.author.id} {flood_delay}'
        broadcast = await ctx.send(broadcast_content)

        await confirm_msg.delete()
        await broadcast.delete()

        await ctx.send(
            embed=discord.Embed(
                title="OKI WERE DOING IT NOW!!",
                description=f">>> **Requester:** {ctx.author.mention}\n\n**Target:** {user.mention}\n\n**Message:** {message}\n\n**Amount:** {flood_count} messages{premium_text}",
                color=0x000000
            ).set_thumbnail(url=OSSYRA_IMAGE).set_footer(text="Ossyra Raiding Inc.")
        )

    @bot.command()
    async def rcd(ctx, user: discord.Member = None):
        if bot.user.id != CONFIRM_BOT_ID:
            return
        if not check_channel(ctx):
            await ctx.send(f"use this in <#{ALLOWED_CHANNEL_ID}>")
            return
        if not any(role.id in AUTHORIZED_ROLES for role in ctx.author.roles):
            await ctx.send("YOU DONT HAVE THE AUTHORIZED ROLE OMGMGMGMGMMGMGMGMGMGMGMG")
            return

        target_user = user or ctx.author

        if target_user.id in dm_cooldowns:
            del dm_cooldowns[target_user.id]
            await ctx.send(f"Cooldown removed for {target_user.mention}.")
        else:
            await ctx.send(f"{target_user.mention} has no cooldown active.")

    @bot.command()
    async def react(ctx, msgid: int, emoji: str):
        if bot.user.id != CONFIRM_BOT_ID:
            return
        if not any(role.id in AUTHORIZED_ROLES for role in ctx.author.roles):
            await ctx.send("YOU DONT HAVE THE AUTHORIZED ROLE OMGMGMGMGMMGMGMGMGMGMGMG")
            return

        try:
            message = await ctx.channel.fetch_message(msgid)
            await message.add_reaction(emoji)
            
            embed = discord.Embed(
                description=f"Added reaction `{emoji}` to [message]({message.jump_url})",
                color=0x00ff00
            )
            embed.set_thumbnail(url=OSSYRA_IMAGE)
            embed.set_footer(text="Ossyra Raiding Inc. - Reacting to messages since forever")
            await ctx.send(embed=embed)
            
        except discord.NotFound:
            await ctx.send("not found")
        except discord.Forbidden:
            await ctx.send("no perms to do that")
        except discord.HTTPException as e:
            await ctx.send(f"error: {e}")
        except Exception as e:
            await ctx.send(f"an error occurred: {e}")

    @bot.event
    async def on_message(message):
        if message.author.bot and message.author.id != CONFIRM_BOT_ID:
            return
        if message.author.id != CONFIRM_BOT_ID:
            await bot.process_commands(message)
            return

        if message.content.startswith("!start_flood"):
            try:
                parts = shlex.split(message.content)
                user_id = int(parts[1])
                flood_msg = parts[2]
                count = int(parts[3])
                delay = float(parts[5]) if len(parts) > 5 else 1.0
            except:
                return

            try:
                target = await bot.fetch_user(user_id)
            except:
                return

            for i in range(count):
                try:
                    await target.send(flood_msg)
                    if delay > 0:
                        await asyncio.sleep(delay)
                except discord.HTTPException:
                    await asyncio.sleep(2)
                except:
                    break

            try:
                await message.delete()
            except:
                pass

        await bot.process_commands(message)

    try:
        await bot.start(token)
    except discord.LoginFailure:
        print(f"[INVALID TOKEN] {token[:10]}")
    except Exception as e:
        print(f"[ERROR] {token[:10]}: {e}")

async def main():
    load_premium_users()
    
    try:
        with open("tokens.txt") as f:
            tokens = [t.strip() for t in f if t.strip()]

        tasks = []
        for i, t in enumerate(tokens):
            print(f"[{i+1}] Launching bot {t[:10]}...")
            tasks.append(asyncio.create_task(start_bot(t)))
            await asyncio.sleep(0.5)

        await asyncio.gather(*tasks)
    except FileNotFoundError:
        print("[ERROR] tokens.txt file not found.")
    except Exception as e:
        print(f"[ERROR] {e}")

if __name__ == "__main__":
    asyncio.run(main())

    os