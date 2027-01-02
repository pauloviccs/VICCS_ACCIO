use crate::manifest::{LauncherManifest, LAUNCHER_DISPLAY_VERSION};
use crate::mod_sync::sha256_file_hex;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::Write;
use std::process::Command;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherUpdateCheck {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub download_url: String,
    pub sha256: String,
    pub release_notes: Vec<String>,
    pub source: String,
}

#[derive(Debug, Deserialize)]
struct GithubAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Debug, Deserialize)]
struct GithubRelease {
    tag_name: String,
    body: Option<String>,
    assets: Vec<GithubAsset>,
}

fn parse_version_tuple(raw: &str) -> (u32, u32, u32, u32) {
    let cleaned = raw.trim().trim_start_matches('v').trim_start_matches("launcher-v");
    let parts: Vec<&str> = cleaned.split('.').collect();
    let major = parts.first().and_then(|s| s.parse::<u32>().ok()).unwrap_or(0);
    let minor = parts.get(1).and_then(|s| s.parse::<u32>().ok()).unwrap_or(0);
    let patch_raw = parts.get(2).copied().unwrap_or("0");
    let patch = patch_raw
        .split('-')
        .next()
        .and_then(|s| s.parse::<u32>().ok())
        .unwrap_or(0);
    let channel_rank = match parts.get(3).copied().unwrap_or("") {
        "a" | "alpha" => 1,
        "b" | "beta" => 2,
        "rc" => 3,
        "" => 4,
        _ => 1,
    };
    (major, minor, patch, channel_rank)
}

pub fn is_newer_version(current: &str, candidate: &str) -> bool {
    parse_version_tuple(candidate) > parse_version_tuple(current)
}

pub async fn check_for_launcher_update(manifest: &LauncherManifest) -> LauncherUpdateCheck {
    let mut latest = manifest.launcher.display_version.clone();
    let mut url = manifest.launcher.installer_url.clone();
    let sha256 = manifest.launcher.installer_sha256.clone();
    let mut notes = manifest.launcher.release_notes.clone();
    let mut source = "manifest".to_string();

    if !manifest.launcher.github_repo.trim().is_empty() {
        let gh_url = format!(
            "https://api.github.com/repos/{}/releases?per_page=8",
            manifest.launcher.github_repo.trim()
        );
        if let Ok(client) = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(5))
            .user_agent(format!("AccioRPLauncher/{LAUNCHER_DISPLAY_VERSION}"))
            .build()
        {
            if let Ok(resp) = client.get(&gh_url).send().await {
                if resp.status().is_success() {
                    if let Ok(releases) = resp.json::<Vec<GithubRelease>>().await {
                        if let Some(rel) = releases.into_iter().find(|r| {
                            r.tag_name.starts_with("launcher-v")
                                && r.assets.iter().any(|a| a.name.to_lowercase().ends_with(".exe"))
                        }) {
                            let tag_ver = rel.tag_name.trim_start_matches("launcher-v").to_string();
                            if is_newer_version(&latest, &tag_ver) || is_newer_version(LAUNCHER_DISPLAY_VERSION, &tag_ver) {
                                latest = tag_ver;
                                if let Some(asset) = rel.assets.into_iter().find(|a| a.name.to_lowercase().ends_with(".exe")) {
                                    url = asset.browser_download_url;
                                }
                                if let Some(body) = rel.body {
                                    let parsed_notes: Vec<String> = body
                                        .lines()
                                        .map(|l| l.trim().trim_start_matches(['-', '*', ' ']).to_string())
                                        .filter(|l| !l.is_empty())
                                        .take(6)
                                        .collect();
                                    if !parsed_notes.is_empty() {
                                        notes = parsed_notes;
                                    }
                                }
                                source = "github".to_string();
                            }
                        }
                    }
                }
            }
        }
    }

    let update_available = is_newer_version(LAUNCHER_DISPLAY_VERSION, &latest) && !url.trim().is_empty();

    LauncherUpdateCheck {
        current_version: LAUNCHER_DISPLAY_VERSION.to_string(),
        latest_version: latest,
        update_available,
        download_url: url,
        sha256,
        release_notes: notes,
        source,
    }
}

