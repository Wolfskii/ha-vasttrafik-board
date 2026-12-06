"""Västtrafik Board: departure board with walking-time colours."""

from __future__ import annotations

from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import VasttrafikClient
from .const import CARD_URL, CONF_KEY, CONF_SECRET, DOMAIN
from .coordinator import VasttrafikCoordinator

PLATFORMS = ["sensor", "binary_sensor"]


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    """Serve the Lovelace card and load it automatically (no manual resource)."""
    js = Path(__file__).parent / "www" / "vasttrafik-board-card.js"
    await hass.http.async_register_static_paths([StaticPathConfig(CARD_URL, str(js), False)])
    add_extra_js_url(hass, f"{CARD_URL}?v=0.1.13")
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    client = VasttrafikClient(
        async_get_clientsession(hass), entry.data[CONF_KEY], entry.data[CONF_SECRET]
    )
    coordinator = VasttrafikCoordinator(hass, entry, client)
    await coordinator.async_config_entry_first_refresh()
    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    entry.async_on_unload(entry.add_update_listener(_reload))
    return True


async def _reload(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if ok:
        hass.data[DOMAIN].pop(entry.entry_id, None)
    return ok
