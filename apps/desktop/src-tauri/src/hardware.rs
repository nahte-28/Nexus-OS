//! Welk lokaal model past op deze pc: the memory of the computer and its graphics cards, read
//! without extra tools. Windows: GlobalMemoryStatusEx and DXGI (every GPU with its dedicated and
//! shared memory). Linux: /proc/meminfo and, for NVIDIA cards, nvidia-smi when it is installed.
//! The advice itself is in packages/core/src/hardware.ts.

use serde::Serialize;
use tauri::Webview;

fn allowed(webview: &Webview) -> Result<(), String> {
    if webview.label() == "main" {
        Ok(())
    } else {
        Err("Niet toegestaan".into())
    }
}

#[derive(Serialize, Debug, PartialEq, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Gpu {
    name: String,
    vram_gb: f64,
    shared_gb: f64,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Hardware {
    ram_gb: f64,
    ram_free_gb: Option<f64>,
    gpus: Vec<Gpu>,
}

const GB: f64 = 1024.0 * 1024.0 * 1024.0;

/// Rounded to one decimal, as people read memory sizes.
fn round(gb: f64) -> f64 {
    (gb * 10.0).round() / 10.0
}

/// Total and available memory from /proc/meminfo (values in kB).
#[cfg_attr(windows, allow(dead_code))]
fn parse_meminfo(text: &str) -> Option<(f64, Option<f64>)> {
    let field = |name: &str| {
        text.lines()
            .find(|l| l.starts_with(name))
            .and_then(|l| l.split_whitespace().nth(1))
            .and_then(|v| v.parse::<f64>().ok())
            .map(|kb| round(kb * 1024.0 / GB))
    };
    Some((field("MemTotal:")?, field("MemAvailable:")))
}

/// `nvidia-smi --query-gpu=name,memory.total --format=csv,noheader,nounits` (MiB).
#[cfg_attr(windows, allow(dead_code))]
fn parse_nvidia_smi(text: &str) -> Vec<Gpu> {
    text.lines()
        .filter_map(|line| {
            let (name, mib) = line.rsplit_once(',')?;
            let mib: f64 = mib.trim().parse().ok()?;
            Some(Gpu { name: name.trim().to_string(), vram_gb: round(mib / 1024.0), shared_gb: 0.0 })
        })
        .collect()
}

#[cfg(windows)]
fn read() -> Result<Hardware, String> {
    use windows::Win32::Graphics::Dxgi::{CreateDXGIFactory1, IDXGIFactory1, DXGI_ADAPTER_FLAG_SOFTWARE};
    use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};

    let mut memory = MEMORYSTATUSEX { dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
    unsafe { GlobalMemoryStatusEx(&mut memory) }.map_err(|e| format!("Het geheugen is niet te lezen: {}", e.message()))?;

    let mut gpus = Vec::new();
    if let Ok(factory) = unsafe { CreateDXGIFactory1::<IDXGIFactory1>() } {
        let mut index = 0;
        while let Ok(adapter) = unsafe { factory.EnumAdapters1(index) } {
            index += 1;
            let Ok(desc) = (unsafe { adapter.GetDesc1() }) else { continue };
            // The Microsoft Basic Render Driver is software, not a graphics card.
            if desc.Flags & (DXGI_ADAPTER_FLAG_SOFTWARE.0 as u32) != 0 {
                continue;
            }
            let end = desc.Description.iter().position(|&c| c == 0).unwrap_or(desc.Description.len());
            let name = String::from_utf16_lossy(&desc.Description[..end]).trim().to_string();
            if gpus.iter().any(|g: &Gpu| g.name == name) {
                continue;
            }
            gpus.push(Gpu { name, vram_gb: round(desc.DedicatedVideoMemory as f64 / GB), shared_gb: round(desc.SharedSystemMemory as f64 / GB) });
        }
    }
    Ok(Hardware { ram_gb: round(memory.ullTotalPhys as f64 / GB), ram_free_gb: Some(round(memory.ullAvailPhys as f64 / GB)), gpus })
}

#[cfg(not(windows))]
fn read() -> Result<Hardware, String> {
    let text = std::fs::read_to_string("/proc/meminfo").map_err(|e| format!("Het geheugen is niet te lezen: {e}"))?;
    let (ram_gb, ram_free_gb) = parse_meminfo(&text).ok_or("Het geheugen is niet te lezen")?;
    let gpus = std::process::Command::new("nvidia-smi")
        .args(["--query-gpu=name,memory.total", "--format=csv,noheader,nounits"])
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| parse_nvidia_smi(&String::from_utf8_lossy(&o.stdout)))
        .unwrap_or_default();
    Ok(Hardware { ram_gb, ram_free_gb, gpus })
}

#[tauri::command]
pub async fn hardware_info(webview: Webview) -> Result<Hardware, String> {
    allowed(&webview)?;
    tauri::async_runtime::spawn_blocking(read).await.map_err(|e| format!("Lukte niet: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_memory_from_meminfo() {
        let text = "MemTotal:       16303060 kB\nMemFree:          912340 kB\nMemAvailable:    3263228 kB\n";
        assert_eq!(parse_meminfo(text), Some((15.5, Some(3.1))));
        assert_eq!(parse_meminfo("MemTotal: 8388608 kB\n"), Some((8.0, None)));
        assert_eq!(parse_meminfo("nonsense"), None);
    }

    #[test]
    fn reads_graphics_cards_from_nvidia_smi() {
        let text = "NVIDIA GeForce RTX 5070 Ti Laptop GPU, 12227\nNVIDIA RTX A2000, 6144\n";
        assert_eq!(
            parse_nvidia_smi(text),
            vec![
                Gpu { name: "NVIDIA GeForce RTX 5070 Ti Laptop GPU".into(), vram_gb: 11.9, shared_gb: 0.0 },
                Gpu { name: "NVIDIA RTX A2000".into(), vram_gb: 6.0, shared_gb: 0.0 },
            ]
        );
        assert!(parse_nvidia_smi("").is_empty());
        assert!(parse_nvidia_smi("No devices were found").is_empty());
    }

    #[cfg(not(windows))]
    #[test]
    fn reads_this_computer() {
        let info = read().unwrap();
        assert!(info.ram_gb > 0.0);
    }
}
