//! Reads `play_*.log`: the line-by-line account of a whole game session, which
//! may hold several matches.

use regex::Regex;
use serde::Serialize;
use std::sync::LazyLock;

/// One gameplay line, still in session time (seconds since the game started).
#[derive(Clone, Debug)]
pub struct Line {
    pub t: f64,
    pub tag: String,
    pub text: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct Outcome {
    pub winner: String,
    pub reason: String,
    /// `None` when the log does not say (e.g. an AI-only match).
    pub you_won: Option<bool>,
}

/// The scoreboard the game writes about every 15 seconds.
#[derive(Clone, Debug)]
pub struct Score {
    pub t: f64,
    /// (side name, tickets)
    pub tickets: Vec<(String, i32)>,
}

/// What the game says about the land it made from the seed. It lists only these;
/// where rivers, roads and houses run is not written anywhere.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Land {
    /// (letter, name if it has one, x, z) of each capture point.
    pub places: Vec<(String, String, i32, i32)>,
    /// (sections, storeys, x, z) of each apartment block.
    pub flats: Vec<(u32, u32, i32, i32)>,
    /// Length of each river in metres; `None` when the log does not say.
    pub rivers: Option<Vec<u32>>,
    pub bridges: Option<u32>,
    pub buildings: Option<u32>,
    pub trees: Option<u32>,
    /// Lowest and highest ground in metres.
    pub heights: Option<(f32, f32)>,
}

#[derive(Clone, Debug, Default)]
pub struct Match {
    pub land: Land,
    pub record: Option<String>,
    pub side_names: Vec<String>,
    pub rules: String,
    pub kind: String,
    /// (side, name) of each player the log ties to a side.
    pub players: Vec<(usize, String)>,
    /// (side, army, name) where the log also tells which of the side's armies was theirs.
    pub places: Vec<(usize, usize, String)>,
    /// Whose game it was, when the log names them without a side.
    pub host: Option<String>,
    /// The side this computer's player was on, and their place in it, counted from 0.
    pub seat: Option<(usize, usize)>,
    pub seed: Option<i64>,
    /// When it began, by the computer's clock.
    pub began: Option<chrono::NaiveDateTime>,
    /// The connection has ended, so what follows is not said in this match.
    pub closed: bool,
    pub outcome: Option<Outcome>,
    pub scores: Vec<Score>,
    pub lines: Vec<Line>,
    /// Match clock at the last scoreboard, in seconds.
    pub clock: f64,
    /// Not a match played but a replay being watched, which the game records alike.
    pub watched: bool,
}

static OVER: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^over\s+(.+?) wins: (.+?)(?:\s+\(you (won|lost)\))?(?:\s+after .*)?$").unwrap());
static SCORE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^(.+?) \d+ men .*tickets (-?\d+)").unwrap());

static SPOT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\s([A-Z])(?::([^@]+?))?@\((-?\d+),(-?\d+)\)").unwrap());
static FLATS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(\d+)x(\d+) at (-?\d+),(-?\d+)").unwrap());
static RIVERS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"rivers=\d+((?: \d+m)*)").unwrap());
static BRIDGES: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(\d+) bridges \(").unwrap());
static BUILDINGS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(\d+) buildings").unwrap());
static TREES: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(\d+) trees").unwrap());
static HEIGHTS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"heights (-?[\d.]+?)\.\.(-?[\d.]+)").unwrap());

/// "side 1  NAME: text", or "(team) side 1  NAME: text"
static SAID: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^(?:\(\w+\) )?side (\d+)\s+(.+?):(?: |$)").unwrap());
static GONE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^(.+?) is out: (.+) left the match$").unwrap());

