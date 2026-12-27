//! Finds every battle in a set of report zips. Reports saved during one session
//! repeat each other's files, so each file is taken from the zip with the
//! fullest copy of it.

use crate::battle::{self, Battle, Head};
use crate::log;
use crate::replay::{self, Replay};
use anyhow::{Context, Result};
use serde::Serialize;
use std::collections::{BTreeMap, HashMap};
use std::fs::File;
use std::io::{BufRead, BufReader, Cursor, Read, Seek};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use zip::ZipArchive;

/// Far above any real recording; stops a broken or hostile zip filling memory.
const MAX_ENTRY: u64 = 1 << 30;

#[derive(Clone)]
pub enum Source {
    Disk(PathBuf),
    Memory(String, Arc<[u8]>),
}

trait ReadSeek: Read + Seek {}
impl<T: Read + Seek> ReadSeek for T {}

impl Source {
    pub fn name(&self) -> String {
        match self {
            Source::Disk(p) => p.file_name().unwrap_or_default().to_string_lossy().into_owned(),
            Source::Memory(n, _) => n.clone(),
        }
    }

    fn open(&self) -> Result<ZipArchive<Box<dyn ReadSeek>>> {
        let r: Box<dyn ReadSeek> = match self {
            Source::Disk(p) => Box::new(BufReader::new(File::open(p)?)),
            Source::Memory(_, b) => Box::new(Cursor::new(b.clone())),
        };
        Ok(ZipArchive::new(r)?)
    }

    fn text(&self, entry: &str) -> Result<String> {
        let mut zip = self.open()?;
        let mut bytes = Vec::new();
        zip.by_name(entry)?.take(MAX_ENTRY).read_to_end(&mut bytes)?;
        Ok(String::from_utf8(bytes).unwrap_or_else(|e| String::from_utf8_lossy(e.as_bytes()).into_owned()))
    }

    /// The heading of a recording, and what it shows of the first seconds.
    fn first_lines(&self, entry: &str) -> Result<(String, Vec<String>)> {
        let mut zip = self.open()?;
        let mut file = BufReader::new(zip.by_name(entry)?.take(4 << 20));
        let mut head = String::new();
        file.read_line(&mut head)?;
        let clock = |l: &str| l.split_once("\"m\":")?.1.split([',', '}']).next()?.parse::<f64>().ok();
        let rest = file.lines().map_while(Result::ok).take(400).take_while(|l| clock(l).is_none_or(|m| m <= 3.0));
        Ok((head, rest.collect()))
    }
}

/// The fullest copy of one file.
#[derive(Clone)]
struct Copy {
    source: Source,
    entry: String,
    size: u64,
}

#[derive(Clone, Serialize)]
pub struct Item {
    pub id: String,
    pub head: Head,
    pub outcome: Option<log::Outcome>,
    pub duration: Option<f64>,
    pub kind: String,
    pub report: String,
    /// The game's record of a replay being watched, not a match of its own.
    pub watched: bool,
    pub has_replay: bool,
    #[serde(skip)]
    pub replay: Option<Replay>,
    #[serde(skip)]
    recording: Copy,
    #[serde(skip)]
    log: Option<Copy>,
}

#[derive(Default)]
pub struct Library {
    sources: Vec<Source>,
    replays: Option<PathBuf>,
    items: BTreeMap<String, Item>,
    pub problems: Vec<String>,
}

impl Library {
    pub fn open(paths: &[PathBuf], replays: Option<PathBuf>) -> Self {
        let mut sources = Vec::new();
        let mut problems = Vec::new();
        for p in paths {
            if p.is_dir() {
                match zips_in(p) {
                    Ok(z) => sources.extend(z),
                    Err(e) => problems.push(format!("{}: {e}", p.display())),
                }
            } else {
                sources.push(Source::Disk(p.clone()));
            }
        }
        let mut lib = Library { sources, problems, replays, ..Default::default() };
        lib.index();
        lib
    }

    /// The same library with more reports in it.
    pub fn with(&self, more: Vec<Source>) -> Self {
        let mut sources = self.sources.clone();
        sources.extend(more);
        let mut lib = Library { sources, replays: self.replays.clone(), ..Default::default() };
        lib.index();
        lib
    }

