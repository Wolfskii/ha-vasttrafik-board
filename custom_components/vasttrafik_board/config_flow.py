"""Config flow: credentials -> search stop -> choose platforms -> walking times."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers import selector

from .api import VasttrafikApiError, VasttrafikAuthError, VasttrafikClient
from .const import (
    CONF_COUNT,
    CONF_KEY,
    DEFAULT_COUNT,
    CONF_LINES,
    CONF_SECRET,
    CONF_STOP_GID,
    CONF_STOP_NAME,
    CONF_STOP_POINTS,
    CONF_WALK_FAST,
    CONF_WALK_NORMAL,
    DEFAULT_WALK_FAST,
    DEFAULT_WALK_NORMAL,
    DOMAIN,
)

COUNT = selector.NumberSelector(
    selector.NumberSelectorConfig(min=1, max=10, step=1, mode="box")
)
SEARCH_AGAIN = "__search_again__"
WALK = selector.NumberSelector(
    selector.NumberSelectorConfig(min=0.5, max=30, step=0.5, unit_of_measurement="min", mode="box")
)


class VasttrafikBoardConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    def __init__(self) -> None:
        self._data: dict[str, Any] = {}
        self._client: VasttrafikClient | None = None
        self._stops: list[dict[str, Any]] = []
        self._points: list[dict[str, Any]] = []

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            client = VasttrafikClient(
                async_get_clientsession(self.hass), user_input[CONF_KEY], user_input[CONF_SECRET]
            )
            try:
                await client.validate()
            except VasttrafikAuthError:
                errors["base"] = "invalid_auth"
            except VasttrafikApiError:
                errors["base"] = "cannot_connect"
            else:
                self._client = client
                self._data.update(user_input)
                return await self.async_step_stop()
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema(
                {
                    vol.Required(CONF_KEY): selector.TextSelector(),
                    vol.Required(CONF_SECRET): selector.TextSelector(
                        selector.TextSelectorConfig(type=selector.TextSelectorType.PASSWORD)
                    ),
                }
            ),
            errors=errors,
        )

    async def async_step_stop(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            try:
                self._stops = await self._client.search_stops(user_input["search"])
            except VasttrafikApiError:
                errors["base"] = "cannot_connect"
            else:
                if len(self._stops) == 1:  # exactly one match: skip the picker
                    return await self._select_stop(self._stops[0]["gid"])
                if self._stops:
                    return await self.async_step_pick_stop()
                errors["base"] = "no_stops"
        return self.async_show_form(
            step_id="stop",
            data_schema=vol.Schema({vol.Required("search"): str}),
            errors=errors,
        )

    async def async_step_pick_stop(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            gid = user_input[CONF_STOP_GID]
            if gid == SEARCH_AGAIN:
                return await self.async_step_stop()
            return await self._select_stop(gid)
        return self.async_show_form(
            step_id="pick_stop",
            data_schema=vol.Schema(
                {
                    vol.Required(CONF_STOP_GID): selector.SelectSelector(
                        selector.SelectSelectorConfig(
                            options=[{"value": s["gid"], "label": s["name"]} for s in self._stops]
                            + [{"value": SEARCH_AGAIN, "label": "↩ Search again (Sök igen)"}]
                        )
                    )
                }
            ),
        )

    async def _select_stop(self, gid: str) -> ConfigFlowResult:
        self._data[CONF_STOP_GID] = gid
        self._data[CONF_STOP_NAME] = next(s["name"] for s in self._stops if s["gid"] == gid)
        self._points = await self._client.stop_points(gid)
        return await self.async_step_platforms()

    async def async_step_platforms(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            self._data[CONF_STOP_POINTS] = user_input[CONF_STOP_POINTS]
            await self.async_set_unique_id(self._data[CONF_STOP_GID])
            self._abort_if_unique_id_configured()
            return self.async_create_entry(
                title=self._data[CONF_STOP_NAME],
                data=self._data,
                options={
                    CONF_WALK_FAST: user_input[CONF_WALK_FAST],
                    CONF_WALK_NORMAL: user_input[CONF_WALK_NORMAL],
                    CONF_COUNT: int(user_input[CONF_COUNT]),
                    CONF_LINES: user_input.get(CONF_LINES, ""),
                },
            )
        options = [
            {"value": p["gid"], "label": f"Platform {p.get('platform') or '?'}"} for p in self._points
        ]
        return self.async_show_form(
            step_id="platforms",
            data_schema=vol.Schema(
                {
                    vol.Required(CONF_STOP_POINTS): selector.SelectSelector(
                        selector.SelectSelectorConfig(options=options, multiple=True)
                    ),
                    vol.Required(CONF_WALK_FAST, default=DEFAULT_WALK_FAST): WALK,
                    vol.Required(CONF_WALK_NORMAL, default=DEFAULT_WALK_NORMAL): WALK,
                    vol.Required(CONF_COUNT, default=DEFAULT_COUNT): COUNT,
                    vol.Optional(CONF_LINES, default=""): str,
                }
            ),
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return VasttrafikBoardOptionsFlow()


class VasttrafikBoardOptionsFlow(OptionsFlow):
    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            user_input[CONF_COUNT] = int(user_input[CONF_COUNT])
            return self.async_create_entry(data=user_input)
        o = self.config_entry.options
        current = list(o.get(CONF_STOP_POINTS) or self.config_entry.data[CONF_STOP_POINTS])
        client = VasttrafikClient(
            async_get_clientsession(self.hass),
            self.config_entry.data[CONF_KEY],
            self.config_entry.data[CONF_SECRET],
        )
        try:
            points = await client.stop_points(self.config_entry.data[CONF_STOP_GID])
        except (VasttrafikApiError, VasttrafikAuthError):
            points = []
        known = {p["gid"] for p in points}
        choices = [
            {"value": p["gid"], "label": f"Platform {p.get('platform') or '?'}"} for p in points
        ] + [{"value": g, "label": g} for g in current if g not in known]
        return self.async_show_form(
            step_id="init",
            data_schema=vol.Schema(
                {
                    vol.Required(CONF_STOP_POINTS, default=current): selector.SelectSelector(
                        selector.SelectSelectorConfig(options=choices, multiple=True)
                    ),
                    vol.Required(CONF_WALK_FAST, default=o.get(CONF_WALK_FAST, DEFAULT_WALK_FAST)): WALK,
                    vol.Required(CONF_WALK_NORMAL, default=o.get(CONF_WALK_NORMAL, DEFAULT_WALK_NORMAL)): WALK,
                    vol.Required(CONF_COUNT, default=o.get(CONF_COUNT, DEFAULT_COUNT)): COUNT,
                    vol.Optional(CONF_LINES, default=o.get(CONF_LINES, "")): str,
                }
            ),
        )
