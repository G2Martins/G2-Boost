//! User settings for the routines (`%LOCALAPPDATA%\G2 Boost\settings.json`).
//! Everything is validated on load and before save: the file is hostile input too.

use std::collections::BTreeMap;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use crate::cleanup;
use crate::registry;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "mode", rename_all = "snake_case")]
pub enum Schedule {
    Off,
    /// Once per app start (the app starts with Windows → once per logon).
    AtLogon,
    EveryHours { hours: u32 },
    Daily { hour: u8 },
    /// `weekday`: 0 = Sunday … 6 = Saturday (SYSTEMTIME convention).
    Weekly { weekday: u8, hour: u8 },
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(default)]
pub struct Settings {
    /// Closing the window hides to the tray while any routine is active.
    pub close_to_tray: bool,
    pub schedule: Schedule,
    /// Catalog ids the routine cleans. Shaders and the Recycle Bin are opt-in on purpose.
    pub routine_categories: Vec<String>,
    /// Purge the standby list when a game starts (needs the app elevated).
    pub game_ram_clean: bool,
    /// Extra game executables (lowercase `name.exe`) besides Steam detection.
    pub game_exes: Vec<String>,
    /// Create a System Restore point before applying a preset (when elevated).
    pub restore_before_preset: bool,
    /// App names (as in the installed list) the user protected from the uninstaller.
    pub protected_apps: Vec<String>,
    /// Luli may search the web in every conversation (off = she asks per conversation).
    pub ai_web_always: bool,
    /// The user's own instructions for Luli (tone, level, preferences), sent with every question.
    pub luli_instructions: String,
    /// Games (ids from `games::installed`) with Game Mode on.
    pub game_mode_games: Vec<String>,
    /// What Game Mode does while one of those games runs.
    pub game_mode: crate::gamemode::Options,
    /// Fixed priority per executable, applied by the routine thread (never realtime).
    pub priority_rules: Vec<crate::prio::Rule>,
    /// Per-game options (CPU cores while in Game Mode, dedicated GPU), by game id. Changed only
    /// through `game_tweaks_set` in the shell, which also writes the GPU preference.
    pub game_tweaks: BTreeMap<String, crate::gamemode::GameTweaks>,
    /// Background check for new exposure (public listener, inbound connection, remote-access
    /// app, router port forward) every few minutes; alerts in the app.
    pub exposure_monitor: bool,
    /// Every normal launch asks UAC once and continues elevated (like game tools that require
    /// administrator). Not for `--mcp` / `--tray`; declining keeps the unelevated copy.
    pub always_admin: bool,
    /// winget ids the user left out of "update all" (validated on use by `updates::excluded_ids`).
    pub update_excluded: Vec<String>,
    // r9:games field
    /// Games added by picking their exe in the Open dialog (full local paths). Changed only by
    /// the shell's `pick_exe` / `games_remove`, never by `settings_set`.
    pub game_paths: Vec<String>,
    /// The exe the user chose per game (id → full path, inside the game's folder when it has
    /// one). Changed only by `pick_exe` / `game_exe_reset`.
    pub game_exe_override: BTreeMap<String, String>,

    // r9:tweaks field

    // r9:maint field

    // r9:hw field

    // r9:install field

    // r9:tools field

    // r9:overlay field
    /// In-game overlay (hotkey, position, metrics, style). Validated by `overlay::sanitize`.
    pub overlay: crate::overlay::OverlaySettings,

    // r9:profiles field
    /// Named tweak profiles (Profiles page). Cleaned by `profiles::sanitize_list`; changed through
    /// the `profiles_*` commands, which also update the live copy.
    pub profiles: Vec<crate::profiles::Profile>,

    // r9:setup field
    /// Ask GitHub for a newer G2 Boost at launch (one request; the user installs with a click).
    pub update_auto_check: bool,

    // r11:activity field
    /// Windows notification when a job ends or a background check changes while the window is in
    /// the tray or minimized (a taskbar flash where Windows does not take the toast).
    pub notify_native: bool,

    // r11:clean field

    // r11:anticheat field

    // r11:luli field

