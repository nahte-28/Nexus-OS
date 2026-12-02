//! A shortcut for the whole computer: Ctrl+Shift+Space brings NEXUS to the front and opens
//! Snelle notitie, from any program. It is the same combination as inside NEXUS. When another
//! program already owns it, registering fails quietly and NEXUS works as before.
//! Ctrl+Alt+Space does the same for NEXUS AI: NEXUS comes to the front and starts listening;
//! pressing it again stops listening and sends what you said.
//! Ctrl+Alt+D dictates into the program you are in (dictate.rs): NEXUS stays in the background so
//! that program keeps the keyboard.

use tauri::{App, AppHandle, Emitter};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

/// The event the web app listens for (capture/QuickCaptureHost.tsx).
pub const QUICK_CAPTURE_EVENT: &str = "nexus-quick-capture";
/// The event for NEXUS AI by voice (ai/voiceShortcut.ts).
pub const AI_VOICE_EVENT: &str = "nexus-ai-voice";
/// The event for dictating into another program (ai/dictation.ts).
pub const DICTATE_EVENT: &str = "nexus-dictate";

fn quick_capture() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space)
}

fn ai_voice() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::Space)
}

fn dictate() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyD)
}

pub fn setup(app: &App, show_main: fn(&AppHandle)) -> tauri::Result<()> {
    let capture = quick_capture();
    let voice = ai_voice();
    let dictation = dictate();
    app.handle().plugin(
        tauri_plugin_global_shortcut::Builder::new()
            .with_handler(move |app, shortcut, event| {
                if shortcut == &capture && event.state() == ShortcutState::Pressed {
                    show_main(app);
                    let _ = app.emit_to("main", QUICK_CAPTURE_EVENT, ());
                } else if shortcut == &voice && event.state() == ShortcutState::Pressed {
                    show_main(app);
                    let _ = app.emit_to("main", AI_VOICE_EVENT, ());
                } else if shortcut == &dictation && event.state() == ShortcutState::Pressed {
                    // No show_main: the program you dictate into keeps the keyboard.
                    let _ = app.emit_to("main", DICTATE_EVENT, ());
                }
            })
            .build(),
    )?;
    if let Err(error) = app.global_shortcut().register(quick_capture()) {
        eprintln!("NEXUS: Ctrl+Shift+Spatie is al in gebruik door een ander programma ({error})");
    }
    if let Err(error) = app.global_shortcut().register(ai_voice()) {
        eprintln!("NEXUS: Ctrl+Alt+Spatie is al in gebruik door een ander programma ({error})");
    }
    if let Err(error) = app.global_shortcut().register(dictate()) {
        eprintln!("NEXUS: Ctrl+Alt+D is al in gebruik door een ander programma ({error})");
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn is_ctrl_shift_space() {
        let s = quick_capture();
        assert!(s.matches(Modifiers::CONTROL | Modifiers::SHIFT, Code::Space));
        assert!(!s.matches(Modifiers::CONTROL, Code::Space));
    }

    #[test]
    fn ai_voice_is_ctrl_alt_space_and_differs_from_capture() {
        let s = ai_voice();
        assert!(s.matches(Modifiers::CONTROL | Modifiers::ALT, Code::Space));
        assert!(s != quick_capture());
    }

    #[test]
    fn dictate_is_ctrl_alt_d() {
        let s = dictate();
        assert!(s.matches(Modifiers::CONTROL | Modifiers::ALT, Code::KeyD));
        assert!(s != ai_voice() && s != quick_capture());
    }
}
