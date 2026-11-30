mod auth_loopback;
mod config;
mod game_detect;
mod game_launcher;
mod manifest;
mod mod_sync;
mod updater;

use auth_loopback::{start_oauth_loopback, LoopbackState};
use config::{load_settings, save_settings, LauncherSettings};
use game_detect::{gather_diagnostics, EnvironmentDiagnostics};
use game_launcher::launch_game_with_ticket;
use manifest::{
    check_backend_health as probe_backend_health, fetch_manifest, probe_server, BackendHealthStatus,
    ManifestFetchOutcome, ServerEndpointSpec, ServerProbeResult,
};
use mod_sync::{clear_server_resource_cache, inspect_sync_state, sync_all_required, SyncInspectionReport};
use std::sync::Arc;
use tauri::{AppHandle, Manager, State};
use updater::{check_for_launcher_update, download_and_run_installer, LauncherUpdateCheck};

struct AppState {
    oauth_loopback: Arc<LoopbackState>,
}

#[tauri::command]
fn get_settings() -> LauncherSettings {
    load_settings()
}

#[tauri::command]
fn update_settings(settings: LauncherSettings) -> Result<LauncherSettings, String> {
    save_settings(&settings)?;
    Ok(settings)
}

#[tauri::command]
fn get_environment_diagnostics() -> EnvironmentDiagnostics {
    let settings = load_settings();
    gather_diagnostics(settings.hogwarts_legacy_dir.as_deref(), &settings.arcanemp_client_dir)
}

#[tauri::command]
async fn get_manifest(manifest_url: Option<String>) -> ManifestFetchOutcome {
    let settings = load_settings();
    let url = manifest_url.unwrap_or(settings.manifest_url);
    fetch_manifest(&url).await
}

#[tauri::command]
async fn check_backend_health(manifest_url: Option<String>) -> BackendHealthStatus {
    let settings = load_settings();
    let url = manifest_url.unwrap_or(settings.manifest_url);
    probe_backend_health(&url).await
}

#[tauri::command]
async fn check_server_status(server: ServerEndpointSpec) -> ServerProbeResult {
    probe_server(&server).await
}

#[tauri::command]
async fn inspect_mods_and_runtime(manifest_url: Option<String>) -> SyncInspectionReport {
    let settings = load_settings();
    let url = manifest_url.unwrap_or_else(|| settings.manifest_url.clone());
    let fetched = fetch_manifest(&url).await;
    inspect_sync_state(&fetched.manifest, &settings)
}

#[tauri::command]
async fn run_full_sync(app: AppHandle, manifest_url: Option<String>) -> Result<SyncInspectionReport, String> {
    let settings = load_settings();
    let url = manifest_url.unwrap_or_else(|| settings.manifest_url.clone());
    let fetched = fetch_manifest(&url).await;
    sync_all_required(&app, &fetched.manifest, &settings).await
}

#[tauri::command]
fn clear_resource_cache() -> Result<usize, String> {
    clear_server_resource_cache()
}

#[tauri::command]
async fn check_launcher_update(manifest_url: Option<String>) -> LauncherUpdateCheck {
    let settings = load_settings();
    let url = manifest_url.unwrap_or_else(|| settings.manifest_url.clone());
    let fetched = fetch_manifest(&url).await;
    check_for_launcher_update(&fetched.manifest).await
}

#[tauri::command]
async fn install_launcher_update(app: AppHandle, download_url: String, sha256: String) -> Result<(), String> {
    download_and_run_installer(&download_url, &sha256).await?;
    app.exit(0);
    Ok(())
}

#[tauri::command]
async fn start_discord_oauth_listener(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<String, String> {
    start_oauth_loopback(app, Arc::clone(&state.oauth_loopback)).await
}

#[tauri::command]
fn launch_accio_client(host: String, port: u16, ticket: String, nickname: String) -> Result<String, String> {
    let settings = load_settings();
    launch_game_with_ticket(&settings, &host, port, &ticket, &nickname)
}

#[tauri::command]
fn open_folder_in_explorer(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let p = std::path::Path::new(&path);
        if !p.exists() {
            std::fs::create_dir_all(p).map_err(|e| format!("Falha ao criar pasta: {e}"))?;
        }
        std::process::Command::new("explorer")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("Falha ao abrir pasta: {e}"))?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.set_focus();
            }
        }))
        .manage(AppState {
            oauth_loopback: Arc::new(LoopbackState::default()),
        })
        .invoke_handler(tauri::generate_handler![
            get_settings,
            update_settings,
            get_environment_diagnostics,
            get_manifest,
            check_backend_health,
            check_server_status,
            inspect_mods_and_runtime,
            run_full_sync,
            clear_resource_cache,
            check_launcher_update,
            install_launcher_update,
            start_discord_oauth_listener,
            launch_accio_client,
            open_folder_in_explorer,
        ])
        .run(tauri::generate_context!())
        .expect("Erro ao executar Accio RP Launcher");
}