    // r11:ram field
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            restore_before_preset: true,
            close_to_tray: true,
            schedule: Schedule::Off,
            routine_categories: cleanup::CATALOG
                .iter()
                .filter(|c| c.default_on && !c.admin)
                .map(|c| c.id.to_string())
                .collect(),
            game_ram_clean: false,
            game_exes: Vec::new(),
            protected_apps: Vec::new(),
            ai_web_always: false,
            luli_instructions: String::new(),
            game_mode_games: Vec::new(),
            game_mode: crate::gamemode::Options::default(),
            priority_rules: Vec::new(),
            game_tweaks: BTreeMap::new(),
            exposure_monitor: true,
            always_admin: false,
            update_excluded: Vec::new(),
            // r9:games default
            game_paths: Vec::new(),
            game_exe_override: BTreeMap::new(),

            // r9:tweaks default

            // r9:maint default

            // r9:hw default

            // r9:install default

            // r9:tools default

            // r9:overlay default
            overlay: crate::overlay::OverlaySettings::default(),

            // r9:profiles default
            profiles: Vec::new(),

            // r9:setup default
            update_auto_check: true,

            // r11:activity default
            notify_native: true,

            // r11:clean default

            // r11:anticheat default

            // r11:luli default

            // r11:ram default
        }
    }
}

const MAX_EXES: usize = 50;

/// Keep only what the catalog knows and what looks like a bare `name.exe`.
pub fn sanitize(mut s: Settings) -> Settings {
    let mut seen = std::collections::HashSet::new();
    s.routine_categories.retain(|id| cleanup::find(id).is_some() && seen.insert(id.clone()));
    let mut seen = std::collections::HashSet::new();
    s.game_exes = s
        .game_exes
        .iter()
        .map(|e| e.trim().to_ascii_lowercase())
        .filter(|e| {
            e.len() <= 64
                && e.len() > 4
                && e.ends_with(".exe")
                && !e.contains(['\\', '/', ':', '*', '?', '"', '<', '>', '|'])
                && seen.insert(e.clone())
        })
        .take(MAX_EXES)
        .collect();
    let mut seen = std::collections::HashSet::new();
    s.protected_apps = s
        .protected_apps
        .iter()
        .map(|n| n.trim().to_string())
        .filter(|n| !n.is_empty() && n.chars().count() <= 200 && !n.chars().any(char::is_control) && seen.insert(n.to_lowercase()))
        .take(300)
        .collect();
    // Free text the user wrote: bounded, no control characters except line breaks.
    s.luli_instructions = s
        .luli_instructions
        .chars()
        .filter(|c| !c.is_control() || *c == '\n')
        .take(1500)
        .collect::<String>()
        .trim()
        .to_string();
    // Game ids are made by `games.rs` (`steam:730`, `app:m64:{GUID}`, `exe:name.exe`): bounded, no
    // control characters, deduplicated.
    let mut seen = std::collections::HashSet::new();
    s.game_mode_games.retain(|id| valid_game_id(id) && seen.insert(id.clone()));
    s.game_mode_games.truncate(200);
    s.game_tweaks = std::mem::take(&mut s.game_tweaks)
        .into_iter()
        .filter(|(id, t)| t.any() && valid_game_id(id))
        .take(200)
        .collect();
    s.priority_rules = crate::prio::sanitize(std::mem::take(&mut s.priority_rules));
    s.schedule = match s.schedule {
        Schedule::EveryHours { hours } => Schedule::EveryHours { hours: hours.clamp(1, 168) },
        Schedule::Daily { hour } => Schedule::Daily { hour: hour.min(23) },
        Schedule::Weekly { weekday, hour } => Schedule::Weekly { weekday: weekday.min(6), hour: hour.min(23) },
        other => other,
    };
    // r9:games sanitize
    // Picked exes: plain local paths only (existence is checked again wherever they are used).
    let mut seen = std::collections::HashSet::new();
    s.game_paths.retain(|p| crate::games::plain_exe(p) && seen.insert(p.to_ascii_lowercase()));
    s.game_paths.truncate(MAX_EXES);
    s.game_exe_override = std::mem::take(&mut s.game_exe_override)
        .into_iter()
        .filter(|(id, p)| valid_game_id(id) && crate::games::plain_exe(p))
        .take(200)
        .collect();

    // r9:tweaks sanitize

    // r9:maint sanitize

    // r9:hw sanitize

    // r9:install sanitize

    // r9:tools sanitize

    // r9:overlay sanitize
    s.overlay = crate::overlay::sanitize(std::mem::take(&mut s.overlay));

    // r9:profiles sanitize
    s.profiles = crate::profiles::sanitize_list(std::mem::take(&mut s.profiles));

    // r9:setup sanitize

    // r11:activity sanitize

    // r11:clean sanitize

    // r11:anticheat sanitize

    // r11:luli sanitize

    // r11:ram sanitize
    s
}

