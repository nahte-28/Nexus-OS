//! Netwerkcheck: reads the output of the tools a person would use themselves (nmcli and ip on
//! Linux, netsh, arp and route on Windows). Pure parsing, no commands; network.rs runs them.
//! Windows prints these tools in the language of Windows, so the parsers lean on the shape of
//! the lines (numbers, percentages, addresses) rather than on English words.

use serde::Serialize;
use std::net::Ipv4Addr;

#[derive(Serialize, Debug, Clone, PartialEq)]
pub struct WifiAround {
    pub ssid: String,
    pub signal: u8,
    pub channel: u16,
    /// "2.4", "5" or "6" (GHz)
    pub band: String,
    pub connected: bool,
}

#[derive(Serialize, Debug, Clone, PartialEq)]
pub struct LanDevice {
    pub ip: String,
    /// Lower case with colons; empty for this computer.
    pub mac: String,
    pub me: bool,
    pub router: bool,
}

/// The band of a channel when the tool doesn't say (Windows): 1-14 is 2.4 GHz.
pub fn band_of_channel(channel: u16) -> &'static str {
    if channel <= 14 {
        "2.4"
    } else {
        "5"
    }
}

/// The band of a frequency in MHz (nmcli FREQ, "2437 MHz").
pub fn band_of_freq(freq: &str) -> &'static str {
    let mhz: u32 = freq.split_whitespace().next().and_then(|f| f.parse().ok()).unwrap_or(0);
    if mhz >= 5925 {
        "6"
    } else if mhz >= 4900 {
        "5"
    } else {
        "2.4"
    }
}

/// Rows of `nmcli -t -f IN-USE,SSID,CHAN,FREQ,SIGNAL device wifi list`, already split in fields.
/// Every access point is a row; one network with several access points keeps its strongest.
pub fn nm_wifi(rows: &[Vec<String>]) -> Vec<WifiAround> {
    let mut out: Vec<WifiAround> = Vec::new();
    for f in rows {
        if f.len() < 5 || f[1].is_empty() {
            continue;
        }
        let Ok(channel) = f[2].trim().parse::<u16>() else { continue };
        let signal = f[4].trim().parse::<u8>().unwrap_or(0).min(100);
        let n = WifiAround { ssid: f[1].clone(), signal, channel, band: band_of_freq(&f[3]).into(), connected: f[0].trim() == "*" };
        push_strongest(&mut out, n);
    }
    out
}

/// Keeps one row per network name and band: the connected or the strongest access point.
fn push_strongest(out: &mut Vec<WifiAround>, n: WifiAround) {
    match out.iter_mut().find(|o| o.ssid == n.ssid && o.band == n.band) {
        Some(o) => {
            let better = (n.connected && !o.connected) || (n.connected == o.connected && n.signal > o.signal);
            if better {
                *o = n;
            }
        }
        None => out.push(n),
    }
}

/// The part after the first " : " (or ":") of a netsh line, trimmed.
fn netsh_value(line: &str) -> Option<&str> {
    line.split_once(':').map(|(_, v)| v.trim())
}

/// `netsh wlan show networks mode=bssid`. A network starts with "SSID n : name"; each access
/// point with "BSSID n : ..."; its signal is the value ending in '%' and its channel the first
/// plain number after that.
pub fn netsh_networks(text: &str, connected_ssid: Option<&str>) -> Vec<WifiAround> {
    let mut out: Vec<WifiAround> = Vec::new();
    let mut ssid: Option<String> = None;
    let mut signal: Option<u8> = None;
    let mut channel: Option<u16> = None;
    let flush = |ssid: &Option<String>, signal: &mut Option<u8>, channel: &mut Option<u16>, out: &mut Vec<WifiAround>| {
        let (sig, ch) = (signal.take(), channel.take());
        if let (Some(s), Some(sig), Some(ch)) = (ssid.as_ref(), sig, ch) {
            if !s.is_empty() {
                let n = WifiAround { ssid: s.clone(), signal: sig, channel: ch, band: band_of_channel(ch).into(), connected: connected_ssid == Some(s.as_str()) };
                push_strongest(out, n);
            }
        }
    };
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("SSID ") {
            flush(&ssid, &mut signal, &mut channel, &mut out);
            ssid = netsh_value(trimmed).map(|v| v.to_string());
        } else if trimmed.starts_with("BSSID ") {
            flush(&ssid, &mut signal, &mut channel, &mut out);
        } else if let Some(v) = netsh_value(trimmed) {
            if let Some(p) = v.strip_suffix('%') {
                if signal.is_none() {
                    signal = p.trim().parse::<u8>().ok().map(|s| s.min(100));
                }
            } else if signal.is_some() && channel.is_none() {
                if let Ok(ch) = v.parse::<u16>() {
                    channel = Some(ch);
                }
            }
        }
    }
    flush(&ssid, &mut signal, &mut channel, &mut out);
    out
}

/// The network name in `netsh wlan show interfaces`: the line whose label is exactly "SSID".
pub fn netsh_connected_ssid(text: &str) -> Option<String> {
    text.lines()
        .filter_map(|l| l.split_once(':'))
        .find(|(k, _)| k.trim() == "SSID")
        .map(|(_, v)| v.trim().to_string())
        .filter(|v| !v.is_empty())
}

