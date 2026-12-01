//! Spraak in NEXUS AI: speech to text with Whisper (whisper.cpp through whisper-rs), on this
//! computer only. The model (Whisper "base", multilingual) is downloaded once from the whisper.cpp
//! model page and checked against its published SHA-1 before it is used. Audio arrives from the
//! page as 16 kHz mono samples and never leaves the computer.

use serde::Serialize;
use sha1::{Digest, Sha1};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State, Webview};
use whisper_rs::{FullParams, SamplingStrategy, WhisperContext, WhisperContextParameters};

const MODEL_FILE: &str = "ggml-base.bin";
const MODEL_URL: &str = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin";
/// From the model table in whisper.cpp's models/README.md.
const MODEL_SHA1: &str = "465707469ff3a37a2b9b8d8f89f2f99de7299dac";
const SAMPLE_RATE: usize = 16_000;
/// A question, not a lecture: longer recordings are refused.
const MAX_SECONDS: usize = 60;

/// The loaded model, kept between questions (loading takes a moment).
#[derive(Default)]
pub struct SpeechState {
    context: Mutex<Option<WhisperContext>>,
    downloading: Mutex<bool>,
}

fn allowed(webview: &Webview) -> Result<(), String> {
    if webview.label() == "main" {
        Ok(())
    } else {
        Err("Niet toegestaan".into())
    }
}

fn model_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_local_data_dir().map_err(|e| format!("Map voor het spraakmodel niet gevonden: {e}"))?;
    Ok(dir.join("whisper").join(MODEL_FILE))
}