fn valid_game_id(id: &str) -> bool {
    id.len() <= 200 && id.contains(':') && !id.chars().any(char::is_control)
}

fn file() -> PathBuf {
    registry::data_dir().join("settings.json")
}

pub fn load() -> Settings {
    load_from(&file())
}

/// A file that does not parse as a whole (one value out of range is enough) is copied to
/// `settings.json.bad` before the next save replaces it, and every field that still parses is kept:
/// only the broken ones fall back to their defaults (games, profiles and rules survive).
fn load_from(path: &std::path::Path) -> Settings {
    let Ok(bytes) = std::fs::read(path) else {
        return Settings::default();
    };
    if let Ok(s) = serde_json::from_slice::<Settings>(&bytes) {
        return sanitize(s);
    }
    let _ = registry::write_atomic(&path.with_extension("json.bad"), &bytes);
    let Ok(serde_json::Value::Object(fields)) = serde_json::from_slice::<serde_json::Value>(&bytes) else {
        return Settings::default();
    };
    // ponytail: one parse per field (~25), only on a broken file.
    let mut good = serde_json::Map::new();
    for (k, v) in fields {
        let mut trial = good.clone();
        trial.insert(k.clone(), v.clone());
        if serde_json::from_value::<Settings>(serde_json::Value::Object(trial)).is_ok() {
            good.insert(k, v);
        }
    }
    sanitize(serde_json::from_value(serde_json::Value::Object(good)).unwrap_or_default())
}

pub fn save(s: &Settings) -> std::io::Result<Settings> {
    let s = sanitize(s.clone());
    registry::write_atomic(&file(), serde_json::to_string_pretty(&s).expect("serializable").as_bytes())?;
    Ok(s)
}

/* ---------------- interface choices ---------------- */

/// What the interface remembers (language, theme, menu width, AI model): `g2boost.*` names with
/// short texts. Shared by the standard and the administrator copy, whose webview profile starts
/// empty every time (Docs/security/protected-storage.md). The file is the user's: the interface checks every
/// value it reads, and nothing here is a secret or a permission.
pub fn ui_prefs() -> BTreeMap<String, String> {
    let read = std::fs::File::open(ui_prefs_file()).ok().and_then(|f| {
        let mut s = String::new();
        std::io::Read::read_to_string(&mut std::io::Read::take(f, 512 << 10), &mut s).ok().map(|_| s)
    });
    clean_prefs(read.and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default())
}

pub fn save_ui_prefs(prefs: BTreeMap<String, String>) -> std::io::Result<()> {
    registry::write_atomic(&ui_prefs_file(), &serde_json::to_vec_pretty(&clean_prefs(prefs)).unwrap_or_default())
}

fn ui_prefs_file() -> std::path::PathBuf {
    registry::data_dir().join("ui-prefs.json")
}

