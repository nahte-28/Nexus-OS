//! Pc bedienen: what NEXUS AI may do on the computer, each step only after the person allowed it
//! in NEXUS. Start a program from the Start menu, search and open files in the user's own folder,
//! set the volume, and move or close windows. Nothing runs through a shell, and nothing the page
//! sends is started unless this file found it itself (a Start menu shortcut, a window it listed, a
//! file inside the user's folder that does not run code).
//!
//! On Linux, programs go through `session::linux_apps` and windows are not supported yet.

use serde::Serialize;
use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, UNIX_EPOCH};
use tauri::Webview;

/// Only the NEXUS interface itself may control the computer.
fn allowed(webview: &Webview) -> Result<(), String> {
    if webview.label() == "main" {
        Ok(())
    } else {
        Err("Niet toegestaan".into())
    }
}

fn home_dir() -> Option<PathBuf> {
    std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from)
}

/// Runs blocking work off the async runtime.
async fn blocking<T: Send + 'static>(work: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work).await.map_err(|e| format!("Lukte niet: {e}"))?
}

// ---------------------------------------------------------------- programs (Windows)

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct PcApp {
    name: String,
    /// The shortcut's full path; only shortcuts found here again are started.
    id: String,
}

/// Uninstallers and help files in the Start menu are not programs to start.
fn is_noise(name: &str) -> bool {
    let lower = name.to_lowercase();
    ["uninstall", "verwijder", "readme", "help", "documentation", "release notes"].iter().any(|w| lower.contains(w))
}

/// The .lnk shortcuts in these folders and a few levels of subfolders, one per name.
fn shortcuts(dirs: &[PathBuf]) -> Vec<PcApp> {
    let mut list: Vec<PcApp> = Vec::new();
    let mut queue: VecDeque<(PathBuf, u8)> = dirs.iter().map(|d| (d.clone(), 0)).collect();
    while let Some((dir, depth)) = queue.pop_front() {
        let Ok(entries) = std::fs::read_dir(&dir) else { continue };
        for entry in entries.flatten() {
            let Ok(kind) = entry.file_type() else { continue };
            let path = entry.path();
            if kind.is_dir() {
                if depth < 3 {
                    queue.push_back((path, depth + 1));
                }
                continue;
            }
            let is_lnk = path.extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case("lnk"));
            let Some(name) = path.file_stem().and_then(|s| s.to_str()) else { continue };
            if !is_lnk || is_noise(name) || list.iter().any(|a| a.name.eq_ignore_ascii_case(name)) {
                continue;
            }
            list.push(PcApp { name: name.to_string(), id: path.to_string_lossy().into_owned() });
        }
    }
    list.sort_by_key(|a| a.name.to_lowercase());
    list
}

/// The Start menu for everyone and for this user.
fn start_menu_dirs() -> Vec<PathBuf> {
    let programs = ["Microsoft", "Windows", "Start Menu", "Programs"].iter().collect::<PathBuf>();
    ["ProgramData", "APPDATA"]
        .iter()
        .filter_map(std::env::var_os)
        .map(|base| PathBuf::from(base).join(&programs))
        .collect()
}

#[tauri::command]
pub async fn pc_apps(webview: Webview) -> Result<Vec<PcApp>, String> {
    allowed(&webview)?;
    if !cfg!(windows) {
        return Err("Gebruik de lijst met Linux-apps".into());
    }
    blocking(|| Ok(shortcuts(&start_menu_dirs()))).await
}

#[tauri::command]
pub async fn pc_app_open(webview: Webview, id: String) -> Result<(), String> {
    allowed(&webview)?;
    if !cfg!(windows) {
        return Err("Gebruik de lijst met Linux-apps".into());
    }
    let app = blocking(move || {
        shortcuts(&start_menu_dirs()).into_iter().find(|a| a.id == id).ok_or_else(|| "Dat programma staat niet in het Startmenu".to_string())
    })
    .await?;
    // Explorer starts a shortcut the way a click in the Start menu does.
    std::process::Command::new("explorer.exe")
        .arg(&app.id)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("{} starten mislukt: {e}", app.name))
}

