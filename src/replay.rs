//! Defilade's own replays (`replay_*.dflr`): every network packet of a match with
//! the time it was sent. The game plays them from the start and cannot seek.
//!
//! Layout, little-endian: `"DFLR" u16 version u32 length`, a Godot-encoded
//! dictionary of that length, then records of `u8 kind u64 microseconds u32 length
//! payload`. Kind 1 is a packet (its first byte 5 is LIVE, where play begins).
//! Kind 3 is a mark: 1 paused, 2 resumed, 3 the end with the played time as a u64.

use anyhow::{bail, ensure, Context, Result};
use serde::Serialize;
use std::fs::File;
use std::io::{BufReader, BufWriter, Read, Write};
use std::path::{Path, PathBuf};

const PACKET: u8 = 1;
const MARK: u8 = 3;
const LIVE: u8 = 5;
const MAX_RECORD: u32 = 64 << 20;
/// A clip runs through what comes before its moment this many times faster.
const RUSH: u64 = 60;

#[derive(Clone, Debug)]
pub struct Replay {
    pub path: PathBuf,
    /// `2026-12-23T09:56:25`, local time.
    pub made: String,
    pub seed: i64,
    pub build: String,
    pub size: u64,
}

/// What the page needs to show the game's replay clock.
#[derive(Serialize)]
pub struct Link {
    file: String,
    build: String,
    size: u64,
    length: f64,
    /// `(match seconds, replay clock seconds)`, both rising.
    map: Vec<(f64, f64)>,
}

struct Header {
    version: u16,
    dict: Vec<u8>,
}

fn read_header(r: &mut impl Read) -> Result<Header> {
    let mut b = [0; 10];
    r.read_exact(&mut b)?;
    ensure!(&b[..4] == b"DFLR", "not a Defilade replay");
    let version = u16::from_le_bytes([b[4], b[5]]);
    ensure!(version == 1, "replay format {version} is newer than this viewer knows");
    let len = u32::from_le_bytes(b[6..].try_into()?) as usize;
    ensure!(len < 1 << 20, "the replay's header is damaged");
    let mut dict = vec![0; len];
    r.read_exact(&mut dict)?;
    Ok(Header { version, dict })
}

/// Where the value of a dictionary key begins: its type tag. Strings are
/// `u32 4, u32 length, bytes` padded to four.
fn value_of(dict: &[u8], key: &str) -> Option<usize> {
    let mut want = 4u32.to_le_bytes().to_vec();
    want.extend((key.len() as u32).to_le_bytes());
    want.extend(key.as_bytes());
    want.resize(want.len().next_multiple_of(4), 0);
    let at = dict.windows(want.len()).position(|w| w == want)?;
    Some(at + want.len())
}

fn u32_at(b: &[u8], at: usize) -> Option<u32> {
    Some(u32::from_le_bytes(b.get(at..at + 4)?.try_into().ok()?))
}

fn text(dict: &[u8], key: &str) -> Option<(usize, String)> {
    let at = value_of(dict, key)?;
    let len = u32_at(dict, at + 4).filter(|_| u32_at(dict, at) == Some(4))? as usize;
    Some((at + 8, String::from_utf8(dict.get(at + 8..at + 8 + len)?.to_vec()).ok()?))
}

fn integer(dict: &[u8], key: &str) -> Option<i64> {
    let at = value_of(dict, key)?;
    match u32_at(dict, at)? {
        2 => Some(u32_at(dict, at + 4)? as i32 as i64),
        // The high half of the tag says the integer is 64 bits wide.
        0x1_0002 => Some(i64::from_le_bytes(dict.get(at + 4..at + 12)?.try_into().ok()?)),
        _ => None,
    }
}

pub fn list(dir: &Path) -> Vec<Replay> {
    let Ok(entries) = std::fs::read_dir(dir) else { return Vec::new() };
    entries
        .filter_map(|e| {
            let path = e.ok()?.path();
            if path.extension()? != "dflr" {
                return None;
            }
            let mut f = File::open(&path).ok()?;
            let size = f.metadata().ok()?.len();
            let dict = read_header(&mut f).ok()?.dict;
            Some(Replay {
                made: text(&dict, "made")?.1,
                seed: integer(&dict, "seed")?,
                build: text(&dict, "build").map(|b| b.1).unwrap_or_default(),
                path,
                size,
            })
        })
        .collect()
}

fn next_record(r: &mut impl Read) -> Result<Option<(u8, u64, u32)>> {
    let mut b = [0; 13];
    // A game that crashed leaves a short tail; what came before it still plays.
    if r.read_exact(&mut b).is_err() {
        return Ok(None);
    }
    let len = u32::from_le_bytes(b[9..].try_into()?);
    ensure!(len > 0 && len <= MAX_RECORD, "the replay has a damaged record");
    Ok(Some((b[0], u64::from_le_bytes(b[1..9].try_into()?), len)))
}

/// When play began, was paused and ended, in the file's microseconds.
struct Timeline {
    live: u64,
    end: u64,
    pauses: Vec<(u64, u64)>,
}

