//! Changes Claude may ask for through MCP. Each one is validated in the core and then shown to the
//! person at this PC in a native Windows dialog (topmost, "No" by default). The model cannot
//! click it, the text comes from G2 Boost's own data (never from the model), and a late "Yes"
//! (after the client gave up waiting) changes nothing. Admin-only actions answer `needs_admin`
//! instead of elevating.

use std::sync::Mutex;
use std::time::{Duration, Instant};

use g2boost_core::{apps, boost, cleanup, disk, dns, power, procs, restore, settings, startup, visualfx, winget};
use serde_json::{Value, json};
use windows::Win32::Globalization::GetUserDefaultUILanguage;
use windows::Win32::UI::WindowsAndMessaging::{
    IDYES, MB_DEFBUTTON2, MB_ICONWARNING, MB_SETFOREGROUND, MB_TASKMODAL, MB_TOPMOST, MB_YESNO, MessageBoxW,
};
use windows::core::PCWSTR;

/// Past this, a "Yes" is stale: the client has likely timed out and moved on.
const ANSWER_WINDOW: Duration = Duration::from_secs(180);
const MAX_LINES: usize = 14;
/// A "Yes" faster than this was not read (a key or click meant for the window that had the focus):
/// the dialog is shown again.
const READ_TIME: Duration = Duration::from_millis(1200);
/// After a "No" new requests wait this long, doubled for each further "No" in a row (up to 5 min):
/// a client cannot wear the person down with one dialog after another.
const PAUSE: Duration = Duration::from_secs(4);

/// "No"s in a row and when the last one was. Locked while a dialog is up: one at a time.
static NOES: Mutex<(u32, Option<Instant>)> = Mutex::new((0, None));

fn pause_after(noes: u32) -> Duration {
    (PAUSE * 2u32.pow(noes.saturating_sub(1).min(7))).min(Duration::from_secs(300))
}

fn is_pt() -> bool {
    // SAFETY: plain query; primary language id 0x16 = Portuguese.
    (unsafe { GetUserDefaultUILanguage() } & 0x3FF) == 0x16
}

/// One printable line: no control characters, bidi overrides or invisible characters that could
/// disguise a name. Too long, the middle goes: the end of a path says what it is.
pub fn clean_line(s: &str, max: usize) -> String {
    let hidden = |c: char| {
        c.is_control() || matches!(c, '\u{AD}' | '\u{61C}' | '\u{180E}' | '\u{200B}'..='\u{200F}' | '\u{202A}'..='\u{202E}' | '\u{2060}'..='\u{206F}' | '\u{FEFF}')
    };
    let t: String = s.chars().map(|c| if hidden(c) { ' ' } else { c }).collect();
    let t: Vec<char> = t.split_whitespace().collect::<Vec<_>>().join(" ").chars().collect();
    if t.len() <= max {
        return t.into_iter().collect();
    }
    let tail = max / 2;
    t[..max - tail].iter().chain(['…'].iter()).chain(&t[t.len() - tail..]).collect()
}

/// The dialog body: what will happen, every item (`confirm` never asks with more than
/// [`MAX_LINES`]), and a reminder.
pub fn dialog_text(pt: bool, action: (&str, &str), details: &[String]) -> String {
    let (head, foot) = if pt {
        ("O Claude pediu ao G2 Boost para:", "Só confirme se foi você quem pediu. Clicar em Não não muda nada.")
    } else {
        ("Claude asked G2 Boost to:", "Only confirm if you asked for this. Clicking No changes nothing.")
    };
    let lines: Vec<String> = details.iter().map(|d| format!("• {}", clean_line(d, 150))).collect();
    let what = clean_line(if pt { action.0 } else { action.1 }, 200);
    format!("{head}\n\n{what}\n\n{}\n\n{foot}", lines.join("\n"))
}