// ---------------------------------------------------------------- files

/// Files that would run code instead of showing a document (same list as core/pc.ts).
const BLOCKED_EXTENSIONS: &[&str] = &[
    "exe", "com", "bat", "cmd", "ps1", "psm1", "vbs", "vbe", "js", "jse", "wsf", "wsh", "msi", "msp", "scr", "pif", "cpl",
    "hta", "reg", "lnk", "url", "jar", "appref-ms", "application", "gadget", "inf", "sh", "run", "appimage", "desktop", "py",
    "pyw", "msc", "scf", "settingcontent-ms", "library-ms", "search-ms",
];

fn blocked(path: &Path) -> bool {
    path.extension().and_then(|e| e.to_str()).is_some_and(|e| BLOCKED_EXTENSIONS.iter().any(|b| b.eq_ignore_ascii_case(e)))
}

/// Folders inside the user's folder that hold no documents, only programs' own data.
const SKIP_DIRS: &[&str] = &["node_modules", "AppData", "$Recycle.Bin", "Library", "__pycache__", "target", "venv"];

/// Where a named folder may be, in English, Dutch and inside OneDrive.
fn folder_names(folder: &str) -> &'static [&'static str] {
    match folder {
        "documents" => &["Documents", "Documenten", "OneDrive/Documents", "OneDrive/Documenten"],
        "downloads" => &["Downloads"],
        "desktop" => &["Desktop", "Bureaublad", "OneDrive/Desktop", "OneDrive/Bureaublad"],
        "pictures" => &["Pictures", "Afbeeldingen", "OneDrive/Pictures", "OneDrive/Afbeeldingen"],
        "music" => &["Music", "Muziek"],
        "videos" => &["Videos", "Video's"],
        _ => &[""],
    }
}

fn search_roots(home: &Path, folder: &str) -> Vec<PathBuf> {
    folder_names(folder)
        .iter()
        .map(|name| name.split('/').filter(|part| !part.is_empty()).fold(home.to_path_buf(), |path, part| path.join(part)))
        .filter(|p| p.is_dir())
        .collect()
}

#[derive(Serialize, Debug, PartialEq)]
pub struct FileHit {
    path: String,
    name: String,
    folder: bool,
    size: u64,
    /// Milliseconds since 1970.
    modified: u64,
}

#[derive(Serialize, Debug)]
pub struct FileSearch {
    hits: Vec<FileHit>,
    /// False when the search stopped early (time, size), so there may be more.
    complete: bool,
    /// The folders that were searched.
    roots: Vec<String>,
}

pub const MAX_HITS: usize = 30;
const MAX_VISITED: usize = 60_000;
const MAX_DEPTH: u8 = 8;
const TIME_BUDGET: Duration = Duration::from_secs(4);

