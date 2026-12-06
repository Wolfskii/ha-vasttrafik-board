"""One sensor per platform: minutes to the next non-cancelled departure."""

from __future__ import annotations

from typing import Any

from homeassistant.components.sensor import SensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import CONF_STOP_GID, CONF_STOP_NAME, CONF_STOP_POINTS, DOMAIN
from .coordinator import VasttrafikCoordinator


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    coordinator: VasttrafikCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(
        VasttrafikPlatformSensor(coordinator, entry, gid)
        for gid in entry.data[CONF_STOP_POINTS]
    )


class VasttrafikPlatformSensor(CoordinatorEntity[VasttrafikCoordinator], SensorEntity):
    _attr_has_entity_name = True
    _attr_native_unit_of_measurement = "min"
    _attr_icon = "mdi:bus"

    def __init__(self, coordinator: VasttrafikCoordinator, entry: ConfigEntry, gid: str) -> None:
        super().__init__(coordinator)
        self._gid = gid
        self._attr_unique_id = f"{entry.entry_id}_{gid}"
        self._stop_name = entry.data[CONF_STOP_NAME]

    @property
    def _board(self) -> dict[str, Any]:
        return ((self.coordinator.data or {}).get("points") or {}).get(self._gid, {})

    @property
    def name(self) -> str:
        b = self._board
        plat = b.get("platform") or "?"
        dest = b.get("destination")
        base = f"{self._stop_name} platform {plat}"
        return f"{base} to {dest}" if dest else base

    @property
    def native_value(self) -> int | None:
        for d in self._board.get("departures", []):
            if not d["cancelled"]:
                return d["minutes"]
        return None

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        b = self._board
        return {
            "stop": self._stop_name,
            "platform": b.get("platform", ""),
            "line": b.get("line", ""),
            "destination": b.get("destination", ""),
            "departures": b.get("departures", []),
            "issues": (self.coordinator.data or {}).get("issues", []),
            "traffic_situations": (self.coordinator.data or {}).get("situations", []),
        }