/// Ask the person at this PC; blocks until they answer. `Err` is the reply for the client: they
/// said no (or too late), or the request has more items than the dialog can show, refused before
/// asking (nothing may change that the person did not see).
pub fn confirm(action: (&str, &str), details: &[String]) -> Result<(), Value> {
    if details.len() > MAX_LINES {
        return Err(json!({
            "error": "too_many_items",
            "max_items": MAX_LINES,
            "note": format!("The confirmation dialog shows at most {MAX_LINES} items: ask again with {MAX_LINES} or fewer per request. Nothing changed."),
        }));
    }
    let Ok(mut noes) = NOES.try_lock() else {
        return Err(json!({ "error": "busy", "note": "Another confirmation is on the screen: wait for its answer. Nothing changed." }));
    };
    if let Some(left) = noes.1.and_then(|at| pause_after(noes.0).checked_sub(at.elapsed())).filter(|d| !d.is_zero()) {
        return Err(json!({
            "error": "declined_recently",
            "retry_after_secs": left.as_secs() + 1,
            "note": "The person at the PC just said no. Ask them in the conversation before asking again. Nothing changed.",
        }));
    }
    let pt = is_pt();
    let body = g2boost_core::registry::wide(&dialog_text(pt, action, details));
    let title = g2boost_core::registry::wide(if pt { "G2 Boost: confirmar pedido do Claude" } else { "G2 Boost: confirm Claude's request" });
    let t0 = Instant::now();
    let yes = loop {
        let shown = Instant::now();
        // SAFETY: both strings outlive the call; no owner window (the dialog is topmost and task-modal).
        let r = unsafe {
            MessageBoxW(
                None,
                PCWSTR(body.as_ptr()),
                PCWSTR(title.as_ptr()),
                MB_YESNO | MB_ICONWARNING | MB_DEFBUTTON2 | MB_TOPMOST | MB_SETFOREGROUND | MB_TASKMODAL,
            )
        };
        if r != IDYES || shown.elapsed() >= READ_TIME {
            break r == IDYES;
        }
    };
    if !yes {
        *noes = (noes.0 + 1, Some(Instant::now()));
        return Err(declined());
    }
    *noes = (0, None);
    if t0.elapsed() < ANSWER_WINDOW { Ok(()) } else { Err(declined()) }
}

fn declined() -> Value {
    json!({ "done": false, "reason": "declined_by_user", "note": "The person at the PC said no (or answered too late). Nothing changed." })
}

fn gb(b: u64) -> String {
    format!("{:.2} GB", b as f64 / 1_073_741_824.0)
}

/* ---------------- cleanup ---------------- */

pub fn run_cleanup(ids: Vec<String>) -> Value {
    let mut ids: Vec<String> = ids.into_iter().filter(|i| cleanup::find(i).is_some()).collect();
    ids.sort();
    ids.dedup();
    if ids.is_empty() {
        return json!({ "error": "unknown_categories", "valid": cleanup::CATALOG.iter().map(|c| c.id).collect::<Vec<_>>() });
    }
    let preview = cleanup::preview(&ids);
    let total: u64 = preview.iter().map(|p| p.bytes).sum();
    let details: Vec<String> = preview.iter().map(|p| format!("{}: {}{}", p.id, gb(p.bytes), if p.needs_admin { " (admin)" } else { "" })).collect();
    if let Err(v) = confirm((&format!("limpar {} ({} medidos agora)", ids.len(), gb(total)), &format!("clean {} categories ({} measured now)", ids.len(), gb(total))), &details) {
        return v;
    }
    json!({ "done": true, "run": cleanup::execute(&ids, "mcp", &std::sync::atomic::AtomicBool::new(false), |_| {}) })
}

/* ---------------- tweaks, visual effects ---------------- */

pub fn set_tweak(id: &str, enabled: bool) -> Value {
    let Ok(t) = boost::find(id) else {
        return json!({ "error": "unknown_tweak" });
    };
    if t.beta {
        return json!({ "error": "beta_in_app_only", "note": "Beta tweaks are changed only in the G2 Boost app, where their warning is shown." });
    }
    let (pt, en) = if enabled { ("ligar o ajuste", "turn on the tweak") } else { ("desligar o ajuste (restaura o valor original)", "turn off the tweak (restores the original value)") };
    if let Err(v) = confirm((pt, en), &[format!("{} ({})", t.id, if t.admin { "admin" } else { "user" }), "backup antes de mudar / backup before changing".into()]) {
        return v;
    }
    match boost::apply(t.id, enabled) {
        Ok(s) => json!({ "done": true, "state": s }),
        Err(e) => json!({ "done": false, "error": e.to_string() }),
    }
}