/// Searches names that hold every word (any case), breadth first, without following links.
fn search(roots: &[PathBuf], query: &str, deadline: Instant) -> FileSearch {
    let words: Vec<String> = query.to_lowercase().split_whitespace().map(str::to_string).collect();
    let mut hits = Vec::new();
    let mut complete = true;
    let mut visited = 0usize;
    let mut queue: VecDeque<(PathBuf, u8)> = roots.iter().map(|r| (r.clone(), 0)).collect();
    'walk: while let Some((dir, depth)) = queue.pop_front() {
        let Ok(entries) = std::fs::read_dir(&dir) else { continue };
        for entry in entries.flatten() {
            visited += 1;
            if visited > MAX_VISITED || Instant::now() > deadline {
                complete = false;
                break 'walk;
            }
            let name = entry.file_name().to_string_lossy().into_owned();
            if name.starts_with('.') {
                continue;
            }
            let Ok(kind) = entry.file_type() else { continue };
            if kind.is_symlink() {
                continue;
            }
            if kind.is_dir() && depth < MAX_DEPTH && !SKIP_DIRS.iter().any(|s| s.eq_ignore_ascii_case(&name)) {
                queue.push_back((entry.path(), depth + 1));
            }
            let lower = name.to_lowercase();
            if words.is_empty() || !words.iter().all(|w| lower.contains(w.as_str())) {
                continue;
            }
            let meta = entry.metadata().ok();
            let modified = meta
                .as_ref()
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map_or(0, |d| d.as_millis() as u64);
            hits.push(FileHit {
                path: entry.path().to_string_lossy().into_owned(),
                name,
                folder: kind.is_dir(),
                size: if kind.is_dir() { 0 } else { meta.map_or(0, |m| m.len()) },
                modified,
            });
            if hits.len() >= MAX_HITS * 4 {
                complete = false;
                break 'walk;
            }
        }
    }
    // Recently changed first: usually the file the person means.
    hits.sort_by_key(|h| std::cmp::Reverse(h.modified));
    if hits.len() > MAX_HITS {
        hits.truncate(MAX_HITS);
        complete = false;
    }
    FileSearch { hits, complete, roots: roots.iter().map(|r| r.to_string_lossy().into_owned()).collect() }
}

#[tauri::command]
pub async fn pc_search_files(webview: Webview, query: String, folder: Option<String>) -> Result<FileSearch, String> {
    allowed(&webview)?;
    if query.trim().is_empty() || query.len() > 200 {
        return Err("Geef een paar woorden uit de bestandsnaam".into());
    }
    let home = home_dir().ok_or("Je gebruikersmap is niet gevonden")?;
    let folder = folder.unwrap_or_else(|| "home".into());
    blocking(move || {
        let roots = search_roots(&home, &folder);
        if roots.is_empty() {
            return Err("Die map bestaat niet op deze pc".into());
        }
        Ok(search(&roots, &query, Instant::now() + TIME_BUDGET))
    })
    .await
}

/// Windows writes canonical paths as \\?\C:\…; Explorer wants the normal form.
fn plain(path: &Path) -> PathBuf {
    let text = path.to_string_lossy();
    match text.strip_prefix(r"\\?\") {
        Some(rest) if !rest.starts_with("UNC\\") => PathBuf::from(rest),
        _ => path.to_path_buf(),
    }
}

/// The path to open, checked: it exists, lies inside the user's folder (after following links)
/// and is no file that runs code.
fn openable(home: &Path, raw: &str) -> Result<PathBuf, String> {
    let given = PathBuf::from(raw.trim());
    if raw.trim().is_empty() || !given.is_absolute() {
        return Err("Geef het volledige pad, zoals het zoeken het gaf".into());
    }
    let real = std::fs::canonicalize(&given).map_err(|_| "Dat bestand of die map bestaat niet".to_string())?;
    let home = std::fs::canonicalize(home).map_err(|_| "Je gebruikersmap is niet gevonden".to_string())?;
    if !real.starts_with(&home) {
        return Err("NEXUS AI opent alleen bestanden in je eigen gebruikersmap".into());
    }
    if blocked(&given) || blocked(&real) {
        return Err("NEXUS AI opent geen programma's of scripts".into());
    }
    Ok(plain(&real))
}

#[tauri::command]
pub async fn pc_open_file(webview: Webview, path: String) -> Result<String, String> {
    allowed(&webview)?;
    let home = home_dir().ok_or("Je gebruikersmap is niet gevonden")?;
    let target = openable(&home, &path)?;
    let opener = if cfg!(windows) { "explorer.exe" } else { "xdg-open" };
    std::process::Command::new(opener)
        .arg(&target)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .map_err(|e| format!("Openen mislukt: {e}"))?;
    Ok(target.to_string_lossy().into_owned())
}