static HOST: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^Loading (.+)'s map \.\.\.$").unwrap());
static SEAT: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"seat team (\d+) force (\d+)").unwrap());
static LEFT: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^session closed: (.+) left the match\.$").unwrap());
static GUEST: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\[net\] peer \d+ .*seat ([we])(\d+)\)").unwrap());
/// Our own line: "side 1  NAME:", or "side 1 army 0  NAME:"
static PLAYER: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^side (\d+)(?: army (\d+))?  (.+):$").unwrap());
static HELLO: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\[net\] hello from (.+) \(v[^)]*\)$").unwrap());

/// What the game says about a match while joining it, before the match's own first line.
#[derive(Default)]
struct Door {
    host: Option<String>,
    seat: Option<(usize, usize)>,
    /// Reached by address, not through Steam.
    local: bool,
    lobby: bool,
}

impl Door {
    fn read(&mut self, tag: &str, body: &str) {
        if let Some(c) = HOST.captures(body).filter(|_| tag == "NET") {
            self.host = Some(c[1].to_string()).filter(|h| h != "PLAYER"); // the game's own stand-in
        } else if let Some(to) = body.strip_prefix("[net] joining ") {
            self.local = !to.starts_with("steam:");
        } else if body.starts_with("[net] START from the lobby") {
            self.lobby = true;
        } else if body.starts_with("[net] building the host's match") {
            self.seat = SEAT.captures(body).and_then(|c| Some((c[1].parse().ok()?, c[2].parse().ok()?)));
        }
    }
    /// A battle alone runs as a server of its own, joined under the computer's name, so
    /// host and guest are one. A friend's game reached by address begins the same way.
    fn alone(&self, kind: &str) -> bool {
        self.local && !self.lobby && kind.starts_with("joined CO-OP")
    }
}

/// The log has no list of players. It gives a name with its side when that player
/// chats, leaves and takes the side out of the match, or joins a match hosted here.
/// The online examples have no chat, so there a PLAYER line of our own stands in for it.
fn meet(m: &mut Match, tag: &str, body: &str) {
    let found = match tag {
        "CHAT" if !m.closed => SAID.captures(body).and_then(|c| Some((c[1].parse().ok()?, c[2].to_string()))),
        "RTS" => GONE
            .captures(body)
            .and_then(|c| Some((m.side_names.iter().position(|s| *s == c[1])?, c[2].to_string()))),
        _ => None,
    };
    if let Some((side, name)) = found {
        m.meet(side, name);
    }
}

impl Match {
    pub fn meet(&mut self, side: usize, name: String) {
        if !self.players.iter().any(|p| p.0 == side && p.1 == name) {
            self.players.push((side, name));
        }
    }
    pub fn place(&mut self, side: usize, army: usize, name: String) {
        if !self.places.iter().any(|p| (p.0, p.1) == (side, army)) {
            self.places.push((side, army, name.clone()));
        }
        self.meet(side, name);
    }
}

/// The game describes a map while loading it, before the match's own first line.
fn survey(land: &mut Land, body: &str) {
    let number = |re: &Regex| re.captures(body).and_then(|c| c[1].parse().ok());
    if body.starts_with("[backdrop]") {
        // The village behind the menu, which is built the same way.
        *land = Land::default();
    } else if body.starts_with("[conquest]") {
        land.places = SPOT
            .captures_iter(body)
            .filter_map(|c| {
                let name = c.get(2).map_or("", |n| n.as_str());
                Some((c[1].into(), name.into(), c[3].parse().ok()?, c[4].parse().ok()?))
            })
            .collect();
    } else if body.starts_with("[town]") && body.contains("panel blocks raised") {
        land.flats = FLATS
            .captures_iter(body)
            .filter_map(|c| Some((c[1].parse().ok()?, c[2].parse().ok()?, c[3].parse().ok()?, c[4].parse().ok()?)))
            .collect();
    } else if body.starts_with("[Defilade]") && body.contains(" plots -- ") {
        land.rivers = RIVERS
            .captures(body)
            .map(|c| c[1].split_whitespace().filter_map(|l| l.trim_end_matches('m').parse().ok()).collect());
        land.bridges = number(&BRIDGES);
        land.buildings = number(&BUILDINGS);
        land.trees = number(&TREES);
    }
}