pub fn set_visual_effects(level: visualfx::Level) -> Value {
    let name = serde_json::to_value(level).ok().and_then(|v| v.as_str().map(str::to_string)).unwrap_or_default();
    if let Err(v) = confirm(("mudar os efeitos visuais do Windows", "change Windows visual effects"), &[format!("nivel / level: {name}")]) {
        return v;
    }
    match boost::apply_visual_fx(level) {
        Ok(s) => json!({ "done": true, "state": s }),
        Err(e) => json!({ "done": false, "error": e.to_string() }),
    }
}

/* ---------------- startup ---------------- */

pub fn set_startup(location: startup::Location, name: &str, enabled: bool) -> Value {
    let Some(item) = startup::list().into_iter().find(|i| i.location == location && i.name == name) else {
        return json!({ "error": "unknown_startup_item" });
    };
    if item.protected {
        return json!({ "error": "protected_item" });
    }
    let (pt, en) = if enabled { ("voltar a iniciar com o Windows", "start with Windows again") } else { ("não iniciar mais com o Windows", "stop starting with Windows") };
    if let Err(v) = confirm((pt, en), std::slice::from_ref(&item.name)) {
        return v;
    }
    match startup::set_enabled(location, name, enabled) {
        Ok(s) => json!({ "done": true, "item": s }),
        Err(e) => json!({ "done": false, "error": e.to_string() }),
    }
}

/* ---------------- power, DNS, memory, restore point ---------------- */

pub fn set_power_plan(guid: &str) -> Value {
    let plans = power::plans();
    let Some(p) = plans.plans.iter().find(|p| p.guid.eq_ignore_ascii_case(guid.trim_matches(['{', '}']))) else {
        return json!({ "error": "unknown_plan" });
    };
    if let Err(v) = confirm(("ativar o plano de energia", "switch the power plan"), std::slice::from_ref(&p.name)) {
        return v;
    }
    match power::set_active(&p.guid) {
        Ok(()) => json!({ "done": true, "active": p.name }),
        Err(e) => json!({ "done": false, "error": e.to_string() }),
    }
}

pub fn create_max_performance_plan() -> Value {
    if let Err(v) = confirm(("criar e ativar uma cópia do plano Desempenho máximo", "create and activate an Ultimate Performance copy"), &["mais consumo e calor / more power and heat".into()]) {
        return v;
    }
    match power::create_max_performance() {
        Ok(guid) => json!({ "done": true, "guid": guid }),
        Err(e) => json!({ "done": false, "error": e.to_string() }),
    }
}

pub fn set_dns(adapter: &str, provider: &str) -> Value {
    let Some(a) = dns::adapters().into_iter().find(|a| a.guid.eq_ignore_ascii_case(adapter)) else {
        return json!({ "error": "unknown_adapter" });
    };
    let Some((_, name, p, s)) = dns::PROVIDERS.iter().find(|(id, ..)| *id == provider) else {
        return json!({ "error": "unknown_provider", "valid": dns::PROVIDERS.iter().map(|(id, ..)| *id).collect::<Vec<_>>() });
    };
    let ip = |b: &[u8; 4]| std::net::Ipv4Addr::from(*b);
    if let Err(v) = confirm(("trocar o DNS do adaptador (backup antes)", "change the adapter's DNS (backup first)"), &[a.name.clone(), format!("-> {name} ({}, {})", ip(p), ip(s))]) {
        return v;
    }
    match dns::apply(&a.guid, provider) {
        Ok(()) => json!({ "done": true }),
        Err(e) => json!({ "done": false, "error": e.to_string() }),
    }
}

pub fn restore_dns(adapter: &str) -> Value {
    let Some(a) = dns::adapters().into_iter().find(|a| a.guid.eq_ignore_ascii_case(adapter)) else {
        return json!({ "error": "unknown_adapter" });
    };
    let Some(prev) = dns::backup_servers(&a.guid) else {
        return json!({ "error": "no_backup", "note": "G2 Boost never changed this adapter's DNS: nothing to restore." });
    };
    // The exact servers restore will apply, from G2 Boost's own backup.
    let to = if prev.is_empty() { "automático (DHCP) / automatic (DHCP)".to_string() } else { prev };
    if let Err(v) = confirm(("voltar o DNS do adaptador para o que era antes", "set the adapter's DNS back to what it was"), &[a.name.clone(), format!("-> {to}")]) {
        return v;
    }
    match dns::restore(&a.guid) {
        Ok(()) => json!({ "done": true }),
        Err(e) => json!({ "done": false, "error": e.to_string() }),
    }
}

