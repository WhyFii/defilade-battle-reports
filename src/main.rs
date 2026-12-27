use axum::{
    body::Bytes,
    extract::{DefaultBodyLimit, Path, Query, State},
    extract::Request,
    http::{header, HeaderMap, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use defilade_viewer::battle::Battle;
use defilade_viewer::library::{Library, Source};
use defilade_viewer::replay;
use serde::Deserialize;
use serde_json::json;
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::{Arc, Mutex, RwLock};
use std::time::Instant;

const USAGE: &str = "\
Usage: defilade-viewer [--port N] [--replays FOLDER] [--no-browser] [REPORT.zip | FOLDER]...

With no paths it looks for a folder named \"Defilade reports\" on your desktop.
Replays come from the game's own folder unless --replays names another.";

struct App {
    paths: Vec<PathBuf>,
    replays: Option<PathBuf>,
    library: RwLock<Library>,
    /// The last few battles opened, newest last.
    recent: Mutex<Vec<(String, Arc<Battle>)>>,
}

type Shared = Arc<App>;

const HELLO: &str = "defilade-viewer";

#[tokio::main]
async fn main() {
    if let Err(e) = run().await {
        eprintln!("\n{e:#}");
        // Started with a double-click, the window would close before this could be read.
        eprintln!("\nTekan Enter untuk menutup. / Press Enter to close.");
        let _ = std::io::stdin().read_line(&mut String::new());
        std::process::exit(1);
    }
}

async fn run() -> anyhow::Result<()> {
    let mut chosen: Option<u16> = None;
    let mut browser = true;
    let mut paths = Vec::new();
    let mut replays = game_replays();
    let mut args = std::env::args_os().skip(1);
    while let Some(a) = args.next() {
        match a.to_str() {
            Some("--port") => {
                let v = args.next().and_then(|v| v.to_str()?.parse().ok());
                chosen = Some(v.ok_or_else(|| anyhow::anyhow!("--port needs a number\n\n{USAGE}"))?);
            }
            Some("--replays") => {
                let v = args.next().map(PathBuf::from);
                replays = Some(v.ok_or_else(|| anyhow::anyhow!("--replays needs a folder\n\n{USAGE}"))?);
            }
            Some("--no-browser") => browser = false,
            Some("-h" | "--help") => {
                println!("{USAGE}");
                return Ok(());
            }
            _ => paths.push(PathBuf::from(a)),
        }
    }
    if paths.is_empty() {
        paths.extend(default_folder());
    }
    if paths.is_empty() {
        println!("Folder laporan tidak ditemukan. Seret file zip laporan ke halaman di browser.\nNo reports folder found. Drop report zips onto the page, or pass a folder.");
    }

    let Some((listener, port)) = listen(chosen).await? else {
        println!("Aplikasi sudah berjalan. / The viewer is already running.");
        return Ok(());
    };
    println!("Membaca laporan pertempuran / Reading your battle reports");
    let began = Instant::now();
    let library = Library::open(&paths, replays.clone());
    println!(
        "{} battles in {} reports, read in {:.1} s",
        library.items().len(),
        library.reports(),
        began.elapsed().as_secs_f32()
    );
    for p in &library.problems {
        eprintln!("skipped {p}");
    }

    let app = Arc::new(App { paths, replays, library: RwLock::new(library), recent: Mutex::default() });
    let router = Router::new()
        .route("/", get(|| asset("text/html; charset=utf-8", include_str!("../web/index.html"))))
        .route("/app.js", get(|| asset("text/javascript; charset=utf-8", include_str!("../web/app.js"))))
        .route("/symbols.js", get(|| asset("text/javascript; charset=utf-8", include_str!("../web/symbols.js"))))
        .route("/russian.js", get(|| asset("text/javascript; charset=utf-8", include_str!("../web/russian.js"))))
        .route("/language.js", get(|| asset("text/javascript; charset=utf-8", include_str!("../web/language.js"))))
        .route("/moments.js", get(|| asset("text/javascript; charset=utf-8", include_str!("../web/moments.js"))))
        .route("/armies.js", get(|| asset("text/javascript; charset=utf-8", include_str!("../web/armies.js"))))
        .route("/shots.js", get(|| asset("text/javascript; charset=utf-8", include_str!("../web/shots.js"))))
        .route("/scene.js", get(|| asset("text/javascript; charset=utf-8", include_str!("../web/scene.js"))))
        .route("/ground.js", get(|| asset("text/javascript; charset=utf-8", include_str!("../web/ground.js"))))
        .route("/yapplay.webp", get(|| asset("image/webp", include_bytes!("../web/yapplay.webp").as_slice())))
        .route("/style.css", get(|| asset("text/css; charset=utf-8", include_str!("../web/style.css"))))
        .route("/api/hello", get(|| async { HELLO }))
        .route("/api/library", get(list))
        .route("/api/rescan", post(rescan))
        .route("/api/upload", post(upload).layer(DefaultBodyLimit::max(256 << 20)))
        .route("/api/battle/{id}", get(battle_json))
        .route("/api/battle/{id}/frames", get(battle_frames))
        .route("/api/battle/{id}/clip", post(make_clip))
        .layer(middleware::from_fn(own_page_only))
        .with_state(app);

    let url = format!("http://localhost:{port}");
    println!("\nBuka / Open: {url}\n\nBiarkan jendela ini terbuka selama dipakai. Tutup untuk berhenti.\nKeep this window open while you use it. Close it to stop.");
    if browser {
        open_browser(&url);
    }
    axum::serve(listener, router).await?;
    Ok(())
}

/// Loopback only: reports hold chat and machine details. `None` when a viewer is
/// already running, which is then shown instead.
async fn listen(chosen: Option<u16>) -> anyhow::Result<Option<(tokio::net::TcpListener, u16)>> {
    let first = chosen.unwrap_or(7878);
    let last = if chosen.is_some() { first } else { first + 9 };
    for port in first..=last {
        if let Ok(l) = tokio::net::TcpListener::bind(("127.0.0.1", port)).await {
            return Ok(Some((l, port)));
        }
        if chosen.is_none() && is_viewer(port) {
            open_browser(&format!("http://localhost:{port}"));
            return Ok(None);
        }
    }
    anyhow::bail!("Port {first} is in use by another program. Try --port with another number.")
}

fn is_viewer(port: u16) -> bool {
    let ask = || -> std::io::Result<String> {
        let wait = Some(std::time::Duration::from_secs(3));
        let mut s = std::net::TcpStream::connect(("127.0.0.1", port))?;
        s.set_read_timeout(wait)?;
        s.set_write_timeout(wait)?;
        write!(s, "GET /api/hello HTTP/1.1\r\nHost: localhost:{port}\r\nConnection: close\r\n\r\n")?;
        let mut answer = Vec::new();
        s.take(2000).read_to_end(&mut answer)?;
        Ok(String::from_utf8_lossy(&answer).into_owned())
    };
    ask().is_ok_and(|a| a.ends_with(HELLO))
}

fn open_browser(url: &str) {
    #[cfg(windows)]
    let done = std::process::Command::new("rundll32").args(["url.dll,FileProtocolHandler", url]).spawn();
    #[cfg(target_os = "macos")]
    let done = std::process::Command::new("open").arg(url).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let done = std::process::Command::new("xdg-open").arg(url).spawn();
    if done.is_err() {
        println!("Buka {url} di browser. / Open {url} in your browser.");
    }
}

/// Turns away other websites open in the same browser: a foreign name pointed at
/// this computer shows in Host, a request sent from another page shows in Origin.
fn from_own_page(headers: &HeaderMap) -> bool {
    let text = |name| headers.get(name).map(|v: &header::HeaderValue| v.to_str().unwrap_or("?"));
    let Some(host) = text(header::HOST) else { return false };
    let name = host.rsplit_once(':').map_or(host, |(name, _)| name);
    matches!(name, "localhost" | "127.0.0.1") && text(header::ORIGIN).is_none_or(|o| o == format!("http://{host}"))
}

async fn own_page_only(request: Request, next: Next) -> Response {
    if from_own_page(request.headers()) {
        next.run(request).await
    } else {
        fail(StatusCode::FORBIDDEN, "only the viewer's own page may ask")
    }
}

fn default_folder() -> Option<PathBuf> {
    // The desktop may have been moved, to OneDrive or another drive.
    let home = dirs::home_dir();
    let usual = ["OneDrive/Desktop", "Desktop"].iter().filter_map(|d| Some(home.as_ref()?.join(d)));
    dirs::desktop_dir().into_iter().chain(usual).map(|d| d.join("Defilade reports")).find(|p| p.is_dir())
}

fn game_replays() -> Option<PathBuf> {
    let dir = PathBuf::from(std::env::var_os("APPDATA")?).join("Godot/app_userdata/Defilade/replays");
    dir.is_dir().then_some(dir)
}

async fn asset(kind: &'static str, body: impl IntoResponse) -> impl IntoResponse {
    ([(header::CONTENT_TYPE, kind), (header::CACHE_CONTROL, "no-cache")], body)
}

fn fail(code: StatusCode, why: impl ToString) -> Response {
    (code, Json(json!({ "error": why.to_string() }))).into_response()
}

fn listing(lib: &Library) -> Response {
    Json(lib.listing()).into_response()
}

async fn list(State(app): State<Shared>) -> Response {
    listing(&app.library.read().unwrap())
}

/// Swaps in a freshly built library. Battles may have grown, so the cache goes too.
async fn replace(app: Shared, make: impl FnOnce(&App) -> Library + Send + 'static) -> Response {
    let done = tokio::task::spawn_blocking(move || {
        let lib = make(&app);
        let mut slot = app.library.write().unwrap();
        *slot = lib;
        app.recent.lock().unwrap().clear();
        listing(&slot)
    });
    done.await.unwrap_or_else(|e| fail(StatusCode::INTERNAL_SERVER_ERROR, e))
}

async fn rescan(State(app): State<Shared>) -> Response {
    replace(app, |app| {
        let uploads = app.library.read().unwrap().uploads();
        let lib = Library::open(&app.paths, app.replays.clone());
        if uploads.is_empty() { lib } else { lib.with(uploads) }
    })
    .await
}

#[derive(Deserialize)]
struct UploadName {
    name: String,
}

async fn upload(State(app): State<Shared>, Query(q): Query<UploadName>, body: Bytes) -> Response {
    if !body.starts_with(b"PK") {
        return fail(StatusCode::BAD_REQUEST, format!("{} is not a zip file", q.name));
    }
    let source = Source::Memory(q.name, Arc::from(&body[..]));
    replace(app, |app| app.library.read().unwrap().with(vec![source])).await
}

async fn open(app: Shared, id: String) -> Result<Arc<Battle>, Response> {
    let done = tokio::task::spawn_blocking(move || {
        // Held while loading, so the page's two requests share one read of the file.
        let mut recent = app.recent.lock().unwrap();
        if let Some((_, b)) = recent.iter().find(|(k, _)| *k == id) {
            return Ok(b.clone());
        }
        let Some(item) = app.library.read().unwrap().get(&id) else {
            return Err(fail(StatusCode::NOT_FOUND, "no such battle"));
        };
        let b = Arc::new(item.load().map_err(|e| fail(StatusCode::UNPROCESSABLE_ENTITY, format!("{e:#}")))?);
        if recent.len() >= 3 {
            recent.remove(0);
        }
        recent.push((id, b.clone()));
        Ok(b)
    });
    done.await.unwrap_or_else(|e| Err(fail(StatusCode::INTERNAL_SERVER_ERROR, e)))
}

async fn battle_json(State(app): State<Shared>, Path(id): Path<String>) -> Response {
    match open(app, id).await {
        Ok(b) => Json(&*b).into_response(),
        Err(r) => r,
    }
}

async fn battle_frames(State(app): State<Shared>, Path(id): Path<String>) -> Response {
    match open(app, id).await {
        Ok(b) => ([(header::CONTENT_TYPE, "application/octet-stream")], b.frames.clone()).into_response(),
        Err(r) => r,
    }
}

#[derive(Deserialize)]
struct Moment {
    /// Seconds on the replay clock.
    at: f64,
}

async fn make_clip(
    State(app): State<Shared>,
    Path(id): Path<String>,
    Query(q): Query<Moment>,
    headers: HeaderMap,
) -> Response {
    // Other sites can post to localhost but cannot add a header, so this keeps
    // them from filling the disk.
    if !headers.contains_key("x-defilade-viewer") {
        return fail(StatusCode::FORBIDDEN, "only the viewer's own page can make clips");
    }
    let done = tokio::task::spawn_blocking(move || {
        let Some(replay) = app.library.read().unwrap().get(&id).and_then(|i| i.replay) else {
            return fail(StatusCode::NOT_FOUND, "this battle has no replay");
        };
        let made = chrono::Local::now().format("%Y-%m-%dT%H:%M:%S").to_string();
        match replay::clip(&replay, q.at, &made) {
            Ok(p) => Json(json!({ "file": p.file_name().unwrap_or_default().to_string_lossy(), "made": made })).into_response(),
            Err(e) => fail(StatusCode::INTERNAL_SERVER_ERROR, format!("{e:#}")),
        }
    });
    done.await.unwrap_or_else(|e| fail(StatusCode::INTERNAL_SERVER_ERROR, e))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn answers_only_its_own_page() {
        let ok = |pairs: &[(header::HeaderName, &'static str)]| {
            from_own_page(&pairs.iter().map(|(k, v)| (k.clone(), header::HeaderValue::from_static(v))).collect())
        };
        assert!(ok(&[(header::HOST, "localhost:7878")]));
        assert!(ok(&[(header::HOST, "127.0.0.1:7878"), (header::ORIGIN, "http://127.0.0.1:7878")]));
        assert!(!ok(&[(header::HOST, "evil.example:7878")]));
        assert!(!ok(&[(header::HOST, "localhost:7878"), (header::ORIGIN, "https://evil.example")]));
        assert!(!ok(&[(header::HOST, "localhost:7878"), (header::ORIGIN, "null")]));
        assert!(!ok(&[]));
    }
}
