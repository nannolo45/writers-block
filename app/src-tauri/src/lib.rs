//! The Tauri app: thin glue between the screen and the Rust crates (PLAN, section 4).
//! Phase 0 holds only what the spikes need: app_info, default_vault and spike_scan.

use serde::Serialize;
use std::path::PathBuf;

#[derive(Serialize)]
struct AppInfo {
    version: &'static str,
    os: &'static str,
    arch: &'static str,
}

#[derive(Serialize)]
struct ScanResult {
    path: String,
    files: u64,
    folders: u64,
    markdown: u64,
    bytes: u64,
    list_ms: u64,
    read_ms: u64,
    errors: Vec<String>,
}

#[tauri::command]
fn app_info() -> AppInfo {
    AppInfo {
        version: env!("CARGO_PKG_VERSION"),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
    }
}

/// Where the vault is expected by default: Documents/Vault (open question 2: a normal folder on the phone).
#[tauri::command]
fn default_vault() -> String {
    let base: PathBuf = if cfg!(target_os = "android") {
        PathBuf::from("/storage/emulated/0/Documents")
    } else {
        std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" })
            .map(|h| PathBuf::from(h).join("Documents"))
            .unwrap_or_else(|| PathBuf::from("."))
    };
    base.join("Vault").to_string_lossy().into_owned()
}

/// Spike 1: list the vault and read every note once, timed. Runs off the screen's thread.
#[tauri::command]
async fn spike_scan(path: String, read: bool) -> Result<ScanResult, String> {
    let p = PathBuf::from(&path);
    if !p.is_dir() {
        return Err(format!("Not a folder, or not allowed yet: {path}"));
    }
    let r = tauri::async_runtime::spawn_blocking(move || wb_vault::scan::scan(&p, read))
        .await
        .map_err(|e| e.to_string())?;
    Ok(ScanResult {
        path,
        files: r.files,
        folders: r.folders,
        markdown: r.markdown,
        bytes: r.bytes,
        list_ms: r.list_ms,
        read_ms: r.read_ms,
        errors: r.errors,
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Linux: WebKitGTK shows a blank window with some NVIDIA drivers; this is Tauri's documented workaround.
    #[cfg(target_os = "linux")]
    if std::path::Path::new("/proc/driver/nvidia").exists()
        && std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none()
    {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }

    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            app_info,
            default_vault,
            spike_scan
        ])
        .run(tauri::generate_context!())
        .expect("error while running Writer's Block");
}