pub fn purge_standby_memory() -> Value {
    if let Err(v) = confirm(("liberar a memória em espera (standby list)", "free the standby memory list"), &["admin".into()]) {
        return v;
    }
    match boost::purge_standby_list() {
        Ok(r) => json!({ "done": true, "result": r }),
        Err(e) => json!({ "done": false, "error": e.to_string() }),
    }
}

pub fn create_restore_point() -> Value {
    if let Err(v) = confirm(("criar um ponto de restauração do Windows", "create a Windows restore point"), &["admin".into()]) {
        return v;
    }
    match restore::create("G2 Boost (Claude)") {
        Ok(o) => json!({ "done": true, "outcome": o }),
        Err(e) => json!({ "done": false, "error": e.to_string() }),
    }
}

/* ---------------- processes ---------------- */

/// The 60 heaviest processes, or every one named `name`: a big process with a small working set
/// (rust-analyzer: 2.7 GB committed, little resident) never made the top 60 and could not be ended.
pub fn processes(name: Option<&str>) -> Value {
    let mut s = procs::Sampler::default();
    let _ = s.sample();
    std::thread::sleep(Duration::from_millis(1000));
    let mut list = s.sample();
    list.sort_by(|a, b| b.cpu_pct.total_cmp(&a.cpu_pct).then(b.ram_bytes.cmp(&a.ram_bytes)));
    match name.map(str::trim).filter(|n| !n.is_empty()) {
        Some(n) => list.retain(|p| p.name.eq_ignore_ascii_case(n)),
        None => list.truncate(60),
    }
    json!(list)
}

pub fn end_process(pid: u32, created: u64) -> Value {
    let mut s = procs::Sampler::default();
    let Some(p) = s.sample().into_iter().find(|p| p.pid == pid && p.created == created) else {
        return json!({ "error": "process_gone" });
    };
    if p.system || p.protected.is_some() {
        return json!({ "error": "protected_process" });
    }
    if let Err(v) = confirm(("encerrar o processo (dados não salvos se perdem)", "end the process (unsaved data is lost)"), &[format!("{} (PID {pid})", p.name), p.path.clone()]) {
        return v;
    }
    match procs::end(pid, created) {
        Ok(()) => json!({ "done": true }),
        Err(e) => json!({ "done": false, "error": e.to_string() }),
    }
}

/* ---------------- apps ---------------- */

fn find_app(id: &str) -> Option<apps::App> {
    let s = settings::load();
    let list = apps::list(&s.protected_apps);
    apps::remember(&list);
    list.into_iter().find(|a| a.id == id).or_else(|| apps::remembered(id))
}

pub fn uninstall_app(id: &str) -> Value {
    // Installed apps only, as read now: the remembered snapshot is a user-writable file and its
    // uninstall command (and hive) must never reach the uninstaller.
    let Some(app) = apps::list(&settings::load().protected_apps).into_iter().find(|a| a.id == id) else {
        return json!({ "error": "unknown_app" });
    };
    if app.protected.is_some() {
        return json!({ "error": "protected_app", "why": app.protected });
    }
    if let Err(v) = confirm(("abrir o desinstalador do app", "open the app's uninstaller"), &[format!("{} ({})", app.name, app.publisher)]) {
        return v;
    }
    match apps::uninstall(&app) {
        Ok(()) => json!({ "done": true, "next": "When the app's own uninstaller finishes, call get_app_leftovers with the same id." }),
        Err(e) => json!({ "done": false, "error": e.to_string() }),
    }
}

/// What a removal would take: everything except the user's own data and low-confidence guesses.
fn removable(app: &apps::App) -> Vec<apps::Leftover> {
    apps::leftovers(app).into_iter().filter(|l| !l.precious && l.confidence != apps::Confidence::Low).collect()
}

pub fn app_leftovers(id: &str) -> Value {
    let Some(app) = find_app(id) else {
        return json!({ "error": "unknown_app" });
    };
    let all = apps::leftovers(&app);
    let s = settings::load();
    let companions: Vec<Value> = apps::companions(&app, &apps::list(&s.protected_apps))
        .iter()
        .map(|c| json!({ "id": c.id, "name": c.name, "publisher": c.publisher }))
        .collect();
    json!({
        "app": app.name,
        "companions_still_installed": companions,
        "leftovers": all.iter().map(|l| json!({ "kind": l.kind, "path": g2boost_core::winevents::redact_here(&l.path), "bytes": l.bytes, "confidence": l.confidence, "reason": l.reason, "precious": l.precious, "needs_admin": l.needs_admin })).collect::<Vec<_>>(),
        "remove_app_leftovers_takes": removable(&app).len(),
        "note": "remove_app_leftovers never takes the user's own data (precious) or low-confidence items; the app's screen can.",
    })
}

