mod auth_loopback;
mod client_log;
mod config;
mod game_detect;
mod game_launcher;
mod logger;
mod manifest;
mod mod_sync;
mod updater;

use auth_loopback::{start_oauth_loopback, LoopbackState};
use client_log::{
    check_rate_limit, client_logs_dir, current_unix_secs, inspect_client_log as run_inspect_client_log,
    rate_limit_file_path, send_client_log_flow, ClientLogInspection, RateLimitStatus, SendClientLogResult,
    RATE_LIMIT_SECONDS, SUBMIT_CLIENT_LOG_PATH,
};
use config::{load_settings, save_settings, LauncherSettings};
use game_detect::{gather_diagnostics, EnvironmentDiagnostics};
use game_launcher::launch_game_with_ticket;
use logger::{export_snapshot, get_overview, LogExportResult, LogOverview};
use manifest::{
    check_backend_health as probe_backend_health, fetch_manifest, probe_server, BackendHealthStatus,
    ManifestFetchOutcome, ServerEndpointSpec, ServerProbeResult, LAUNCHER_DISPLAY_VERSION, SUPABASE_ANON_KEY,
    SUPABASE_URL,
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
fn get_logs_overview() -> LogOverview {
    get_overview()
}

#[tauri::command]
fn log_frontend_event(level: String, category: String, message: String) {
    logger::log(&level, &category, &message);
}

#[tauri::command]
async fn export_diagnostic_log(
    manifest_url: Option<String>,
    frontend_summary: Option<String>,
) -> Result<LogExportResult, String> {
    let settings = load_settings();
    let url = manifest_url.unwrap_or_else(|| settings.manifest_url.clone());
    let diag = gather_diagnostics(settings.hogwarts_legacy_dir.as_deref(), &settings.arcanemp_client_dir);
    let fetched = fetch_manifest(&url).await;
    let sync = inspect_sync_state(&fetched.manifest, &settings);

    let active_server = fetched
        .manifest
        .servers
        .get(&settings.selected_server)
        .or_else(|| fetched.manifest.servers.get("production"))
        .or_else(|| fetched.manifest.servers.values().next());
    let probe = match active_server {
        Some(srv) => Some(probe_server(srv).await),
        None => None,
    };

    let mut sections = Vec::new();
    sections.push(format!(
        "AMBIENTE:\n- Launcher: v{}\n- Canal Update: {}\n- Pasta HL: {}\n- HL Executavel Encontrado: {}\n- Pasta Client ArcaneMP: {}\n- ArcaneMPLauncher.exe: {} | ArcaneMPClient.dll: {}\n- Pasta Mods HL: {}\n- library.json Existe: {}\n- Jogo/ArcaneMP Rodando: {}",
        LAUNCHER_DISPLAY_VERSION,
        settings.update_channel,
        diag.hogwarts_legacy_dir.as_deref().unwrap_or("(nao detectada)"),
        diag.hogwarts_exe_found,
        diag.arcanemp_client_dir,
        diag.arcanemp_launcher_found,
        diag.arcanemp_dll_found,
        diag.documents_mods_dir,
        diag.library_json_exists,
        diag.game_running,
    ));

    sections.push(format!(
        "REDE & MANIFESTO:\n- URL Manifesto Configurada: {}\n- Fonte Ativa: {}\n- Supabase Online: {}\n- Aviso Manifesto: {}\n- Runtime ArcaneMP Esperado: {} (FW {})\n- URL Runtime Archive: {}\n- Servidor Selecionado: {} | Probe: {}",
        url,
        fetched.source,
        fetched.supabase_online,
        fetched.warning.as_deref().unwrap_or("nenhum"),
        fetched.manifest.client_runtime.arcanemp_version,
        fetched.manifest.client_runtime.framework_version,
        fetched.manifest.client_runtime.archive_url,
        settings.selected_server,
        probe
            .as_ref()
            .map(|p| format!(
                "{}:{} online={} filesReachable={} latencyMs={:?}",
                p.host, p.port, p.online, p.files_reachable, p.latency_ms
            ))
            .unwrap_or_else(|| "nao sondado".to_string()),
    ));

    let mut sync_lines = vec![format!(
        "SINCRONIA (readyToPlay={}, pendingMods={}, missingRuntime={}):",
        sync.ready_to_play, sync.needs_sync_count, sync.missing_runtime_count
    )];
    for m in &sync.mods {
        sync_lines.push(format!(
            "- [MOD] {} ({}) -> status={} | installed={} | library={} | detail={}",
            m.name, m.version_label, m.status, m.installed_on_disk, m.registered_in_library, m.detail
        ));
    }
    for r in &sync.runtime_files {
        sync_lines.push(format!(
            "- [RUNTIME] {} -> status={} | installed={} | hashOk={} | detail={}",
            r.name, r.status, r.installed_on_disk, r.hash_verified, r.detail
        ));
    }
    sections.push(sync_lines.join("\n"));

    if let Some(fe) = frontend_summary.filter(|s| !s.trim().is_empty()) {
        sections.push(format!("ESTADO FRONTEND:\n{}", fe.trim()));
    }

    export_snapshot(&sections)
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

#[tauri::command]
fn inspect_client_log(manifest_client_version: Option<String>) -> ClientLogInspection {
    let settings = load_settings();
    let client_dir = std::path::PathBuf::from(&settings.arcanemp_client_dir);
    run_inspect_client_log(&client_dir, manifest_client_version.as_deref())
}

#[tauri::command]
fn get_client_log_rate_limit(user_id: String) -> RateLimitStatus {
    check_rate_limit(&rate_limit_file_path(), &user_id, current_unix_secs(), RATE_LIMIT_SECONDS)
}

#[tauri::command]
fn open_client_logs_folder() -> Result<(), String> {
    let settings = load_settings();
    let client_dir = std::path::PathBuf::from(&settings.arcanemp_client_dir);
    let logs = client_logs_dir(&client_dir);
    open_folder_in_explorer(logs.to_string_lossy().to_string())
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
async fn send_client_log(
    access_token: String,
    user_id: String,
    title: String,
    description: String,
    manifest_client_version: Option<String>,
) -> Result<SendClientLogResult, String> {
    let settings = load_settings();
    let client_dir = std::path::PathBuf::from(&settings.arcanemp_client_dir);
    let endpoint = format!("{SUPABASE_URL}{SUBMIT_CLIENT_LOG_PATH}");
    send_client_log_flow(
        &client_dir,
        &rate_limit_file_path(),
        &endpoint,
        SUPABASE_ANON_KEY,
        &access_token,
        &user_id,
        &title,
        &description,
        manifest_client_version.as_deref(),
    )
    .await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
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
            get_logs_overview,
            log_frontend_event,
            export_diagnostic_log,
            open_folder_in_explorer,
            inspect_client_log,
            get_client_log_rate_limit,
            open_client_logs_folder,
            send_client_log,
        ])
        .run(tauri::generate_context!())
        .expect("Erro ao executar Accio RP Launcher");
}

