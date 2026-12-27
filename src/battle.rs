//! Turns one `rec_*.jsonl` recording plus its match in the play log into what
//! the page draws: compact frames, time series, losses and an event feed.

use crate::log;
use anyhow::{bail, Result};
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::LazyLock;

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Side {
    pub name: String,
    pub faction: String,
    pub human: bool,
    pub general: String,
    pub team: i32,
    /// Known from the log, not the recording.
    #[serde(skip_deserializing)]
    pub players: Vec<String>,
    /// How many armies fought on it, 3 in a 3v3; 0 when it cannot be told.
    #[serde(skip_deserializing)]
    pub armies: usize,
    /// The player of each army, empty where the log does not tell which was theirs.
    #[serde(skip_deserializing)]
    pub seats: Vec<String>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Head {
    pub build: String,
    pub started: String,
    pub mode: String,
    pub size: String,
    pub style: String,
    pub layout: String,
    pub half: f32,
    pub player: i32,
    pub map_seed: i64,
    pub points: Vec<(String, f32, f32)>,
    pub sides: Vec<Side>,
    pub classes: Vec<String>,
    pub hulls: Vec<String>,
    pub sheds: Vec<String>,
    /// Whose game it was, when the side they were on is not known.
    #[serde(skip_deserializing)]
    pub host: Option<String>,
}

/// Every army starts with this many soldiers.
const FIRST_MEN: usize = 11;

impl Head {
    /// Counts the armies of each side from the soldiers in the first moments.
    pub fn count_armies<'a>(&mut self, lines: impl Iterator<Item = &'a str>) {
        let mut most = vec![0; self.sides.len()];
        for snap in lines.filter_map(|l| serde_json::from_str::<Snapshot>(l).ok()).take_while(|s| s.m <= 3.0) {
            for (side, most) in most.iter_mut().enumerate() {
                *most = snap.men.iter().filter(|u| u[1] as usize == side).count().max(*most);
            }
        }
        if most.iter().all(|n| *n > 0 && n % FIRST_MEN == 0) {
            for (side, n) in self.sides.iter_mut().zip(most) {
                side.armies = n / FIRST_MEN;
            }
        }
    }

    /// The side the host was on, if only one is possible: one with room left, and not
    /// ours when we hold its first place, which is always the host's.
    fn side_of_host(&self, m: &log::Match) -> Option<usize> {
        let ours = m.seat?;
        let mut open = (0..self.sides.len())
            .filter(|&i| self.sides[i].players.len() < self.sides[i].armies && ours != (i, 0));
        open.next().filter(|_| open.next().is_none())
    }

    /// Adds what only the log knows about the sides.
    pub fn learn(&mut self, m: &log::Match) {
        // The log names two sides of one faction apart (REBELS v MILITIA).
        if m.side_names.len() == self.sides.len() {
            for (side, name) in self.sides.iter_mut().zip(&m.side_names) {
                side.name = name.clone();
            }
        }
        for (i, side) in self.sides.iter_mut().enumerate() {
            side.players = m.players.iter().filter(|p| p.0 == i).map(|p| p.1.clone()).collect();
        }
        if let Some(host) = m.host.as_ref().filter(|h| !m.players.iter().any(|p| p.1 == **h)) {
            match self.side_of_host(m) {
                Some(i) => self.sides[i].players.push(host.clone()),
                None => self.host = Some(host.clone()),
            }
        }
        for (i, side) in self.sides.iter_mut().enumerate() {
            side.seats = vec![String::new(); side.armies];
            let host = m.host.iter().filter(|h| side.players.contains(h)).map(|h| (0, h));
            for (army, name) in m.places.iter().filter(|p| p.0 == i).map(|p| (p.1, &p.2)).chain(host) {
                if let Some(seat) = side.seats.get_mut(army).filter(|s| s.is_empty()) {
                    *seat = name.clone();
                }
            }
            // The last one without a seat has the last seat.
            let mut left = side.players.iter().filter(|p| !side.seats.contains(p));
            let last = left.next().filter(|_| left.next().is_none() && side.players.len() == side.armies).cloned();
            if let (Some(name), Some(seat)) = (last, side.seats.iter_mut().find(|s| s.is_empty())) {
                *seat = name;
            }
        }
    }
}

/// `[id, side, type, x, z, health, flag]`
type Unit = [f32; 7];

