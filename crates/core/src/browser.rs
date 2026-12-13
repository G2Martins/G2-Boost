//! Why the browser feels slow, read from its running processes: pages drawn by the processor
//! instead of the graphics card, extensions, memory. The browser's own files are never opened
//! (its settings file also holds the key to the saved passwords, and an unsigned program reading
//! it looks like a password stealer to an antivirus). Chromium tells every page process how it
//! was started, so the command line shows what is really happening, not what a setting says.

use std::ffi::c_void;
use std::mem::size_of;

use serde::Serialize;
use windows::Win32::Foundation::{CloseHandle, HANDLE, NTSTATUS, UNICODE_STRING};
use windows::Win32::System::Threading::{OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};

use crate::cleanup;
use crate::procs::{ProcInfo, Sampler};
use crate::registry::{self, Root, Value};

/// `(id, name, exe, cleanup category of its cache)`. The id is also the logo's.
const BROWSERS: &[(&str, &str, &str, &str)] = &[
    ("edge", "Microsoft Edge", "msedge.exe", "edge_cache"),
    ("chrome", "Google Chrome", "chrome.exe", "chrome_cache"),
    ("brave", "Brave", "brave.exe", "brave_cache"),
    ("opera", "Opera", "opera.exe", "opera_cache"),
    ("vivaldi", "Vivaldi", "vivaldi.exe", "vivaldi_cache"),
    ("firefox", "Firefox", "firefox.exe", "firefox_cache"),
];

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct Browser {
    pub id: &'static str,
    pub name: &'static str,
    /// Its program (icon): the running one, or where Windows says it is installed.
    pub path: Option<String>,
    /// 0 = installed and closed.
    pub processes: u32,
    pub pages: u32,
    /// Extensions with a process of their own right now.
    pub extensions: u32,
    /// Private memory of the page, extension and remaining processes.
    pub pages_bytes: u64,
    pub extensions_bytes: u64,
    pub other_bytes: u64,
    /// The graphics card draws the pages. `None` = no page open to tell, or not a Chromium browser.
    pub gpu: Option<bool>,
    pub cache_bytes: u64,
}

#[link(name = "ntdll")]
unsafe extern "system" {
    fn NtQueryInformationProcess(process: HANDLE, class: i32, info: *mut c_void, len: u32, returned: *mut u32) -> NTSTATUS;
}
const PROCESS_COMMAND_LINE_INFORMATION: i32 = 60;

/// The command line of `pid`, through the limited handle Windows gives any process of the user.
fn command_line(pid: u32) -> Option<String> {
    // SAFETY: limited handle, closed below.
    let h = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) }.ok()?;
    // A command line has at most 32767 UTF-16 units; u64 storage keeps the header aligned.
    let mut buf = vec![0u64; (size_of::<UNICODE_STRING>() + 65536) / 8 + 1];
    let bytes = buf.len() * 8;
    let mut got = 0u32;
    // SAFETY: the buffer is `bytes` long; Windows writes a UNICODE_STRING and its text after it.
    let status = unsafe { NtQueryInformationProcess(h, PROCESS_COMMAND_LINE_INFORMATION, buf.as_mut_ptr().cast(), bytes as u32, &mut got) };
    // SAFETY: handle opened above, closed once.
    let _ = unsafe { CloseHandle(h) };
    if status.is_err() {
        return None;
    }
    // The text sits right after the header: read it from our buffer, never through the pointer.
    let raw: &[u8] = unsafe { std::slice::from_raw_parts(buf.as_ptr().cast(), bytes) };
    let len = usize::from(u16::from_le_bytes([raw[0], raw[1]]));
    let text = raw.get(size_of::<UNICODE_STRING>()..size_of::<UNICODE_STRING>() + len)?;
    Some(String::from_utf16_lossy(&text.as_chunks::<2>().0.iter().map(|c| u16::from_le_bytes(*c)).collect::<Vec<_>>()))
}

