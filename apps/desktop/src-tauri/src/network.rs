//! Netwerkcheck on Windows and Linux: the wifi networks around (to see which channels are
//! crowded) and the devices on the home network. NEXUS runs the same tools a person would
//! (netsh, arp and route on Windows; nmcli and ip on Linux), never through a shell, and only
//! looks; it changes nothing on the computer or the router. The speed test runs in the web app.

use crate::netparse::{self, LanDevice, WifiAround};
use serde::Serialize;
use std::net::{Ipv4Addr, UdpSocket};
use std::time::Duration;
use tauri::Webview;

#[derive(Serialize)]
pub struct NetworkScan {
    wifi: Vec<WifiAround>,
    /// Why the wifi list is empty, in Dutch, or None.
    wifi_error: Option<String>,
    devices: Vec<LanDevice>,
    own_ip: Option<String>,
    router: Option<String>,
}

/// Runs a tool without a console window and returns what it printed, also when it failed
/// (netsh explains in its output why it can't list networks).
async fn tool(program: &'static str, args: &'static [&'static str]) -> Result<String, String> {
    let output = tauri::async_runtime::spawn_blocking(move || {
        let mut command = std::process::Command::new(program);
        command.args(args).env("LC_ALL", "C").stdin(std::process::Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            // CREATE_NO_WINDOW: no console flashing up.
            command.creation_flags(0x0800_0000);
        }
        command.output()
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| match e.kind() {
        std::io::ErrorKind::NotFound => format!("{program} is niet geïnstalleerd"),
        _ => format!("{program} starten mislukt: {e}"),
    })?;
    let mut text = String::from_utf8_lossy(&output.stdout).into_owned();
    if !output.status.success() {
        text.push_str(&String::from_utf8_lossy(&output.stderr));
    }
    Ok(text)
}

/// The address this computer uses towards the internet. Connecting a UDP socket sends nothing.
fn own_ip() -> Option<Ipv4Addr> {
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("1.1.1.1:80").ok()?;
    match socket.local_addr().ok()?.ip() {
        std::net::IpAddr::V4(ip) if !ip.is_loopback() => Some(ip),
        _ => None,
    }
}

/// Says hello to every address of the home network (one tiny UDP packet to the discard port),
/// so the computer learns which devices answer and lists them in its neighbour table.
/// Only for private networks, never a public range.
fn wake_neighbours(own: Ipv4Addr) {
    if !netparse::is_private(own) {
        return;
    }
    let Ok(socket) = UdpSocket::bind("0.0.0.0:0") else { return };
    let [a, b, c, _] = own.octets();
    for host in 1..=254u8 {
        let ip = Ipv4Addr::new(a, b, c, host);
        if ip != own {
            let _ = socket.send_to(&[0], (ip, 9));
        }
    }
    std::thread::sleep(Duration::from_millis(1500));
}

#[cfg(windows)]
async fn wifi_around() -> (Vec<WifiAround>, Option<String>) {
    let interfaces = tool("netsh", &["wlan", "show", "interfaces"]).await.unwrap_or_default();
    let connected = netparse::netsh_connected_ssid(&interfaces);
    let text = match tool("netsh", &["wlan", "show", "networks", "mode=bssid"]).await {
        Ok(t) => t,
        Err(e) => return (Vec::new(), Some(e)),
    };
    let list = netparse::netsh_networks(&text, connected.as_deref());
    if !list.is_empty() {
        return (list, None);
    }
    let lower = text.to_lowercase();
    let why = if lower.contains("locat") {
        "Windows toont de wifinetwerken in de buurt alleen als Locatie aanstaat: Instellingen › Privacy en beveiliging › Locatie, en zet ook Apps op je bureaublad toegang tot je locatie geven aan."
    } else if lower.contains("wlansvc") || lower.contains("wireless") || lower.contains("draadloos") {
        "Deze computer heeft geen wifi (of die staat uit)."
    } else {
        "Geen wifinetwerken gevonden."
    };
    (Vec::new(), Some(why.into()))
}

#[cfg(target_os = "linux")]
async fn wifi_around() -> (Vec<WifiAround>, Option<String>) {
    match tool("nmcli", &["-t", "-f", "IN-USE,SSID,CHAN,FREQ,SIGNAL", "device", "wifi", "list"]).await {
        Ok(text) => {
            let rows: Vec<Vec<String>> = text.lines().map(crate::system::nm_fields).collect();
            let list = netparse::nm_wifi(&rows);
            let why = list.is_empty().then(|| "Geen wifinetwerken gevonden (of deze computer heeft geen wifi).".to_string());
            (list, why)
        }
        Err(e) => (Vec::new(), Some(e)),
    }
}

#[cfg(not(any(windows, target_os = "linux")))]
async fn wifi_around() -> (Vec<WifiAround>, Option<String>) {
    (Vec::new(), Some("Werkt alleen op Windows en Linux.".into()))
}

#[cfg(windows)]
async fn neighbours() -> (Vec<(Ipv4Addr, String)>, Option<Ipv4Addr>) {
    let table = netparse::arp_table(&tool("arp", &["-a"]).await.unwrap_or_default());
    let router = netparse::route_print_gateway(&tool("route", &["print", "-4", "0.0.0.0"]).await.unwrap_or_default());
    (table, router)
}

#[cfg(not(windows))]
async fn neighbours() -> (Vec<(Ipv4Addr, String)>, Option<Ipv4Addr>) {
    let table = netparse::ip_neigh(&tool("ip", &["-4", "neigh", "show"]).await.unwrap_or_default());
    let router = netparse::ip_route_gateway(&tool("ip", &["-4", "route", "show", "default"]).await.unwrap_or_default());
    (table, router)
}

/// Wifi around and devices on the network. `sweep` first greets every address of the home
/// network, so devices that were quiet show up too (takes a second or two).
#[tauri::command]
pub async fn network_scan(webview: Webview, sweep: bool) -> Result<NetworkScan, String> {
    crate::system::allowed(&webview)?;
    let own = own_ip();
    if sweep {
        if let Some(ip) = own {
            tauri::async_runtime::spawn_blocking(move || wake_neighbours(ip)).await.map_err(|e| e.to_string())?;
        }
    }
    let (wifi, wifi_error) = wifi_around().await;
    let (table, router) = neighbours().await;
    Ok(NetworkScan {
        wifi,
        wifi_error,
        devices: netparse::lan_devices(own, router, &table),
        own_ip: own.map(|ip| ip.to_string()),
        router: router.map(|ip| ip.to_string()),
    })
}
