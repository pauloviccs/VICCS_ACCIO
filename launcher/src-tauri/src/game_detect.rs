use serde::{Deserialize, Serialize};
use std::fs;
#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentDiagnostics {
    pub hogwarts_legacy_dir: Option<String>,
    pub hogwarts_exe_found: bool,
    pub documents_mods_dir: String,
    pub library_json_path: String,
    pub library_json_exists: bool,
    pub arcanemp_client_dir: String,
    pub arcanemp_launcher_found: bool,
    pub arcanemp_dll_found: bool,
    pub game_running: bool,
}

pub fn documents_hl_mods_dir() -> PathBuf {
    let docs = dirs::document_dir().unwrap_or_else(|| {
        dirs::home_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("Documents")
    });
    docs.join("Hogwarts Legacy").join("Mods").join("87986")
}

pub fn local_hl_library_json_path() -> PathBuf {
    let local = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from("."));
    local
        .join("Hogwarts Legacy")
        .join("Mods")
        .join("UserData")
        .join("87986")
        .join("library.json")
}

pub fn mafia_hub_server_cache_dir() -> PathBuf {
    let roaming = dirs::config_dir().unwrap_or_else(|| PathBuf::from("."));
    roaming.join("MafiaHubIntegration").join("servers")
}

pub fn is_valid_hl_dir(dir: &Path) -> bool {
    dir.join("Phoenix")
        .join("Binaries")
        .join("Win64")
        .join("HogwartsLegacy.exe")
        .exists()
        || dir.join("HogwartsLegacy.exe").exists()
}

pub fn detect_hogwarts_legacy_dir(arcanemp_client_dir: Option<&Path>) -> Option<PathBuf> {
    // 1. Tenta ler a configuracao existente do ArcaneMP_launcher.json
    if let Some(client_dir) = arcanemp_client_dir {
        let cfg_path = client_dir.join("ArcaneMP_launcher.json");
        if let Ok(raw) = fs::read_to_string(&cfg_path) {
            if let Ok(json) = serde_json::from_str::<serde_json::Value>(&raw) {
                if let Some(game_path) = json.get("game_path").and_then(|v| v.as_str()) {
                    let candidate = PathBuf::from(game_path);
                    if is_valid_hl_dir(&candidate) {
                        return Some(candidate);
                    }
                }
            }
        }
    }

    // 2. Caminhos comuns Steam e Epic Games
    let mut candidates = vec![
        PathBuf::from(r"C:\Program Files (x86)\Steam\steamapps\common\Hogwarts Legacy"),
        PathBuf::from(r"C:\Program Files\Epic Games\HogwartsLegacy"),
        PathBuf::from(r"D:\SteamLibrary\steamapps\common\Hogwarts Legacy"),
        PathBuf::from(r"E:\SteamLibrary\steamapps\common\Hogwarts Legacy"),
        PathBuf::from(r"D:\Games\Hogwarts Legacy"),
    ];

    // 3. Parse simples de libraryfolders.vdf do Steam
    let vdf_path = PathBuf::from(r"C:\Program Files (x86)\Steam\steamapps\libraryfolders.vdf");
    if let Ok(vdf) = fs::read_to_string(&vdf_path) {
        for line in vdf.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("\"path\"") {
                let parts: Vec<&str> = trimmed.split('"').collect();
                if parts.len() >= 4 {
                    let lib_path = parts[3].replace(r"\\", r"\");
                    candidates.push(
                        PathBuf::from(lib_path)
                            .join("steamapps")
                            .join("common")
                            .join("Hogwarts Legacy"),
                    );
                }
            }
        }
    }

    candidates.into_iter().find(|p| is_valid_hl_dir(p))
}

pub fn tasklist_has_active_game(csv_output: &str) -> bool {
    csv_output.lines().any(|line| {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            return false;
        }
        let image_name = if let Some(rest) = trimmed.strip_prefix('"') {
            rest.split('"').next().unwrap_or("")
        } else {
            trimmed.split(',').next().unwrap_or("")
        }
        .to_ascii_lowercase();
        matches!(
            image_name.as_str(),
            "hogwartslegacy.exe" | "arcanemplauncher.exe"
        )
    })
}

pub fn is_game_or_arcanemp_running() -> bool {
    #[cfg(target_os = "windows")]
    {
        if let Ok(output) = Command::new("tasklist")
            .args(["/NH", "/FO", "CSV"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            let text = String::from_utf8_lossy(&output.stdout);
            return tasklist_has_active_game(&text);
        }
    }
    false
}

pub fn gather_diagnostics(
    configured_hl_dir: Option<&str>,
    arcanemp_client_dir: &str,
) -> EnvironmentDiagnostics {
    let client_path = PathBuf::from(arcanemp_client_dir);
    let hl_path = configured_hl_dir
        .map(PathBuf::from)
        .filter(|p| is_valid_hl_dir(p))
        .or_else(|| detect_hogwarts_legacy_dir(Some(&client_path)));

    let docs_mods = documents_hl_mods_dir();
    let library_json = local_hl_library_json_path();

    EnvironmentDiagnostics {
        hogwarts_exe_found: hl_path.as_ref().map(|p| is_valid_hl_dir(p)).unwrap_or(false),
        hogwarts_legacy_dir: hl_path.map(|p| p.to_string_lossy().to_string()),
        documents_mods_dir: docs_mods.to_string_lossy().to_string(),
        library_json_exists: library_json.exists(),
        library_json_path: library_json.to_string_lossy().to_string(),
        arcanemp_launcher_found: client_path.join("ArcaneMPLauncher.exe").exists(),
        arcanemp_dll_found: client_path.join("ArcaneMPClient.dll").exists(),
        arcanemp_client_dir: client_path.to_string_lossy().to_string(),
        game_running: is_game_or_arcanemp_running(),
    }
}

#[cfg(test)]
mod tests {
    use super::tasklist_has_active_game;

    #[test]
    fn tasklist_csv_matches_exact_executables_only() {
        let inactive = "\"steam.exe\",\"1234\",\"Console\",\"1\",\"50.000 K\"\n\"HogwartsLegacyHelper.exe\",\"4321\",\"Console\",\"1\",\"12.000 K\"";
        assert!(!tasklist_has_active_game(inactive));

        let hl = "\"HogwartsLegacy.exe\",\"9900\",\"Console\",\"1\",\"4.200.000 K\"";
        assert!(tasklist_has_active_game(hl));

        let arcane = "\"ArcaneMPLauncher.exe\",\"5511\",\"Console\",\"1\",\"80.000 K\"";
        assert!(tasklist_has_active_game(arcane));
    }
}

