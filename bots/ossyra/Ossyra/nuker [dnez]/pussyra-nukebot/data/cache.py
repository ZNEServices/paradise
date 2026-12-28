import json
import os

from core.config import cfg


class Cache:
    def __init__(self):
        self._whitelist = set()
        self._user_configs = {}
        self._load()

    def _ensure_data_dir(self):
        os.makedirs(cfg.storage_dir, exist_ok=True)

    def _load(self):
        self._ensure_data_dir()
        if os.path.exists(cfg.whitelist_file):
            with open(cfg.whitelist_file, "r") as f:
                self._whitelist = set(json.load(f))
        for gid in cfg.default_whitelist_guilds:
            self._whitelist.add(gid)
        self._save_whitelist()
        if os.path.exists(cfg.user_configs_file):
            with open(cfg.user_configs_file, "r") as f:
                self._user_configs = json.load(f)

    def _save_whitelist(self):
        self._ensure_data_dir()
        with open(cfg.whitelist_file, "w") as f:
            json.dump(list(self._whitelist), f)

    def _save_user_configs(self):
        self._ensure_data_dir()
        with open(cfg.user_configs_file, "w") as f:
            json.dump(self._user_configs, f)

    def add_whitelist(self, guild_id):
        self._whitelist.add(guild_id)
        self._save_whitelist()

    def remove_whitelist(self, guild_id):
        if guild_id in cfg.default_whitelist_guilds:
            return False
        self._whitelist.discard(guild_id)
        self._save_whitelist()
        return True

    def is_whitelisted(self, guild_id):
        return guild_id in self._whitelist

    def get_whitelist(self):
        return self._whitelist.copy()

    def get_user_config(self, user_id):
        return dict(self._user_configs.get(str(user_id), {}))

    def set_user_config(self, user_id, config):
        self._user_configs[str(user_id)] = config
        self._save_user_configs()


cache = Cache()