#[derive(Deserialize)]
struct Snapshot {
    t: f64,
    m: f64,
    men: Vec<Unit>,
    veh: Vec<Unit>,
    str: Vec<Unit>,
    #[serde(default)]
    pts: Vec<i32>,
    #[serde(default)]
    eco: Vec<[f32; 2]>,
}

#[derive(Deserialize)]
struct MindRec {
    m: f64,
    team: i32,
    #[serde(default)]
    groups: Vec<Value>,
    #[serde(default)]
    believes: Value,
}

#[derive(Serialize)]
pub struct Mind {
    m: f64,
    team: i32,
    groups: Vec<Value>,
    believes: Value,
}

#[derive(Serialize)]
pub struct Event {
    pub m: f64,
    pub kind: &'static str,
    pub side: Option<usize>,
    pub text: String,
    pub pos: Option<(f32, f32)>,
}

#[derive(Serialize, Default)]
pub struct Series {
    /// Seconds of match time; every other list lines up with it, one list per side.
    pub m: Vec<f64>,
    pub men: Vec<Vec<u32>>,
    pub hulls: Vec<Vec<u32>>,
    pub supply: Vec<Vec<f32>>,
    pub manpower: Vec<Vec<f32>>,
    pub dead: Vec<Vec<u32>>,
    pub points: Vec<Vec<i32>>,
    /// Tickets come from the log on their own 15 s clock.
    pub ticket_m: Vec<f64>,
    pub tickets: Vec<Vec<Option<i32>>>,
}

#[derive(Serialize, Default, Clone)]
pub struct Tally {
    pub downed: u32,
    pub revived: u32,
    pub dead: u32,
    pub wrecked: u32,
    pub men_fielded: usize,
    pub hulls_fielded: usize,
    pub dead_by_class: BTreeMap<String, u32>,
    pub wrecked_by_hull: BTreeMap<String, u32>,
}

/// Where and when each man died or vehicle was wrecked.
#[derive(Serialize)]
pub struct Loss {
    m: f64,
    side: usize,
    vehicle: bool,
    x: f32,
    z: f32,
}

#[derive(Serialize)]
pub struct Battle {
    pub head: Head,
    pub duration: f64,
    pub outcome: Option<log::Outcome>,
    pub rules: String,
    pub kind: String,
    pub has_log: bool,
    pub land: Option<log::Land>,
    pub series: Series,
    pub tallies: Vec<Tally>,
    pub losses: Vec<Loss>,
    pub events: Vec<Event>,
    pub minds: Vec<Mind>,
    pub replay: Option<crate::replay::Link>,
    #[serde(skip)]
    pub frames: Vec<u8>,
    /// (session seconds, match seconds) of every snapshot.
    #[serde(skip)]
    pub clock: Vec<(f64, f64)>,
}

const SAMPLE_EVERY: f64 = 5.0;

#[derive(Deserialize)]
struct Kind {
    k: String,
}

/// Struct-of-arrays frames, little-endian, widest columns first so that every
/// column is aligned for a JavaScript typed array:
/// `u32 frames, u32 units, f32 time[frames], u32 first[frames+1], u32 id[units],
///  i16 x[units], i16 z[units], u8 class/side/type/health/flag[units]`.
/// Positions are in tenths of a metre; type 255 is a base (-1 in the recording).
#[derive(Default)]
struct Columns {
    time: Vec<f32>,
    first: Vec<u32>,
    id: Vec<u32>,
    x: Vec<i16>,
    z: Vec<i16>,
    bytes: [Vec<u8>; 5],
}

impl Columns {
    fn push(&mut self, s: &Snapshot) {
        self.time.push(s.m as f32);
        self.first.push(self.id.len() as u32);
        for (class, units) in [&s.men, &s.veh, &s.str].into_iter().enumerate() {
            for u in units {
                self.id.push(u[0] as u32);
                self.x.push((u[3] * 10.0) as i16);
                self.z.push((u[4] * 10.0) as i16);
                let kind = if u[2] < 0.0 { 255 } else { u[2] as u8 };
                let row = [class as u8, u[1] as u8, kind, u[5].clamp(0.0, 100.0) as u8, u[6] as u8];
                for (col, v) in self.bytes.iter_mut().zip(row) {
                    col.push(v);
                }
            }
        }
    }

