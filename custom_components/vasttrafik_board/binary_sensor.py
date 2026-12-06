"""Binary sensor: is there a disruption at this stop (delays, cancellations, notices)?"""

from __future__ import annotations

from typing import Any

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import CONF_STOP_NAME, DOMAIN
from .coordinator import VasttrafikCoordinator


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    async_add_entities([VasttrafikDisruptionSensor(hass.data[DOMAIN][entry.entry_id], entry)])


class VasttrafikDisruptionSensor(CoordinatorEntity[VasttrafikCoordinator], BinarySensorEntity):
    """On when a shown departure is cancelled or late, or Västtrafik reports a notice."""

    _attr_device_class = BinarySensorDeviceClass.PROBLEM
    _attr_icon = "mdi:bus-alert"

    def __init__(self, coordinator: VasttrafikCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_disruption"
        self._attr_name = f"{entry.data[CONF_STOP_NAME]} disruption"

    @property
    def is_on(self) -> bool:
        data = self.coordinator.data or {}
        return bool(data.get("issues") or any(s.get("active") for s in data.get("situations", [])))

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        data = self.coordinator.data or {}
        return {
            "issues": data.get("issues", []),
            "traffic_situations": data.get("situations", []),
        }
