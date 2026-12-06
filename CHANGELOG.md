# Changelog

## 0.1.13
- Destination names stay on one line: the text shrinks to fit (down to 70 %), then falls back to an ellipsis.
- Departures use the coloured dot again; the legend keeps the person icons and now also lists "Cancelled".

## 0.1.12
- Fix: long destination names no longer overlap the first time column; they wrap onto a second line and the time columns give up space first.

## 0.1.11
- The walking-time dot is now a person icon from Home Assistant's built-in icons (walk, run, run-fast, close), in the departures and in the legend.
- Clock follows the Home Assistant language. New preview screenshot.

## 0.1.10
- Fix: column headers (Next / Then / After) now line up exactly with the numbers below them. Header and rows share one grid.

## 0.1.9
- You can now add or remove platforms (A/B …) afterwards under Configure, not only during setup.

## 0.1.8
- Departure columns are left-aligned with their headers (Next / Then / After); the colour dot hangs to the left.
- Responsive steps by card width: tighter spacing, smaller text, then "min" and the bus tag are hidden, then the legend.

## 0.1.7
- Fullscreen: only the background fills the view; rows stay at the top with normal spacing instead of being spread over the height.

## 0.1.6
- Icon colours: white bus on a #0079b4 background.

## 0.1.5
- New icon: the Material bus glyph in Västtrafik yellow and blue (plus dark-theme variants).

## 0.1.4
- Departure board scales to the space it gets and has a `fullscreen` option for panel views.

## 0.1.3
- Shows Traffic Situations v1 notices for the stop and the lines serving it (active now or starting within 3 days).

## 0.1.2
- Flat, cleaner board design; fixed the literal `${T.min}` label.
- New disruption binary sensor per stop (cancelled or 5+ minutes late departures, and traffic notices).

## 0.1.1
- Card picker pre-fills the integration's sensors. English-first docs and setup guide.

## 0.1.0
- First release: departures per platform with minutes left, delays and walking-time colours.