    /// Reports dropped onto the page, which live only in memory.
    pub fn uploads(&self) -> Vec<Source> {
        self.sources.iter().filter(|s| matches!(s, Source::Memory(..))).cloned().collect()
    }

    pub fn reports(&self) -> usize {
        self.sources.len()
    }

    /// What the page lists.
    pub fn listing(&self) -> serde_json::Value {
        serde_json::json!({ "battles": self.items(), "reports": self.reports(), "problems": self.problems })
    }

    pub fn items(&self) -> Vec<Item> {
        let mut v: Vec<Item> = self.items.values().cloned().collect();
        v.sort_by(|a, b| b.head.started.cmp(&a.head.started).then_with(|| b.id.cmp(&a.id)));
        v
    }

    pub fn get(&self, id: &str) -> Option<Item> {
        self.items.get(id).cloned()
    }

    fn index(&mut self) {
        let mut best: HashMap<String, Copy> = HashMap::new();
        for source in &self.sources {
            let mut zip = match source.open() {
                Ok(z) => z,
                Err(e) => {
                    self.problems.push(format!("{}: {e}", source.name()));
                    continue;
                }
            };
            for i in 0..zip.len() {
                let Ok(f) = zip.by_index_raw(i) else { continue };
                let entry = f.name().to_string();
                let file = entry.rsplit(['/', '\\']).next().unwrap_or(&entry).to_string();
                let wanted = (file.starts_with("rec_") && file.ends_with(".jsonl"))
                    || (file.starts_with("play_") && file.ends_with(".log"));
                if wanted && best.get(&file).is_none_or(|c| f.size() > c.size) {
                    best.insert(file, Copy { source: source.clone(), entry, size: f.size() });
                }
            }
        }

        let (logs, recordings): (Vec<_>, Vec<_>) = best.into_iter().partition(|(n, _)| n.ends_with(".log"));
        // Which log tells of which recording, and how that match went.
        let mut told: HashMap<String, (log::Match, Copy)> = HashMap::new();
        let mut hosted: Vec<log::Match> = Vec::new();
        for (copy, matches) in parallel(&logs, |(_, c)| {
            let found = c.source.text(&c.entry).map(|t| log::parse(&t)).unwrap_or_default();
            // The lines are read again when a battle is opened.
            let brief = found.into_iter().map(|m| log::Match { lines: vec![], scores: vec![], ..m });
            (c.clone(), brief.collect::<Vec<_>>())
        }) {
            for m in matches {
                // A match hosted here may run in a process of its own, whose log is the one
                // that names the guests.
                if m.kind.starts_with("hosting") && !m.players.is_empty() {
                    hosted.push(m.clone());
                }
                if let Some(rec) = m.record.clone() {
                    told.insert(rec, (m, copy.clone()));
                }
            }
        }

        let replays = self.replays.as_deref().map(replay::list).unwrap_or_default();
        for (file, copy, head) in parallel(&recordings, |(n, c)| {
            let head = c.source.first_lines(&c.entry).and_then(|(first, rest)| {
                let mut head = battle::read_head(&first)?;
                head.count_armies(rest.iter().map(String::as_str));
                Ok(head)
            });
            (n.clone(), c.clone(), head)
        }) {
            let mut head = match head {
                Ok(h) => h,
                Err(e) => {
                    self.problems.push(format!("{file}: {e}"));
                    continue;
                }
            };
            let (mut m, log) = told.remove(&file).unzip();
            if let Some(m) = &mut m {
                for h in &hosted {
                    if same_match(h, m) {
                        h.places.iter().for_each(|(side, army, name)| m.place(*side, *army, name.clone()));
                        h.players.iter().for_each(|(side, name)| m.meet(*side, name.clone()));
                    }
                }
                head.learn(m);
            }
            let id = file.trim_start_matches("rec_").trim_end_matches(".jsonl").to_string();
            let watched = m.as_ref().is_some_and(|m| m.watched);
            let replay = replays.iter().find(|r| !watched && is_replay_of(r, &head)).cloned();
            let item = Item {
                watched,
                has_replay: replay.is_some(),
                replay,
                id: id.clone(),
                head,
                duration: m.as_ref().map(|m| m.clock),
                kind: m.as_ref().map(|m| m.kind.clone()).unwrap_or_default(),
                outcome: m.and_then(|m| m.outcome),
                report: copy.source.name(),
                recording: copy,
                log,
            };
            self.items.insert(id, item);
        }
    }
}

