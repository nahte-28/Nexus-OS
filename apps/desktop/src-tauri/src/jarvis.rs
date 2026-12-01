//! JARVIS (github.com/ankitjha67/JARVIS, MIT) next to NEXUS: the desktop app starts the person's own
//! JARVIS install with `uv run jarvis` in the folder they chose, and sees whether it is running.
//! Nothing else runs: no shell, no arguments from the page, only a folder that holds JARVIS's
//! pyproject.toml. JARVIS opens its own window; NEXUS does not touch its pairing token.

use serde::Serialize;
use std::net::{SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::time::Duration;
use tauri::Webview;

/// JARVIS's local gateway (its HUD and API listen here when it runs).
const JARVIS_PORT: u16 = 47821;

fn allowed(webview: &Webview) -> Result<(), String> {
    if webview.label() == "main" {
        Ok(())
    } else {
        Err("Niet toegestaan".into())
    }
}

/// True when `text` is the pyproject.toml of the JARVIS project (`name = "jarvis"` in [project]).
fn is_jarvis_pyproject(text: &str) -> bool {
    let mut in_project = false;
    for line in text.lines() {
        let line = line.trim();
        if line.starts_with('[') {
            in_project = line == "[project]";
            continue;
        }
        if in_project {
            if let Some(value) = line.strip_prefix("name") {
                let value = value.trim_start();
                if let Some(value) = value.strip_prefix('=') {
                    let name = value.trim().trim_matches(|c| c == '"' || c == '\'');
                    return name.eq_ignore_ascii_case("jarvis");
                }
            }
        }
    }
    false
}

/// The JARVIS folder the person chose, checked: an absolute folder holding JARVIS's pyproject.toml.
fn jarvis_folder(raw: &str) -> Result<PathBuf, String> {
    let path = PathBuf::from(raw.trim());
    if raw.trim().is_empty() || !path.is_absolute() {
        return Err("Kies de volledige map van JARVIS, bijvoorbeeld C:\\Users\\jij\\JARVIS.".into());
    }
    let text = std::fs::read_to_string(path.join("pyproject.toml"))
        .map_err(|_| "In die map staat geen JARVIS (pyproject.toml ontbreekt).".to_string())?;
    if !is_jarvis_pyproject(&text) {
        return Err("Die map bevat een ander Python-project, niet JARVIS.".into());
    }
    Ok(path)
}

/// Where uv lives: on the PATH, or where its installer puts it (~/.local/bin, also on Windows).
fn uv_candidates(home: Option<&Path>) -> Vec<PathBuf> {
    let exe = if cfg!(windows) { "uv.exe" } else { "uv" };
    let mut list = vec![PathBuf::from(exe)];
    if let Some(home) = home {
        list.push(home.join(".local").join("bin").join(exe));
        list.push(home.join(".cargo").join("bin").join(exe));
    }
    list
}

fn home_dir() -> Option<PathBuf> {
    std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from)
}

fn running() -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], JARVIS_PORT));
    TcpStream::connect_timeout(&addr, Duration::from_millis(300)).is_ok()
}

#[derive(Serialize)]
pub struct JarvisState {
    /// The folder holds JARVIS (null when no folder was given).
    valid: Option<bool>,
    problem: Option<String>,
    running: bool,
}

#[tauri::command]
pub async fn jarvis_state(webview: Webview, folder: String) -> Result<JarvisState, String> {
    allowed(&webview)?;
    let check = if folder.trim().is_empty() { None } else { Some(jarvis_folder(&folder)) };
    Ok(JarvisState {
        valid: check.as_ref().map(|c| c.is_ok()),
        problem: check.and_then(|c| c.err()),
        running: running(),
    })
}

#[tauri::command]
pub async fn jarvis_start(webview: Webview, folder: String) -> Result<(), String> {
    allowed(&webview)?;
    if running() {
        return Ok(());
    }
    let dir = jarvis_folder(&folder)?;
    let home = home_dir();
    let mut last = String::from("uv is niet gevonden. Installeer uv (zie de uitleg in de JARVIS-app) en probeer opnieuw.");
    for uv in uv_candidates(home.as_deref()) {
        let mut command = std::process::Command::new(&uv);
        command
            .args(["run", "jarvis"])
            .current_dir(&dir)
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            // CREATE_NO_WINDOW: no console window next to JARVIS's own window.
            command.creation_flags(0x0800_0000);
        }
        match command.spawn() {
            Ok(_) => return Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => continue,
            Err(e) => last = format!("JARVIS starten mislukte: {e}"),
        }
    }
    Err(last)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recognises_the_jarvis_project() {
        let jarvis = "[build-system]\nrequires = [\"hatchling\"]\n\n[project]\nname = \"jarvis\"\nversion = \"1.0.0\"\n";
        assert!(is_jarvis_pyproject(jarvis));
        assert!(is_jarvis_pyproject("[project]\nname='JARVIS'\n"));
        assert!(!is_jarvis_pyproject("[project]\nname = \"jarvis-tools\"\n"));
        assert!(!is_jarvis_pyproject("[tool.poetry]\nname = \"jarvis\"\n[project]\nname = \"other\"\n"));
        assert!(!is_jarvis_pyproject(""));
    }

    #[test]
    fn refuses_relative_or_empty_folders() {
        assert!(jarvis_folder("").is_err());
        assert!(jarvis_folder("JARVIS").is_err());
    }

    #[test]
    fn checks_the_folder_contents() {
        let dir = std::env::temp_dir().join(format!("nexus-jarvis-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let p = dir.to_string_lossy().to_string();
        assert!(jarvis_folder(&p).unwrap_err().contains("pyproject.toml"));
        std::fs::write(dir.join("pyproject.toml"), "[project]\nname = \"iets\"\n").unwrap();
        assert!(jarvis_folder(&p).unwrap_err().contains("ander"));
        std::fs::write(dir.join("pyproject.toml"), "[project]\nname = \"jarvis\"\n").unwrap();
        assert_eq!(jarvis_folder(&p).unwrap(), dir);
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn looks_for_uv_on_the_path_first_then_in_the_install_folders() {
        let home = PathBuf::from(if cfg!(windows) { "C:\\Users\\ethan" } else { "/home/ethan" });
        let list = uv_candidates(Some(&home));
        assert_eq!(list[0].file_stem().unwrap(), "uv");
        assert!(list[1].ends_with(Path::new(".local").join("bin").join(if cfg!(windows) { "uv.exe" } else { "uv" })));
        assert_eq!(uv_candidates(None).len(), 1);
    }
}
