use crate::config::app_data_dir;
use serde::Serialize;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

#[derive(Debug, Clone, Copy)]
pub struct LocalTimestamp {
    pub year: u16,
    pub month: u16,
    pub day: u16,
    pub hour: u16,
    pub minute: u16,
    pub second: u16,
    pub millis: u16,
}

#[cfg(target_os = "windows")]
mod win_time {
    #[repr(C)]
    pub struct SystemTime {
        pub w_year: u16,
        pub w_month: u16,
        pub w_day_of_week: u16,
        pub w_day: u16,
        pub w_hour: u16,
        pub w_minute: u16,
        pub w_second: u16,
        pub w_milliseconds: u16,
    }

    #[link(name = "kernel32")]
    extern "system" {
        pub fn GetLocalTime(lpSystemTime: *mut SystemTime);
    }
}

pub fn now_local() -> LocalTimestamp {
    #[cfg(target_os = "windows")]
    {
        let mut st = win_time::SystemTime {
            w_year: 2026,
            w_month: 1,
            w_day_of_week: 0,
            w_day: 1,
            w_hour: 0,
            w_minute: 0,
            w_second: 0,
            w_milliseconds: 0,
        };
        // SAFETY: `st` is initialized and exclusively owned stack memory passed to Win32 GetLocalTime.
        unsafe {
            win_time::GetLocalTime(&mut st);
        }
        return LocalTimestamp {
            year: st.w_year,
            month: st.w_month,
            day: st.w_day,
            hour: st.w_hour,
            minute: st.w_minute,
            second: st.w_second,
            millis: st.w_milliseconds,
        };
    }

    #[cfg(not(target_os = "windows"))]
    {
        LocalTimestamp {
            year: 2026,
            month: 1,
            day: 1,
            hour: 0,
            minute: 0,
            second: 0,
            millis: 0,
        }
    }
}

pub fn format_log_filename(ts: LocalTimestamp, seq: u32) -> String {
    format!(
        "{:04}-{:02}-{:02}_{:02}-{:02}-{:02}_log_{:03}.log",
        ts.year, ts.month, ts.day, ts.hour, ts.minute, ts.second, seq
    )
}

pub fn format_log_line(ts: LocalTimestamp, level: &str, category: &str, message: &str) -> String {
    format!(
        "[{:04}-{:02}-{:02} {:02}:{:02}:{:02}.{:03}] [{}] [{}] {}",
        ts.year, ts.month, ts.day, ts.hour, ts.minute, ts.second, ts.millis, level, category, message
    )
}

pub fn parse_log_sequence(file_name: &str) -> Option<u32> {
    let stem = file_name.strip_suffix(".log")?;
    let idx = stem.rfind("_log_")?;
    stem[idx + 5..].parse::<u32>().ok()
}

pub fn next_log_sequence(logs_dir: &Path) -> u32 {
    let mut max_seq = 0u32;
    if let Ok(entries) = fs::read_dir(logs_dir) {
        for entry in entries.flatten() {
            if let Some(name) = entry.file_name().to_str() {
                if let Some(num) = parse_log_sequence(name) {
                    if num > max_seq {
                        max_seq = num;
                    }
                }
            }
        }
    }
    max_seq.saturating_add(1)
}

pub fn redact_secrets(raw: &str) -> String {
    let mut cleaned = raw.replace(['\r', '\n'], " ");
    if let Some(pos) = cleaned.find("ticket=") {
        let end = cleaned[pos..].find('&').map(|off| pos + off).unwrap_or(cleaned.len());
        cleaned.replace_range(pos..end, "ticket=[REDACTED]");
    }
    cleaned
}

pub fn logs_dir() -> PathBuf {
    app_data_dir().join("logs")
}

struct LoggerInner {
    dir: PathBuf,
    session_path: PathBuf,
    session_name: String,
    entries: Vec<String>,
}

impl LoggerInner {
    fn init() -> Self {
        let dir = logs_dir();
        let _ = fs::create_dir_all(&dir);
        let ts = now_local();
        let seq = next_log_sequence(&dir);
        let session_name = format_log_filename(ts, seq);
        let session_path = dir.join(&session_name);
        let header = format_log_line(
            ts,
            "INFO",
            "BOOT",
            &format!(
                "Accio RP Launcher v{} iniciado (arquivo: {})",
                crate::manifest::LAUNCHER_DISPLAY_VERSION,
                session_name
            ),
        );
        if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(&session_path) {
            let _ = writeln!(file, "{header}");
        }
        Self {
            dir,
            session_path,
            session_name,
            entries: vec![header],
        }
    }

    fn append(&mut self, level: &str, category: &str, message: &str) {
        let ts = now_local();
        let line = format_log_line(
            ts,
            &level.trim().to_ascii_uppercase(),
            &category.trim().to_ascii_uppercase(),
            &redact_secrets(message.trim()),
        );
        self.entries.push(line.clone());
        if self.entries.len() > 2000 {
            let drain = self.entries.len() - 2000;
            self.entries.drain(0..drain);
        }
        let _ = fs::create_dir_all(&self.dir);
        if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(&self.session_path) {
            let _ = writeln!(file, "{line}");
        }
    }
}