impl Item {
    pub fn load(&self) -> Result<Battle> {
        let rec = &self.recording;
        let text = rec.source.text(&rec.entry).with_context(|| rec.source.name())?;
        let file = format!("rec_{}.jsonl", self.id);
        let matched = self
            .log
            .as_ref()
            .and_then(|c| c.source.text(&c.entry).ok())
            .and_then(|t| log::parse(&t).into_iter().rfind(|m| m.record.as_deref() == Some(&file)));
        let mut b = battle::build(&text, matched.as_ref())?;
        b.head = self.head.clone(); // which knows more of the players
        // A battle is worth showing even when its replay cannot be read.
        b.replay = self.replay.as_ref().and_then(|r| {
            replay::link(r, &b.clock).inspect_err(|e| eprintln!("{}: {e:#}", r.path.display())).ok()
        });
        Ok(b)
    }
}

/// Two accounts of one match, by the window and by the battle's own process, which
/// starts its clock up to a few minutes apart.
fn same_match(a: &log::Match, b: &log::Match) -> bool {
    let near = a.began.zip(b.began).is_some_and(|(a, b)| (a - b).num_seconds().abs() < 300);
    near && !b.watched && a.seed.is_some() && a.seed == b.seed && a.side_names == b.side_names
}

/// The game names a replay when the match is asked for, up to a minute or so before
/// the battle's record starts.
fn is_replay_of(r: &Replay, head: &Head) -> bool {
    let read = |s: &str| chrono::NaiveDateTime::parse_from_str(&s.replace('T', " "), "%Y-%m-%d %H:%M:%S").ok();
    match (read(&r.made), read(&head.started)) {
        (Some(a), Some(b)) => r.seed == head.map_seed && (-5..180).contains(&(b - a).num_seconds()),
        _ => false,
    }
}

fn zips_in(dir: &Path) -> Result<Vec<Source>> {
    let mut v: Vec<PathBuf> = std::fs::read_dir(dir)?
        .filter_map(|e| Some(e.ok()?.path()))
        .filter(|p| p.extension().is_some_and(|e| e.eq_ignore_ascii_case("zip")))
        .collect();
    v.sort();
    Ok(v.into_iter().map(Source::Disk).collect())
}

/// Runs `f` over the list on a few threads; the order of the results is not kept.
fn parallel<T: Sync, R: Send>(list: &[T], f: impl Fn(&T) -> R + Sync) -> Vec<R> {
    if cfg!(target_arch = "wasm32") {
        return list.iter().map(f).collect(); // a browser page has no threads to give
    }
    let threads = std::thread::available_parallelism().map_or(2, |n| (n.get() / 2).clamp(1, 6));
    let next = AtomicUsize::new(0);
    let out = Mutex::new(Vec::with_capacity(list.len()));
    std::thread::scope(|s| {
        for _ in 0..threads {
            s.spawn(|| {
                while let Some(item) = list.get(next.fetch_add(1, Ordering::Relaxed)) {
                    let r = f(item);
                    out.lock().unwrap().push(r);
                }
            });
        }
    });
    out.into_inner().unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The page lists the online examples from this file without fetching them, so it has to say
    /// what the zips say. `UPDATE_EXAMPLES=1 cargo test` writes it anew after they change.
    #[test]
    fn examples_json_matches_the_zips() {
        let online = Path::new(env!("CARGO_MANIFEST_DIR")).join("online");
        let library = Library::open(&[online.join("examples")], None);
        assert_eq!(library.problems, Vec::<String>::new());
        let read = |text: &str| serde_json::from_str::<serde_json::Value>(text).unwrap();
        let found = read(&serde_json::to_string(&library.items()).unwrap()); // read back, so numbers round alike
        let file = online.join("examples.json");
        if std::env::var_os("UPDATE_EXAMPLES").is_some() {
            std::fs::write(&file, found.to_string()).unwrap();
        }
        let listed = read(&std::fs::read_to_string(&file).unwrap());
        assert!(listed == found, "examples.json is out of date");
        for b in found.as_array().unwrap() {
            let id = b["id"].as_str().unwrap();
            assert!(online.join(format!("examples/{id}.zip")).exists(), "{id} is not in a zip of its own name");
        }
    }
}
