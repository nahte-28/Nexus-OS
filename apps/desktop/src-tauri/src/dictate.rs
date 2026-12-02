//! Dicteren in elke app: Ctrl+Alt+D in any program starts listening (shortcut.rs sends the event
//! to the page, which records and lets Whisper write it out on this computer, speech.rs). The
//! page then sends the text here, and NEXUS types it into the program you were in, as if you
//! typed it yourself. The clipboard is not touched. Windows only for now.

use tauri::Webview;

/// At most this much text is typed at once: a dictation, not a document.
const MAX_CHARS: usize = 4000;

/// One line of plain text: no control characters (no Enter, Tab or Escape that could act on the
/// program), cut at [MAX_CHARS].
pub fn typeable(text: &str) -> String {
    let line: String = text.chars().map(|c| if c.is_control() { ' ' } else { c }).take(MAX_CHARS).collect();
    line.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[tauri::command]
pub async fn dictate_type(webview: Webview, text: String) -> Result<(), String> {
    if webview.label() != "main" {
        return Err("Niet toegestaan".into());
    }
    let text = typeable(&text);
    if text.is_empty() {
        return Ok(());
    }
    tauri::async_runtime::spawn_blocking(move || type_text(&text)).await.map_err(|e| e.to_string())?
}

#[cfg(windows)]
fn type_text(text: &str) -> Result<(), String> {
    use std::time::{Duration, Instant};
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, KEYEVENTF_UNICODE,
        VIRTUAL_KEY, VK_CONTROL, VK_LWIN, VK_MENU, VK_RWIN, VK_SHIFT,
    };

    // Wait until Ctrl, Alt, Shift and Windows are let go, or the text would arrive as shortcuts.
    let started = Instant::now();
    let held = || [VK_CONTROL, VK_MENU, VK_SHIFT, VK_LWIN, VK_RWIN].iter().any(|k| unsafe { GetAsyncKeyState(k.0 as i32) } < 0);
    while held() {
        if started.elapsed() > Duration::from_secs(3) {
            return Err("Laat Ctrl en Alt los, dan typt NEXUS je tekst.".into());
        }
        std::thread::sleep(Duration::from_millis(30));
    }

    let key = |unit: u16, flags| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VIRTUAL_KEY(0), wScan: unit, dwFlags: flags, time: 0, dwExtraInfo: 0 } },
    };
    let mut inputs = Vec::new();
    for unit in text.encode_utf16() {
        inputs.push(key(unit, KEYEVENTF_UNICODE));
        inputs.push(key(unit, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP));
    }
    let sent = unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) };
    if sent as usize != inputs.len() {
        return Err("Windows liet NEXUS niet typen in dit programma (bv. een programma als beheerder).".into());
    }
    Ok(())
}

#[cfg(not(windows))]
fn type_text(_text: &str) -> Result<(), String> {
    Err("Dicteren in andere programma's werkt voorlopig alleen in de Windows-app.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn typeable_is_one_safe_line() {
        assert_eq!(typeable("Hallo\nwereld\t!\u{1b}"), "Hallo wereld !");
        assert_eq!(typeable("  é ✓ 👍 "), "é ✓ 👍");
        assert_eq!(typeable(&"a".repeat(5000)).len(), MAX_CHARS);
    }
}
