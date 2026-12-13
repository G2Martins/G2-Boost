//! What the person answered to a finding of the advisor ("it stays at 120 Hz, the screen fails at
//! 144"). An answered finding leaves the list, Luli stops insisting and reads the reason as a fact
//! about this PC. Local file, nothing here changes Windows.

use serde::{Deserialize, Serialize};

use crate::advisor::{Finding, Report};
use crate::registry;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Reply {
    /// It stays as it is, for good.
    Keep,
    /// Ask again in a month.
    Later,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Answer {
    pub id: String,
    /// Which one, when a finding can be about several things (the monitor, the browser).
    pub subject: String,
    pub reply: Reply,
    /// Ready-made reason picked in the app (`answer.r.<reason>`), or empty.
    #[serde(default)]
    pub reason: String,
    /// In the person's own words, or empty.
    #[serde(default)]
    pub note: String,
    pub at: u64,
}

const LATER_SECS: u64 = 30 * 86_400;
const MAX_ANSWERS: usize = 200;
pub const MAX_NOTE: usize = 300;

/// Parameters that say what a finding is about. The others are readings that change by the day.
const SUBJECT: &[&str] = &["monitor", "names", "nvme", "model", "game", "version"];

pub fn subject(f: &Finding) -> String {
    SUBJECT.iter().filter_map(|k| f.params.get(k)).map(String::as_str).collect::<Vec<_>>().join("|").chars().take(200).collect()
}

/// The file is the user's: same limits on the way in and out.
fn clean(mut a: Answer) -> Option<Answer> {
    let word = |s: &str| !s.is_empty() && s.len() <= 48 && s.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_');
    if !word(&a.id) || !(a.reason.is_empty() || word(&a.reason)) {
        return None;
    }
    a.subject = a.subject.chars().filter(|c| !c.is_control()).take(200).collect();
    a.note = a.note.split_whitespace().collect::<Vec<_>>().join(" ").chars().filter(|c| !c.is_control()).take(MAX_NOTE).collect();
    Some(a)
}

const FILE: &str = "finding-answers.json";

pub fn list() -> Vec<Answer> {
    registry::read_log::<Answer>(FILE).into_iter().filter_map(clean).take(MAX_ANSWERS).collect()
}

fn store(all: &[Answer]) -> std::io::Result<()> {
    registry::write_atomic(&registry::data_dir().join(FILE), &serde_json::to_vec_pretty(all).unwrap_or_default())
}

/// Keep one answer (a new one replaces the old).
pub fn set(a: Answer) -> std::io::Result<Answer> {
    let a = clean(Answer { at: registry::now_unix(), ..a }).ok_or(std::io::ErrorKind::InvalidInput)?;
    let mut all = list();
    all.retain(|x| (&x.id, &x.subject) != (&a.id, &a.subject));
    all.push(a.clone());
    let extra = all.len().saturating_sub(MAX_ANSWERS);
    store(&all[extra..])?;
    Ok(a)
}

pub fn clear(id: &str, subject: &str) -> std::io::Result<()> {
    let mut all = list();
    all.retain(|x| x.id != id || x.subject != subject);
    store(&all)
}

/// Put each answer next to its finding.
pub fn attach(r: Report) -> Report {
    attach_from(r, &list(), registry::now_unix())
}

fn attach_from(mut r: Report, all: &[Answer], now: u64) -> Report {
    for f in &mut r.findings {
        f.subject = subject(f);
        f.answer = all
            .iter()
            .find(|a| a.id == f.id && a.subject == f.subject)
            .filter(|a| a.reply == Reply::Keep || now.saturating_sub(a.at) < LATER_SECS)
            .cloned();
    }
    r
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::advisor::{GamingClass, Kind, Severity};

    fn report(monitor: &str, current: &str) -> Report {
        let params = [("monitor", monitor.to_string()), ("current", current.to_string())].into_iter().collect();
        let f = Finding { id: "refresh_below_max", severity: Severity::Warn, kind: Kind::FreeFix, params, subject: String::new(), answer: None };
        Report { findings: vec![f], gaming: GamingClass { tier: None, target: None, likely_bottleneck: None } }
    }

    #[test]
    fn an_answer_is_about_one_thing_and_later_runs_out() {
        let a = |subject: &str, reply| Answer { id: "refresh_below_max".into(), subject: subject.into(), reply, reason: "max_broken".into(), note: "pisca a 144".into(), at: 1_000 };
        let answered = |r: Report| r.findings[0].answer.is_some();
        let keep = [a("27G2G4", Reply::Keep)];
        assert!(answered(attach_from(report("27G2G4", "120"), &keep, u64::MAX)));
        assert!(answered(attach_from(report("27G2G4", "60"), &keep, 2_000)), "the reading changes, the subject does not");
        assert!(!answered(attach_from(report("C27G4Z", "120"), &keep, 2_000)), "another monitor is another question");
        let later = [a("27G2G4", Reply::Later)];
        assert!(answered(attach_from(report("27G2G4", "120"), &later, 1_000 + LATER_SECS - 1)));
        assert!(!answered(attach_from(report("27G2G4", "120"), &later, 1_000 + LATER_SECS)));
    }

    #[test]
    fn answers_are_cleaned_and_replaced() {
        // SAFETY: same override every data-dir test in this crate uses.
        unsafe { std::env::set_var("G2BOOST_DATA_DIR", registry::tests::test_data_dir()) };
        let a = |note: &str| Answer { id: "bios_old".into(), subject: "F10".into(), reply: Reply::Keep, reason: String::new(), note: note.into(), at: 0 };
        set(a("first")).unwrap();
        let kept = set(a(&format!("a\n\u{7}b {}", "x".repeat(900)))).unwrap();
        assert!(kept.note.starts_with("a b ") && kept.note.len() == MAX_NOTE && kept.at > 0);
        assert_eq!(list().iter().filter(|x| x.id == "bios_old").count(), 1);
        assert!(set(Answer { id: "../x".into(), ..a("") }).is_err() && set(Answer { reason: "A B".into(), ..a("") }).is_err());
        clear("bios_old", "F10").unwrap();
        assert!(!list().iter().any(|x| x.id == "bios_old"));
    }
}