/// One running process of a browser into its totals.
fn add(b: &mut Browser, p: &ProcInfo, cmd: &str) {
    b.processes += 1;
    b.path.get_or_insert_with(|| p.path.clone());
    let has = |flag: &str| cmd.split_ascii_whitespace().any(|w| w == flag);
    if !has("--type=renderer") {
        b.other_bytes += p.private_bytes;
        return;
    }
    if has("--extension-process") {
        b.extensions += 1;
        b.extensions_bytes += p.private_bytes;
    } else {
        b.pages += 1;
        b.pages_bytes += p.private_bytes;
    }
    // Every renderer gets the same answer; one without the card is enough to tell.
    b.gpu = Some(b.gpu != Some(false) && !has("--disable-gpu-compositing"));
}

fn scan() -> Vec<Browser> {
    let procs = Sampler::default().sample();
    BROWSERS
        .iter()
        .map(|&(id, name, exe, _)| {
            let mut b = Browser { id, name, ..Default::default() };
            for p in procs.iter().filter(|p| p.name == exe) {
                add(&mut b, p, &command_line(p.pid).unwrap_or_default());
            }
            b
        })
        .collect()
}

/// `App Paths`: where an installed program registered itself (per user or for everyone).
fn installed(exe: &str) -> Option<String> {
    let key = format!(r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\{exe}");
    [Root::Hkcu, Root::Hklm].into_iter().find_map(|root| match registry::read(root, &key, "") {
        Ok(Value::Str(p)) => Some(p.trim_matches('"').to_string()).filter(|p| std::path::Path::new(p).is_file()),
        _ => None,
    })
}

/// Installed browsers, the open ones first (most memory first). Measures the caches (~1 s).
pub fn report() -> Vec<Browser> {
    let ids: Vec<String> = BROWSERS.iter().map(|b| b.3.to_string()).collect();
    let caches = cleanup::preview(&ids);
    let mut out: Vec<Browser> = scan()
        .into_iter()
        .zip(BROWSERS)
        .filter_map(|(mut b, &(_, _, exe, cache_id))| {
            b.cache_bytes = caches.iter().find(|c| c.id == cache_id).map_or(0, |c| c.bytes);
            b.path = b.path.or_else(|| installed(exe));
            b.path.is_some().then_some(b)
        })
        .collect();
    out.sort_by_key(|b| std::cmp::Reverse(b.pages_bytes + b.extensions_bytes + b.other_bytes));
    out
}

/// Open browsers whose pages are drawn without the graphics card (~50 ms, for the advisor).
pub fn without_gpu() -> Vec<&'static str> {
    scan().into_iter().filter(|b| b.gpu == Some(false)).map(|b| b.name).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn proc(mb: u64) -> ProcInfo {
        ProcInfo {
            pid: 1,
            name: "msedge.exe".into(),
            path: r"C:\Edge\msedge.exe".into(),
            ram_bytes: 0,
            private_bytes: mb,
            cpu_pct: 0.0,
            created: 0,
            system: false,
            protected: None,
        }
    }

    #[test]
    fn page_processes_tell_whether_the_card_draws() {
        let mut b = Browser::default();
        add(&mut b, &proc(10), r#""C:\Edge\msedge.exe" --type=gpu-process --use-angle=d3d11-warp-webgl"#);
        assert_eq!(b.gpu, None, "no page open yet");
        add(&mut b, &proc(100), r#""C:\Edge\msedge.exe" --type=renderer --lang=pt-BR --enable-dinosaur-easter-egg-alt-images"#);
        assert_eq!(b.gpu, Some(true));
        add(&mut b, &proc(30), r#""C:\Edge\msedge.exe" --type=renderer --extension-process --disable-gpu-compositing --lang=pt-BR"#);
        assert_eq!(b.gpu, Some(false));
        add(&mut b, &proc(5), r#""C:\Edge\msedge.exe" --type=renderer --lang=pt-BR"#);
        assert_eq!(b.gpu, Some(false), "stays told");
        assert_eq!((b.processes, b.pages, b.extensions), (4, 2, 1));
        assert_eq!((b.pages_bytes, b.extensions_bytes, b.other_bytes), (105, 30, 10));
    }

    #[test]
    fn reads_its_own_command_line() {
        let own = command_line(std::process::id()).unwrap();
        assert!(own.contains("g2boost_core"), "{own}");
        assert_eq!(command_line(0), None);
    }

    /// `cargo test -p g2boost-core -- browser --ignored --nocapture`: the browsers of this PC.
    #[test]
    #[ignore]
    fn live_report() {
        for b in report() {
            println!("{b:?}");
        }
    }
}