/// "aa-bb-cc-dd-ee-ff" or "AA:BB:..." to "aa:bb:cc:dd:ee:ff", or None when it isn't a MAC address.
pub fn normal_mac(raw: &str) -> Option<String> {
    let parts: Vec<&str> = raw.split(|c| c == '-' || c == ':').collect();
    if parts.len() != 6 || parts.iter().any(|p| p.len() != 2 || !p.chars().all(|c| c.is_ascii_hexdigit())) {
        return None;
    }
    Some(parts.join(":").to_lowercase())
}

/// Broadcast, multicast and empty addresses are not devices.
fn is_device(ip: Ipv4Addr, mac: &str) -> bool {
    !(ip.is_multicast() || ip.is_broadcast() || ip.octets()[3] == 255 || ip.octets()[3] == 0)
        && mac != "ff:ff:ff:ff:ff:ff"
        && mac != "00:00:00:00:00:00"
        && !mac.starts_with("01:00:5e")
        && !mac.starts_with("33:33")
}

/// `ip -4 neigh show`: "192.168.1.1 dev wlan0 lladdr aa:bb:.. REACHABLE". Entries without an
/// address (FAILED, INCOMPLETE) are skipped.
pub fn ip_neigh(text: &str) -> Vec<(Ipv4Addr, String)> {
    text.lines()
        .filter_map(|l| {
            let words: Vec<&str> = l.split_whitespace().collect();
            let ip: Ipv4Addr = words.first()?.parse().ok()?;
            let at = words.iter().position(|w| *w == "lladdr")?;
            let mac = normal_mac(words.get(at + 1)?)?;
            is_device(ip, &mac).then_some((ip, mac))
        })
        .collect()
}

/// `arp -a` on Windows: "  192.168.1.1   aa-bb-cc-dd-ee-ff   dynamic" (the type is translated).
pub fn arp_table(text: &str) -> Vec<(Ipv4Addr, String)> {
    text.lines()
        .filter_map(|l| {
            let words: Vec<&str> = l.split_whitespace().collect();
            let ip: Ipv4Addr = words.first()?.parse().ok()?;
            let mac = normal_mac(words.get(1)?)?;
            is_device(ip, &mac).then_some((ip, mac))
        })
        .collect()
}

/// `ip -4 route show default`: "default via 192.168.1.1 dev wlan0 ...".
pub fn ip_route_gateway(text: &str) -> Option<Ipv4Addr> {
    let words: Vec<&str> = text.split_whitespace().collect();
    let at = words.iter().position(|w| *w == "via")?;
    words.get(at + 1)?.parse().ok()
}

/// `route print -4 0.0.0.0` on Windows: the row "0.0.0.0  0.0.0.0  <gateway>  <interface>  <metric>".
pub fn route_print_gateway(text: &str) -> Option<Ipv4Addr> {
    text.lines().find_map(|l| {
        let words: Vec<&str> = l.split_whitespace().collect();
        if words.len() >= 4 && words[0] == "0.0.0.0" && words[1] == "0.0.0.0" {
            words[2].parse().ok()
        } else {
            None
        }
    })
}

/// Only home and office networks are scanned, never a public range.
pub fn is_private(ip: Ipv4Addr) -> bool {
    ip.is_private()
}

/// Same /24 as this computer: the usual size of a home network.
pub fn same_subnet(a: Ipv4Addr, b: Ipv4Addr) -> bool {
    a.octets()[..3] == b.octets()[..3]
}

