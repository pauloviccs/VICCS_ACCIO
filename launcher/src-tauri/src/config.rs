use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherSettings {
    pub hogwarts_legacy_dir: Option<String>,
    pub arcanemp_client_dir: String,
    pub manifest_url: String,
    pub selected_server: String,
    pub sound_enabled: bool,
    pub reduced_motion: bool,
    pub update_channel: String,
}

impl Default for LauncherSettings {
    fn default() -> Self {
        Self {
            hogwarts_legacy_dir: None,
            arcanemp_client_dir: default_arcanemp_client_dir().to_string_lossy().to_string(),
            manifest_url: "http://45.146.81.41:27080/manifest.json".to_string(),
            selected_server: "production".to_string(),
            sound_enabled: true,
            reduced_motion: false,
            update_channel: "alpha".to_string(),
        }
    }
}

pub fn app_data_dir() -> PathBuf {
    let base = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from("."));
    base.join("AccioRPLauncher")
}

pub fn settings_file_path() -> PathBuf {
    app_data_dir().join("settings.json")
}

pub fn default_arcanemp_client_dir() -> PathBuf {
    // Em ambiente local de desenvolvimento, aproveita client/ do workspace se ja existir.
    let dev_candidate = PathBuf::from(r"C:\Games\VICCS_Accio_HL_Server\client");
    if dev_candidate.join("ArcaneMPLauncher.exe").exists() {
        return dev_candidate;
    }
    app_data_dir().join("client")
}

pub fn load_settings() -> LauncherSettings {
    let path = settings_file_path();
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(mut parsed) = serde_json::from_str::<LauncherSettings>(&raw) {
            if parsed.arcanemp_client_dir.trim().is_empty() {
                parsed.arcanemp_client_dir = default_arcanemp_client_dir().to_string_lossy().to_string();
            }
            if parsed.manifest_url.trim().is_empty() {
                parsed.manifest_url = LauncherSettings::default().manifest_url;
            }
            if parsed.selected_server.trim().is_empty() {
                parsed.selected_server = "production".to_string();
            }
            return parsed;
        }
    }
    let defaults = LauncherSettings::default();
    let _ = save_settings(&defaults);
    defaults
}

pub fn save_settings(settings: &LauncherSettings) -> Result<(), String> {
    let path = settings_file_path();
    if let Some(parent) = Path::new(&path).parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Falha ao criar pasta de configuracoes: {e}"))?;
    }
    let payload = serde_json::to_string_pretty(settings)
        .map_err(|e| format!("Falha ao serializar configuracoes: {e}"))?;
    fs::write(&path, format!("{payload}\n"))
        .map_err(|e| format!("Falha ao gravar settings.json: {e}"))
}