pub fn remove_app_leftovers(id: &str) -> Value {
    let Some(app) = find_app(id) else {
        return json!({ "error": "unknown_app" });
    };
    if apps::installed(&app) {
        return json!({ "error": "still_installed", "note": "Uninstall it first (uninstall_app)." });
    }
    let items = removable(&app);
    if items.is_empty() {
        return json!({ "done": true, "removed": 0 });
    }
    let total: u64 = items.iter().map(|l| l.bytes).sum();
    let details: Vec<String> = items.iter().map(|l| g2boost_core::winevents::redact_here(&l.path)).collect();
    if let Err(v) = confirm((&format!("remover as sobras de {} ({}, Lixeira e backup do registro)", app.name, gb(total)), &format!("remove {}'s leftovers ({}, Recycle Bin and registry backup)", app.name, gb(total))), &details) {
        return v;
    }
    match apps::remove(&app, &items) {
        Ok(mut o) => {
            redact_in_use(&mut o.in_use);
            json!({ "done": true, "outcome": o })
        }
        Err(e) => json!({ "done": false, "error": e.to_string() }),
    }
}

/// What stayed because a program has it open, without the person's profile folder in the path.
fn redact_in_use(items: &mut [disk::InUse]) {
    for x in items {
        x.path = g2boost_core::winevents::redact_here(&x.path);
    }
}

/* ---------------- folders nobody owns ---------------- */

fn unowned_now() -> Vec<apps::Leftover> {
    apps::unowned(&apps::list(&settings::load().protected_apps))
}

pub fn unowned_folders() -> Value {
    let found = unowned_now();
    json!({
        "folders": found.iter().map(|l| json!({ "path": g2boost_core::winevents::redact_here(&l.path), "bytes": l.bytes, "idle_days": l.idle_days, "confidence": l.confidence, "reason": l.reason, "precious": l.precious, "needs_admin": l.needs_admin })).collect::<Vec<_>>(),
        "note": "remove_unowned_folders takes only high-confidence folders that are not the user's own data; the app's screen (Desinstalar apps › Sobras) can take the rest.",
    })
}

/// The sweep runs again here: only folders it still offers, High and not precious, are taken.
pub fn remove_unowned_folders(paths: Vec<String>) -> Value {
    let wanted = |l: &apps::Leftover| paths.iter().any(|p| p.eq_ignore_ascii_case(&l.path) || p.eq_ignore_ascii_case(&g2boost_core::winevents::redact_here(&l.path)));
    let items: Vec<apps::Leftover> = unowned_now().into_iter().filter(|l| l.confidence == apps::Confidence::High && !l.precious && wanted(l)).collect();
    if items.is_empty() {
        return json!({ "error": "nothing_to_remove", "note": "Only high-confidence folders from get_unowned_folders that are not the user's own data." });
    }
    let total: u64 = items.iter().map(|l| l.bytes).sum();
    let details: Vec<String> = items.iter().map(|l| g2boost_core::winevents::redact_here(&l.path)).collect();
    if let Err(v) = confirm((&format!("enviar {} pasta(s) sem dono para a Lixeira ({})", items.len(), gb(total)), &format!("send {} folder(s) nobody owns to the Recycle Bin ({})", items.len(), gb(total))), &details) {
        return v;
    }
    let mut o = apps::remove_many(&items, apps::SWEEP_ID);
    redact_in_use(&mut o.in_use);
    json!({ "done": true, "outcome": o })
}

/* ---------------- files ---------------- */

pub fn recycle_paths(paths: Vec<String>) -> Value {
    let checked = match disk::validate_recycle(&paths) {
        Ok(c) => c,
        Err(e) => return json!({ "error": e.to_string() }),
    };
    let details: Vec<String> = checked.iter().map(|p| g2boost_core::winevents::redact_here(&p.to_string_lossy())).collect();
    if let Err(v) = confirm((&format!("enviar {} item(ns) para a Lixeira", checked.len()), &format!("send {} item(s) to the Recycle Bin", checked.len())), &details) {
        return v;
    }
    let mut o = disk::recycle_validated(&checked, "mcp_recycle");
    redact_in_use(&mut o.in_use);
    json!({ "done": true, "outcome": o })
}

