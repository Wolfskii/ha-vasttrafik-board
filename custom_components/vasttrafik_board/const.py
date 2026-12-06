"""Constants for Västtrafik Board."""

DOMAIN = "vasttrafik_board"

API_BASE = "https://ext-api.vasttrafik.se"
TOKEN_URL = f"{API_BASE}/token"
PR_URL = f"{API_BASE}/pr/v4"
TS_URL = f"{API_BASE}/ts/v1"

CONF_KEY = "key"
CONF_SECRET = "secret"
CONF_STOP_GID = "stop_gid"
CONF_STOP_NAME = "stop_name"
CONF_STOP_POINTS = "stop_points"  # list of stop point gids (platforms)

CONF_WALK_FAST = "walk_fast"
CONF_WALK_NORMAL = "walk_normal"
CONF_COUNT = "departures_shown"
CONF_LINES = "lines"  # optional comma separated line filter, e.g. "60"

DEFAULT_WALK_FAST = 3.0
DEFAULT_WALK_NORMAL = 5.0
DEFAULT_SCAN_INTERVAL = 60  # seconds
DEFAULT_COUNT = 3
UPCOMING_DAYS = 3  # show notices that start within this many days
DELAY_ISSUE_MIN = 5  # a departure this many minutes late counts as a disruption

def stop_points_of(entry) -> list[str]:
    """Platforms to show: options override the ones chosen at setup."""
    return list(entry.options.get(CONF_STOP_POINTS) or entry.data[CONF_STOP_POINTS])


CARD_URL = f"/{DOMAIN}/vasttrafik-board-card.js"
