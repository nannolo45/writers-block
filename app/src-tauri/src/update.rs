//! Updates from inside the app on the laptop (0.40.0, his ask after 0.39.0 did it on the phone).
//!
//! The screen (`state/updates.svelte.ts`) finds the release on GitHub and asks for this device's file
//! (`update_kind` says which: the Windows installer, the AppImage, or the .deb / .rpm the app was installed from).
//! `update_download` fetches it in the background (progress through `update_state`); once the screen has saved
//! everything, `update_apply` installs it and starts the new version:
//! - Windows: the NSIS installer runs with `/P /UPDATE` (passive: a progress bar, no questions, the app reopened
//!   after), as Tauri's own updater does; the app closes so its files can be replaced;
//! - Linux AppImage: the new file replaces the old one in place (same folder, so the rename is atomic) and starts;
//! - Linux .deb / .rpm: `pkexec` asks for the password in a window, then `dpkg -i` / `rpm -U`, then the app restarts.
//!
//! Only files from this repository's releases are accepted.

use serde::Serialize;
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;

const DOWNLOADS: &str = "https://github.com/nannolo45/writers-block/releases/download/";

/// How far an update is: `idle`, `download`, `ready` (downloaded, waiting for the screen to save and apply),
/// `installing`, or `error` (with `error`).
#[derive(Serialize, Clone, specta::Type)]
pub struct UpdateState {
    phase: String,
    got: f64,
    total: f64,
    error: String,
}

struct Inner {
    phase: &'static str,
    got: u64,
    total: u64,
    error: String,
    file: Option<PathBuf>,
}

static STATE: Mutex<Inner> = Mutex::new(Inner {
    phase: "idle",
    got: 0,
    total: 0,
    error: String::new(),
    file: None,
});

/// Cancel (his ask, 20 Dec): the download loop stops at its next block and removes the part.
static CANCEL: AtomicBool = AtomicBool::new(false);

/// Stops a download (or forgets one that is in and not installed yet).
pub fn cancel() {
    let mut s = STATE.lock().unwrap();
    match s.phase {
        "download" => CANCEL.store(true, Ordering::SeqCst),
        "ready" | "error" => {
            if let Some(f) = s.file.take() {
                let _ = std::fs::remove_file(f);
            }
            s.phase = "idle";
            s.error.clear();
        }
        _ => {}
    }
}

fn set_error(e: String) {
    let mut s = STATE.lock().unwrap();
    s.phase = "error";
    s.error = e;
}

/// Which file this installation updates from: `windows`, `appimage`, `deb`, `rpm`, `android` (the phone does it
/// in Kotlin), or `none` (run from a build folder: nothing to replace).
pub fn kind() -> &'static str {
    if cfg!(target_os = "android") {
        return "android";
    }
    if cfg!(windows) {
        return "windows";
    }
    if cfg!(target_os = "linux") {
        if std::env::var_os("APPIMAGE").is_some() {
            return "appimage";
        }
        return match tauri::utils::platform::bundle_type() {
            Some(tauri::utils::config::BundleType::Deb) => "deb",
            Some(tauri::utils::config::BundleType::Rpm) => "rpm",
            Some(tauri::utils::config::BundleType::AppImage) => "appimage",
            _ => "none",
        };
    }
    "none"
}

/// Which file of a release fits this installation (also checked by the screen's own `fileFor`).
fn fits(kind: &str, url: &str) -> bool {
    let name = url.rsplit('/').next().unwrap_or("");
    match kind {
        "windows" => name.ends_with("-setup.exe"),
        "appimage" => name.ends_with(".AppImage"),
        "deb" => name.ends_with(".deb"),
        "rpm" => name.ends_with(".rpm"),
        _ => false,
    }
}

pub fn state() -> UpdateState {
    let s = STATE.lock().unwrap();
    UpdateState {
        phase: s.phase.to_string(),
        got: s.got as f64,
        total: s.total as f64,
        error: s.error.clone(),
    }
}

/// Starts the download; `update_state` follows it.
pub fn download(url: String) -> Result<(), String> {
    let k = kind();
    if !url.starts_with(DOWNLOADS) || !fits(k, &url) {
        return Err("Not an update of Writer’s Block for this computer.".into());
    }
    {
        let mut s = STATE.lock().unwrap();
        if s.phase == "download" || s.phase == "installing" {
            return Ok(());
        }
        s.phase = "download";
        s.got = 0;
        s.total = 0;
        s.error.clear();
        s.file = None;
    }
    CANCEL.store(false, Ordering::SeqCst);
    std::thread::spawn(move || match fetch(&url, k) {
        Ok(file) => {
            let mut s = STATE.lock().unwrap();
            s.phase = "ready";
            s.file = Some(file);
        }
        Err(_) if CANCEL.load(Ordering::SeqCst) => {
            let mut s = STATE.lock().unwrap();
            s.phase = "idle";
            s.got = 0;
        }
        Err(e) => set_error(format!("The update did not download: {e}")),
    });
    Ok(())
}