// ---------------------------------------------------------------- volume

#[derive(Serialize, Debug, PartialEq)]
pub struct PcVolume {
    percent: u8,
    muted: bool,
}

#[cfg(windows)]
fn windows_volume(percent: Option<u8>, muted: Option<bool>) -> Result<PcVolume, String> {
    use windows::core::IUnknown;
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{eConsole, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
    use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED};

    fn work(percent: Option<u8>, muted: Option<bool>) -> windows::core::Result<PcVolume> {
        unsafe {
            let devices: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None::<&IUnknown>, CLSCTX_ALL)?;
            let speakers = devices.GetDefaultAudioEndpoint(eRender, eConsole)?;
            let volume: IAudioEndpointVolume = speakers.Activate(CLSCTX_ALL, None)?;
            if let Some(p) = percent {
                volume.SetMasterVolumeLevelScalar(f32::from(p.min(100)) / 100.0, std::ptr::null())?;
            }
            if let Some(m) = muted {
                volume.SetMute(m, std::ptr::null())?;
            }
            let level = volume.GetMasterVolumeLevelScalar()?;
            let muted = volume.GetMute()?.as_bool();
            Ok(PcVolume { percent: (level * 100.0).round().clamp(0.0, 100.0) as u8, muted })
        }
    }

    // This thread is our own (spawn_blocking), so COM is set up and torn down around the work.
    let init = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
    let result = work(percent, muted).map_err(|e| format!("Geluid regelen lukte niet: {}", e.message()));
    if init.is_ok() {
        unsafe { CoUninitialize() };
    }
    result
}

#[tauri::command]
pub async fn pc_volume(webview: Webview, percent: Option<u8>, muted: Option<bool>) -> Result<PcVolume, String> {
    allowed(&webview)?;
    #[cfg(windows)]
    {
        blocking(move || windows_volume(percent, muted)).await
    }
    #[cfg(not(windows))]
    {
        const SINK: &str = "@DEFAULT_AUDIO_SINK@";
        if let Some(p) = percent {
            let value = format!("{:.2}", f32::from(p.min(100)) / 100.0);
            crate::system::run("wpctl", &["set-volume", SINK, &value]).await?;
        }
        if let Some(m) = muted {
            crate::system::run("wpctl", &["set-mute", SINK, if m { "1" } else { "0" }]).await?;
        }
        let text = crate::system::run("wpctl", &["get-volume", SINK]).await?;
        let (percent, muted) = crate::system::read_volume(&text).ok_or("Het volume is niet te lezen")?;
        Ok(PcVolume { percent: percent.min(100) as u8, muted })
    }
}

// ---------------------------------------------------------------- windows (Windows only)

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct PcWindow {
    /// The window handle as text, for pc_window.
    id: String,
    title: String,
}

#[cfg(windows)]
fn open_windows() -> Vec<PcWindow> {
    use windows::core::BOOL;
    use windows::Win32::Foundation::{HWND, LPARAM};
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindow, GetWindowLongW, GetWindowTextLengthW, GetWindowTextW, IsWindowVisible, GWL_EXSTYLE, GW_OWNER,
        WS_EX_TOOLWINDOW,
    };

    unsafe extern "system" fn each(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let list = unsafe { &mut *(lparam.0 as *mut Vec<PcWindow>) };
        unsafe {
            // A window in the taskbar: visible, without owner, no tool window, not hidden by Windows.
            let owned = GetWindow(hwnd, GW_OWNER).is_ok_and(|owner| !owner.is_invalid());
            let tool = (GetWindowLongW(hwnd, GWL_EXSTYLE) as u32) & WS_EX_TOOLWINDOW.0 != 0;
            let mut cloaked: u32 = 0;
            let _ = DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, &mut cloaked as *mut u32 as *mut _, 4);
            let length = GetWindowTextLengthW(hwnd);
            if IsWindowVisible(hwnd).as_bool() && !owned && !tool && cloaked == 0 && length > 0 {
                let mut buffer = vec![0u16; length as usize + 1];
                let read = GetWindowTextW(hwnd, &mut buffer).max(0) as usize;
                let title = String::from_utf16_lossy(&buffer[..read]);
                if !title.trim().is_empty() && title != "Program Manager" {
                    list.push(PcWindow { id: (hwnd.0 as usize).to_string(), title });
                }
            }
        }
        BOOL(1)
    }

    let mut list: Vec<PcWindow> = Vec::new();
    unsafe {
        let _ = EnumWindows(Some(each), LPARAM(&mut list as *mut Vec<PcWindow> as isize));
    }
    list
}

