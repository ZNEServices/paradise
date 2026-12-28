import discord

from core.config import cfg
from core.defaults import defs
from data.cache import cache
from utils.embeds import make_embed
from utils.messaging import dm_user


class ChannelNameModal(discord.ui.Modal, title="set channel name"):
    name_input = discord.ui.TextInput(
        label="channel name",
        placeholder="ossyra-runs-this",
        max_length=100,
    )

    async def on_submit(self, interaction: discord.Interaction):
        user_config = cache.get_user_config(interaction.user.id)
        user_config["channel_name"] = self.name_input.value.lower()
        cache.set_user_config(interaction.user.id, user_config)
        embed = make_embed(
            title="config updated",
            description=f"channel name set to: {self.name_input.value.lower()}",
        )
        await interaction.response.send_message(embed=embed, ephemeral=True)
        await dm_user(interaction.user, embed)


class NukeMessageModal(discord.ui.Modal, title="set nuke message"):
    message_input = discord.ui.TextInput(
        label="nuke message",
        placeholder="@everyone impregnated by ossyra",
        style=discord.TextStyle.paragraph,
        max_length=2000,
    )

    async def on_submit(self, interaction: discord.Interaction):
        user_config = cache.get_user_config(interaction.user.id)
        user_config["nuke_message"] = self.message_input.value.lower()
        cache.set_user_config(interaction.user.id, user_config)
        embed = make_embed(
            title="config updated",
            description=f"nuke message set to: {self.message_input.value.lower()}",
        )
        await interaction.response.send_message(embed=embed, ephemeral=True)
        await dm_user(interaction.user, embed)


class ConfigView(discord.ui.View):
    def __init__(self, user_id):
        super().__init__(timeout=cfg.config_panel_timeout)
        self.user_id = user_id
        self.message = None

    async def interaction_check(self, interaction: discord.Interaction):
        return interaction.user.id == self.user_id

    async def on_timeout(self):
        if self.message:
            try:
                await self.message.delete()
            except Exception:
                pass

    @discord.ui.button(
        label="set channel name", style=discord.ButtonStyle.primary, row=0
    )
    async def channel_name_btn(
        self, interaction: discord.Interaction, button: discord.ui.Button
    ):
        await interaction.response.send_modal(ChannelNameModal())

    @discord.ui.button(
        label="set nuke message", style=discord.ButtonStyle.primary, row=0
    )
    async def nuke_message_btn(
        self, interaction: discord.Interaction, button: discord.ui.Button
    ):
        await interaction.response.send_modal(NukeMessageModal())

    @discord.ui.button(
        label="view current config", style=discord.ButtonStyle.secondary, row=1
    )
    async def view_config_btn(
        self, interaction: discord.Interaction, button: discord.ui.Button
    ):
        user_config = cache.get_user_config(self.user_id)
        ch_name = user_config.get("channel_name", defs.channel_name)
        nuke_msg = user_config.get("nuke_message", defs.nuke_message)
        embed = make_embed(
            title="current config",
            description=f"channel name: {ch_name}\nnuke message: {nuke_msg}",
        )
        await interaction.response.send_message(embed=embed, ephemeral=True)

    @discord.ui.button(
        label="reset to defaults", style=discord.ButtonStyle.danger, row=1
    )
    async def reset_btn(
        self, interaction: discord.Interaction, button: discord.ui.Button
    ):
        cache.set_user_config(interaction.user.id, {})
        embed = make_embed(
            title="config reset", description="all settings reset to defaults"
        )
        await interaction.response.send_message(embed=embed, ephemeral=True)
        await dm_user(interaction.user, embed)
