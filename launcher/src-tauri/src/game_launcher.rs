use crate::config::LauncherSettings;
use crate::game_detect::{detect_hogwarts_legacy_dir, is_game_or_arcanemp_running, is_valid_hl_dir};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

fn url_encode_component(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len() * 2);
    for b in raw.as_bytes() {
        match *b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(*b as char);
            }
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

pub fn ensure_arcanemp_launcher_config(client_dir: &Path, hl_dir: &Path) -> Result<(), String> {
    let cfg_path = client_dir.join("ArcaneMP_launcher.json");
    let hl_str = hl_dir.to_string_lossy().replace('\\', "/");

    let mut obj = if let Ok(raw) = fs::read_to_string(&cfg_path) {
        serde_json::from_str::<serde_json::Value>(&raw).unwrap_or_else(|_| serde_json::json!({}))
    } else {
        serde_json::json!({})
    };

    obj["game_executable_name"] = serde_json::json!("HogwartsLegacy.exe");
    obj["game_path"] = serde_json::json!(hl_str);
    obj["game_path_manual"] = serde_json::json!(false);
    obj["mod_dll_name"] = serde_json::json!("ArcaneMPClient.dll");

    let text = serde_json::to_string(&obj).map_err(|e| format!("Falha ao serializar ArcaneMP_launcher.json: {e}"))?;
    fs::write(&cfg_path, text).map_err(|e| format!("Falha ao atualizar ArcaneMP_launcher.json: {e}"))
}

pub fn launch_game_with_ticket(
    settings: &LauncherSettings,
    host: &str,
    port: u16,
    ticket: &str,
    nickname: &str,
) -> Result<String, String> {
    if is_game_or_arcanemp_running() {
        return Err("Hogwarts Legacy / ArcaneMP ja esta em execucao.".to_string());
    }

    let client_dir = PathBuf::from(&settings.arcanemp_client_dir);
    let launcher_exe = client_dir.join("ArcaneMPLauncher.exe");
    if !launcher_exe.exists() {
        return Err(format!(
            "ArcaneMPLauncher.exe nao encontrado em {}. Execute a sincronizacao primeiro.",
            client_dir.display()
        ));
    }

    let hl_dir = settings
        .hogwarts_legacy_dir
        .as_deref()
        .map(PathBuf::from)
        .filter(|p| is_valid_hl_dir(p))
        .or_else(|| detect_hogwarts_legacy_dir(Some(&client_dir)))
        .ok_or_else(|| {
            "Instalacao do Hogwarts Legacy nao encontrada. Configure a pasta do jogo em Ajustes.".to_string()
        })?;

    ensure_arcanemp_launcher_config(&client_dir, &hl_dir)?;

    let clean_nick = nickname.trim();
    let mut deep_link = format!(
        "arcanemp://{host}:{port}?ticket={}",
        url_encode_component(ticket.trim())
    );
    if !clean_nick.is_empty() {
        deep_link.push_str("&nickname=");
        deep_link.push_str(&url_encode_component(clean_nick));
    }

    crate::logger::info(
        "LAUNCH",
        &format!(
            "Iniciando ArcaneMPLauncher.exe para {host}:{port} (clientDir={})",
            client_dir.display()
        ),
    );
    Command::new(&launcher_exe)
        .arg(&deep_link)
        .current_dir(&client_dir)
        .spawn()
        .map_err(|e| {
            let msg = format!("Falha ao iniciar ArcaneMPLauncher.exe: {e}");
            crate::logger::error("LAUNCH", &msg);
            msg
        })?;

    Ok(format!("arcanemp://{host}:{port}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_ticket_and_nickname_safely() {
        assert_eq!(url_encode_component("Paulo Viccs+1"), "Paulo%20Viccs%2B1");
        assert_eq!(url_encode_component("acciotk_abc123-_.~"), "acciotk_abc123-_.~");
    }
}