/// The list as NEXUS shows it: this computer, then every device on its /24, the router marked.
pub fn lan_devices(own: Option<Ipv4Addr>, router: Option<Ipv4Addr>, table: &[(Ipv4Addr, String)]) -> Vec<LanDevice> {
    let mut out: Vec<LanDevice> = Vec::new();
    if let Some(me) = own {
        out.push(LanDevice { ip: me.to_string(), mac: String::new(), me: true, router: false });
    }
    for (ip, mac) in table {
        if own.is_some_and(|me| !same_subnet(me, *ip) || me == *ip) {
            continue;
        }
        if out.iter().any(|d| d.mac == *mac || d.ip == ip.to_string()) {
            continue;
        }
        out.push(LanDevice { ip: ip.to_string(), mac: mac.clone(), me: false, router: router == Some(*ip) });
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rows(text: &str) -> Vec<Vec<String>> {
        text.lines().map(|l| l.split(':').map(String::from).collect()).collect()
    }

    #[test]
    fn reads_nmcli_and_keeps_the_strongest_access_point() {
        let list = nm_wifi(&rows(" :Buren:6:2437 MHz:40\n*:Thuis:1:2412 MHz:80\n :Buren:6:2437 MHz:70\n :Thuis:36:5180 MHz:60\n ::11:2462 MHz:30"));
        assert_eq!(list.len(), 3);
        assert_eq!(list[0], WifiAround { ssid: "Buren".into(), signal: 70, channel: 6, band: "2.4".into(), connected: false });
        assert!(list[1].connected && list[1].band == "2.4");
        assert_eq!(list[2].band, "5");
    }

    #[test]
    fn reads_netsh_in_english_and_dutch() {
        let en = "Interface name : Wi-Fi\nThere are 2 networks currently visible.\n\nSSID 1 : Thuis\n    Network type            : Infrastructure\n    Authentication          : WPA2-Personal\n    BSSID 1                 : aa:bb:cc:dd:ee:01\n         Signal             : 88%\n         Radio type         : 802.11ax\n         Band               : 2.4 GHz\n         Channel            : 6\n         Bss Load:\n             Connected Stations:        3\n         Basic rates (Mbps) : 1 2 5.5 11\n    BSSID 2                 : aa:bb:cc:dd:ee:02\n         Signal             : 60%\n         Channel            : 44\n\nSSID 2 : Buren\n    BSSID 1                 : aa:bb:cc:dd:ee:03\n         Signal             : 35%\n         Channel            : 11\n";
        let list = netsh_networks(en, Some("Thuis"));
        assert_eq!(list.len(), 3);
        assert_eq!(list[0], WifiAround { ssid: "Thuis".into(), signal: 88, channel: 6, band: "2.4".into(), connected: true });
        assert_eq!(list[1].band, "5");
        assert_eq!(list[2].channel, 11);
        let nl = "SSID 1 : Thuis\n    Netwerktype             : Infrastructuur\n    BSSID 1                 : aa:bb:cc:dd:ee:01\n         Signaal            : 72%\n         Radiotype          : 802.11ac\n         Kanaal             : 1\n";
        assert_eq!(netsh_networks(nl, None)[0].channel, 1);
    }

    #[test]
    fn finds_the_connected_ssid() {
        let text = "    Name                   : Wi-Fi\n    State                  : connected\n    SSID                   : Thuis\n    BSSID                  : aa:bb:cc:dd:ee:01\n";
        assert_eq!(netsh_connected_ssid(text).as_deref(), Some("Thuis"));
        assert_eq!(netsh_connected_ssid("    State : disconnected\n"), None);
    }

    #[test]
    fn reads_neighbour_tables() {
        let neigh = "192.168.1.1 dev wlan0 lladdr AA:BB:CC:DD:EE:01 REACHABLE\n192.168.1.50 dev wlan0  FAILED\n192.168.1.255 dev wlan0 lladdr ff:ff:ff:ff:ff:ff PERMANENT\n192.168.1.7 dev wlan0 lladdr aa:bb:cc:dd:ee:07 STALE";
        let table = ip_neigh(neigh);
        assert_eq!(table, vec![("192.168.1.1".parse().unwrap(), "aa:bb:cc:dd:ee:01".to_string()), ("192.168.1.7".parse().unwrap(), "aa:bb:cc:dd:ee:07".to_string())]);
        let arp = "\nInterface: 192.168.1.23 --- 0x5\n  Internet Address      Physical Address      Type\n  192.168.1.1           aa-bb-cc-dd-ee-01     dynamisch\n  192.168.1.255         ff-ff-ff-ff-ff-ff     statisch\n  224.0.0.22            01-00-5e-00-00-16     statisch\n  192.168.1.9           aa-bb-cc-dd-ee-09     dynamisch\n";
        assert_eq!(arp_table(arp).len(), 2);
    }

    #[test]
    fn finds_the_router() {
        assert_eq!(ip_route_gateway("default via 192.168.1.1 dev wlan0 proto dhcp metric 600"), Some("192.168.1.1".parse().unwrap()));
        let route = "IPv4 Route Table\n===\nActive Routes:\nNetwork Destination        Netmask          Gateway       Interface  Metric\n          0.0.0.0          0.0.0.0      192.168.1.1    192.168.1.23     35\n";
        assert_eq!(route_print_gateway(route), Some("192.168.1.1".parse().unwrap()));
        assert_eq!(route_print_gateway("nothing"), None);
    }

    #[test]
    fn lists_devices_on_the_own_network_only() {
        let own: Ipv4Addr = "192.168.1.23".parse().unwrap();
        let router: Ipv4Addr = "192.168.1.1".parse().unwrap();
        let table = vec![(router, "aa:aa:aa:aa:aa:01".to_string()), ("10.0.0.5".parse().unwrap(), "aa:aa:aa:aa:aa:05".to_string()), ("192.168.1.9".parse().unwrap(), "aa:aa:aa:aa:aa:09".to_string()), (router, "aa:aa:aa:aa:aa:01".to_string())];
        let list = lan_devices(Some(own), Some(router), &table);
        assert_eq!(list.len(), 3);
        assert!(list[0].me && list[1].router && !list[2].router);
        assert!(is_private(own) && !is_private("8.8.8.8".parse().unwrap()));
    }

    #[test]
    fn normalises_mac_addresses() {
        assert_eq!(normal_mac("AA-BB-CC-DD-EE-FF").as_deref(), Some("aa:bb:cc:dd:ee:ff"));
        assert_eq!(normal_mac("dynamic"), None);
    }
}
