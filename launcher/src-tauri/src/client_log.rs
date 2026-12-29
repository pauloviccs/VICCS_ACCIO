use crate::config::app_data_dir;
use crate::logger::{format_log_line, now_local};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::{self, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

pub const MAX_UPLOAD_BYTES: usize = 8 * 1024 * 1024; // 8 MiB (margem segura abaixo dos 10 MiB do Discord)
pub const MAX_RAW_READ_BYTES: u64 = 64 * 1024 * 1024; // 64 MiB teto de seguranca em memoria
pub const RATE_LIMIT_SECONDS: u64 = 300; // 5 minutos
pub const MAX_TITLE_CHARS: usize = 100;
pub const MAX_DESCRIPTION_CHARS: usize = 500;
pub const SUBMIT_CLIENT_LOG_PATH: &str = "/functions/v1/submit-client-log";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientLogInspection {
    pub logs_dir: String,
    pub found: bool,
    pub file_name: Option<String>,
    pub file_path: Option<String>,
    pub size_bytes: u64,
    pub modified_iso: Option<String>,
    pub modified_display: Option<String>,
    pub will_compress: bool,
    pub client_version: String,
    pub launcher_version: String,
    pub max_upload_bytes: usize,
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RateLimitStatus {
    pub allowed: bool,
    pub retry_after_seconds: u64,
    pub next_allowed_unix_secs: Option<u64>,
    pub window_seconds: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreparedLogPayload {
    pub file_name: String,
    pub original_size_bytes: u64,
    pub uploaded_size_bytes: usize,
    pub compressed: bool,
    pub truncated: bool,
    pub redacted_count: usize,
    #[serde(skip)]
    pub bytes: Vec<u8>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SendClientLogResult {
    pub ok: bool,
    pub submission_id: Option<String>,
    pub file_name: String,
    pub original_size_bytes: u64,
    pub uploaded_size_bytes: usize,
    pub compressed: bool,
    pub truncated: bool,
    pub redacted_count: usize,
    pub cooldown_seconds: u64,
    pub message: String,
}

#[derive(Debug, Clone)]
pub struct ClientLogFileEntry {
    pub path: PathBuf,
    pub file_name: String,
    pub size_bytes: u64,
    pub modified_unix_secs: u64,
}

pub fn client_logs_dir(client_dir: &Path) -> PathBuf {
    client_dir.join("logs")
}

pub fn rate_limit_file_path() -> PathBuf {
    app_data_dir().join("client_log_ratelimit.json")
}

pub fn current_unix_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

fn system_time_to_unix_secs(st: SystemTime) -> u64 {
    st.duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

/// Converte epoch Unix (UTC) para ISO-8601 simplificado sem dependencias extras.
pub fn format_unix_iso_utc(secs: u64) -> String {
    let days = (secs / 86_400) as i64;
    let rem = secs % 86_400;
    let hour = rem / 3_600;
    let minute = (rem % 3_600) / 60;
    let second = rem % 60;

    // Algoritmo de Howard Hinnant (civil_from_days)
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if m <= 2 { y + 1 } else { y };

    format!("{year:04}-{m:02}-{d:02}T{hour:02}:{minute:02}:{second:02}Z")
}

pub fn format_unix_display_utc(secs: u64) -> String {
    let iso = format_unix_iso_utc(secs);
    let date = &iso[0..10];
    let time = &iso[11..19];
    let parts: Vec<&str> = date.split('-').collect();
    if parts.len() == 3 {
        format!("{}/{}/{} {} UTC", parts[2], parts[1], parts[0], time)
    } else {
        iso
    }
}

/// Localiza o arquivo `*.log` nao-vazio mais recente diretamente em `<client_dir>/logs/`.
/// Nunca faz busca recursiva e ignora arquivos de 0 bytes (ex: `cef.log` vazio).
pub fn find_latest_client_log(client_dir: &Path) -> Option<ClientLogFileEntry> {
    let logs_dir = client_logs_dir(client_dir);
    let rd = fs::read_dir(&logs_dir).ok()?;

    let mut candidates: Vec<ClientLogFileEntry> = Vec::new();
    for entry in rd.flatten() {
        let path = entry.path();
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        if !meta.is_file() {
            continue;
        }
        let file_name = match entry.file_name().to_str() {
            Some(s) => s.to_string(),
            None => continue,
        };
        if !file_name.to_ascii_lowercase().ends_with(".log") {
            continue;
        }
        if meta.len() == 0 {
            continue;
        }
        let modified_unix_secs = meta.modified().map(system_time_to_unix_secs).unwrap_or(0);
        candidates.push(ClientLogFileEntry {
            path,
            file_name,
            size_bytes: meta.len(),
            modified_unix_secs,
        });
    }

    candidates.sort_by(|a, b| {
        b.modified_unix_secs
            .cmp(&a.modified_unix_secs)
            .then_with(|| {
                let a_is_main = a.file_name.eq_ignore_ascii_case("ArcaneMP.log");
                let b_is_main = b.file_name.eq_ignore_ascii_case("ArcaneMP.log");
                b_is_main.cmp(&a_is_main)
            })
            .then_with(|| b.file_name.cmp(&a.file_name))
    });

    candidates.into_iter().next()
}

/// Le arquivo com compartilhamento permissivo no Windows (evita erro se o jogo acabou de fechar).
pub fn read_file_shared(path: &Path) -> Result<(Vec<u8>, u64), String> {
    let mut opts = OpenOptions::new();
    opts.read(true);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::fs::OpenOptionsExt;
        // FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE
        opts.share_mode(0x01 | 0x02 | 0x04);
    }

    let mut file = opts
        .open(path)
        .map_err(|e| format!("Nao foi possivel abrir o log ({}): {e}", path.display()))?;
    let total_size = file
        .metadata()
        .map(|m| m.len())
        .map_err(|e| format!("Nao foi possivel ler metadados do log: {e}"))?;

    if total_size > MAX_RAW_READ_BYTES {
        let start = total_size - MAX_RAW_READ_BYTES;
        file.seek(SeekFrom::Start(start))
            .map_err(|e| format!("Falha ao posicionar leitura no log: {e}"))?;
    }

    let mut buf = Vec::with_capacity(std::cmp::min(total_size, MAX_RAW_READ_BYTES) as usize);
    file.read_to_end(&mut buf)
        .map_err(|e| format!("Falha ao ler arquivo de log: {e}"))?;

    Ok((buf, total_size))
}

fn is_url_value_char(c: char) -> bool {
    !matches!(c, '&' | ' ' | '\t' | '\r' | '\n' | '"' | '\'' | '<' | '>' | ')' | ']' | '}' | ',')
}

fn is_ident_boundary_before(s: &str, idx: usize) -> bool {
    if idx == 0 {
        return true;
    }
    match s[..idx].chars().next_back() {
        Some(c) => !c.is_ascii_alphanumeric() && c != '_',
        None => true,
    }
}

fn redact_key_values(input: &str, keys: &[&str]) -> (String, usize) {
    let mut out = String::with_capacity(input.len());
    let mut count = 0usize;
    let mut i = 0usize;
    let lower = input.to_ascii_lowercase();

    while i < input.len() {
        let mut matched: Option<(&str, usize, bool)> = None;
        if is_ident_boundary_before(input, i) {
            for &key in keys {
                if lower[i..].starts_with(key) {
                    let after_key = i + key.len();
                    if after_key < input.len() {
                        let rest = &input[after_key..];
                        // `key=value` ou `key: value` ou `"key":"value"`
                        if let Some(stripped) = rest.strip_prefix('=') {
                            let val_start = after_key + 1;
                            let val_len = stripped.chars().take_while(|c| is_url_value_char(*c)).map(|c| c.len_utf8()).sum::<usize>();
                            if val_len > 0 && !stripped.starts_with("[REDACTED]") {
                                matched = Some((key, val_start + val_len, false));
                                break;
                            }
                        } else if rest.starts_with(':') || rest.starts_with("\":") {
                            let sep_end = if rest.starts_with("\":") { after_key + 2 } else { after_key + 1 };
                            let ws_len: usize = input[sep_end..].chars().take_while(|c| c.is_ascii_whitespace() && *c != '\n').map(|c| c.len_utf8()).sum();
                            let v_start = sep_end + ws_len;
                            if v_start < input.len() {
                                let v_rest = &input[v_start..];
                                if let Some(inner) = v_rest.strip_prefix('"') {
                                    if let Some(close) = inner.find('"') {
                                        if close > 0 && &inner[..close] != "[REDACTED]" {
                                            matched = Some((key, v_start + 1 + close, true));
                                            break;
                                        }
                                    }
                                } else {
                                    let val_len = v_rest.chars().take_while(|c| is_url_value_char(*c)).map(|c| c.len_utf8()).sum::<usize>();
                                    if val_len > 0 && !v_rest.starts_with("[REDACTED]") {
                                        matched = Some((key, v_start + val_len, false));
                                        break;
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        if let Some((key, end_idx, quoted)) = matched {
            out.push_str(&input[i..i + key.len()]);
            if quoted {
                if input[i + key.len()..].starts_with("\":") {
                    out.push_str("\":\"[REDACTED]");
                } else {
                    out.push_str(": \"[REDACTED]");
                }
            } else {
                let sep_char = if input[i + key.len()..].starts_with('=') { '=' } else { ':' };
                out.push(sep_char);
                if sep_char == ':' {
                    out.push(' ');
                }
                out.push_str("[REDACTED]");
            }
            count += 1;
            i = end_idx;
        } else {
            let ch = input[i..].chars().next().unwrap();
            out.push(ch);
            i += ch.len_utf8();
        }
    }

    (out, count)
}

fn redact_prefix_tokens(input: &str, prefixes: &[&str]) -> (String, usize) {
    let mut out = String::with_capacity(input.len());
    let mut count = 0usize;
    let mut i = 0usize;
    let lower = input.to_ascii_lowercase();

    while i < input.len() {
        let mut hit_end: Option<usize> = None;
        for &prefix in prefixes {
            if lower[i..].starts_with(prefix) {
                let after = i + prefix.len();
                let tail = &input[after..];
                let val_len: usize = tail
                    .chars()
                    .take_while(|c| c.is_ascii_alphanumeric() || matches!(*c, '_' | '-' | '.' | '/'))
                    .map(|c| c.len_utf8())
                    .sum();
                if val_len >= 6 {
                    hit_end = Some(after + val_len);
                    break;
                }
            }
        }

        if let Some(end_idx) = hit_end {
            out.push_str("[REDACTED]");
            count += 1;
            i = end_idx;
        } else {
            let ch = input[i..].chars().next().unwrap();
            out.push(ch);
            i += ch.len_utf8();
        }
    }

    (out, count)
}

fn redact_bearer_headers(input: &str) -> (String, usize) {
    let mut out = String::with_capacity(input.len());
    let mut count = 0usize;
    let mut i = 0usize;
    let lower = input.to_ascii_lowercase();

    while i < input.len() {
        if lower[i..].starts_with("bearer ") && is_ident_boundary_before(input, i) {
            let val_start = i + 7;
            let val_len: usize = input[val_start..]
                .chars()
                .take_while(|c| !matches!(*c, ' ' | '\t' | '\r' | '\n' | '"' | '\'' | ',' | '}' | ')'))
                .map(|c| c.len_utf8())
                .sum();
            if val_len > 0 && !input[val_start..].starts_with("[REDACTED]") {
                out.push_str(&input[i..i + 7]);
                out.push_str("[REDACTED]");
                count += 1;
                i = val_start + val_len;
                continue;
            }
        }
        let ch = input[i..].chars().next().unwrap();
        out.push(ch);
        i += ch.len_utf8();
    }

    (out, count)
}

fn redact_jwts(input: &str) -> (String, usize) {
    let mut out = String::with_capacity(input.len());
    let mut count = 0usize;
    let mut i = 0usize;

    while i < input.len() {
        if input[i..].starts_with("eyJ") && is_ident_boundary_before(input, i) {
            let len: usize = input[i..]
                .chars()
                .take_while(|c| c.is_ascii_alphanumeric() || matches!(*c, '-' | '_' | '.'))
                .map(|c| c.len_utf8())
                .sum();
            let candidate = &input[i..i + len];
            let dot_count = candidate.matches('.').count();
            if len >= 24 && dot_count == 2 {
                out.push_str("[REDACTED]");
                count += 1;
                i += len;
                continue;
            }
        }
        let ch = input[i..].chars().next().unwrap();
        out.push(ch);
        i += ch.len_utf8();
    }

    (out, count)
}

fn is_email_local_char(c: char) -> bool {
    c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '+' | '-')
}

fn is_email_domain_char(c: char) -> bool {
    c.is_ascii_alphanumeric() || matches!(c, '.' | '-')
}

fn redact_emails(input: &str) -> (String, usize) {
    let mut out = String::with_capacity(input.len());
    let mut count = 0usize;
    let mut i = 0usize;

    while i < input.len() {
        let ch = input[i..].chars().next().unwrap();
        if ch == '@' && !out.is_empty() {
            // Checa local-part no final de `out`
            let mut local_start = out.len();
            while local_start > 0 {
                let prev = out[..local_start].chars().next_back().unwrap();
                if is_email_local_char(prev) {
                    local_start -= prev.len_utf8();
                } else {
                    break;
                }
            }
            let local_len = out.len() - local_start;
            let domain_start = i + 1;
            let domain_len: usize = input[domain_start..]
                .chars()
                .take_while(|c| is_email_domain_char(*c))
                .map(|c| c.len_utf8())
                .sum();
            let domain = &input[domain_start..domain_start + domain_len];
            let valid_domain = domain.contains('.')
                && !domain.starts_with('.')
                && !domain.ends_with('.')
                && domain
                    .rsplit('.')
                    .next()
                    .map(|tld| tld.len() >= 2 && tld.chars().all(|c| c.is_ascii_alphabetic()))
                    .unwrap_or(false);

            if local_len >= 1 && valid_domain {
                out.truncate(local_start);
                out.push_str("[REDACTED]");
                count += 1;
                i = domain_start + domain_len;
                continue;
            }
        }
        out.push(ch);
        i += ch.len_utf8();
    }

    (out, count)
}

/// Remove credenciais, tokens, JWTs, webhooks e e-mails reais sem afetar
/// linhas benignas como `tokens.css` ou `HandleMailUIButton`.
pub fn redact_client_log(raw: &str) -> (String, usize) {
    let mut total = 0usize;

    let (step1, c1) = redact_prefix_tokens(
        raw,
        &[
            "https://discord.com/api/webhooks/",
            "https://discordapp.com/api/webhooks/",
            "https://ptb.discord.com/api/webhooks/",
            "https://canary.discord.com/api/webhooks/",
            "acciotk_",
        ],
    );
    total += c1;

    let (step2, c2) = redact_bearer_headers(&step1);
    total += c2;

    let (step3, c3) = redact_jwts(&step2);
    total += c3;

    let (step4, c4) = redact_key_values(
        &step3,
        &[
            "ticket",
            "access_token",
            "refresh_token",
            "id_token",
            "auth_token",
            "session_token",
            "client_secret",
            "api_key",
            "apikey",
            "password",
            "passwd",
            "secret",
            "token",
        ],
    );
    total += c4;

    let (step5, c5) = redact_emails(&step4);
    total += c5;

    (step5, total)
}

fn zip_bytes(inner_name: &str, data: &[u8]) -> Result<Vec<u8>, String> {
    let mut cursor = std::io::Cursor::new(Vec::new());
    {
        let mut writer = ZipWriter::new(&mut cursor);
        let options = SimpleFileOptions::default()
            .compression_method(CompressionMethod::Deflated)
            .compression_level(Some(6));
        writer
            .start_file(inner_name, options)
            .map_err(|e| format!("Falha ao iniciar arquivo zip: {e}"))?;
        writer
            .write_all(data)
            .map_err(|e| format!("Falha ao gravar dados no zip: {e}"))?;
        writer
            .finish()
            .map_err(|e| format!("Falha ao finalizar arquivo zip: {e}"))?;
    }
    Ok(cursor.into_inner())
}

fn stem_for_zip(file_name: &str) -> String {
    let base = Path::new(file_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("ArcaneMP");
    format!("{base}.zip")
}

/// Prepara o anexo final:
/// 1. Redige segredos com `[REDACTED]`
/// 2. Se <= `max_bytes`, envia `.log` direto
/// 3. Se > `max_bytes`, compacta em `.zip` (deflate)
/// 4. Se o `.zip` ainda passar de `max_bytes`, trunca pelas ultimas linhas
///    que couberem e marca `truncated = true`.
pub fn prepare_log_payload(
    file_name: &str,
    raw_bytes: &[u8],
    original_size_bytes: u64,
    max_bytes: usize,
) -> Result<PreparedLogPayload, String> {
    let raw_text = String::from_utf8_lossy(raw_bytes);
    let (redacted, redacted_count) = redact_client_log(&raw_text);
    let redacted_bytes = redacted.as_bytes();

    if redacted_bytes.len() <= max_bytes {
        return Ok(PreparedLogPayload {
            file_name: file_name.to_string(),
            original_size_bytes,
            uploaded_size_bytes: redacted_bytes.len(),
            compressed: false,
            truncated: false,
            redacted_count,
            bytes: redacted_bytes.to_vec(),
        });
    }

    let zip_name = stem_for_zip(file_name);
    let zipped = zip_bytes(file_name, redacted_bytes)?;
    if zipped.len() <= max_bytes {
        return Ok(PreparedLogPayload {
            file_name: zip_name,
            original_size_bytes,
            uploaded_size_bytes: zipped.len(),
            compressed: true,
            truncated: false,
            redacted_count,
            bytes: zipped,
        });
    }

    // Busca binaria pela maior cauda de linhas que caiba em `max_bytes` apos zip.
    const TRUNC_BANNER: &str =
        "[ACCIO RP — LOG TRUNCADO: apenas as ultimas linhas que couberam no limite de anexo foram enviadas]\n";
    let line_starts: Vec<usize> = std::iter::once(0)
        .chain(
            redacted
                .match_indices('\n')
                .map(|(idx, _)| idx + 1)
                .filter(|&pos| pos < redacted.len()),
        )
        .collect();

    let mut lo = 0usize;
    let mut hi = line_starts.len();
    let mut best_zip: Option<Vec<u8>> = None;

    while lo < hi {
        let mid = lo + (hi - lo) / 2;
        let start = line_starts[mid];
        let mut candidate = String::with_capacity(TRUNC_BANNER.len() + (redacted.len() - start));
        candidate.push_str(TRUNC_BANNER);
        candidate.push_str(&redacted[start..]);
        let candidate_zip = zip_bytes(file_name, candidate.as_bytes())?;
        if candidate_zip.len() <= max_bytes {
            best_zip = Some(candidate_zip);
            hi = mid; // tenta incluir mais linhas (start menor)
        } else {
            lo = mid + 1; // precisa cortar mais linhas
        }
    }

    let final_zip = match best_zip {
        Some(z) => z,
        None => {
            // Caso extremo: ate a ultima linha isolada excede `max_bytes`.
            let max_tail = max_bytes.saturating_sub(256);
            let mut slice_start = redacted.len().saturating_sub(max_tail);
            while slice_start < redacted.len() && !redacted.is_char_boundary(slice_start) {
                slice_start += 1;
            }
            let fallback = format!("{TRUNC_BANNER}{}", &redacted[slice_start..]);
            zip_bytes(file_name, fallback.as_bytes())?
        }
    };

    let uploaded_size_bytes = final_zip.len();
    Ok(PreparedLogPayload {
        file_name: zip_name,
        original_size_bytes,
        uploaded_size_bytes,
        compressed: true,
        truncated: true,
        redacted_count,
        bytes: final_zip,
    })
}

pub fn read_client_version(client_dir: &Path, manifest_fallback: Option<&str>) -> String {
    let manifest_path = client_dir.join(".mafiahub").join("build-manifest.json");
    if let Ok(raw) = fs::read_to_string(&manifest_path) {
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(&raw) {
            let ver = json.get("version").and_then(|v| v.as_str()).unwrap_or("").trim();
            let fw = json
                .get("metadata")
                .and_then(|m| m.get("framework"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            if !ver.is_empty() && !fw.is_empty() {
                return format!("ArcaneMP {ver} ({fw})");
            }
            if !ver.is_empty() {
                return format!("ArcaneMP {ver}");
            }
        }
    }
    if let Some(fb) = manifest_fallback.map(str::trim).filter(|s| !s.is_empty()) {
        return format!("ArcaneMP {fb}");
    }
    "desconhecida".to_string()
}

pub fn load_rate_limit_map(path: &Path) -> HashMap<String, u64> {
    fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str::<HashMap<String, u64>>(&raw).ok())
        .unwrap_or_default()
}

pub fn check_rate_limit(path: &Path, user_id: &str, now_secs: u64, window_secs: u64) -> RateLimitStatus {
    let key = user_id.trim();
    if key.is_empty() {
        return RateLimitStatus {
            allowed: true,
            retry_after_seconds: 0,
            next_allowed_unix_secs: None,
            window_seconds: window_secs,
        };
    }

    let map = load_rate_limit_map(path);
    if let Some(&last_sent) = map.get(key) {
        let elapsed = now_secs.saturating_sub(last_sent);
        if elapsed < window_secs {
            let retry = window_secs - elapsed;
            return RateLimitStatus {
                allowed: false,
                retry_after_seconds: retry,
                next_allowed_unix_secs: Some(last_sent + window_secs),
                window_seconds: window_secs,
            };
        }
    }

    RateLimitStatus {
        allowed: true,
        retry_after_seconds: 0,
        next_allowed_unix_secs: None,
        window_seconds: window_secs,
    }
}

pub fn record_rate_limit_sent(path: &Path, user_id: &str, now_secs: u64) -> Result<(), String> {
    let key = user_id.trim();
    if key.is_empty() {
        return Ok(());
    }
    let mut map = load_rate_limit_map(path);
    map.insert(key.to_string(), now_secs);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Falha ao criar pasta de controle: {e}"))?;
    }
    let payload = serde_json::to_string_pretty(&map)
        .map_err(|e| format!("Falha ao serializar rate limit: {e}"))?;
    fs::write(path, format!("{payload}\n"))
        .map_err(|e| format!("Falha ao gravar rate limit: {e}"))
}

pub fn inspect_client_log(
    client_dir: &Path,
    manifest_client_version: Option<&str>,
) -> ClientLogInspection {
    let logs_dir = client_logs_dir(client_dir);
    let client_version = read_client_version(client_dir, manifest_client_version);
    let launcher_version = format!("v{}", crate::manifest::LAUNCHER_DISPLAY_VERSION);

    match find_latest_client_log(client_dir) {
        Some(entry) => ClientLogInspection {
            logs_dir: logs_dir.to_string_lossy().to_string(),
            found: true,
            file_name: Some(entry.file_name),
            file_path: Some(entry.path.to_string_lossy().to_string()),
            size_bytes: entry.size_bytes,
            modified_iso: Some(format_unix_iso_utc(entry.modified_unix_secs)),
            modified_display: Some(format_unix_display_utc(entry.modified_unix_secs)),
            will_compress: entry.size_bytes as usize > MAX_UPLOAD_BYTES,
            client_version,
            launcher_version,
            max_upload_bytes: MAX_UPLOAD_BYTES,
            message: None,
        },
        None => ClientLogInspection {
            logs_dir: logs_dir.to_string_lossy().to_string(),
            found: false,
            file_name: None,
            file_path: None,
            size_bytes: 0,
            modified_iso: None,
            modified_display: None,
            will_compress: false,
            client_version,
            launcher_version,
            max_upload_bytes: MAX_UPLOAD_BYTES,
            message: Some(format!(
                "Nenhum arquivo de log (.log nao vazio) encontrado em {}. Abra o jogo ao menos uma vez e tente novamente.",
                logs_dir.display()
            )),
        },
    }
}

pub fn validate_submission_fields(title: &str, description: &str) -> Result<(String, String), String> {
    let clean_title = title.trim();
    let clean_desc = description.trim();
    if clean_title.is_empty() {
        return Err("Informe um titulo para o problema.".to_string());
    }
    if clean_title.chars().count() > MAX_TITLE_CHARS {
        return Err(format!("O titulo deve ter no maximo {MAX_TITLE_CHARS} caracteres."));
    }
    if clean_desc.is_empty() {
        return Err("Informe uma descricao do problema.".to_string());
    }
    if clean_desc.chars().count() > MAX_DESCRIPTION_CHARS {
        return Err(format!(
            "A descricao deve ter no maximo {MAX_DESCRIPTION_CHARS} caracteres."
        ));
    }
    Ok((clean_title.to_string(), clean_desc.to_string()))
}

#[derive(Debug, Clone)]
pub struct UploadRequestMeta<'a> {
    pub endpoint_url: &'a str,
    pub anon_key: &'a str,
    pub access_token: &'a str,
    pub title: &'a str,
    pub description: &'a str,
    pub launcher_version: &'a str,
    pub client_version: &'a str,
    pub occurred_at: &'a str,
}

pub async fn submit_prepared_log_http(
    meta: UploadRequestMeta<'_>,
    payload: &PreparedLogPayload,
) -> Result<Option<String>, (String, Option<u64>)> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(45))
        .build()
        .map_err(|e| (format!("Falha ao preparar cliente HTTP: {e}"), None))?;

    let mime = if payload.file_name.to_ascii_lowercase().ends_with(".zip") {
        "application/zip"
    } else {
        "text/plain"
    };

    let file_part = reqwest::multipart::Part::bytes(payload.bytes.clone())
        .file_name(payload.file_name.clone())
        .mime_str(mime)
        .map_err(|e| (format!("Falha ao anexar arquivo de log: {e}"), None))?;

    let form = reqwest::multipart::Form::new()
        .text("title", meta.title.to_string())
        .text("description", meta.description.to_string())
        .text("launcher_version", meta.launcher_version.to_string())
        .text("client_version", meta.client_version.to_string())
        .text("occurred_at", meta.occurred_at.to_string())
        .text("original_size_bytes", payload.original_size_bytes.to_string())
        .text("compressed", payload.compressed.to_string())
        .text("truncated", payload.truncated.to_string())
        .part("file", file_part);

    let res = client
        .post(meta.endpoint_url)
        .header("Authorization", format!("Bearer {}", meta.access_token.trim()))
        .header("apikey", meta.anon_key.trim())
        .multipart(form)
        .send()
        .await
        .map_err(|e| {
            let msg = if e.is_timeout() {
                "Tempo esgotado ao enviar o log. Verifique sua conexao e tente novamente.".to_string()
            } else {
                "Erro de rede ao enviar o log. Verifique sua conexao e tente novamente.".to_string()
            };
            (msg, None)
        })?;

    let status = res.status();
    let body_text = res.text().await.unwrap_or_default();
    let json = serde_json::from_str::<serde_json::Value>(&body_text).ok();

    if status.is_success() {
        let id = json
            .as_ref()
            .and_then(|j| j.get("submissionId"))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        return Ok(id);
    }

    let retry_after = json
        .as_ref()
        .and_then(|j| j.get("retryAfterSeconds"))
        .and_then(|v| v.as_u64());
    let server_msg = json
        .as_ref()
        .and_then(|j| j.get("error"))
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let friendly = match status.as_u16() {
        401 => server_msg.unwrap_or_else(|| "Sessao expirada. Entre novamente com sua conta Discord.".to_string()),
        404 => "Servico de envio de logs ainda nao esta publicado no servidor.".to_string(),
        429 => server_msg.unwrap_or_else(|| "Aguarde alguns minutos antes de enviar outro log.".to_string()),
        503 => server_msg.unwrap_or_else(|| "Canal de suporte temporariamente indisponivel.".to_string()),
        code => server_msg.unwrap_or_else(|| format!("Falha ao enviar o log (HTTP {code}). Tente novamente.")),
    };

    Err((friendly, retry_after))
}

#[allow(clippy::too_many_arguments)]
pub async fn send_client_log_flow(
    client_dir: &Path,
    rate_limit_path: &Path,
    endpoint_url: &str,
    anon_key: &str,
    access_token: &str,
    user_id: &str,
    title: &str,
    description: &str,
    manifest_client_version: Option<&str>,
) -> Result<SendClientLogResult, String> {
    if access_token.trim().is_empty() || user_id.trim().is_empty() {
        return Err("Entre com sua conta Discord para enviar o log.".to_string());
    }

    let (clean_title, clean_desc) = validate_submission_fields(title, description)?;

    let now_secs = current_unix_secs();
    let rl = check_rate_limit(rate_limit_path, user_id, now_secs, RATE_LIMIT_SECONDS);
    if !rl.allowed {
        let mins = rl.retry_after_seconds.div_ceil(60);
        return Err(format!(
            "Aguarde {} ({mins} min) antes de enviar outro log.",
            format_mm_ss(rl.retry_after_seconds)
        ));
    }

    let entry = find_latest_client_log(client_dir).ok_or_else(|| {
        format!(
            "Nenhum arquivo de log (.log nao vazio) encontrado em {}.",
            client_logs_dir(client_dir).display()
        )
    })?;

    let (raw_bytes, original_size_bytes) = read_file_shared(&entry.path)?;
    let prepared = prepare_log_payload(&entry.file_name, &raw_bytes, original_size_bytes, MAX_UPLOAD_BYTES)?;

    let launcher_version = format!("v{}", crate::manifest::LAUNCHER_DISPLAY_VERSION);
    let client_version = read_client_version(client_dir, manifest_client_version);
    let ts = now_local();
    let occurred_at = format!(
        "{:04}-{:02}-{:02} {:02}:{:02}:{:02}",
        ts.year, ts.month, ts.day, ts.hour, ts.minute, ts.second
    );

    crate::logger::info(
        "SUPPORT",
        &format!(
            "Enviando log do cliente '{}' (orig={} B, final={} B, zip={}, trunc={}, redacted={})",
            prepared.file_name,
            prepared.original_size_bytes,
            prepared.uploaded_size_bytes,
            prepared.compressed,
            prepared.truncated,
            prepared.redacted_count
        ),
    );

    match submit_prepared_log_http(
        UploadRequestMeta {
            endpoint_url,
            anon_key,
            access_token,
            title: &clean_title,
            description: &clean_desc,
            launcher_version: &launcher_version,
            client_version: &client_version,
            occurred_at: &occurred_at,
        },
        &prepared,
    )
    .await
    {
        Ok(submission_id) => {
            // Rate limit local gravado SOMENTE apos confirmacao 2xx.
            let _ = record_rate_limit_sent(rate_limit_path, user_id, current_unix_secs());
            let _ = format_log_line(ts, "INFO", "SUPPORT", "Log enviado com sucesso");
            crate::logger::info(
                "SUPPORT",
                &format!(
                    "Log enviado com sucesso (id={})",
                    submission_id.as_deref().unwrap_or("n/a")
                ),
            );
            Ok(SendClientLogResult {
                ok: true,
                submission_id,
                file_name: prepared.file_name,
                original_size_bytes: prepared.original_size_bytes,
                uploaded_size_bytes: prepared.uploaded_size_bytes,
                compressed: prepared.compressed,
                truncated: prepared.truncated,
                redacted_count: prepared.redacted_count,
                cooldown_seconds: RATE_LIMIT_SECONDS,
                message: "Log enviado com sucesso para a equipe de suporte.".to_string(),
            })
        }
        Err((err_msg, retry_after)) => {
            if let Some(secs) = retry_after.filter(|&s| s > 0) {
                // Servidor confirmou 429: espelha o fim da janela localmente.
                let adjusted_last = current_unix_secs()
                    .saturating_add(secs)
                    .saturating_sub(RATE_LIMIT_SECONDS);
                let _ = record_rate_limit_sent(rate_limit_path, user_id, adjusted_last);
            }
            crate::logger::warn("SUPPORT", &format!("Falha ao enviar log do cliente: {err_msg}"));
            Err(err_msg)
        }
    }
}

pub fn format_mm_ss(total_secs: u64) -> String {
    let mins = total_secs / 60;
    let secs = total_secs % 60;
    format!("{mins:02}:{secs:02}")
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    fn make_temp_dir(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "accio_client_log_{label}_{}_{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_nanos()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn picks_latest_non_empty_log_at_root_only() {
        let client_dir = make_temp_dir("latest");
        let logs_dir = client_dir.join("logs");
        let nested = logs_dir.join("nested");
        fs::create_dir_all(&nested).unwrap();

        fs::write(logs_dir.join("old.log"), b"old content").unwrap();
        std::thread::sleep(Duration::from_millis(20));
        fs::write(logs_dir.join("ArcaneMP.log"), b"main log content").unwrap();
        std::thread::sleep(Duration::from_millis(20));
        // Vazio deve ser ignorado mesmo sendo mais novo
        fs::write(logs_dir.join("cef.log"), b"").unwrap();
        // Subpasta deve ser ignorada
        fs::write(nested.join("sub.log"), b"ignored").unwrap();

        let found = find_latest_client_log(&client_dir).expect("deve achar ArcaneMP.log");
        assert_eq!(found.file_name, "ArcaneMP.log");

        let _ = fs::remove_dir_all(&client_dir);
    }

    #[test]
    fn returns_none_when_only_empty_or_no_logs_exist() {
        let client_dir = make_temp_dir("empty");
        let logs_dir = client_dir.join("logs");
        fs::create_dir_all(&logs_dir).unwrap();
        fs::write(logs_dir.join("cef.log"), b"").unwrap();

        assert!(find_latest_client_log(&client_dir).is_none());

        let _ = fs::remove_dir_all(&client_dir);
    }

    #[test]
    fn redacts_secrets_and_preserves_benign_tokens_and_mail_ui_lines() {
        let sample = [
            "[Web] Resource opened: fw://resources/viccs-ui/ui/tokens.css (15238 bytes)",
            "[AOB] [Mail/HandleMailUIButton] ok (1 match)",
            "[AOB] [Mod/UCFCoreSubsystem::ApiGenerateTempToken] ok",
            "connect arcanemp://45.146.81.41:27016?ticket=acciotk_supersecret999&nickname=Paulo",
            "Authorization: Bearer abcDEF123456.jwt.token",
            "jwt=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTYifQ.signaturePart123",
            "webhook=https://discord.com/api/webhooks/123456789/abcdefTOKENxyz",
            "{\"access_token\":\"secret-access\",\"refresh_token\":\"secret-refresh\",\"password\":\"hunter2\"}",
            "api_key=MY_SUPER_API_KEY&secret=top_secret_val",
            "user email jogador.teste@hogwarts.edu.br connected",
        ]
        .join("\n");

        let (redacted, count) = redact_client_log(&sample);
        assert!(count >= 9, "esperado >= 9 redacoes, obtido {count}");

        // Benignos preservados
        assert!(redacted.contains("tokens.css"));
        assert!(redacted.contains("HandleMailUIButton"));
        assert!(redacted.contains("ApiGenerateTempToken"));
        assert!(redacted.contains("nickname=Paulo"));

        // Segredos removidos
        for forbidden in [
            "acciotk_supersecret999",
            "abcDEF123456.jwt.token",
            "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9",
            "123456789/abcdefTOKENxyz",
            "secret-access",
            "secret-refresh",
            "hunter2",
            "MY_SUPER_API_KEY",
            "top_secret_val",
            "jogador.teste@hogwarts.edu.br",
        ] {
            assert!(
                !redacted.contains(forbidden),
                "vazou segredo '{forbidden}' em:\n{redacted}"
            );
        }
        assert!(redacted.contains("[REDACTED]"));
    }

    #[test]
    fn compresses_above_limit_and_truncates_tail_when_still_too_large() {
        // Caso 1: abaixo do limite -> .log cru
        let small = b"linha pequena de log\n";
        let p_small = prepare_log_payload("ArcaneMP.log", small, small.len() as u64, 1024).unwrap();
        assert!(!p_small.compressed);
        assert!(!p_small.truncated);
        assert_eq!(p_small.file_name, "ArcaneMP.log");

        // Caso 2: acima do limite, mas compressivel -> .zip sem truncar
        let repetitive = "INFO ArcaneMP gameplay tick ok\n".repeat(400);
        let p_zip = prepare_log_payload("ArcaneMP.log", repetitive.as_bytes(), repetitive.len() as u64, 2048).unwrap();
        assert!(p_zip.compressed);
        assert!(!p_zip.truncated);
        assert_eq!(p_zip.file_name, "ArcaneMP.zip");
        assert!(p_zip.uploaded_size_bytes <= 2048);

        // Caso 3: incompressivel (pseudo-aleatorio deterministico) acima do limite -> .zip + truncado nas ultimas linhas
        let mut seed: u64 = 0x9e37_79b9_7f4a_7c15;
        let mut big = String::new();
        for idx in 0..800 {
            let mut line = format!("L{idx:04} ");
            for _ in 0..40 {
                seed = seed.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
                let ch = (b'a' + ((seed >> 33) % 26) as u8) as char;
                line.push(ch);
            }
            line.push('\n');
            big.push_str(&line);
        }
        let p_trunc = prepare_log_payload("ArcaneMP.log", big.as_bytes(), big.len() as u64, 1500).unwrap();
        assert!(p_trunc.compressed);
        assert!(p_trunc.truncated);
        assert!(p_trunc.uploaded_size_bytes <= 1500);

        let mut archive = zip::ZipArchive::new(std::io::Cursor::new(&p_trunc.bytes)).unwrap();
        let mut inner = String::new();
        archive.by_index(0).unwrap().read_to_string(&mut inner).unwrap();
        assert!(inner.contains("LOG TRUNCADO"));
        assert!(inner.contains("L0799"));
        assert!(!inner.contains("L0000"));
    }

    #[test]
    fn rate_limit_blocks_within_five_minutes_per_user_and_expires() {
        let dir = make_temp_dir("ratelimit");
        let rl_path = dir.join("client_log_ratelimit.json");

        assert!(check_rate_limit(&rl_path, "user-a", 1_000, RATE_LIMIT_SECONDS).allowed);
        record_rate_limit_sent(&rl_path, "user-a", 1_000).unwrap();

        let blocked = check_rate_limit(&rl_path, "user-a", 1_120, RATE_LIMIT_SECONDS);
        assert!(!blocked.allowed);
        assert_eq!(blocked.retry_after_seconds, 180);

        // Outro usuario nao e afetado
        assert!(check_rate_limit(&rl_path, "user-b", 1_120, RATE_LIMIT_SECONDS).allowed);

        // Apos 5 minutos libera novamente
        assert!(check_rate_limit(&rl_path, "user-a", 1_300, RATE_LIMIT_SECONDS).allowed);

        let _ = fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn network_error_does_not_consume_rate_limit_and_retry_succeeds() {
        let dir = make_temp_dir("retry");
        let logs_dir = dir.join("logs");
        fs::create_dir_all(&logs_dir).unwrap();
        fs::write(logs_dir.join("ArcaneMP.log"), b"[info] test log line").unwrap();
        let rl_path = dir.join("rl.json");

        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let server_task = tokio::spawn(async move {
            // Requisicao 1 -> HTTP 502 (falha temporaria)
            let (mut s1, _) = listener.accept().await.unwrap();
            let mut buf = [0u8; 4096];
            let _ = s1.read(&mut buf).await;
            let body1 = r#"{"ok":false,"error":"Falha temporaria no destino."}"#;
            let resp1 = format!(
                "HTTP/1.1 502 Bad Gateway\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                body1.len(),
                body1
            );
            s1.write_all(resp1.as_bytes()).await.unwrap();

            // Requisicao 2 -> HTTP 200 (retry bem-sucedido)
            let (mut s2, _) = listener.accept().await.unwrap();
            let _ = s2.read(&mut buf).await;
            let body2 = r#"{"ok":true,"submissionId":"abc12345"}"#;
            let resp2 = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                body2.len(),
                body2
            );
            s2.write_all(resp2.as_bytes()).await.unwrap();
        });

        let endpoint = format!("http://{addr}/submit-client-log");

        let first = send_client_log_flow(
            &dir,
            &rl_path,
            &endpoint,
            "anon-test",
            "jwt-test",
            "user-1",
            "Bug de audio",
            "Som some ao entrar na sala.",
            Some("1.20.1"),
        )
        .await;
        assert!(first.is_err());
        assert!(first.unwrap_err().contains("Falha temporaria"));
        // Nao pode ter consumido rate limit!
        assert!(check_rate_limit(&rl_path, "user-1", current_unix_secs(), RATE_LIMIT_SECONDS).allowed);

        let second = send_client_log_flow(
            &dir,
            &rl_path,
            &endpoint,
            "anon-test",
            "jwt-test",
            "user-1",
            "Bug de audio",
            "Som some ao entrar na sala.",
            Some("1.20.1"),
        )
        .await;
        let ok = second.expect("retry deve ter sucesso");
        assert!(ok.ok);
        assert_eq!(ok.submission_id.as_deref(), Some("abc12345"));
        // Agora sim rate limit esta ativo
        assert!(!check_rate_limit(&rl_path, "user-1", current_unix_secs(), RATE_LIMIT_SECONDS).allowed);

        server_task.await.unwrap();
        let _ = fs::remove_dir_all(&dir);
    }
}