pub async fn download_and_run_installer(download_url: &str, expected_sha256: &str) -> Result<(), String> {
    if download_url.trim().is_empty() {
        return Err("URL de atualizacao do Launcher nao definida.".to_string());
    }

    let tmp_dir = crate::config::app_data_dir().join("updates");
    fs::create_dir_all(&tmp_dir).map_err(|e| format!("Falha ao criar pasta updates: {e}"))?;
    let installer_path = tmp_dir.join("AccioRPLauncher-update.exe");

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(180))
        .user_agent(format!("AccioRPLauncher/{LAUNCHER_DISPLAY_VERSION}"))
        .build()
        .map_err(|e| format!("Erro HTTP updater: {e}"))?;

    let resp = client
        .get(download_url)
        .send()
        .await
        .map_err(|e| format!("Falha ao baixar update: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("Download da atualizacao retornou HTTP {}", resp.status().as_u16()));
    }

    let mut out = File::create(&installer_path).map_err(|e| format!("Erro criando instalador temp: {e}"))?;
    let mut stream = resp.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let bytes = chunk.map_err(|e| format!("Erro gravando update: {e}"))?;
        out.write_all(&bytes).map_err(|e| format!("Erro escrevendo disco: {e}"))?;
    }
    out.flush().map_err(|e| format!("Erro ao finalizar instalador: {e}"))?;
    out.sync_all().map_err(|e| format!("Erro ao sincronizar instalador em disco: {e}"))?;
    // Fecha explicitamente o handle de escrita antes de verificar SHA-256 e executar no Windows (evita os error 32).
    drop(out);

    if !expected_sha256.trim().is_empty() {
        verify_file_sha256(&installer_path, expected_sha256)?;
    }

    spawn_installer_with_retry(&installer_path)?;

    Ok(())
}

fn spawn_installer_with_retry(installer_path: &std::path::Path) -> Result<(), String> {
    let mut last_err: Option<std::io::Error> = None;
    for attempt in 0..6 {
        match Command::new(installer_path).spawn() {
            Ok(_) => return Ok(()),
            Err(e) => {
                // ERROR_SHARING_VIOLATION (32) pode ocorrer brevemente enquanto o antivírus inspeciona o .exe recém-gravado.
                if e.raw_os_error() == Some(32) && attempt < 5 {
                    std::thread::sleep(std::time::Duration::from_millis(250 * (attempt as u64 + 1)));
                    last_err = Some(e);
                    continue;
                }
                return Err(format!("Nao foi possivel abrir o instalador de atualizacao: {e}"));
            }
        }
    }
    Err(format!(
        "Nao foi possivel abrir o instalador de atualizacao: {}",
        last_err.map(|e| e.to_string()).unwrap_or_else(|| "arquivo em uso".to_string())
    ))
}

pub fn verify_file_sha256(path: &std::path::Path, expected_sha256: &str) -> Result<(), String> {
    let actual = sha256_file_hex(path)?;
    if !actual.eq_ignore_ascii_case(expected_sha256.trim()) {
        let _ = fs::remove_file(path);
        return Err("Assinatura SHA-256 do instalador nao confere.".to_string());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn alpha_version_ordering_works() {
        assert!(!is_newer_version("0.0.1.a", "0.0.1.a"));
        assert!(is_newer_version("0.0.1.a", "0.0.2.a"));
        assert!(is_newer_version("0.0.8.a", "0.0.9.a"));
        assert!(!is_newer_version("0.0.11.a", "0.0.11.a"));
        assert!(!is_newer_version("0.0.12.a", "0.0.11.a"));
        assert!(is_newer_version("0.0.11.a", "0.0.12.a"));
        assert!(is_newer_version("0.0.1.a", "0.0.1.b"));
        assert!(is_newer_version("0.0.1.a", "0.1.0"));
        assert!(!is_newer_version("0.1.0", "0.0.9.a"));
    }

    #[test]
    fn display_version_tracks_cargo_pkg_version() {
        assert_eq!(
            LAUNCHER_DISPLAY_VERSION,
            format!("{}.a", env!("CARGO_PKG_VERSION"))
        );
    }

    #[test]
    fn rejects_tampered_installer_hash_and_cleans_file() {
        let mut path = std::env::temp_dir();
        path.push("accio-updater-tamper-test.bin");
        fs::write(&path, b"payload-original").expect("write temp test file");
        let wrong_hash = "0000000000000000000000000000000000000000000000000000000000000000";
        let err = verify_file_sha256(&path, wrong_hash).unwrap_err();
        assert!(err.contains("nao confere"));
        assert!(!path.exists(), "tampered file must be deleted on mismatch");
    }
}
