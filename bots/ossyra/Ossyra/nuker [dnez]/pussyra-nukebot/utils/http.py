import asyncio
import json as _json
import random

import aiohttp

from core.config import cfg

_sessions = []
_lock = asyncio.Lock()
_session_index = 0  # Round-robin session selection (faster than random)
_headers_cache = {}  # Cached headers per token - avoid per-request dict allocation

discord_api = "https://discord.com/api/v10"

# spread requests across multiple sessions to avoid per-connection throttling
_session_count = cfg.session_count


async def _create_sessions():
    global _sessions
    async with _lock:
        if _sessions:
            return
        for _ in range(_session_count):
            connector = aiohttp.TCPConnector(
                limit=0,              # Unlimited concurrent connections
                limit_per_host=0,     # Unlimited per host
                ttl_dns_cache=300,
                enable_cleanup_closed=False,  # Skip cleanup for speed
                force_close=False,
                keepalive_timeout=0,  # Unlimited keep-alive
            )
            timeout = aiohttp.ClientTimeout(
                total=cfg.request_timeout, sock_connect=1  # Ultra-fast connect
            )
            session = aiohttp.ClientSession(
                connector=connector, timeout=timeout
            )
            _sessions.append(session)


async def get_session():
    global _session_index
    if not _sessions:
        await _create_sessions()
    session = _sessions[_session_index % len(_sessions)]
    _session_index += 1
    return session


def _headers(token):
    """Returns a cached headers dict - built once per token, reused on all requests"""
    if token not in _headers_cache:
        _headers_cache[token] = {
            "Authorization": f"Bot {token}",
            "Content-Type": "application/json",
            "User-Agent": "DiscordBot (ossyra, 1.0)",
        }
    return _headers_cache[token]


async def warmup():
    """Pre-initialize all HTTP sessions at bot startup to eliminate cold-start delay"""
    await _create_sessions()


async def close_session():
    global _sessions
    for s in _sessions:
        if s and not s.closed:
            await s.close()
    _sessions = []


async def _request(method, url, token, payload=None, retries=2):
    session = await get_session()
    headers = _headers(token)
    for attempt in range(retries):
        try:
            kwargs = {"headers": headers}
            if payload is not None:
                kwargs["json"] = payload
            async with session.request(method, url, **kwargs) as resp:
                if resp.status == 429:
                    continue
                if resp.status in (200, 201, 204):
                    try:
                        return await resp.json()
                    except Exception:
                        return resp.status
                return resp.status
        except (aiohttp.ClientError, asyncio.TimeoutError):
            continue
    return None


async def api_send_message(channel_id, content, token):
    url = f"{discord_api}/channels/{channel_id}/messages"
    return await _request("POST", url, token, {"content": content})


async def api_delete_channel(channel_id, token):
    url = f"{discord_api}/channels/{channel_id}"
    return await _request("DELETE", url, token)


async def api_create_text_channel(guild_id, name, token):
    url = f"{discord_api}/guilds/{guild_id}/channels"
    result = await _request("POST", url, token, {"name": name, "type": 0})
    if isinstance(result, dict):
        return result.get("id")
    return None


async def api_ban_member(guild_id, user_id, token):
    url = f"{discord_api}/guilds/{guild_id}/bans/{user_id}"
    return await _request("PUT", url, token, {"delete_message_seconds": 0})


async def api_kick_member(guild_id, user_id, token):
    url = f"{discord_api}/guilds/{guild_id}/members/{user_id}"
    return await _request("DELETE", url, token)


async def fire_and_forget(coros):
    tasks = [asyncio.create_task(c) for c in coros]
    return tasks


async def flood(coros, batch_size=None):
    """Fully concurrent - launches ALL coroutines at once, no batching"""
    return await asyncio.gather(*coros, return_exceptions=True)


async def semaphore_flood(coros, concurrency=25):
    """Semaphore-controlled flood - keeps exactly N requests in flight.
    Prevents thundering herd: steady continuous throughput at Discord's rate limit ceiling.
    concurrency=25: at 200ms avg latency = ~125 req/s attempted, Discord caps to ~50/s actual.
    Result: near-zero 429s, all messages delivered, no wasted retry cycles."""
    sem = asyncio.Semaphore(concurrency)

    async def _run(coro):
        async with sem:
            return await coro

    tasks = [asyncio.create_task(_run(c)) for c in coros]
    return await asyncio.gather(*tasks, return_exceptions=True)


# ── Fast-path functions ────────────────────────────────────────────────────────
# Pre-accept pre-built URL, pre-serialized bytes, pre-cached headers.
# Skip all generic _request overhead and skip response body for fire-and-forget ops.

async def api_fast_send(url, data_bytes, headers):
    session = await get_session()
    while True:
        try:
            async with session.post(url, data=data_bytes, headers=headers) as resp:
                if resp.status == 429:
                    continue
                return resp.status
        except Exception:
            continue


async def api_fast_create_channel(url, data_bytes, headers):
    session = await get_session()
    while True:
        try:
            async with session.post(url, data=data_bytes, headers=headers) as resp:
                if resp.status == 429:
                    continue
                if resp.status in (200, 201):
                    try:
                        return _json.loads(await resp.read()).get("id")
                    except Exception:
                        return None
                return None
        except Exception:
            continue


async def api_fast_delete(url, headers):
    session = await get_session()
    while True:
        try:
            async with session.delete(url, headers=headers) as resp:
                if resp.status == 429:
                    continue
                return resp.status
        except Exception:
            continue


async def api_fetch_members(guild_id, token, limit=1000):
    """Fetch up to `limit` guild members via the API (bypasses cache)."""
    url = f"{discord_api}/guilds/{guild_id}/members?limit={min(limit, 1000)}"
    result = await _request("GET", url, token)
    if isinstance(result, list):
        return result
    return []


async def api_bulk_ban(guild_id, user_ids, token):
    """Bulk-ban up to 200 user IDs in a single request (Discord API v10)."""
    url = f"{discord_api}/guilds/{guild_id}/bulk-ban"
    return await _request(
        "POST", url, token,
        {"user_ids": list(user_ids), "delete_message_seconds": 0},
    )