static LOGGER: OnceLock<Mutex<LoggerInner>> = OnceLock::new();

fn with_logger<F, R>(f: F) -> R
where
    F: FnOnce(&mut LoggerInner) -> R,
{
    let lock = LOGGER.get_or_init(|| Mutex::new(LoggerInner::init()));
    let mut guard = lock.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    f(&mut guard)
}

pub fn log(level: &str, category: &str, message: &str) {
    with_logger(|inner| inner.append(level, category, message));
}

pub fn info(category: &str, message: &str) {
    log("INFO", category, message);
}

pub fn warn(category: &str, message: &str) {
    log("WARN", category, message);
}

pub fn error(category: &str, message: &str) {
    log("ERROR", category, message);
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogOverview {
    pub logs_dir: String,
    pub session_log_path: String,
    pub session_log_name: String,
    pub file_count: usize,
    pub entry_count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogExportResult {
    pub file_path: String,
    pub file_name: String,
    pub logs_dir: String,
    pub line_count: usize,
    pub content: String,
}

pub fn get_overview() -> LogOverview {
    with_logger(|inner| {
        let file_count = fs::read_dir(&inner.dir)
            .map(|rd| {
                rd.flatten()
                    .filter(|e| {
                        e.file_name()
                            .to_str()
                            .map(|n| n.to_ascii_lowercase().ends_with(".log"))
                            .unwrap_or(false)
                    })
                    .count()
            })
            .unwrap_or(0);
        LogOverview {
            logs_dir: inner.dir.to_string_lossy().to_string(),
            session_log_path: inner.session_path.to_string_lossy().to_string(),
            session_log_name: inner.session_name.clone(),
            file_count,
            entry_count: inner.entries.len(),
        }
    })
}

pub fn export_snapshot(snapshot_sections: &[String]) -> Result<LogExportResult, String> {
    with_logger(|inner| {
        let _ = fs::create_dir_all(&inner.dir);
        let ts = now_local();
        let seq = next_log_sequence(&inner.dir);
        let file_name = format_log_filename(ts, seq);
        let file_path = inner.dir.join(&file_name);

        let mut lines = Vec::new();
        lines.push("======================================================================".to_string());
        lines.push(format!(
            "ACCIO RP LAUNCHER — LOG DE DIAGNOSTICO ({})",
            file_name
        ));
        lines.push(format!(
            "Gerado em: {:04}-{:02}-{:02} {:02}:{:02}:{:02} | Versao Launcher: v{}",
            ts.year,
            ts.month,
            ts.day,
            ts.hour,
            ts.minute,
            ts.second,
            crate::manifest::LAUNCHER_DISPLAY_VERSION
        ));
        lines.push("======================================================================".to_string());
        for section in snapshot_sections {
            lines.push(section.clone());
        }
        lines.push("----------------------------------------------------------------------".to_string());
        lines.push(format!(
            "EVENTOS DA SESSAO ({} linha(s) — sessao base: {})",
            inner.entries.len(),
            inner.session_name
        ));
        lines.push("----------------------------------------------------------------------".to_string());
        lines.extend(inner.entries.iter().cloned());

        let content = format!("{}\n", lines.join("\n"));
        fs::write(&file_path, content.as_bytes())
            .map_err(|e| format!("Falha ao gravar arquivo de log {}: {e}", file_path.display()))?;

        inner.append(
            "INFO",
            "LOG",
            &format!("Arquivo de diagnostico exportado: {file_name}"),
        );

        Ok(LogExportResult {
            file_path: file_path.to_string_lossy().to_string(),
            file_name,
            logs_dir: inner.dir.to_string_lossy().to_string(),
            line_count: lines.len(),
            content,
        })
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_and_parses_numbered_log_filenames() {
        let ts = LocalTimestamp {
            year: 2026,
            month: 11,
            day: 30,
            hour: 22,
            minute: 48,
            second: 9,
            millis: 123,
        };
        let name = format_log_filename(ts, 7);
        assert_eq!(name, "2026-11-30_22-48-09_log_007.log");
        assert_eq!(parse_log_sequence(&name), Some(7));
        assert_eq!(parse_log_sequence("2026-11-30_22-48-09_log_124.log"), Some(124));
        assert_eq!(parse_log_sequence("other.txt"), None);
    }

    #[test]
    fn sequence_increments_from_existing_log_files() {
        let dir = std::env::temp_dir().join(format!("accio_log_seq_test_{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        assert_eq!(next_log_sequence(&dir), 1);

        fs::write(dir.join("2026-11-30_10-00-00_log_001.log"), b"a").unwrap();
        fs::write(dir.join("2026-11-30_10-05-00_log_004.log"), b"b").unwrap();
        assert_eq!(next_log_sequence(&dir), 5);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn redacts_ticket_query_parameter() {
        let sanitized = redact_secrets("arcanemp://45.146.81.41:27016?ticket=acciotk_secret123&nickname=Puti");
        assert_eq!(sanitized, "arcanemp://45.146.81.41:27016?ticket=[REDACTED]&nickname=Puti");
    }
}