#[cfg(windows)]
fn window_action(id: &str, action: &str) -> Result<(), String> {
    use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        IsIconic, PostMessageW, SetForegroundWindow, ShowWindow, SW_MAXIMIZE, SW_MINIMIZE, SW_RESTORE, WM_CLOSE,
    };

    // Only a window that is open right now, as listed above.
    if !open_windows().iter().any(|w| w.id == id) {
        return Err("Dat venster is niet meer open".into());
    }
    let raw: usize = id.parse().map_err(|_| "Ongeldig venster".to_string())?;
    let hwnd = HWND(raw as *mut core::ffi::c_void);
    unsafe {
        match action {
            "focus" => {
                if IsIconic(hwnd).as_bool() {
                    let _ = ShowWindow(hwnd, SW_RESTORE);
                }
                if !SetForegroundWindow(hwnd).as_bool() {
                    return Err("Windows liet het venster niet naar voren komen".into());
                }
            }
            "minimize" => {
                let _ = ShowWindow(hwnd, SW_MINIMIZE);
            }
            "maximize" => {
                let _ = ShowWindow(hwnd, SW_MAXIMIZE);
            }
            "restore" => {
                let _ = ShowWindow(hwnd, SW_RESTORE);
            }
            // As a click on the cross: the program asks itself whether to save.
            "close" => PostMessageW(Some(hwnd), WM_CLOSE, WPARAM(0), LPARAM(0)).map_err(|e| format!("Sluiten lukte niet: {}", e.message()))?,
            _ => return Err("Onbekende actie".into()),
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn pc_windows(webview: Webview) -> Result<Vec<PcWindow>, String> {
    allowed(&webview)?;
    #[cfg(windows)]
    {
        blocking(|| Ok(open_windows())).await
    }
    #[cfg(not(windows))]
    {
        Err("Vensters regelen kan voorlopig alleen op Windows".into())
    }
}

#[tauri::command]
pub async fn pc_window(webview: Webview, id: String, action: String) -> Result<(), String> {
    allowed(&webview)?;
    #[cfg(windows)]
    {
        blocking(move || window_action(&id, &action)).await
    }
    #[cfg(not(windows))]
    {
        let _ = (id, action);
        Err("Vensters regelen kan voorlopig alleen op Windows".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("nexus-pc-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn lists_start_menu_shortcuts_once_without_uninstallers() {
        let all = temp("menu-all");
        let user = temp("menu-user");
        std::fs::create_dir_all(all.join("Spotify")).unwrap();
        std::fs::write(all.join("Spotify/Spotify.lnk"), "").unwrap();
        std::fs::write(all.join("Spotify/Uninstall Spotify.lnk"), "").unwrap();
        std::fs::write(all.join("Readme.txt"), "").unwrap();
        std::fs::write(user.join("spotify.LNK"), "").unwrap();
        std::fs::write(user.join("Word.lnk"), "").unwrap();
        let apps = shortcuts(&[all.clone(), user.clone()]);
        let names: Vec<String> = apps.iter().map(|a| a.name.to_lowercase()).collect();
        assert_eq!(names, vec!["spotify", "word"]);
        assert!(apps[0].id.to_lowercase().ends_with("spotify.lnk"));
    }

    #[test]
    fn searches_names_in_the_user_folder_and_skips_hidden_and_program_data() {
        let home = temp("search");
        std::fs::create_dir_all(home.join("Documents/School/Labo")).unwrap();
        std::fs::create_dir_all(home.join(".cache")).unwrap();
        std::fs::create_dir_all(home.join("node_modules/verslag")).unwrap();
        std::fs::write(home.join("Documents/School/Labo/Verslag labo 3.docx"), "abc").unwrap();
        std::fs::write(home.join("Documents/verslag-oud.txt"), "").unwrap();
        std::fs::write(home.join(".cache/verslag labo.tmp"), "").unwrap();
        let found = search(&search_roots(&home, "home"), "Verslag LABO", Instant::now() + TIME_BUDGET);
        assert!(found.complete);
        assert_eq!(found.hits.len(), 1);
        assert_eq!(found.hits[0].name, "Verslag labo 3.docx");
        assert_eq!(found.hits[0].size, 3);
        assert!(!found.hits[0].folder);
        let docs = search(&search_roots(&home, "documents"), "verslag", Instant::now() + TIME_BUDGET);
        assert_eq!(docs.hits.len(), 2);
        assert!(search_roots(&home, "music").is_empty());
    }

    #[test]
    fn stops_when_time_is_up() {
        let home = temp("deadline");
        std::fs::write(home.join("a.txt"), "").unwrap();
        let found = search(&[home], "a", Instant::now() - Duration::from_secs(1));
        assert!(!found.complete);
        assert!(found.hits.is_empty());
    }

    #[test]
    fn opens_only_documents_inside_the_user_folder() {
        let home = temp("open-home");
        let outside = temp("open-outside");
        std::fs::write(home.join("Verslag.docx"), "").unwrap();
        std::fs::write(home.join("setup.EXE"), "").unwrap();
        std::fs::write(outside.join("secret.txt"), "").unwrap();
        assert!(openable(&home, home.join("Verslag.docx").to_str().unwrap()).is_ok());
        assert!(openable(&home, home.to_str().unwrap()).is_ok());
        assert!(openable(&home, home.join("setup.EXE").to_str().unwrap()).unwrap_err().contains("programma"));
        assert!(openable(&home, outside.join("secret.txt").to_str().unwrap()).unwrap_err().contains("gebruikersmap"));
        assert!(openable(&home, "Verslag.docx").is_err());
        assert!(openable(&home, home.join("nope.txt").to_str().unwrap()).is_err());
        // A path that climbs out with .. is judged where it really ends up.
        let sneaky = home.join("..").join(outside.file_name().unwrap()).join("secret.txt");
        assert!(openable(&home, sneaky.to_str().unwrap()).is_err());
    }

    #[cfg(unix)]
    #[test]
    fn does_not_follow_a_link_out_of_the_user_folder() {
        let home = temp("link-home");
        let outside = temp("link-outside");
        std::fs::write(outside.join("notes.txt"), "").unwrap();
        std::os::unix::fs::symlink(outside.join("notes.txt"), home.join("notes.txt")).unwrap();
        assert!(openable(&home, home.join("notes.txt").to_str().unwrap()).is_err());
        let found = search(&[home], "notes", Instant::now() + TIME_BUDGET);
        assert!(found.hits.is_empty());
    }

    #[test]
    fn writes_windows_paths_in_their_normal_form() {
        assert_eq!(plain(Path::new(r"\\?\C:\Users\ethan\a.docx")), PathBuf::from(r"C:\Users\ethan\a.docx"));
        assert_eq!(plain(Path::new(r"\\?\UNC\server\share")), PathBuf::from(r"\\?\UNC\server\share"));
        assert_eq!(plain(Path::new("/home/ethan/a")), PathBuf::from("/home/ethan/a"));
    }
}