impl Timeline {
    fn read(path: &Path) -> Result<Self> {
        let mut r = BufReader::with_capacity(1 << 16, File::open(path)?);
        read_header(&mut r)?;
        let (mut live, mut end, mut pauses, mut open) = (None, 0, Vec::new(), None);
        while let Some((kind, t, len)) = next_record(&mut r)? {
            let mut first = [0];
            if r.read_exact(&mut first).is_err() {
                break;
            }
            r.seek_relative(len as i64 - 1)?;
            end = t;
            match (kind, first[0]) {
                (PACKET, LIVE) => live = live.or(Some(t)),
                (MARK, 1) if live.is_some() => open = open.or(Some(t)),
                (MARK, 2) => pauses.extend(open.take().map(|from| (from, t))),
                _ => {}
            }
        }
        pauses.extend(open.map(|from| (from, end)));
        Ok(Timeline { live: live.context("the replay never went live")?, end, pauses })
    }

    /// The clock the game shows: time since LIVE without the pauses.
    fn clock(&self, t: u64) -> u64 {
        let t = t.clamp(self.live, self.end);
        let paused: u64 = self.pauses.iter().map(|&(a, b)| t.clamp(a, b) - a).sum();
        t - self.live - paused
    }
}

/// Lines a battle up with its replay. `clock` is the battle recording's
/// `(session seconds, match seconds)`. A slow battle's match clock falls behind real
/// time, and the replay runs in real time, so the two meet through the session clock.
pub fn link(replay: &Replay, clock: &[(f64, f64)]) -> Result<Link> {
    let line = Timeline::read(&replay.path)?;
    let (Some(first), Some(last)) = (clock.first(), clock.last()) else { bail!("the battle is empty") };
    // Both files stop when the match does. If the battle's was saved earlier,
    // use the start, which the battle reaches a few seconds sooner.
    let span = (line.end - line.live) as f64 / 1e6;
    let lead = last.0 - first.0 - span;
    let offset = if lead.abs() < 15.0 { lead } else { 4.0 };
    let mut map: Vec<(f64, f64)> = Vec::new();
    for (i, &(t, m)) in clock.iter().enumerate() {
        if i % 5 == 0 || i + 1 == clock.len() {
            let us = ((t - first.0 - offset).max(0.0) * 1e6) as u64 + line.live;
            map.push((m, line.clock(us) as f64 / 1e6));
        }
    }
    Ok(Link {
        file: replay.path.file_name().unwrap_or_default().to_string_lossy().into_owned(),
        build: replay.build.clone(),
        size: replay.size,
        length: line.clock(line.end) as f64 / 1e6,
        map,
    })
}