    fn finish(mut self) -> Vec<u8> {
        self.first.push(self.id.len() as u32);
        let mut out = Vec::with_capacity(16 + self.time.len() * 8 + self.id.len() * 13);
        out.extend((self.time.len() as u32).to_le_bytes());
        out.extend((self.id.len() as u32).to_le_bytes());
        out.extend(self.time.iter().flat_map(|v| v.to_le_bytes()));
        out.extend(self.first.iter().chain(&self.id).flat_map(|v| v.to_le_bytes()));
        out.extend(self.x.iter().chain(&self.z).flat_map(|v| v.to_le_bytes()));
        out.extend(self.bytes.iter().flatten());
        out
    }
}

pub fn read_head(line: &str) -> Result<Head> {
    if serde_json::from_str::<Kind>(line)?.k != "head" {
        bail!("the recording does not begin with a head record");
    }
    Ok(serde_json::from_str(line)?)
}

fn name(list: &[String], i: f32) -> String {
    list.get(i as usize).cloned().unwrap_or_else(|| format!("TYPE {i}"))
}

struct Wreck {
    m: f64,
    side: usize,
    hull: String,
    x: f32,
    z: f32,
}

pub fn build(recording: &str, matched: Option<&log::Match>) -> Result<Battle> {
    let mut lines = recording.lines();
    let mut head = read_head(lines.next().unwrap_or_default())?;
    let n = head.sides.len();
    if let Some(m) = matched {
        head.learn(m);
    }

    let mut cols = Columns::default();
    let mut clock: Vec<(f64, f64)> = Vec::new();
    let mut s = Series {
        men: vec![vec![]; n],
        hulls: vec![vec![]; n],
        supply: vec![vec![]; n],
        manpower: vec![vec![]; n],
        dead: vec![vec![]; n],
        tickets: vec![vec![]; n],
        ..Default::default()
    };
    let mut tallies = vec![Tally::default(); n];
    let mut fielded: HashSet<(bool, u32)> = HashSet::new();
    let mut wrecked: HashSet<u32> = HashSet::new();
    let mut last_men: HashMap<u32, Unit> = HashMap::new();
    let (mut losses, mut wrecks, mut minds) = (Vec::new(), Vec::new(), Vec::new());

    for line in lines {
        // The last line of a live recording can be cut short; skip what will not parse.
        match serde_json::from_str::<Kind>(line).map(|k| k.k).as_deref() {
            Ok("M") => {
                if let Ok(r) = serde_json::from_str::<MindRec>(line) {
                    minds.push(Mind { m: r.m, team: r.team, groups: r.groups, believes: r.believes });
                }
                continue;
            }
            Ok("S") => {}
            _ => continue,
        }
        let Ok(snap) = serde_json::from_str::<Snapshot>(line) else { continue };
        // While the game is paused the match clock stands still.
        if clock.last().is_some_and(|&(_, m)| snap.m <= m) {
            continue;
        }
        clock.push((snap.t, snap.m));
        cols.push(&snap);

        let men: HashMap<u32, Unit> = snap.men.iter().map(|u| (u[0] as u32, *u)).collect();
        for (id, u) in &men {
            let side = u[1] as usize;
            if side >= n {
                continue;
            }
            if fielded.insert((false, *id)) {
                tallies[side].men_fielded += 1;
            }
            let was_down = last_men.get(id).is_some_and(|p| p[6] == 1.0);
            let is_down = u[6] == 1.0;
            tallies[side].downed += (is_down && !was_down) as u32;
            tallies[side].revived += (was_down && !is_down) as u32;
        }
        // A man who was down and is gone from the field died there.
        for (id, p) in &last_men {
            let side = p[1] as usize;
            if p[6] == 1.0 && !men.contains_key(id) && side < n {
                tallies[side].dead += 1;
                *tallies[side].dead_by_class.entry(name(&head.classes, p[2])).or_default() += 1;
                losses.push(Loss { m: snap.m, side, vehicle: false, x: p[3], z: p[4] });
            }
        }
        last_men = men;

        for u in &snap.veh {
            let (id, side) = (u[0] as u32, u[1] as usize);
            if side >= n {
                continue;
            }
            if fielded.insert((true, id)) {
                tallies[side].hulls_fielded += 1;
            }
            if u[6] == 1.0 && wrecked.insert(id) {
                let hull = name(&head.hulls, u[2]);
                tallies[side].wrecked += 1;
                *tallies[side].wrecked_by_hull.entry(hull.clone()).or_default() += 1;
                losses.push(Loss { m: snap.m, side, vehicle: true, x: u[3], z: u[4] });
                wrecks.push(Wreck { m: snap.m, side, hull, x: u[3], z: u[4] });
            }
        }

        if s.m.last().is_none_or(|&m| snap.m - m >= SAMPLE_EVERY) {
            s.m.push(snap.m);
            s.points.push(snap.pts.clone());
            for side in 0..n {
                let up = |v: &[Unit]| v.iter().filter(|u| u[1] as usize == side && u[6] != 1.0).count() as u32;
                let eco = snap.eco.get(side).copied().unwrap_or_default();
                s.men[side].push(up(&snap.men));
                s.hulls[side].push(up(&snap.veh));
                s.supply[side].push(eco[0]);
                s.manpower[side].push(eco[1]);
                s.dead[side].push(tallies[side].dead);
            }
        }
    }

    let mut events = Vec::new();
    if let Some(m) = matched {
        for score in &m.scores {
            s.ticket_m.push(match_time(&clock, score.t));
            for side in 0..n {
                let found = score.tickets.iter().find(|(name, _)| *name == head.sides[side].name);
                s.tickets[side].push(found.map(|f| f.1));
            }
        }
        events = feed(m, &head, &clock);
    }
    // Wrecks gone within the second between two snapshots are only in the log.
    for e in add_wrecks(&mut events, wrecks, &head) {
        let Some(side) = e.side else { continue };
        let hull = e.text.strip_prefix(&head.sides[side].name).and_then(|r| r.split(" (").next());
        tallies[side].wrecked += 1;
        *tallies[side].wrecked_by_hull.entry(hull.unwrap_or("?").trim().into()).or_default() += 1;
        if let Some((x, z)) = e.pos {
            losses.push(Loss { m: e.m, side, vehicle: true, x, z });
        }
    }
    losses.sort_by(|a, b| {
        a.m.total_cmp(&b.m).then(a.side.cmp(&b.side)).then(a.x.total_cmp(&b.x)).then(a.z.total_cmp(&b.z))
    });
    events.sort_by(|a, b| a.m.total_cmp(&b.m));

    Ok(Battle {
        duration: clock.last().map_or(0.0, |c| c.1),
        outcome: matched.and_then(|m| m.outcome.clone()),
        rules: matched.map(|m| m.rules.clone()).unwrap_or_default(),
        kind: matched.map(|m| m.kind.clone()).unwrap_or_default(),
        has_log: matched.is_some(),
        land: matched.map(|m| m.land.clone()).filter(|l| same_map(l, &head)),
        head,
        series: s,
        tallies,
        losses,
        events,
        minds,
        replay: None,
        frames: cols.finish(),
        clock,
    })
}

