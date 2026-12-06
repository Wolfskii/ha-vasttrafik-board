"""Small async client for the Västtrafik Planera Resa v4 API."""

from __future__ import annotations

import base64
import logging
import time
from typing import Any

import aiohttp

from .const import PR_URL, TOKEN_URL, TS_URL

_LOGGER = logging.getLogger(__name__)


class VasttrafikAuthError(Exception):
    """Wrong key/secret."""


class VasttrafikApiError(Exception):
    """Any other API/network problem."""


class VasttrafikClient:
    def __init__(self, session: aiohttp.ClientSession, key: str, secret: str) -> None:
        self._session = session
        self._basic = base64.b64encode(f"{key}:{secret}".encode()).decode()
        self._token: str | None = None
        self._expires = 0.0

    async def _ensure_token(self) -> str:
        if self._token and time.time() < self._expires - 300:
            return self._token
        try:
            async with self._session.post(
                TOKEN_URL,
                data={"grant_type": "client_credentials"},
                headers={"Authorization": f"Basic {self._basic}"},
                timeout=aiohttp.ClientTimeout(total=15),
            ) as resp:
                if resp.status in (400, 401):
                    raise VasttrafikAuthError("Invalid key/secret")
                if resp.status != 200:
                    raise VasttrafikApiError(f"Token request failed: {resp.status}")
                data = await resp.json()
        except aiohttp.ClientError as err:
            raise VasttrafikApiError(str(err)) from err
        self._token = data["access_token"]
        self._expires = time.time() + int(data.get("expires_in", 3600))
        return self._token

    async def _get(self, url: str, params: dict[str, Any] | None = None) -> Any:
        token = await self._ensure_token()
        try:
            async with self._session.get(
                url,
                params=params,
                headers={"Authorization": f"Bearer {token}"},
                timeout=aiohttp.ClientTimeout(total=15),
            ) as resp:
                if resp.status == 401:
                    self._token = None
                    raise VasttrafikAuthError("Token rejected")
                if resp.status in (403, 404):
                    raise VasttrafikApiError(f"{resp.status} for {url}")
                if resp.status != 200:
                    raise VasttrafikApiError(f"{resp.status} for {url}")
                return await resp.json()
        except aiohttp.ClientError as err:
            raise VasttrafikApiError(str(err)) from err

    async def validate(self) -> None:
        await self._ensure_token()

    async def search_stops(self, text: str) -> list[dict[str, Any]]:
        data = await self._get(
            f"{PR_URL}/locations/by-text",
            {"q": text, "types": "stoparea", "limit": 10},
        )
        return data.get("results", [])

    async def stop_points(self, stop_gid: str) -> list[dict[str, Any]]:
        """Platforms of a stop area, found via its upcoming departures."""
        data = await self._get(
            f"{PR_URL}/stop-areas/{stop_gid}/departures",
            {"limit": 100, "timeSpanInMinutes": 720},
        )
        points: dict[str, dict[str, Any]] = {}
        for item in data.get("results", []):
            sp = item.get("stopPoint", {})
            if sp.get("gid"):
                points[sp["gid"]] = {"gid": sp["gid"], "platform": sp.get("platform", "")}
        return sorted(points.values(), key=lambda p: p["platform"])

    async def departures(self, stop_gid: str) -> list[dict[str, Any]]:
        data = await self._get(
            f"{PR_URL}/stop-areas/{stop_gid}/departures",
            {
                "limit": 60,
                "timeSpanInMinutes": 240,
                "maxDeparturesPerLineAndDirection": 6,
            },
        )
        return data.get("results", [])

    async def traffic_situations(self, kind: str, gid: str) -> list[dict[str, Any]]:
        """Traffic Situations v1. kind: "stoparea" or "line". Best effort (needs the
        Traffic Situations v1 / Störning v1 API on the developer app)."""
        try:
            data = await self._get(f"{TS_URL}/traffic-situations/{kind}/{gid}")
        except VasttrafikApiError as err:
            _LOGGER.debug("Traffic situations unavailable: %s", err)
            return []
        return data if isinstance(data, list) else data.get("results", [])
