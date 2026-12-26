//! What the online page calls, by way of `web/worker.js`. Text and bytes go in through
//! `reserve`; every answer is left in one buffer, found with `answer` and `answer_len`.
//! Calls return 1 when they worked, or 0 with the reason as the answer.

use crate::battle::Battle;
use crate::library::{Library, Source};
use std::cell::RefCell;
use std::sync::Arc;

#[derive(Default)]
struct State {
    /// Handed to the page to fill before a call.
    given: Vec<u8>,
    waiting: Vec<Source>,
    library: Library,
    /// Only one, as a phone has little memory to spare.
    open: Option<(String, Battle)>,
    answer: Vec<u8>,
}

thread_local!(static STATE: RefCell<State> = RefCell::default());

fn reply(work: impl FnOnce(&mut State) -> Result<Vec<u8>, String>) -> u32 {
    STATE.with_borrow_mut(|s| {
        s.answer = Vec::new();
        let done = work(s);
        let ok = done.is_ok();
        s.answer = done.unwrap_or_else(String::into_bytes);
        ok as u32
    })
}

fn open<'a>(s: &'a mut State) -> Result<&'a Battle, String> {
    let id = String::from_utf8(std::mem::take(&mut s.given)).map_err(|e| e.to_string())?;
    if s.open.as_ref().is_none_or(|(k, _)| *k != id) {
        s.open = None;
        let item = s.library.get(&id).ok_or("no such battle")?;
        s.open = Some((id, item.load().map_err(|e| format!("{e:#}"))?));
    }
    Ok(&s.open.as_ref().unwrap().1)
}

/// Makes room for what the next call needs and tells where to put it.
#[no_mangle]
pub extern "C" fn reserve(len: usize) -> *mut u8 {
    STATE.with_borrow_mut(|s| {
        s.given = vec![0; len];
        s.given.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn answer() -> *const u8 {
    STATE.with_borrow(|s| s.answer.as_ptr())
}

#[no_mangle]
pub extern "C" fn answer_len() -> usize {
    STATE.with_borrow(|s| s.answer.len())
}

/// Takes a zip whose name fills the first `name_len` bytes given. `list` then reads it.
#[no_mangle]
pub extern "C" fn add(name_len: usize) -> u32 {
    reply(|s| {
        let given = std::mem::take(&mut s.given);
        let (name, zip) = given.split_at_checked(name_len).ok_or("bad name")?;
        let name = String::from_utf8_lossy(name).into_owned();
        if !zip.starts_with(b"PK") {
            return Err(format!("{name} is not a zip file"));
        }
        s.waiting.push(Source::Memory(name, Arc::from(zip)));
        Ok(vec![])
    })
}

#[no_mangle]
pub extern "C" fn list() -> u32 {
    reply(|s| {
        if !s.waiting.is_empty() {
            s.open = None;
            s.library = s.library.with(std::mem::take(&mut s.waiting));
        }
        serde_json::to_vec(&s.library.listing()).map_err(|e| e.to_string())
    })
}

#[no_mangle]
pub extern "C" fn battle() -> u32 {
    reply(|s| serde_json::to_vec(open(s)?).map_err(|e| e.to_string()))
}

#[no_mangle]
pub extern "C" fn frames() -> u32 {
    reply(|s| Ok(open(s)?.frames.clone()))
}
