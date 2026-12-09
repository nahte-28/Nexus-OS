//! A small overlay that stays on top of other windows: the active profile and why, from the same
//! page set as the NEXUS interface (overlay.html). It is only shown when you switch it on in
//! Instellingen; closing it there or with its cross hides it again.

use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder};

pub const LABEL: &str = "overlay";
const WIDTH: f64 = 320.0;
const HEIGHT: f64 = 56.0;
/// Space between the overlay and the top of the screen, in logical pixels.
const MARGIN: f64 = 8.0;

fn build(app: &AppHandle) -> Result<tauri::WebviewWindow, String> {
    let window = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("overlay.html".into()))
        .title("NEXUS overlay")
        .inner_size(WIDTH, HEIGHT)
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .focused(false)
        .visible(false)
        .build()
        .map_err(|e| format!("Overlay openen mislukt: {e}"))?;
    // Top centre of the main screen. A failure here only leaves it at the default spot.
    if let Ok(Some(monitor)) = app.primary_monitor() {
        let scale = monitor.scale_factor();
        let size = monitor.size();
        let origin = monitor.position();
        let x = origin.x + ((f64::from(size.width) - WIDTH * scale) / 2.0).round() as i32;
        let y = origin.y + (MARGIN * scale).round() as i32;
        let _ = window.set_position(PhysicalPosition::new(x, y));
    }
    Ok(window)
}

/// Shows or hides the overlay; it is created the first time. Returns whether it is visible now.
#[tauri::command]
pub async fn overlay_set(app: AppHandle, visible: bool) -> Result<bool, String> {
    let existing = app.get_webview_window(LABEL);
    if !visible {
        if let Some(window) = existing {
            window.hide().map_err(|e| e.to_string())?;
        }
        return Ok(false);
    }
    let window = match existing {
        Some(window) => window,
        None => build(&app)?,
    };
    window.show().map_err(|e| e.to_string())?;
    // Stays above other windows, also when the first call came before it was ready.
    let _ = window.set_always_on_top(true);
    Ok(true)
}

/// Clicking the overlay brings the NEXUS window back.
#[tauri::command]
pub fn overlay_open_main(app: AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}
