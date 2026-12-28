# static bot configuration
# rest of the code is in defaults.py for better organization
import os


class _Config:
    _base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

    # bot core
    prefix = "+"
    token = "bot token here"

    # embed footer for all messages
    footer_text = "zfWEAfFsdf"

    # permanent whitelisted guild ids (cannot be removed)
    default_whitelist_guilds = [1491935680689868973, 1466069724017332255]

    # admin permissions
    admin_role_id = 
    admin_guild_id = 

    # timing
    auto_delete_delay = 3
    config_panel_timeout = 60

    # cooldowns (seconds)
    kill_cooldown = 300
    default_cooldown = 15

    # aiohttp - EXTREME CONCURRENT MODE
    max_connections = 0        # Unlimited connections
    request_timeout = 3        # Very fast timeout
    session_count = 10         # Heavy load distribution
    flood_batch_size = 9999    # Effectively unused (flood is fully concurrent now)

    # persistence paths
    storage_dir = os.path.join(_base_dir, "storage")
    whitelist_file = os.path.join(storage_dir, "whitelist.json")
    user_configs_file = os.path.join(storage_dir, "user_configs.json")


cfg = _Config()