/// Guards against a log's description of some other map.
fn same_map(land: &log::Land, head: &Head) -> bool {
    land.places.len() == head.points.len()
        && land.places.iter().zip(&head.points).all(|(a, b)| (a.2 as f32 - b.1).abs() <= 1.5 && (a.3 as f32 - b.2).abs() <= 1.5)
}

/// Session time to match time, through the snapshots that carry both.
fn match_time(clock: &[(f64, f64)], t: f64) -> f64 {
    let i = clock.partition_point(|c| c.0 <= t);
    match (i.checked_sub(1).map(|j| clock[j]), clock.get(i)) {
        (Some((t0, m0)), Some(&(t1, m1))) => m0 + (m1 - m0) * ((t - t0) / (t1 - t0)).clamp(0.0, 1.0),
        (Some((_, m)), None) => m,
        _ => 0.0,
    }
}

static POINT: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"capture point (\d+)").unwrap());
static PLACE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?:\bat|\bon|\bdown|\bby the point \w+) \(?(-?\d+), ?(-?\d+)\)?").unwrap());
static NUMBERED: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\bside (\d)\b").unwrap());

fn feed(m: &log::Match, head: &Head, clock: &[(f64, f64)]) -> Vec<Event> {
    let mut out = Vec::new();
    for l in &m.lines {
        let kind = match l.tag.as_str() {
            "POINT" => "point",
            "BUILT" => "built",
            "LOST" | "CAPTURED" => "lost",
            "KNOCKED" => "wreck",
            "STRIKE" | "SF" | "MINES" | "NAPALM" | "JDAM" | "VICTORY" => "strike",
            "DROP" => "drop",
            "MADE" => "made",
            "CHAT" => "chat",
            "MARK" => "mark",
            _ => "match",
        };
        let mut text = l.text.replace("  ", " ");
        let mut pos = PLACE
            .captures(&text)
            .and_then(|c| Some((c[1].parse().ok()?, c[2].parse().ok()?)));
        if let Some(c) = POINT.captures(&l.text).filter(|_| kind == "point") {
            let point = c[1].parse::<usize>().ok().and_then(|i| head.points.get(i.checked_sub(1)?));
            if let Some((label, x, z)) = point {
                text = text.replace(&c[0], &format!("point {label}"));
                pos = Some((*x, *z));
            }
        }
        let by_name = head.sides.iter().position(|s| {
            text.strip_prefix(s.name.as_str()).is_some_and(|r| r.starts_with([' ', '\'']))
        });
        let side = by_name.or_else(|| {
            NUMBERED.captures(&text).and_then(|c| c[1].parse().ok()).filter(|i| *i < head.sides.len())
        });
        let verb = match l.tag.as_str() {
            "BUILT" => " built ",
            "LOST" => " lost ",
            _ => "",
        };
        if let Some(i) = by_name.filter(|_| !verb.is_empty()) {
            // "BLUE BARRACKS at" and "BLUE's supply lorry"
            let name = &head.sides[i].name;
            let rest = text[name.len()..].trim_start_matches("'s").trim_start();
            text = format!("{name}{verb}{rest}");
        }
        if kind != "chat" {
            for (i, s) in head.sides.iter().enumerate() {
                text = text.replace(&format!("side {i}"), &s.name);
            }
        }
        out.push(Event { m: match_time(clock, l.t), kind, side, text, pos });
    }
    out
}