/// Writes a new replay beside the old one that rushes to `at` on the replay clock and
/// then plays on as recorded. The game needs every packet from the start to know the
/// battlefield, so none are dropped, only sent sooner. The old file is only read.
pub fn clip(replay: &Replay, at: f64, made: &str) -> Result<PathBuf> {
    ensure!(made.len() == 19 && made.is_ascii(), "bad date");
    let line = Timeline::read(&replay.path)?;
    ensure!(at.is_finite() && at >= 0.0, "bad moment");
    let at = ((at * 1e6) as u64).min(line.clock(line.end));
    let saved = at - at / RUSH;
    let skipped: Vec<_> = line.pauses.iter().filter(|p| line.clock(p.0) < at).collect();
    let paused: u64 = skipped.iter().map(|p| p.1 - p.0).sum();

    let mut r = BufReader::with_capacity(1 << 16, File::open(&replay.path)?);
    let mut head = read_header(&mut r)?;
    let (place, old) = text(&head.dict, "made").context("the replay has no date")?;
    ensure!(old.len() == made.len(), "the replay's date is not as expected");
    head.dict[place..place + made.len()].copy_from_slice(made.as_bytes());

    let name = format!("replay_{}.dflr", made.replace('T', "_").replace(':', "-"));
    let path = replay.path.with_file_name(name);
    ensure!(!path.exists(), "a replay with this time already exists; try again in a second");
    let part = path.with_extension("part");
    let mut write = || -> Result<()> {
        let mut w = BufWriter::with_capacity(1 << 20, File::create_new(&part)?);
        w.write_all(b"DFLR")?;
        w.write_all(&head.version.to_le_bytes())?;
        w.write_all(&(head.dict.len() as u32).to_le_bytes())?;
        w.write_all(&head.dict)?;
        let mut body = Vec::new();
        while let Some((kind, t, len)) = next_record(&mut r)? {
            body.resize(len as usize, 0);
            if r.read_exact(&mut body).is_err() {
                break;
            }
            let clock = line.clock(t);
            let time = if t < line.live {
                t
            } else if clock < at {
                line.live + clock / RUSH
            } else {
                t - paused - saved
            };
            if kind == MARK {
                if skipped.iter().any(|p| p.0 == t || p.1 == t) {
                    continue;
                }
                if body[0] == 3 && body.len() == 9 {
                    let played = u64::from_le_bytes(body[1..].try_into()?);
                    body[1..].copy_from_slice(&played.saturating_sub(saved).to_le_bytes());
                }
            }
            w.write_all(&[kind])?;
            w.write_all(&time.to_le_bytes())?;
            w.write_all(&len.to_le_bytes())?;
            w.write_all(&body)?;
        }
        w.into_inner()?.sync_all()?;
        Ok(())
    };
    let done = write().and_then(|()| Ok(std::fs::rename(&part, &path)?));
    if let Err(e) = done {
        let _ = std::fs::remove_file(&part);
        return Err(e.context("could not write the clip"));
    }
    Ok(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    const SEC: u64 = 1_000_000;

    fn string(s: &str) -> Vec<u8> {
        let mut v = 4u32.to_le_bytes().to_vec();
        v.extend((s.len() as u32).to_le_bytes());
        v.extend(s.as_bytes());
        v.resize(v.len().next_multiple_of(4), 0);
        v
    }

    fn sample(dir: &Path) -> Replay {
        let mut dict = vec![27, 0, 0, 0, 2, 0, 0, 0];
        dict.extend([string("made"), string("2026-01-02T03:04:05"), string("seed")].concat());
        dict.extend([2, 0, 0, 0, 77, 0, 0, 0]);
        let mut f = b"DFLR\x01\x00".to_vec();
        f.extend((dict.len() as u32).to_le_bytes());
        f.extend(dict);
        let end = [&[3u8][..], &(170 * SEC).to_le_bytes()].concat();
        // Live at 10 s; paused from 40 to 70 and from 160 to 170; over at 220.
        let records: [(u8, u64, &[u8]); 10] = [
            (1, 1, &[0x82]), (1, 10, &[5]), (3, 10, &[2]), (3, 40, &[1]), (3, 70, &[2]),
            (1, 130, &[0x90, 1]), (1, 150, &[0x90, 2]), (3, 160, &[1]), (3, 170, &[2]), (3, 220, &end),
        ];
        for (kind, t, body) in records {
            f.push(kind);
            f.extend((t * SEC).to_le_bytes());
            f.extend((body.len() as u32).to_le_bytes());
            f.extend(body);
        }
        std::fs::create_dir_all(dir).unwrap();
        std::fs::write(dir.join("replay_a.dflr"), f).unwrap();
        list(dir).remove(0)
    }

    fn folder(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("defilade-viewer-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        d
    }

    #[test]
    fn reads_the_header_and_clock() {
        let dir = folder("clock");
        let r = sample(&dir);
        assert_eq!((r.seed, r.made.as_str()), (77, "2026-01-02T03:04:05"));
        let line = Timeline::read(&r.path).unwrap();
        assert_eq!([10, 40, 55, 70, 130, 220].map(|t| line.clock(t * SEC) / SEC), [0, 30, 30, 30, 90, 170]);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn links_through_session_time() {
        let dir = folder("link");
        let r = sample(&dir);
        // The battle starts 4 s before LIVE and its match clock runs at half speed.
        let clock: Vec<_> = (0..=214).map(|s| (1000.0 + s as f64, s as f64 / 2.0)).collect();
        let l = link(&r, &clock).unwrap();
        assert_eq!(l.length, 170.0);
        assert_eq!(l.map[0], (0.0, 0.0));
        // Session second 124 is file second 130, clock 90.
        assert!(l.map.contains(&(62.5, 91.0)), "{:?}", l.map);
        assert_eq!(l.map.last(), Some(&(107.0, 170.0)));
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn clip_rushes_to_the_moment_and_leaves_the_original() {
        let dir = folder("clip");
        let r = sample(&dir);
        let before = std::fs::read(&r.path).unwrap();
        let path = clip(&r, 90.0, "2026-12-26T10:00:00").unwrap();
        assert_eq!(std::fs::read(&r.path).unwrap(), before);
        assert_eq!(path.file_name().unwrap(), "replay_2026-12-26_10-00-00.dflr");

        let mut f = File::open(&path).unwrap();
        assert_eq!(text(&read_header(&mut f).unwrap().dict, "made").unwrap().1, "2026-12-26T10:00:00");
        let mut got = Vec::new();
        while let Some((kind, t, len)) = next_record(&mut f).unwrap() {
            let mut b = vec![0; len as usize];
            f.read_exact(&mut b).unwrap();
            got.push((kind, t as f64 / 1e6, b[0]));
            if b.len() == 9 {
                assert_eq!(u64::from_le_bytes(b[1..].try_into().unwrap()), 81_500_000);
            }
        }
        // 90 s take 1.5 s; the first pause is gone, the second stays.
        let want = [(1, 1.0, 0x82), (1, 10.0, 5), (3, 10.0, 2), (1, 11.5, 0x90), (1, 31.5, 0x90), (3, 41.5, 1), (3, 51.5, 2), (3, 101.5, 3)];
        assert_eq!(got, want);
        assert_eq!(Timeline::read(&path).unwrap().clock(u64::MAX), 81_500_000);
        assert!(clip(&r, 90.0, "2026-12-26T10:00:00").is_err());
        assert!(!dir.join("replay_2026-12-26_10-00-00.part").exists());
        std::fs::remove_dir_all(dir).unwrap();
    }
}