fn sha1_hex(bytes: &[u8]) -> String {
    Sha1::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

/// Checks audio from the page: not empty, not too long, real numbers.
fn check_samples(samples: &[f32]) -> Result<(), String> {
    if samples.len() < SAMPLE_RATE / 4 {
        return Err("Te kort: houd de microfoon iets langer ingedrukt.".into());
    }
    if samples.len() > SAMPLE_RATE * MAX_SECONDS {
        return Err(format!("Te lang: spreek hoogstens {MAX_SECONDS} seconden in één keer."));
    }
    if samples.iter().any(|s| !s.is_finite()) {
        return Err("Ongeldige opname.".into());
    }
    Ok(())
}

/// Joins Whisper's segments into one sentence, without the markers it uses for silence or music.
fn clean_text(parts: &[String]) -> String {
    let joined = parts.iter().map(|p| p.trim()).filter(|p| !p.is_empty()).collect::<Vec<_>>().join(" ");
    let mut out = String::new();
    let mut depth = 0;
    for c in joined.chars() {
        match c {
            '[' | '(' => depth += 1,
            ']' | ')' if depth > 0 => depth -= 1,
            _ if depth == 0 => out.push(c),
            _ => {}
        }
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn load(path: &Path) -> Result<WhisperContext, String> {
    let file = path.to_str().ok_or("Ongeldig pad naar het spraakmodel")?;
    WhisperContext::new_with_params(file, WhisperContextParameters::default()).map_err(|e| format!("Spraakmodel laden mislukte: {e}"))
}

fn transcribe(context: &WhisperContext, samples: &[f32], language: &str) -> Result<String, String> {
    let mut state = context.create_state().map_err(|e| format!("Spraak starten mislukte: {e}"))?;
    let mut params = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
    params.set_language(Some(language));
    params.set_translate(false);
    params.set_no_context(true);
    params.set_single_segment(false);
    params.set_print_special(false);
    params.set_print_progress(false);
    params.set_print_realtime(false);
    params.set_print_timestamps(false);
    let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(2).clamp(1, 8);
    params.set_n_threads(threads as i32);
    state.full(params, samples).map_err(|e| format!("Herkennen mislukte: {e}"))?;
    let parts: Vec<String> = state.as_iter().map(|segment| segment.to_string()).collect();
    Ok(clean_text(&parts))
}

#[derive(Serialize)]
pub struct SpeechStatus {
    model: bool,
    downloading: bool,
}

#[tauri::command]
pub async fn speech_status(app: AppHandle, webview: Webview, state: State<'_, SpeechState>) -> Result<SpeechStatus, String> {
    allowed(&webview)?;
    Ok(SpeechStatus { model: model_path(&app)?.exists(), downloading: *state.downloading.lock().map_err(|_| "Bezig")? })
}

#[derive(Clone, Serialize)]
struct Progress {
    done: u64,
    total: u64,
}

/// Downloads the model once (about 142 MB), with progress as "speech-download" events.
#[tauri::command]
pub async fn speech_download(app: AppHandle, webview: Webview, state: State<'_, SpeechState>) -> Result<(), String> {
    allowed(&webview)?;
    let path = model_path(&app)?;
    if path.exists() {
        return Ok(());
    }
    {
        let mut busy = state.downloading.lock().map_err(|_| "Bezig")?;
        if *busy {
            return Err("Het spraakmodel wordt al gedownload.".into());
        }
        *busy = true;
    }
    let result = download(&app, &path).await;
    if let Ok(mut busy) = state.downloading.lock() {
        *busy = false;
    }
    result
}

async fn download(app: &AppHandle, path: &Path) -> Result<(), String> {
    let dir = path.parent().ok_or("Ongeldig pad")?;
    std::fs::create_dir_all(dir).map_err(|e| format!("Map maken mislukte: {e}"))?;
    let mut response = reqwest::get(MODEL_URL).await.map_err(|e| format!("Downloaden mislukte: {e}"))?;
    if !response.status().is_success() {
        return Err(format!("Downloaden mislukte (fout {}).", response.status().as_u16()));
    }
    let total = response.content_length().unwrap_or(0);
    let partial = path.with_extension("part");
    let mut file = std::fs::File::create(&partial).map_err(|e| format!("Opslaan mislukte: {e}"))?;
    let mut hasher = Sha1::new();
    let mut done: u64 = 0;
    let mut last = 0u64;
    while let Some(chunk) = response.chunk().await.map_err(|e| format!("Downloaden onderbroken: {e}"))? {
        hasher.update(&chunk);
        file.write_all(&chunk).map_err(|e| format!("Opslaan mislukte: {e}"))?;
        done += chunk.len() as u64;
        if done - last > 1_000_000 || done == total {
            last = done;
            let _ = app.emit("speech-download", Progress { done, total });
        }
    }
    drop(file);
    let hash: String = hasher.finalize().iter().map(|b| format!("{b:02x}")).collect();
    if hash != MODEL_SHA1 {
        let _ = std::fs::remove_file(&partial);
        return Err("Het gedownloade spraakmodel klopt niet (controlesom). Probeer opnieuw.".into());
    }
    std::fs::rename(&partial, path).map_err(|e| format!("Opslaan mislukte: {e}"))?;
    Ok(())
}

/// Turns a recording (16 kHz mono) into text, in the given language ("nl", "en", …).
#[tauri::command]
pub async fn speech_transcribe(app: AppHandle, webview: Webview, samples: Vec<f32>, language: String) -> Result<String, String> {
    allowed(&webview)?;
    check_samples(&samples)?;
    let language = if language.len() == 2 && language.chars().all(|c| c.is_ascii_lowercase()) { language } else { "nl".into() };
    let path = model_path(&app)?;
    if !path.exists() {
        return Err("Het spraakmodel is nog niet gedownload.".into());
    }
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let state = handle.state::<SpeechState>();
        let mut slot = state.context.lock().map_err(|_| "Spraak is bezig".to_string())?;
        if slot.is_none() {
            *slot = Some(load(&path)?);
        }
        transcribe(slot.as_ref().expect("loaded above"), &samples, &language)
    })
    .await
    .map_err(|e| format!("Herkennen mislukte: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hashes_like_sha1sum() {
        assert_eq!(sha1_hex(b"abc"), "a9993e364706816aba3e25717850c26c9cd0d89d");
    }

    #[test]
    fn refuses_too_short_too_long_or_broken_audio() {
        assert!(check_samples(&vec![0.0; 100]).unwrap_err().contains("kort"));
        assert!(check_samples(&vec![0.0; SAMPLE_RATE * (MAX_SECONDS + 1)]).unwrap_err().contains("lang"));
        let mut bad = vec![0.0; SAMPLE_RATE];
        bad[10] = f32::NAN;
        assert!(check_samples(&bad).is_err());
        assert!(check_samples(&vec![0.0; SAMPLE_RATE * 2]).is_ok());
    }

    #[test]
    fn cleans_whisper_output() {
        let parts = vec![" Zet een herinnering".to_string(), " [Muziek] om negen uur. ".to_string(), "(stilte)".to_string(), " ".to_string()];
        assert_eq!(clean_text(&parts), "Zet een herinnering om negen uur.");
        assert_eq!(clean_text(&[]), "");
    }

    /// Runs the real whisper.cpp with the weightless test model from the whisper.cpp repo, when
    /// NEXUS_WHISPER_TEST_MODEL points to it: proves loading and running work, not the quality.
    #[test]
    fn runs_whisper_with_the_test_model() {
        let Some(model) = std::env::var_os("NEXUS_WHISPER_TEST_MODEL") else { return };
        let context = load(Path::new(&model)).expect("model loads");
        let samples = vec![0.0f32; SAMPLE_RATE * 2];
        transcribe(&context, &samples, "nl").expect("whisper runs");
    }
}
