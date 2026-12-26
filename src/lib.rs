//! Reads Defilade battle reports. The desktop program (`main.rs`) serves them to a browser
//! on the same computer; the online version (`online.rs`) runs inside the browser itself.

pub mod battle;
pub mod library;
pub mod log;
pub mod replay;

#[cfg(target_arch = "wasm32")]
mod online;
