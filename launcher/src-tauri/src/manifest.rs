use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tokio::net::TcpStream;

pub const EMBEDDED_DEFAULT_MANIFEST: &str = include_str!("../../manifest.example.json");
pub const LAUNCHER_DISPLAY_VERSION: &str = "0.0.10.a";
#[allow(dead_code)]
pub const LAUNCHER_SEMVER: &str = "0.0.10";

fn log_manifest_once(level: &str, msg: &str) {
    static LAST_MSG: OnceLock<Mutex<Option<String>>> = OnceLock::new();
    let lock = LAST_MSG.get_or_init(|| Mutex::new(None));
    if let Ok(mut guard) = lock.lock() {
        let key = format!("{level}:{msg}");
        if guard.as_deref() == Some(key.as_str()) {
            return;
        }
        *guard = Some(key);
    }
    crate::logger::log(level, "MANIFEST", msg);
}
pub const SUPABASE_URL: &str = "https://siwjyavftankitbdagzo.supabase.co";
pub const SUPABASE_ANON_KEY: &str = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNpd2p5YXZmdGFua2l0YmRhZ3pvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUyNzU3NjcsImV4cCI6MjExMDg1MTc2N30.wnRe2Pk2f0PQbY4JT-iKjN27_xKot88QO3WY-YkphtU";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherReleaseInfo {
    pub display_version: String,
    pub semver: String,
    #[serde(default)]
    pub channel: String,
    #[serde(default)]
    pub github_repo: String,
    #[serde(default)]
    pub release_tag: String,
    #[serde(default)]
    pub installer_url: String,
    #[serde(default)]
    pub installer_sha256: String,
    #[serde(default)]
    pub release_notes: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerEndpointSpec {
    pub id: String,
    pub label: String,
    pub host: String,
    pub port: u16,
    pub files_base_url: String,
    #[serde(default)]
    pub staff_only: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeFileSpec {
    pub path: String,
    #[serde(default)]
    pub sha256: String,
    #[serde(default)]
    pub size: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientRuntimeSpec {
    pub arcanemp_version: String,
    #[serde(default)]
    pub framework_version: String,
    #[serde(default)]
    pub archive_url: String,
    #[serde(default)]
    pub archive_sha256: String,
    #[serde(default)]
    pub required_files: Vec<RuntimeFileSpec>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CurseforgeModSpec {
    pub mod_id: String,
    pub file_id: String,
    pub name: String,
    #[serde(default)]
    pub slug: String,
    pub plugin_name: String,
    pub folder_name: String,
    pub required_file: String,
    #[serde(default)]
    pub download_url: String,
    #[serde(default)]
    pub fallback_url: String,
    #[serde(default)]
    pub sha256: String,
    #[serde(default)]
    pub size: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomPakSpec {
    pub filename: String,
    pub download_url: String,
    #[serde(default)]
    pub sha256: String,
    #[serde(default)]
    pub size: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResourceItemSpec {
    pub name: String,
    #[serde(default)]
    pub version: String,
    #[serde(default)]
    pub kind: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResourcesCatalogSpec {
    #[serde(default)]
    pub server_version: String,
    #[serde(default)]
    pub count: usize,
    #[serde(default)]
    pub items: Vec<ResourceItemSpec>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherManifest {
    pub schema_version: u32,
    #[serde(default)]
    pub generated_at: String,
    pub launcher: LauncherReleaseInfo,
    pub servers: HashMap<String, ServerEndpointSpec>,
    pub client_runtime: ClientRuntimeSpec,
    #[serde(default)]
    pub curseforge_mods: Vec<CurseforgeModSpec>,
    #[serde(default)]
    pub custom_paks: Vec<CustomPakSpec>,
    pub resources: ResourcesCatalogSpec,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ManifestFetchOutcome {
    pub manifest: LauncherManifest,
    pub source: String,
    pub warning: Option<String>,
    pub supabase_online: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackendHealthStatus {
    pub supabase_online: bool,
    pub vps_manifest_online: bool,
    pub manifest_source: String,
    pub detail: Option<String>,
}

#[derive(Debug, Deserialize)]
struct SupabaseSettingsRow {
    value: LauncherManifest,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerProbeResult {
    pub server_id: String,
    pub host: String,
    pub port: u16,
    pub online: bool,
    pub files_reachable: bool,
    pub latency_ms: Option<u64>,
}

pub fn parse_fallback_manifest() -> Result<LauncherManifest, String> {
    serde_json::from_str::<LauncherManifest>(EMBEDDED_DEFAULT_MANIFEST)
        .map_err(|e| format!("Manifesto padrao embutido invalido: {e}"))
}

fn build_http_client(timeout: Duration) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(timeout)
        .user_agent(format!("AccioRPLauncher/{LAUNCHER_DISPLAY_VERSION}"))
        .build()
        .map_err(|err| err.to_string())
}

pub fn parse_supabase_manifest_response(body: &str) -> Result<LauncherManifest, String> {
    let rows: Vec<SupabaseSettingsRow> =
        serde_json::from_str(body).map_err(|err| format!("Resposta JSON invalida do Supabase: {err}"))?;
    rows.into_iter()
        .next()
        .map(|row| row.value)
        .ok_or_else(|| "Chave launcher_manifest ausente em accio_settings.".to_string())
}

async fn try_fetch_remote_manifest(url: &str) -> Result<LauncherManifest, String> {
    let trimmed = url.trim();
    if trimmed.is_empty() {
        return Err("URL de manifesto vazia.".to_string());
    }
    let client = build_http_client(Duration::from_millis(1800))?;
    let resp = client.get(trimmed).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {}", resp.status().as_u16()));
    }
    resp.json::<LauncherManifest>().await.map_err(|e| e.to_string())
}

async fn try_fetch_supabase_manifest() -> Result<LauncherManifest, String> {
    let client = build_http_client(Duration::from_millis(4500))?;
    let endpoint = format!(
        "{}/rest/v1/accio_settings?key=eq.launcher_manifest&select=value",
        SUPABASE_URL.trim_end_matches('/')
    );
    let resp = client
        .get(&endpoint)
        .header("apikey", SUPABASE_ANON_KEY)
        .header("Authorization", format!("Bearer {SUPABASE_ANON_KEY}"))
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("Supabase HTTP {}", resp.status().as_u16()));
    }
    let body = resp.text().await.map_err(|e| e.to_string())?;
    parse_supabase_manifest_response(&body)
}

pub async fn fetch_manifest(manifest_url: &str) -> ManifestFetchOutcome {
    let fallback = parse_fallback_manifest().expect("embedded manifest.example.json must be valid");
    let (remote_res, supabase_res) = tokio::join!(
        try_fetch_remote_manifest(manifest_url),
        try_fetch_supabase_manifest()
    );
    let supabase_online = supabase_res.is_ok();

    if let Ok(remote) = remote_res {
        log_manifest_once("INFO", &format!("Manifesto carregado da VPS/URL ({manifest_url})"));
        return ManifestFetchOutcome {
            manifest: remote,
            source: "remote".to_string(),
            warning: None,
            supabase_online,
        };
    }

    if let Ok(cloud) = supabase_res {
        let vps_err = remote_res
            .err()
            .unwrap_or_else(|| "endpoint VPS indisponivel".to_string());
        log_manifest_once(
            "INFO",
            &format!("Manifesto carregado do Supabase (VPS indisponivel: {vps_err})"),
        );
        return ManifestFetchOutcome {
            manifest: cloud,
            source: "supabase".to_string(),
            warning: None,
            supabase_online: true,
        };
    }

    let detail = remote_res
        .err()
        .unwrap_or_else(|| "endpoint indisponivel".to_string());
    let supa_detail = supabase_res
        .err()
        .unwrap_or_else(|| "Supabase indisponivel".to_string());
    log_manifest_once(
        "WARN",
        &format!("Usando catalogo local de contingencia (VPS: {detail} | Supabase: {supa_detail})"),
    );

    ManifestFetchOutcome {
        manifest: fallback,
        source: "embedded".to_string(),
        warning: Some(format!(
            "Manifesto remoto indisponivel (VPS: {detail} | Supabase: {supa_detail})."
        )),
        supabase_online: false,
    }
}

pub async fn check_backend_health(manifest_url: &str) -> BackendHealthStatus {
    let outcome = fetch_manifest(manifest_url).await;
    let vps_online = outcome.source == "remote";
    BackendHealthStatus {
        supabase_online: outcome.supabase_online,
        vps_manifest_online: vps_online,
        manifest_source: outcome.source,
        detail: outcome.warning,
    }
}

pub async fn probe_server(server: &ServerEndpointSpec) -> ServerProbeResult {
    let addr = format!("{}:{}", server.host, server.port);
    let started = Instant::now();
    let tcp_ok = tokio::time::timeout(Duration::from_millis(2500), TcpStream::connect(&addr))
        .await
        .map(|res| res.is_ok())
        .unwrap_or(false);
    let latency_ms = if tcp_ok {
        Some(started.elapsed().as_millis() as u64)
    } else {
        None
    };

    let files_reachable = if tcp_ok {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_millis(900))
            .build()
            .ok();
        if let Some(c) = client {
            let probe_url = format!("{}/files", server.files_base_url.trim_end_matches('/'));
            c.head(&probe_url)
                .send()
                .await
                .map(|r| r.status().as_u16() < 500)
                .unwrap_or(false)
        } else {
            false
        }
    } else {
        false
    };

    ServerProbeResult {
        server_id: server.id.clone(),
        host: server.host.clone(),
        port: server.port,
        online: tcp_ok,
        files_reachable,
        latency_ms,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn embedded_manifest_parses_cleanly_with_diagon_alley_mod() {
        let parsed = parse_fallback_manifest().expect("embedded manifest should parse");
        assert_eq!(parsed.launcher.display_version, LAUNCHER_DISPLAY_VERSION);
        assert!(parsed.servers.contains_key("production"));
        assert!(parsed.servers.contains_key("local"));
        assert!(parsed.curseforge_mods.iter().any(|m| m.mod_id == "1520949"));
    }

    #[test]
    fn supabase_manifest_wrapper_extracts_first_row() {
        let payload = format!("[{{\"value\":{EMBEDDED_DEFAULT_MANIFEST}}}]");
        let parsed = parse_supabase_manifest_response(&payload)
            .expect("supabase settings wrapper array should parse");
        assert_eq!(parsed.launcher.display_version, LAUNCHER_DISPLAY_VERSION);
        assert!(parsed.curseforge_mods.iter().any(|m| m.mod_id == "1520949"));
    }
}
