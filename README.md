# Defilade battle report viewer

Replays the report zips that Defilade saves. A Rust server reads the zips on this
computer and shows them in the browser. It only listens on this computer and
never changes a report.

A project by The Yapplay!, unofficial and not made by the game's developers.

## For players

Download the Windows zip from Releases, unzip it and double-click `DefiladeViewer.exe`. The
browser opens with the battles found on the desktop.

Questions and ideas are welcome on [The YapHub! Discord](https://discord.gg/bpPgWtpHnw).

## From source

```
cargo run --release
```

This opens http://localhost:7878 (not with `--no-browser`). With no arguments it reads the `Defilade reports`
folder on the desktop. Zips and other folders can be named instead, and
`--port N` changes the port. Zips dropped onto the page stay in memory until the
server stops.

Reports saved in one session repeat each other's files. Each battle is listed
once, from the zip with the fullest copy.

`package.ps1` builds the download for players into `dist`. It needs `windres`, which comes
with MinGW-w64.

## 3D view

The 3D button on the map switches to a tabletop view with simple models of this viewer's own.
Drag to move, right-drag (or Shift-drag, or Q and E) to turn, and click a unit to follow it from
behind. Seen from far off, models are drawn larger than life so they can be told apart.
Reports have no terrain, height or turret direction: the ground is flat, helicopters
fly at a fixed height, and everything faces the way it last moved.

## Real terrain

The game makes each map from its seed with code this viewer does not have. Instead, the Map
tab takes a screenshot of the whole map from the game, lined up by clicking the capture
points in it, and lays it under the battle in both views. It is kept in the browser, one
for each map. Two points are enough for a view from straight above; four or more also
correct for a tilted camera. Hills shift things a little, as the picture is laid flat.

## Videos

"Record video" plays the map from the playhead at the chosen speed and saves what it shows as an
MP4 when stopped (WebM in browsers without MP4 recording). Keep the page in view while it
records. It films the map, not the game's 3D view: for that, record the screen while
the game plays a replay.

## Replays

If the game recorded a replay of a battle (its RECORD REPLAYS option), the page shows
the time on the game's replay clock next to the playhead. Replays are found in the
game's own folder; `--replays FOLDER` names another.

The game cannot seek in a replay. "Make a clip from here" writes a new replay file
into the same folder, as large as the original, in which everything before the chosen
moment is sent 60 times faster. The original is only read. This has not been tried in
the game yet. The game may also refuse replays recorded by an older version.

The game also records a battle while you watch a replay. Those are left out of the
list and the win count; choose "Replays you watched" to see them.

## Where the numbers come from

- `rec_*.jsonl` has every soldier, vehicle and building about once a second. Positions,
  charts, deaths and wrecks come from here.
- `play_*.log` gives the result, tickets, killers, buildings and chat.
- Someone who is down and then gone from the recording counts as dead. Someone who
  gets up again counts as revived. The game's own KILLED lines count both, and are
  missing from versus games you joined.
- The log gives a map's seed, place names, apartment blocks, height range and how many
  rivers, bridges, buildings and trees it has, but not where those run. The faint roads on the map are the tracks vehicles
  left during the match.
- The AI views need the AI's records, which only some battles have.

Space plays and pauses, the arrow keys jump 10 seconds (with Shift, a minute), and clicking
a unit follows it. `#<battle>@<seconds>` in the address opens a moment.

## Code

`src/library.rs` finds battles in the zips, `src/log.rs` reads the play log,
`src/battle.rs` turns a recording into frames, series, losses and events,
`src/replay.rs` reads and clips the game's replays, and
`web/` is the page, built into the program. `web/ground.js` lines up map pictures. `web/scene.js` holds the
3D models and renderer. `web/symbols.js` draws the map symbols, which
follow NATO APP-6; add new units to `SIGN_OF` there. `web/russian.js` draws the Russian set,
chosen under Show on the map; add new units to `OF` there.
