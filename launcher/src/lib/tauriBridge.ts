import { invoke } from '@tauri-apps/api/core';
import { listen, UnlistenFn } from '@tauri-apps/api/event';
import { openUrl } from '@tauri-apps/plugin-opener';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import {
  BackendHealthStatus,
  ClientLogInspection,
  ClientLogRateLimitStatus,
  EnvironmentDiagnostics,
  LauncherSettings,
  LauncherUpdateCheck,
  LogExportResult,
  LogOverview,
  ManifestFetchOutcome,
  SendClientLogResult,
  ServerEndpointSpec,
  ServerProbeResult,
  SyncInspectionReport,
  SyncProgressEvent,
} from '../types/launcher';

export interface OAuthCallbackEvent {
  code?: string | null;
  accessToken?: string | null;
  refreshToken?: string | null;
  error?: string | null;
  errorDescription?: string | null;
}

export const tauriBridge = {
  getSettings: () => invoke<LauncherSettings>('get_settings'),
  updateSettings: (settings: LauncherSettings) => invoke<LauncherSettings>('update_settings', { settings }),
  getDiagnostics: () => invoke<EnvironmentDiagnostics>('get_environment_diagnostics'),
  getManifest: (manifestUrl?: string) => invoke<ManifestFetchOutcome>('get_manifest', { manifestUrl }),
  checkBackendHealth: (manifestUrl?: string) =>
    invoke<BackendHealthStatus>('check_backend_health', { manifestUrl }),
  checkServerStatus: (server: ServerEndpointSpec) => invoke<ServerProbeResult>('check_server_status', { server }),
  inspectModsAndRuntime: (manifestUrl?: string) =>
    invoke<SyncInspectionReport>('inspect_mods_and_runtime', { manifestUrl }),
  runFullSync: (manifestUrl?: string) => invoke<SyncInspectionReport>('run_full_sync', { manifestUrl }),
  clearResourceCache: () => invoke<number>('clear_resource_cache'),
  checkLauncherUpdate: (manifestUrl?: string) =>
    invoke<LauncherUpdateCheck>('check_launcher_update', { manifestUrl }),
  installLauncherUpdate: (downloadUrl: string, sha256: string) =>
    invoke<void>('install_launcher_update', { downloadUrl, sha256 }),
  startDiscordOAuthListener: () => invoke<string>('start_discord_oauth_listener'),
  launchAccioClient: (payload: { host: string; port: number; ticket: string; nickname: string }) =>
    invoke<string>('launch_accio_client', payload),
  getLogsOverview: () => invoke<LogOverview>('get_logs_overview'),
  logFrontendEvent: (level: 'INFO' | 'WARN' | 'ERROR', category: string, message: string) =>
    invoke<void>('log_frontend_event', { level, category, message }).catch(() => undefined),
  exportDiagnosticLog: (manifestUrl?: string, frontendSummary?: string) =>
    invoke<LogExportResult>('export_diagnostic_log', { manifestUrl, frontendSummary }),
  inspectClientLog: (manifestClientVersion?: string | null) =>
    invoke<ClientLogInspection>('inspect_client_log', {
      manifestClientVersion: manifestClientVersion ?? null,
    }),
  getClientLogRateLimit: (userId: string) =>
    invoke<ClientLogRateLimitStatus>('get_client_log_rate_limit', { userId }),
  openClientLogsFolder: () => invoke<void>('open_client_logs_folder'),
  sendClientLog: (payload: {
    accessToken: string;
    userId: string;
    title: string;
    description: string;
    manifestClientVersion?: string | null;
  }) =>
    invoke<SendClientLogResult>('send_client_log', {
      accessToken: payload.accessToken,
      userId: payload.userId,
      title: payload.title,
      description: payload.description,
      manifestClientVersion: payload.manifestClientVersion ?? null,
    }),
  openFolder: (path: string) => invoke<void>('open_folder_in_explorer', { path }),
  openExternalUrl: (url: string) => openUrl(url),
  pickDirectory: (title: string, defaultPath?: string) =>
    openDialog({ directory: true, multiple: false, title, defaultPath }),
  onSyncProgress: (cb: (ev: SyncProgressEvent) => void): Promise<UnlistenFn> =>
    listen<SyncProgressEvent>('accio-sync-progress', (event) => cb(event.payload)),
  onOAuthCallback: (cb: (ev: OAuthCallbackEvent) => void): Promise<UnlistenFn> =>
    listen<OAuthCallbackEvent>('accio-oauth-callback', (event) => cb(event.payload)),
};