/// Where the download goes: beside the AppImage (so it can replace it with a rename), else the temporary folder.
fn target(kind: &str, url: &str) -> Result<PathBuf, String> {
    let name = url
        .rsplit('/')
        .next()
        .unwrap_or("update")
        .replace(['/', '\\'], "_");
    if kind == "appimage" {
        let current =
            PathBuf::from(std::env::var_os("APPIMAGE").ok_or("Not started as an AppImage.")?);
        let dir = current.parent().ok_or("The AppImage has no folder.")?;
        return Ok(dir.join(format!(".{name}.part")));
    }
    let dir = std::env::temp_dir().join("writers-block-update");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(name))
}

fn fetch(url: &str, kind: &str) -> Result<PathBuf, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_connect(Some(Duration::from_secs(20)))
        .timeout_recv_response(Some(Duration::from_secs(60)))
        .user_agent("writers-block")
        .build()
        .into();
    let mut res = agent.get(url).call().map_err(|e| e.to_string())?;
    let total = res
        .headers()
        .get("content-length")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(0);
    STATE.lock().unwrap().total = total;
    let path = target(kind, url)?;
    let mut out = std::fs::File::create(&path).map_err(|e| format!("{}: {e}", path.display()))?;
    let mut body = res.body_mut().as_reader();
    let mut buf = vec![0u8; 1 << 16];
    let mut got = 0u64;
    loop {
        if CANCEL.load(Ordering::SeqCst) {
            drop(out);
            let _ = std::fs::remove_file(&path);
            return Err("cancelled".into());
        }
        let n = body.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        out.write_all(&buf[..n]).map_err(|e| e.to_string())?;
        got += n as u64;
        STATE.lock().unwrap().got = got;
    }
    out.sync_all().map_err(|e| e.to_string())?;
    if total > 0 && got != total {
        let _ = std::fs::remove_file(&path);
        return Err(format!("only {got} of {total} bytes arrived"));
    }
    Ok(path)
}

/// Installs what `download` fetched and starts the new version. The screen has saved everything first.
pub fn apply(app: &tauri::AppHandle) -> Result<(), String> {
    let file = {
        let mut s = STATE.lock().unwrap();
        if s.phase != "ready" {
            return Err("Nothing downloaded to install.".into());
        }
        s.phase = "installing";
        s.file.clone().ok_or("Nothing downloaded to install.")?
    };
    let done = install(app, &file);
    if let Err(e) = &done {
        set_error(e.clone());
    }
    done
}

#[cfg(windows)]
fn install(app: &tauri::AppHandle, file: &std::path::Path) -> Result<(), String> {
    // Tauri's NSIS installer: /P passive (progress only), /UPDATE (an update: it reopens the app when done).
    std::process::Command::new(file)
        .args(["/P", "/UPDATE"])
        .spawn()
        .map_err(|e| format!("The installer did not start: {e}"))?;
    app.exit(0);
    Ok(())
}

#[cfg(target_os = "linux")]
fn install(app: &tauri::AppHandle, file: &std::path::Path) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    match kind() {
        "appimage" => {
            let current =
                PathBuf::from(std::env::var_os("APPIMAGE").ok_or("Not started as an AppImage.")?);
            let mode = std::fs::metadata(&current)
                .map(|m| m.permissions().mode())
                .unwrap_or(0o755)
                | 0o111;
            std::fs::set_permissions(file, std::fs::Permissions::from_mode(mode))
                .map_err(|e| e.to_string())?;
            std::fs::rename(file, &current)
                .map_err(|e| format!("The AppImage could not be replaced: {e}"))?;
            std::process::Command::new(&current)
                .spawn()
                .map_err(|e| format!("Updated; start it again by hand ({e})."))?;
            app.exit(0);
            Ok(())
        }
        k @ ("deb" | "rpm") => {
            let (cmd, arg) = if k == "deb" {
                ("dpkg", "-i")
            } else {
                ("rpm", "-U")
            };
            let ok = std::process::Command::new("pkexec")
                .arg(cmd)
                .arg(arg)
                .arg(file)
                .status()
                .map_err(|e| format!("pkexec is needed to install ({e})."))?;
            if !ok.success() {
                let mut s = STATE.lock().unwrap();
                // the password window closed or refused: the file stays, Update tries again
                s.phase = "ready";
                return Err("Not installed: the password was not given.".into());
            }
            let _ = std::fs::remove_file(file);
            app.restart();
        }
        _ => Err("This copy was not installed from a release (nothing to replace).".into()),
    }
}

#[cfg(not(any(windows, target_os = "linux")))]
fn install(_app: &tauri::AppHandle, _file: &std::path::Path) -> Result<(), String> {
    Err("Updates from inside the app are not made for this system.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_this_computers_file_is_taken() {
        let u = |n: &str| format!("{DOWNLOADS}v0.40.0/{n}");
        assert!(fits("windows", &u("Writer.s.Block_0.40.0_x64-setup.exe")));
        assert!(!fits("windows", &u("writers-block-0.40.0.apk")));
        assert!(fits("appimage", &u("Writer.s.Block_0.40.0_amd64.AppImage")));
        assert!(fits("deb", &u("Writer.s.Block_0.40.0_amd64.deb")));
        assert!(fits("rpm", &u("Writer.s.Block-0.40.0-1.x86_64.rpm")));
        assert!(!fits("rpm", &u("Writer.s.Block_0.40.0_amd64.deb")));
        assert!(download("https://example.com/x-setup.exe".into()).is_err());
    }
}
