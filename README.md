# Västtrafik Board

Västtrafik departure board for Home Assistant: upcoming departures per platform with minutes left, delays, and colours showing whether you can make it from home.

![Västtrafik Board in a full-screen panel](docs/board-preview.png)

It looks like the stop boards Västtrafik uses, with one row per platform (A, B …), a configurable number of upcoming departures per row (default 3), delay and cancellation info, and a colour for each departure based on how long it takes you to walk to the stop.

## Install (HACS)
1. HACS → ⋮ → *Custom repositories* → add `https://github.com/Wolfskii/ha-vasttrafik-board` with type **Integration**.
2. Download *Västtrafik Board* and restart Home Assistant.
3. Settings → Devices & services → Add integration → *Västtrafik Board*. The setup guides you step by step, with links, in English or Swedish.
4. The card is included and loads automatically (no separate install). Add it from the dashboard card picker ("Västtrafik departure board", pre-filled with your sensors), or in YAML:

```yaml
type: custom:vasttrafik-board-card
entities:
  - sensor.overasvallen_goteborg_platform_a_to_fredriksdal
  - sensor.overasvallen_goteborg_platform_b_to_redbergsplatsen
```

The card follows your Home Assistant language (English or Swedish; other languages fall back to English). Notice texts from Västtrafik themselves are shown as Västtrafik writes them (Swedish) and scales with the space it gets. Options:
- `title:` overrides the heading.
- `legend: false` hides the colour legend.
- `fullscreen: true` fills the whole view edge to edge with no border. Use it on a dashboard view of type *Panel* (one card, whole screen).

## Getting your Västtrafik API credentials
1. Create an account or log in at the [Västtrafik developer portal](https://developer.vasttrafik.se/) (*Logga in* / *Skapa konto*).
2. Open [Applications](https://developer.vasttrafik.se/applications) (*Applikationer*) and create an application (*Skapa applikation*) if you have none.
3. Subscribe the application to **Planera Resa v4** (*Prenumerera på nytt API*). Also subscribe to **Traffic Situations v1** (*Störning v1* in Swedish) if you want disruption warnings.
4. Copy the **Key** (*Nyckel* / *Klientidentifierare*, client id) and the **Secret** (*Hemlighet* / *Klienthemlighet*, client secret) into the setup form.

## Full-screen panel
For a wall tablet or a spare screen, give the board its own dashboard view of type **Panel** (one card, whole screen) and set `fullscreen: true`. The background fills the view edge to edge, the text scales with the width, and the rows stay at the top:

```yaml
views:
  - title: Local transport
    path: local-transport
    icon: mdi:bus
    type: panel
    cards:
      - type: custom:vasttrafik-board-card
        fullscreen: true
        entities:
          - sensor.overasvallen_goteborg_platform_a_to_fredriksdal
          - sensor.overasvallen_goteborg_platform_b_to_redbergsplatsen
```

In a normal dashboard column or card, leave `fullscreen` out and the board keeps a rounded card look that fills the width it has.

## Options (Configure)
- **Departures to show** per platform, default 3.
- **Walking time, fast** and **walking time, normal** in minutes.
- **Only lines** (optional), e.g. `60,16`.

## Colours
| Icon (Home Assistant / Material Design Icons) | Colour | Meaning |
|---|---|---|
| `mdi:close-circle-outline` | Red | Less than your fast walking time: you won't make it |
| `mdi:run-fast` | Orange | Between fast and normal walking time: only if you hurry |
| `mdi:run` | Yellow | Normal walking time up to +2 minutes: just in time |
| `mdi:walk` | Green | Plenty of time |
| `mdi:bus-alert` | Grey | Cancelled |

In the departure list the status is a coloured dot next to the number; the legend shows the matching icons.

## Entities
- One **sensor per platform**: state is the minutes until the next non-cancelled departure. Attributes: `departures` (time, planned, minutes, delay, cancelled, colour), `line`, `destination`, `platform`, `stop`, `issues`, `traffic_situations`.
- One **disruption binary sensor** per stop (`binary_sensor.<stop>_disruption`, device class *problem*): on when a departure on the board is cancelled or at least 5 minutes late, or when Västtrafik reports a traffic situation for the stop. Use it in automations or notifications. Attributes: `issues` and `traffic_situations`.

The card also lists these notices under the departures.

## Traffic disruptions
Uses the *Traffic Situations v1* API (*Störning v1* in Swedish), which your Västtrafik application must be subscribed to. Notices for the stop and for the lines serving it are shown while they are active or start within 3 days. Without the subscription no notices are shown (and no error is raised).

## Disclaimer
Unofficial. Not affiliated with Västtrafik. Data from Västtrafik's open APIs.