/// Tags worth keeping for the event feed. Input, performance and engine chatter
/// is dropped here.
const KEEP: &[&str] = &[
    "POINT", "BUILT", "LOST", "CAPTURED", "KNOCKED", "STRIKE", "DROP", "SF", "VICTORY", "MADE",
    "CHAT", "MARK", "RTS", "MINES", "MATCH", "NAPALM", "JDAM",
];

fn clock(s: &str) -> Option<f64> {
    s.split(':').try_fold(0.0, |acc, part| part.parse::<f64>().ok().map(|v| acc * 60.0 + v))
}

fn split_line(line: &str) -> Option<(f64, &str, &str)> {
    let (time, rest) = line.split_once(char::is_whitespace)?;
    if !time.contains(':') {
        return None;
    }
    let rest = rest.trim_start();
    let (tag, text) = rest.split_once(char::is_whitespace).unwrap_or((rest, ""));
    Some((clock(time)?, tag, text.trim()))
}

pub fn parse(text: &str) -> Vec<Match> {
    let mut out: Vec<Match> = Vec::new();
    let mut watching = false;
    let mut land = Land::default();
    let mut door = Door::default();
    let mut guest = None;
    let mut unsure: Option<String> = None; // the host of a match that may be a battle alone
    let mut launched = None;
    let mut me = None; // the name this computer's player goes by
    let mut together: Vec<usize> = Vec::new(); // the matches with other players in them
    for raw in text.lines() {
        if let Some(when) = raw.strip_prefix("started ").filter(|_| launched.is_none()) {
            launched = chrono::NaiveDateTime::parse_from_str(when.trim(), "%Y-%m-%d %H:%M:%S").ok();
        }
        let Some((t, tag, body)) = split_line(raw) else { continue };
        if tag == "MATCH" && body.starts_with("start") {
            let mut m = Match { watched: watching, land: std::mem::take(&mut land), ..start(body) };
            m.began = launched.map(|l| l + chrono::Duration::seconds(t as i64));
            let door = std::mem::take(&mut door);
            guest = None;
            unsure = None;
            if m.seat.is_some() && !watching && (m.kind.contains("VERSUS") || m.kind.contains("CO-OP")) {
                m.seat = door.seat.or(m.seat);
                if door.alone(&m.kind) {
                    unsure = door.host;
                    m.kind.clear();
                } else {
                    m.host = door.host;
                    together.push(out.len());
                }
            }
            out.push(m);
            continue;
        }
        door.read(tag, body);
        if tag == "PRINT" {
            if body.starts_with("[replay] from the menu") {
                watching = true;
            } else if body.starts_with("[replay] ended") {
                watching = false;
            } else if body.starts_with("[midphoto] laid out") {
                // Written just after the start.
                if let (Some(m), Some(c)) = (out.last_mut(), HEIGHTS.captures(body)) {
                    m.land.heights = m.land.heights.or(c[1].parse().ok().zip(c[2].parse().ok()));
                }
            } else if let Some(c) = GUEST.captures(body) {
                // The west side comes first, and seats count from 1.
                guest = c[2].parse::<usize>().ok().map(|n| (usize::from(&c[1] == "e"), n.saturating_sub(1)));
            } else if let Some(c) = HELLO.captures(body) {
                if let (Some(m), Some((side, army))) = (out.last_mut().filter(|m| !m.closed), guest.take()) {
                    m.place(side, army, c[1].to_string());
                }
            } else {
                survey(&mut land, body);
            }
            continue;
        }
        let at = out.len().wrapping_sub(1);
        let Some(m) = out.last_mut() else { continue };
        match tag {
            "LOG" => {
                if let Some(rec) = body.strip_prefix("match record ") {
                    // A second record under one start is a match of its own.
                    if m.record.is_some() {
                        let next = Match { side_names: m.side_names.clone(), watched: watching, ..Default::default() };
                        out.push(next);
                    }
                    out.last_mut().unwrap().record = Some(rec.trim().to_string());
                }
            }
            "STATE" => state(m, t, body),
            "NET" if body.starts_with("session closed") => {
                m.closed = true;
                if let (Some(host), Some(c)) = (unsure.take(), LEFT.captures(body)) {
                    if host != c[1] {
                        m.host = Some(host);
                        m.kind = "joined CO-OP".into();
                        together.push(at);
                    }
                }
                if let Some(c) = LEFT.captures(body).filter(|_| together.contains(&at)) {
                    let other = m.players.iter().any(|p| p.1 == c[1] && m.seat.is_some_and(|s| s.0 != p.0));
                    me = Some(c[1].to_string()).filter(|n| !other && n != "The host" && n != "PLAYER").or(me);
                }
            }
            "PLAYER" => match body.strip_prefix("host  ") {
                Some(name) => {
                    m.host = Some(name.trim_end_matches(':').to_string());
                    m.seat = None; // looked into already: the side is not certain
                }
                None => {
                    if let Some(c) = PLAYER.captures(body) {
                        let (side, name) = (c[1].parse().unwrap_or(0), c[3].to_string());
                        match c.get(2).and_then(|a| a.as_str().parse().ok()) {
                            Some(army) => m.place(side, army, name),
                            None => m.meet(side, name),
                        }
                    }
                }
            },
            _ if KEEP.contains(&tag) => {
                if let Some(c) = OVER.captures(body).filter(|_| tag == "MATCH") {
                    m.outcome = Some(Outcome {
                        winner: c[1].to_string(),
                        reason: c[2].trim().to_string(),
                        you_won: c.get(3).map(|w| w.as_str() == "won"),
                    });
                }
                meet(m, tag, body);
                m.lines.push(Line { t, tag: tag.into(), text: body.into() });
            }
            _ => {}
        }
    }
    for i in together {
        let m = &mut out[i];
        if let (Some(name), Some((side, army))) = (&me, m.seat) {
            m.place(side, army, name.clone());
        }
    }
    out
}

