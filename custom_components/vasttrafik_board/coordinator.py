"""Polling + shaping of departures into a per-platform board."""

from __future__ import annotations

from datetime import datetime, timedelta
import logging
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed
from homeassistant.util import dt as dt_util

from .api import VasttrafikApiError, VasttrafikAuthError, VasttrafikClient
from .const import (
    CONF_LINES,
    CONF_STOP_GID,
    CONF_STOP_POINTS,
    CONF_WALK_FAST,
    CONF_WALK_NORMAL,
    DEFAULT_SCAN_INTERVAL,
    DEFAULT_WALK_FAST,
    DEFAULT_WALK_NORMAL,
    CONF_COUNT,
    DEFAULT_COUNT,
    DELAY_ISSUE_MIN,
    UPCOMING_DAYS,
    DOMAIN,
    stop_points_of,
)

_LOGGER = logging.getLogger(__name__)


def parse_time(value: str) -> datetime:
    """Västtrafik gives 7 fractional digits, which fromisoformat may reject."""
    return datetime.fromisoformat(value[:19] + value[-6:])


def colour(minutes: int, cancelled: bool, fast: float, normal: float) -> str:
    if cancelled:
        return "grey"
    if minutes < fast:
        return "red"
    if minutes < normal:
        return "orange"
    if minutes < normal + 2:
        return "yellow"
    return "green"


def _situations(raw: list[dict[str, Any]], now: datetime) -> list[dict[str, Any]]:
    """Active (or soon starting) notices for the stop and its lines, de-duplicated."""
    out: dict[str, dict[str, Any]] = {}
    for s in raw:
        try:
            start = parse_time(s["startTime"])
            end = parse_time(s["endTime"])
        except (KeyError, ValueError):
            continue
        if end < now or start > now + timedelta(days=UPCOMING_DAYS):
            continue
        severity = s.get("severity", "")
        # Long-running "slight" notes about other stops on the line are noise.
        if s.get("_line") and severity == "slight" and (end - start).days > 30:
            continue
        out[s.get("situationNumber", str(len(out)))] = {
            "title": s.get("title", ""),
            "description": s.get("description", ""),
            "severity": severity,
            "start": start.isoformat(),
            "end": end.isoformat(),
            "active": start <= now <= end,
        }
    order = {"severe": 0, "normal": 1, "slight": 2}
    return sorted(out.values(), key=lambda x: (not x["active"], order.get(x["severity"], 3), x["start"]))


class VasttrafikCoordinator(DataUpdateCoordinator[dict[str, Any]]):
    """data = {"points": {gid: {platform, line, destination, departures[]}},
    "situations": [...], "issues": [...]}"""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry, client: VasttrafikClient) -> None:
        super().__init__(
            hass,
            _LOGGER,
            name=DOMAIN,
            update_interval=timedelta(seconds=DEFAULT_SCAN_INTERVAL),
        )
        self.entry = entry
        self.client = client

    async def _async_update_data(self) -> dict[str, Any]:
        stop = self.entry.data[CONF_STOP_GID]
        wanted = set(stop_points_of(self.entry))
        fast = float(self.entry.options.get(CONF_WALK_FAST, DEFAULT_WALK_FAST))
        normal = float(self.entry.options.get(CONF_WALK_NORMAL, DEFAULT_WALK_NORMAL))
        count = int(self.entry.options.get(CONF_COUNT, DEFAULT_COUNT))
        lines = {
            x.strip()
            for x in str(self.entry.options.get(CONF_LINES, "")).split(",")
            if x.strip()
        }
        try:
            results = await self.client.departures(stop)
            raw_situations = await self.client.traffic_situations("stoparea", stop)
            line_gids = {
                i.get("serviceJourney", {}).get("line", {}).get("gid")
                for i in results
                if i.get("stopPoint", {}).get("gid") in wanted
            } - {None}
            stop_numbers = {s.get("situationNumber") for s in raw_situations}
            for lg in sorted(line_gids):
                raw_situations += [
                    {**s, "_line": True}
                    for s in await self.client.traffic_situations("line", lg)
                    if s.get("situationNumber") not in stop_numbers
                ]
        except VasttrafikAuthError as err:
            raise UpdateFailed(f"Authentication failed: {err}") from err
        except VasttrafikApiError as err:
            raise UpdateFailed(str(err)) from err

        now = dt_util.now()
        issues: list[dict[str, Any]] = []
        board: dict[str, dict[str, Any]] = {
            gid: {"platform": "", "line": "", "destination": "", "departures": []}
            for gid in wanted
        }
        for item in results:
            sp = item.get("stopPoint", {})
            gid = sp.get("gid")
            if gid not in wanted:
                continue
            journey = item.get("serviceJourney", {})
            line = journey.get("line", {}).get("shortName", "")
            if lines and line not in lines:
                continue
            est = parse_time(item.get("estimatedOtherwisePlannedTime") or item["plannedTime"])
            plan = parse_time(item["plannedTime"])
            if est < now - timedelta(seconds=30):
                continue
            minutes = max(0, int((est - now).total_seconds() // 60))
            cancelled = bool(item.get("isCancelled"))
            entry = board[gid]
            entry["platform"] = sp.get("platform", "")
            entry["line"] = line
            entry["destination"] = journey.get("directionDetails", {}).get(
                "shortDirection", journey.get("direction", "")
            )
            if cancelled or round((est - plan).total_seconds() / 60) >= DELAY_ISSUE_MIN:
                issues.append(
                    {
                        "type": "cancelled" if cancelled else "delay",
                        "line": line,
                        "destination": entry["destination"],
                        "platform": entry["platform"],
                        "planned": plan.strftime("%H:%M"),
                        "delay": round((est - plan).total_seconds() / 60),
                    }
                )
            entry["departures"].append(
                {
                    "ts": est.timestamp(),
                    "time": est.strftime("%H:%M"),
                    "planned": plan.strftime("%H:%M"),
                    "minutes": minutes,
                    "delay": round((est - plan).total_seconds() / 60),
                    "cancelled": cancelled,
                    "color": colour(minutes, cancelled, fast, normal),
                }
            )
        for entry in board.values():
            entry["departures"] = sorted(entry["departures"], key=lambda d: d["ts"])[:count]
        # Only report problems for departures that are actually on the board.
        shown = {
            (d["planned"], e["line"], e["platform"])
            for e in board.values()
            for d in e["departures"]
        }
        issues = [x for x in issues if (x["planned"], x["line"], x["platform"]) in shown]
        return {
            "points": board,
            "issues": issues,
            "situations": _situations(raw_situations, now),
        }