fn clean_prefs(mut p: BTreeMap<String, String>) -> BTreeMap<String, String> {
    p.retain(|k, v| k.starts_with("g2boost.") && k.len() <= 64 && v.len() <= 32 << 10);
    p.into_iter().take(64).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ui_prefs_keep_only_our_short_values() {
        let p = |k: &str, v: &str| (k.to_string(), v.to_string());
        let kept = clean_prefs([p("g2boost.locale", "en"), p("other.key", "x"), p("g2boost.big", &"x".repeat(40 << 10))].into());
        assert_eq!(kept, [p("g2boost.locale", "en")].into());
    }

    #[test]
    fn sanitize_drops_unknown_categories_bad_exes_and_clamps() {
        let s = sanitize(Settings {
            restore_before_preset: true,
            close_to_tray: false,
            schedule: Schedule::EveryHours { hours: 0 },
            routine_categories: vec!["temp_user".into(), "nope".into(), "temp_user".into(), "../x".into()],
            game_ram_clean: true,
            ai_web_always: false,
            luli_instructions: "  seja direta\u{0}\n".into(),
            game_mode_games: vec!["steam:730".into(), "steam:730".into(), "bad\u{1}:x".into(), "noprefix".into()],
            game_mode: crate::gamemode::Options::default(),
            priority_rules: vec![],
            game_tweaks: BTreeMap::from([
                ("steam:730".to_string(), crate::gamemode::GameTweaks { free_core0: true, ..Default::default() }),
                ("steam:1".to_string(), crate::gamemode::GameTweaks::default()),
                ("bad\u{1}:x".to_string(), crate::gamemode::GameTweaks { gpu_high_perf: true, ..Default::default() }),
            ]),
            exposure_monitor: true,
            always_admin: true,
            protected_apps: vec![" Discord ".into(), "discord".into(), "".into(), "a\u{0}".into()],
            game_exes: vec![
                " CS2.exe ".into(),
                "C:\\evil\\game.exe".into(),
                "notexe".into(),
                "cs2.exe".into(),
                "a.exe".into(),
                "x".repeat(70) + ".exe",
            ],
            update_excluded: vec![],
            ..Default::default()
        });
        assert_eq!(s.routine_categories, vec!["temp_user".to_string()]);
        assert_eq!(s.game_exes, vec!["cs2.exe".to_string(), "a.exe".to_string()]);
        assert_eq!(s.schedule, Schedule::EveryHours { hours: 1 });
        assert_eq!(s.protected_apps, vec!["Discord".to_string()]);
        assert_eq!(
            sanitize(Settings { schedule: Schedule::Weekly { weekday: 9, hour: 99 }, ..Default::default() }).schedule,
            Schedule::Weekly { weekday: 6, hour: 23 }
        );
        let d = Settings::default();
        assert!(d.routine_categories.contains(&"temp_user".to_string()));
        assert!(!d.routine_categories.contains(&"shaders".to_string()));
        assert!(!d.routine_categories.contains(&"recycle".to_string()));
        assert!(!d.routine_categories.contains(&"temp_windows".to_string()), "admin categories are opt-in");
        assert_eq!(s.luli_instructions, "seja direta", "trimmed, control characters removed");
        assert_eq!(s.game_mode_games, vec!["steam:730".to_string()], "deduplicated, control chars and bad ids dropped");
        assert_eq!(s.game_tweaks.keys().collect::<Vec<_>>(), vec!["steam:730"], "empty entries and bad ids dropped");
    }

    #[test]
    fn a_broken_field_falls_back_alone_and_the_file_is_kept_aside() {
        let dir = std::env::temp_dir().join(format!("g2boost-settings-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("settings.json");
        // `hour: 300` does not fit a u8: before, the whole file became the defaults.
        let text = r#"{"close_to_tray":false,"schedule":{"mode":"daily","hour":300},"game_mode_games":["steam:730"],"game_exes":["cs2.exe"]}"#;
        std::fs::write(&path, text).unwrap();
        let s = load_from(&path);
        assert!(!s.close_to_tray);
        assert_eq!(s.game_mode_games, vec!["steam:730".to_string()], "games survive");
        assert_eq!(s.game_exes, vec!["cs2.exe".to_string()]);
        assert_eq!(s.schedule, Schedule::Off, "only the broken field is the default");
        assert_eq!(std::fs::read_to_string(dir.join("settings.json.bad")).unwrap(), text, "original kept");
        std::fs::write(&path, b"\xff not json").unwrap();
        assert_eq!(load_from(&path), Settings::default());
        assert_eq!(std::fs::read(dir.join("settings.json.bad")).unwrap(), b"\xff not json");
        assert_eq!(load_from(&dir.join("missing.json")), Settings::default());
        assert!(!dir.join("missing.json.bad").exists(), "first run: nothing to keep");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn json_roundtrip_keeps_tagged_schedule() {
        let s = Settings { schedule: Schedule::Daily { hour: 7 }, ..Default::default() };
        let text = serde_json::to_string(&s).unwrap();
        assert!(text.contains("\"mode\":\"daily\""));
        assert_eq!(serde_json::from_str::<Settings>(&text).unwrap(), s);
        // Unknown/missing fields fall back to defaults instead of failing.
        let partial: Settings = serde_json::from_str(r#"{"game_ram_clean":true}"#).unwrap();
        assert!(partial.game_ram_clean && partial.close_to_tray);
        assert!(partial.exposure_monitor, "exposure monitor defaults on");
    }
}