fn start(body: &str) -> Match {
    let parts: Vec<&str> = body.split('|').map(str::trim).collect();
    let mut m = Match::default();
    for p in &parts {
        if p.contains(" v ") {
            // "REBELS v MILITIA (REBELS) (you)": the bracket is the faction or "you".
            m.seat = p.split(" v ").position(|s| s.ends_with("(you)")).map(|side| (side, 0));
            m.side_names = p
                .split(" v ")
                .map(|s| s.split(" (").next().unwrap_or(s).trim().to_string())
                .collect();
        } else if let Some(r) = p.strip_prefix("rules ") {
            m.rules = r.into();
        } else if let Some(s) = p.strip_prefix("seed ") {
            m.seed = s.parse().ok();
        } else if p.contains("single player") || p.contains("VERSUS") || p.contains("CO-OP") || p.contains("host") {
            m.kind = p.to_string();
        }
    }
    m
}

fn state(m: &mut Match, t: f64, body: &str) {
    let mut tickets = Vec::new();
    for part in body.split('|').map(str::trim) {
        if let Some(c) = SCORE.captures(part) {
            if let Ok(n) = c[2].parse() {
                tickets.push((c[1].to_string(), n));
            }
        } else if let Some(c) = part.strip_prefix('m').and_then(clock) {
            m.clock = m.clock.max(c);
        }
    }
    if !tickets.is_empty() {
        m.scores.push(Score { t, tickets });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const LOG: &str = "\
0:00:01.000  PRINT    hello
0:03:38.572  MATCH    start  RTS  |  TOWNS AND TRENCHES, GRASSLAND  |  size MEDIUM  |  REBELS v MILITIA (REBELS) (you)  |  seed 2  |  joined VERSUS  |  rules CONQUEST 400  |  ai GAMBIT
0:03:38.575  LOG      match record rec_x_1.jsonl
0:03:56.642  STATE    m0:10  |  26 fps, worst 952 ms, 68 slow  |  REBELS 11 men 2 hulls 1 bases 0 sheds, supply 840, manpower 30, flags 0, tickets 400  |  MILITIA 11 men 3 hulls 1 bases 0 sheds, supply 496, manpower 45, flags 0, tickets 390  |  memory 1.3 GB free
0:06:26.533  POINT    REBELS took capture point 1 from nobody
1:06:13.449  MATCH    over  MILITIA wins: REBELS has run out of tickets  (you won)  after 61:13
";

    #[test]
    fn reads_a_match() {
        let ms = parse(LOG);
        assert_eq!(ms.len(), 1);
        let m = &ms[0];
        assert_eq!(m.record.as_deref(), Some("rec_x_1.jsonl"));
        assert_eq!(m.side_names, ["REBELS", "MILITIA"]);
        assert_eq!(m.rules, "CONQUEST 400");
        assert_eq!(m.kind, "joined VERSUS");
        assert_eq!(m.clock, 10.0);
        assert_eq!(m.scores[0].tickets, [("REBELS".to_string(), 400), ("MILITIA".to_string(), 390)]);
        let o = m.outcome.as_ref().unwrap();
        assert_eq!((o.winner.as_str(), o.you_won), ("MILITIA", Some(true)));
        assert_eq!(o.reason, "REBELS has run out of tickets");
        assert_eq!(m.lines.len(), 2);
    }

    #[test]
    fn ties_players_to_sides() {
        let log = "\
0:00:01.0  CHAT     side 0  Early: in the lobby
0:00:02.0  MATCH    start  RTS  |  BLUE v RED (you)  |  joined VERSUS
0:00:03.0  CHAT     Ann: hello
0:00:03.0  CHAT     side 1  Ann: hello
0:00:04.0  CHAT     (team) side 1  Two Words: side 0  Fake: hi
0:00:05.0  CHAT     (team) side 1  Ann: again
0:00:06.0  RTS      BLUE is out: Bob left the match
0:00:06.0  PLAYER   side 0  Eve:
0:00:06.0  PLAYER   side 0 army 2  Kim:
0:00:07.0  NET      session closed: Bob left the match.
0:00:08.0  CHAT     side 0  Late: next lobby
";
        let want = [(1, "Ann".to_string()), (1, "Two Words".to_string()), (0, "Bob".to_string()), (0, "Eve".to_string()), (0, "Kim".to_string())];
        let m = &parse(log)[0];
        assert_eq!(m.players, want);
        assert_eq!(m.places, [(0, 2, "Kim".to_string())]);
    }

    #[test]
    fn names_the_quiet_players() {
        let log = "\
started   2026-12-25 22:00:00
0:00:01.0  PRINT    [net] joining x.x.x.x:24850
0:00:01.1  NET      Loading MYPC's map ...
0:00:02.0  MATCH    start  RTS  |  BLUE (you) v RED  |  seed 5  |  joined CO-OP
0:00:03.0  NET      session closed: MYPC left the match.
0:00:04.0  PRINT    [net] joining x.x.x.x:24850
0:00:04.1  NET      Loading Kim's map ...
0:00:05.0  MATCH    start  RTS  |  BLUE (you) v RED  |  seed 6  |  joined CO-OP
0:00:06.0  NET      session closed: Me left the match.
0:01:01.0  PRINT    [net] joining steam:1
0:01:01.1  NET      Loading Ann's map ...
0:01:01.2  PRINT    [net] building the host's match: mode 4, seed 7, seat team 1 force 2
0:01:02.0  MATCH    start  RTS  |  BLUE v RED (you)  |  seed 7  |  joined VERSUS
0:01:03.0  NET      session closed: The host left the match.
0:02:02.0  MATCH    start  RTS  |  BLUE (you) v RED  |  seed 8  |  hosting VERSUS
0:02:03.0  PRINT    [net] peer 11 connected over Steam (1, seat w2)
0:02:03.1  PRINT    [net] hello from Two Words (v0.1.2  build 1 Dec 10:47)
0:02:03.2  PRINT    [net] peer 12 is Steam 2 through its battle's window (seat e1)
0:02:03.3  PRINT    [net] hello from Bob (v0.1.2  build 1 Dec 10:47)
0:02:04.0  NET      session closed: Me left the match.
";
        let own = |side: usize, name: &str| (side, name.to_string());
        let mut ms = parse(log);
        let friend = ms.remove(1);
        assert_eq!((ms[0].players.len(), ms[0].host.as_ref()), (0, None), "a battle alone");
        assert_eq!((friend.players, friend.host.as_deref()), (vec![own(0, "Me")], Some("Kim")));
        assert_eq!(ms[1].players, [own(1, "Me")]);
        assert_eq!((ms[1].host.as_deref(), ms[1].seat, ms[1].seed), (Some("Ann"), Some((1, 2)), Some(7)));
        assert_eq!(ms[1].began.unwrap().to_string(), "2026-12-25 22:01:02");
        assert_eq!(ms[2].players, [own(0, "Two Words"), own(1, "Bob"), own(0, "Me")]);
        assert_eq!(ms[2].places.iter().map(|p| (p.0, p.1)).collect::<Vec<_>>(), [(0, 1), (1, 0), (0, 0)]);
    }

    #[test]
    fn tells_watching_from_playing() {
        let start = "0:00:09.0  MATCH    start  RTS  |  BLUE (you) v RED\n";
        let log = format!(
            "0:00:01.0  PRINT    [replay] from the menu: user://replays/a.dflr\n{start}\
             0:01:00.0  PRINT    [replay] ended\n{start}"
        );
        assert_eq!(parse(&log).iter().map(|m| m.watched).collect::<Vec<_>>(), [true, false]);
    }

    #[test]
    fn surveys_the_land() {
        let log = "\
0:00:01.0  PRINT    [town] 1 of 1 panel blocks raised (sections x storeys: 2x3 at 29,14) in 2 ms
0:00:02.0  PRINT    [backdrop] winter village built in 915 ms
0:00:03.0  PRINT    [town] 2 of 3 panel blocks raised (sections x storeys: 1x4 at 161,-535, 1x3 at 135,-567) in 418 ms
0:00:04.0  PRINT    [conquest] 3 flags, 400 tickets a side  (LEGACY's rule)  A:DUBANKA@(-394,570) B:CITY SQUARE@(49,62) G@(67,518)
0:00:05.0  PRINT    [Defilade] 1 towns, 1006 roads, 104 plots -- 108 buildings, 0 yards · rivers=2 3107m 2253m rockcover=4, 5 bridges (19/19 spans) · planting -- 9 cactus, 7767 trees
0:00:06.0  MATCH    start  RTS  |  BLUE (you) v RED
0:00:07.0  PRINT    [midphoto] laid out: 104 tiles, heights -14.3..95.3; 227 left
0:00:08.0  MATCH    start  RTS  |  BLUE (you) v RED
";
        let ms = parse(log);
        let l = &ms[0].land;
        assert_eq!(l.flats, [(1, 4, 161, -535), (1, 3, 135, -567)]);
        assert_eq!(l.places[1], ("B".into(), "CITY SQUARE".into(), 49, 62));
        assert_eq!(l.places[2], ("G".into(), "".into(), 67, 518));
        assert_eq!((l.rivers.as_deref(), l.bridges), (Some(&[3107, 2253][..]), Some(5)));
        assert_eq!((l.buildings, l.trees, l.heights), (Some(108), Some(7767), Some((-14.3, 95.3))));
        assert_eq!(ms[1].land, Land::default());
    }

    #[test]
    fn clock_reads_hours() {
        assert_eq!(clock("1:06:13.5"), Some(3973.5));
        assert_eq!(clock("nope"), None);
    }
}