/* ---------------- winget ---------------- */

pub fn winget_install(id: &str, upgrade: bool) -> Value {
    let pkg = match winget::exact(id) {
        Ok(p) => p,
        Err(e) => return json!({ "error": e.to_string() }),
    };
    let (pt, en) = if upgrade { ("atualizar pelo winget", "update with winget") } else { ("instalar pelo winget (fonte oficial)", "install with winget (official source)") };
    if let Err(v) = confirm((pt, en), &[format!("{} {} ({})", pkg.name, pkg.version, pkg.id)]) {
        return v;
    }
    match winget::install(&pkg.id, upgrade) {
        Ok(o) => json!({ "done": o.ok, "outcome": o }),
        Err(e) => json!({ "done": false, "error": e.to_string() }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dialog_text_is_bounded_and_cannot_be_disguised() {
        let evil = "fotos\u{202E}gpj.exe\nlinha falsa\u{0}";
        assert_eq!(clean_line(evil, 100), "fotos gpj.exe linha falsa");
        let all: Vec<String> = (0..MAX_LINES).map(|i| format!("item {i}")).collect();
        let t = dialog_text(true, ("limpar", "clean"), &all);
        assert!(t.starts_with("O Claude pediu ao G2 Boost para:"));
        assert!(t.contains("• item 0") && t.contains("• item 13"), "every item is shown");
        assert!(dialog_text(false, ("limpar", "clean"), &[]).contains("Claude asked G2 Boost to:"));
        assert!(clean_line(&"x".repeat(300), 150).chars().count() <= 151);
        let long = format!(r"C:\Users\a\{}\tese.docx", "pasta ".repeat(60));
        assert!(clean_line(&long, 150).ends_with(r"\tese.docx"), "the end of a path stays readable");
        assert_eq!(clean_line("pay\u{200B}pal\u{FEFF}", 100), "pay pal");
    }

    /// One dialog at a time, and a growing pause after each "No" (checked without opening one).
    #[test]
    fn a_refusal_pauses_new_dialogs() {
        assert_eq!((pause_after(1), pause_after(2), pause_after(20)), (PAUSE, PAUSE * 2, Duration::from_secs(300)));
        let ask = || confirm(("limpar", "clean"), &["x".into()]).unwrap_err();
        {
            let _dialog = NOES.lock().unwrap();
            assert_eq!(ask()["error"], "busy");
        }
        *NOES.lock().unwrap() = (3, Some(Instant::now()));
        assert_eq!(ask()["error"], "declined_recently");
        *NOES.lock().unwrap() = (0, None);
    }

    /// More items than the dialog shows: refused before any dialog (this test would block on one).
    #[test]
    fn requests_larger_than_the_dialog_are_refused() {
        let many: Vec<String> = (0..=MAX_LINES).map(|i| format!("item {i}")).collect();
        let e = confirm(("enviar para a Lixeira", "send to the Recycle Bin"), &many).unwrap_err();
        assert_eq!((e["error"].as_str(), e["max_items"].as_u64()), (Some("too_many_items"), Some(MAX_LINES as u64)));
    }

    #[test]
    fn invalid_requests_never_reach_the_dialog() {
        // Each returns before `confirm` (which would block a test on a dialog).
        assert_eq!(run_cleanup(vec!["../../x".into()])["error"], "unknown_categories");
        assert_eq!(set_tweak("rm -rf", true)["error"], "unknown_tweak");
        assert_eq!(set_tweak("hvci_off", true)["error"], "beta_in_app_only", "Memory Integrity off is app-only");
        assert_eq!(set_power_plan("{00000000-0000-0000-0000-000000000000}")["error"], "unknown_plan");
        assert_eq!(set_dns("{bad}", "cloudflare")["error"], "unknown_adapter");
        assert_eq!(end_process(0, 0)["error"], "process_gone");
        assert_eq!(uninstall_app("no-such-app")["error"], "unknown_app");
        assert!(recycle_paths(vec![r"C:\".into()])["error"].is_string());
        assert!(winget_install("a;b", false)["error"].is_string());
    }
}
