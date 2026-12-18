//! A small overlay that stays on top of other windows: the active profile and why, from the same
//! page set as the NEXUS interface (overlay.html). It is only shown when you switch it on in
//! Instellingen; closing it there or with its cross hides it again. Where it sits is a choice there
//! too (default bottom right), so it does not cover browser tabs or window buttons.

use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder};

pub const LABEL: &str = "overlay";
const WIDTH: f64 = 320.0;
const HEIGHT: f64 = 56.0;
/// Space between the overlay and the edge of the work area, in logical pixels.
const MARGIN: f64 = 8.0;

/// Puts the overlay in a corner or at the top centre of the work area (the screen without the
/// taskbar) of the main screen. Unknown names mean bottom right. A failure only leaves it where it is.
fn place_window(app: &AppHandle, window: &tauri::WebviewWindow, place: &str) {
    let Ok(Some(monitor)) = app.primary_monitor() else { return };
    let scale = monitor.scale_factor();
    let area = monitor.work_area();
    let (left, top) = (area.position.x, area.position.y);
    let (width, height) = (area.size.width as i32, area.size.height as i32);
    let (w, h) = ((WIDTH * scale).round() as i32, (HEIGHT * scale).round() as i32);
    let margin = (MARGIN * scale).round() as i32;
    let (x, y) = match place {
        "top-center" => (left + (width - w) / 2, top + margin),
        "top-left" => (left + margin, top + margin),
        "bottom-left" => (left + margin, top + height - h - margin),
        _ => (left + width - w - margin, top + height - h - margin),
    };
    let _ = window.set_position(PhysicalPosition::new(x, y));
}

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
    Ok(window)
}

/// Shows or hides the overlay; it is created the first time. Returns whether it is visible now.
#[tauri::command]
pub async fn overlay_set(app: AppHandle, visible: bool, place: Option<String>) -> Result<bool, String> {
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
    place_window(&app, &window, place.as_deref().unwrap_or("bottom-right"));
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