/// Logs of versus games you joined carry no loss lines, so wrecks come from the
/// recording; the log's own line is kept where there is one because it names the killer.
/// Returns the logged wrecks that the recording never showed.
fn add_wrecks<'a>(events: &'a mut Vec<Event>, wrecks: Vec<Wreck>, head: &Head) -> Vec<&'a Event> {
    let mut used = HashSet::new();
    for w in wrecks {
        let label = format!("{} {} (knocked out)", head.sides[w.side].name, w.hull);
        let known = events.iter().enumerate().position(|(i, e)| {
            e.kind == "wreck"
                && !used.contains(&i)
                && (e.m - w.m).abs() < 6.0
                && e.text.starts_with(&label)
        });
        match known {
            Some(i) => {
                used.insert(i);
            }
            None => {
                used.insert(events.len());
                events.push(Event {
                    m: w.m,
                    kind: "wreck",
                    side: Some(w.side),
                    text: label,
                    pos: Some((w.x, w.z)),
                });
            }
        }
    }
    let missed = |(i, e): &(usize, &Event)| e.kind == "wreck" && !used.contains(i);
    events.iter().enumerate().filter(missed).map(|(_, e)| e).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const HEAD: &str = r#"{"k":"head","half":100,"player":0,"points":[["A",10,20]],"classes":["RIFLEMAN"],"hulls":["TANK"],"sheds":["BARRACKS"],"sides":[{"name":"BLUE","faction":"BLUE","human":true},{"name":"RED","faction":"RED"}]}"#;

    fn snap(m: f64, men: &str, veh: &str) -> String {
        format!(r#"{{"k":"S","t":{},"m":{m},"men":[{men}],"veh":[{veh}],"str":[[9,1,-1,5,5,100,1]],"pts":[-1],"eco":[[5,6],[7,8]]}}"#, m + 100.0)
    }

    #[test]
    fn counts_armies_and_places_the_host() {
        let men = |side: usize, n: usize| (0..n).map(|i| format!("[{},{side},1,0,0,100,0]", side * 100 + i)).collect::<Vec<_>>();
        let snaps = [snap(0.0, &men(0, 5).join(","), ""), snap(1.0, &[men(0, 22), men(1, 22)].concat().join(","), "")];
        let mut head = read_head(HEAD).unwrap();
        head.count_armies(snaps.iter().map(String::as_str));
        assert_eq!([head.sides[0].armies, head.sides[1].armies], [2, 2]);

        let known = |seat, players: &[(usize, &str)]| log::Match {
            seat: Some(seat),
            host: Some("Ann".into()),
            players: players.iter().map(|p| (p.0, p.1.to_string())).collect(),
            ..Default::default()
        };
        let mut h = head.clone();
        h.learn(&known((0, 0), &[(0, "Me")]));
        assert_eq!((h.sides[1].players.join(","), h.host), ("Ann".into(), None), "ours is the first place");
        let mut h = head.clone();
        h.learn(&known((0, 1), &[(0, "Me")]));
        assert_eq!(h.host.as_deref(), Some("Ann"), "either side is possible");
        let mut h = head.clone();
        h.learn(&known((0, 1), &[(0, "Me"), (1, "Bob"), (1, "Eve")]));
        assert_eq!(h.sides[0].players, ["Me", "Ann"], "the other side is full");
        assert_eq!(h.sides[0].seats, ["Ann", "Me"], "the host has the first place");
        assert_eq!(h.sides[1].seats, ["", ""]);
    }

    #[test]
    fn counts_downed_revived_dead_and_wrecked() {
        let rec = [
            HEAD.to_string(),
            snap(0.0, "[1,0,0,1,1,100,0],[2,1,0,2,2,100,0]", "[3,1,0,4,4,100,0]"),
            snap(1.0, "[1,0,0,1,1,0,1],[2,1,0,2,2,0,1]", "[3,1,0,4,4,-50,1]"),
            snap(1.0, "", ""), // paused: ignored
            snap(2.0, "[1,0,0,1,1,40,0]", "[3,1,0,4,4,-50,1]"),
            r#"{"k":"S","t":1"#.to_string(), // cut short
        ]
        .join("\n");
        let b = build(&rec, None).unwrap();
        assert_eq!((b.tallies[0].downed, b.tallies[0].revived, b.tallies[0].dead), (1, 1, 0));
        assert_eq!((b.tallies[1].downed, b.tallies[1].dead, b.tallies[1].wrecked), (1, 1, 1));
        assert_eq!(b.duration, 2.0);
        assert_eq!(b.events.len(), 1);
        // 3 frames; 4 + 4 + 3 units
        assert_eq!(b.frames[..8], [3, 0, 0, 0, 11, 0, 0, 0]);
        assert_eq!(b.frames.len(), 8 + 3 * 4 + 4 * 4 + 11 * (4 + 4 + 5));
    }

    #[test]
    fn names_points_and_maps_time() {
        let m = log::Match {
            lines: vec![log::Line { t: 101.5, tag: "POINT".into(), text: "RED took capture point 1 from nobody".into() }],
            ..Default::default()
        };
        let rec = [HEAD.to_string(), snap(0.0, "", ""), snap(1.0, "", ""), snap(2.0, "", "")].join("\n");
        let b = build(&rec, Some(&m)).unwrap();
        let e = &b.events[0];
        assert_eq!((e.m, e.side, e.pos), (1.5, Some(1), Some((10.0, 20.0))));
        assert_eq!(e.text, "RED took point A from nobody");
    }

    #[test]
    fn says_what_happened_to_a_building() {
        let line = |tag: &str, text: &str| log::Line { t: 101.0, tag: tag.into(), text: text.into() };
        let m = log::Match {
            lines: vec![line("BUILT", "RED BARRACKS at 4,4"), line("LOST", "BLUE's supply lorry (base at 7,-8)")],
            ..Default::default()
        };
        let b = build(&[HEAD.to_string(), snap(0.0, "", ""), snap(2.0, "", "")].join("\n"), Some(&m)).unwrap();
        assert_eq!(b.events[0].text, "RED built BARRACKS at 4,4");
        assert_eq!(b.events[1].text, "BLUE lost supply lorry (base at 7,-8)");
        assert_eq!(b.events[1].pos, Some((7.0, -8.0)));
    }

    #[test]
    fn counts_a_wreck_once_and_keeps_its_killer() {
        let line = |t, text: &str| log::Line { t, tag: "KNOCKED".into(), text: text.into() };
        let m = log::Match {
            lines: vec![
                line(101.2, "RED TANK (knocked out) at 4,4  by BLUE TANK"), // also in the recording
                line(101.4, "BLUE TANK (knocked out) at 7,8"),              // never seen as a wreck
            ],
            ..Default::default()
        };
        let rec = [HEAD.to_string(), snap(0.0, "", "[3,1,0,4,4,100,0]"), snap(2.0, "", "[3,1,0,4,4,0,1]")].join("\n");
        let b = build(&rec, Some(&m)).unwrap();
        assert_eq!(b.events.len(), 2);
        assert_eq!(b.events[0].text, "RED TANK (knocked out) at 4,4 by BLUE TANK");
        assert_eq!((b.tallies[0].wrecked, b.tallies[1].wrecked), (1, 1));
        assert_eq!(b.tallies[0].wrecked_by_hull["TANK"], 1);
    }
}
