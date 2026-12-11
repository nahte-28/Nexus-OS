//! Windows 11 glass (Mica) behind the NEXUS window. It is switched on in Instellingen and applied
//! to the main window at run time, so nothing changes for anyone who leaves it off. Windows 10 has
//! no Mica and Tauri does not report that, so the web side checks for Windows 11 before it calls this.

use tauri::utils::config::WindowEffectsConfig;
use tauri::window::{Color, Effect, EffectsBuilder};
use tauri::{AppHandle, Manager};

/// Switches Mica on or off for the main window. Returns whether it is on now.
#[tauri::command]
pub fn mica_set(app: AppHandle, on: bool) -> Result<bool, String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Het NEXUS-venster is niet gevonden.".to_string())?;
    if on {
        window
            .set_effects(EffectsBuilder::new().effect(Effect::Mica).build())
            .map_err(|e| format!("Mica aanzetten mislukt: {e}"))?;
        // The page has to be see-through where the glass should show. If that fails, the glass goes
        // off again so the window is never left half switched.
        if let Err(e) = window.set_background_color(Some(Color(0, 0, 0, 0))) {
            let _ = window.set_effects(None::<WindowEffectsConfig>);
            return Err(format!("Doorzichtige achtergrond mislukt: {e}"));
        }
        Ok(true)
    } else {
        window
            .set_effects(None::<WindowEffectsConfig>)
            .map_err(|e| format!("Mica uitzetten mislukt: {e}"))?;
        let _ = window.set_background_color(None);
        Ok(false)
    }
}
