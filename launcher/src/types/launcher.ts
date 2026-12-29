export type HouseId = 'gryffindor' | 'slytherin' | 'ravenclaw' | 'hufflepuff';

export type UserRole = 'user' | 'student' | 'mod' | 'admin' | 'super_admin';

export interface DiscordUser {
  id: string;
  username: string;
  global_name?: string;
  avatar: string | null;
  email?: string;
}

export interface CharacterApplication {
  id?: string;
  registration_number?: number;
  created_at?: string;
  discord_id: string;
  discord_username: string;
  first_name: string;
  last_name: string;
  blood_status: string;
  dormitory?: 'witch' | 'wizard';
  preferred_house: HouseId;
  sorted_house?: HouseId | null;
  secondary_house?: HouseId | null;
  is_hatstall?: boolean;
  wand_wood: string;
  wand_core: string;
  wand_length: string;
  wand_flexibility: string;
  wand_handle: string;
  patronus?: string;
  status?: 'pending' | 'approved' | 'rejected' | 'revision_requested' | 'deleted';
  reviewer_notes?: string;
  game_character_id?: number | null;
  last_game_character_id?: number | null;
  deleted_at?: string | null;
  deleted_by?: string | null;
  deleted_reason?: string | null;
}

export interface LauncherSettings {
  hogwartsLegacyDir: string | null;
  arcanempClientDir: string;
  manifestUrl: string;
  selectedServer: string;
  soundEnabled: boolean;
  reducedMotion: boolean;
  updateChannel: string;
}

export interface EnvironmentDiagnostics {
  hogwartsLegacyDir: string | null;
  hogwartsExeFound: boolean;
  documentsModsDir: string;
  libraryJsonPath: string;
  libraryJsonExists: boolean;
  arcanempClientDir: string;
  arcanempLauncherFound: boolean;
  arcanempDllFound: boolean;
  gameRunning: boolean;
}

export interface ServerEndpointSpec {
  id: string;
  label: string;
  host: string;
  port: number;
  filesBaseUrl: string;
  staffOnly: boolean;
}

export interface LauncherManifest {
  schemaVersion: number;
  generatedAt: string;
  launcher: {
    displayVersion: string;
    semver: string;
    channel: string;
    githubRepo: string;
    releaseTag: string;
    installerUrl: string;
    installerSha256: string;
    releaseNotes: string[];
  };
  servers: Record<string, ServerEndpointSpec>;
  clientRuntime: {
    arcanempVersion: string;
    frameworkVersion: string;
    archiveUrl: string;
    archiveSha256: string;
    requiredFiles: Array<{ path: string; sha256: string; size: number }>;
  };
  curseforgeMods: Array<{
    modId: string;
    fileId: string;
    name: string;
    slug: string;
    pluginName: string;
    folderName: string;
    requiredFile: string;
    downloadUrl: string;
    fallbackUrl: string;
    sha256: string;
    size: number;
  }>;
  customPaks: Array<{
    filename: string;
    downloadUrl: string;
    sha256: string;
    size: number;
  }>;
  resources: {
    serverVersion: string;
    count: number;
    items: Array<{ name: string; version: string; kind: string }>;
  };
}

export interface ManifestFetchOutcome {
  manifest: LauncherManifest;
  source: string;
  warning: string | null;
  supabaseOnline: boolean;
}

export interface BackendHealthStatus {
  supabaseOnline: boolean;
  vpsManifestOnline: boolean;
  manifestSource: string;
  detail: string | null;
}

export interface SystemReadiness {
  booting: boolean;
  diagnosticsReady: boolean;
  manifestReady: boolean;
  supabaseOnline: boolean;
  syncReady: boolean;
  updateCheckReady: boolean;
  serverChecked: boolean;
  serverOnline: boolean;
  allSystemsOnline: boolean;
  pendingReasons: string[];
}

export interface ServerProbeResult {
  serverId: string;
  host: string;
  port: number;
  online: boolean;
  filesReachable: boolean;
  latencyMs: number | null;
}

export interface ModSyncItemStatus {
  id: string;
  kind: 'curseforge' | 'custom_pak' | 'runtime' | string;
  name: string;
  versionLabel: string;
  installedOnDisk: boolean;
  registeredInLibrary: boolean;
  hashVerified: boolean;
  status: 'synced' | 'needs_register' | 'missing' | 'outdated' | string;
  detail: string;
  sizeBytes: number;
}

export interface SyncInspectionReport {
  readyToPlay: boolean;
  needsSyncCount: number;
  missingRuntimeCount: number;
  mods: ModSyncItemStatus[];
  runtimeFiles: ModSyncItemStatus[];
  resourceCount: number;
  serverVersion: string;
}

export interface SyncProgressEvent {
  itemId: string;
  itemName: string;
  stage: 'downloading' | 'verifying' | 'extracting' | 'registering' | 'done' | string;
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  message: string;
}

export type UpdateToastPhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'installing'
  | 'restarting'
  | 'error';

export interface LauncherUpdateCheck {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  downloadUrl: string;
  sha256: string;
  releaseNotes: string[];
  source: string;
  officialUpdate?: boolean;
  releaseDate?: string | null;
  mandatory?: boolean;
  mandatoryReason?: string | null;
  checkError?: string | null;
}

export interface LauncherUpdateProgress {
  phase: 'downloading' | 'installing' | 'restarting';
  downloadedBytes: number;
  totalBytes: number | null;
  percent: number | null;
}

export interface JoinTicketResult {
  ticket: string;
  expires_at: string;
  discord_id: string;
  application_id: string | null;
  application_status: string | null;
  nickname: string;
}

export interface LogOverview {
  logsDir: string;
  sessionLogPath: string;
  sessionLogName: string;
  fileCount: number;
  entryCount: number;
}

export interface LogExportResult {
  filePath: string;
  fileName: string;
  logsDir: string;
  lineCount: number;
  content: string;
}

export interface ClientLogInspection {
  logsDir: string;
  found: boolean;
  fileName: string | null;
  filePath: string | null;
  sizeBytes: number;
  modifiedIso: string | null;
  modifiedDisplay: string | null;
  willCompress: boolean;
  clientVersion: string;
  launcherVersion: string;
  maxUploadBytes: number;
  message: string | null;
}

export interface ClientLogRateLimitStatus {
  allowed: boolean;
  retryAfterSeconds: number;
  nextAllowedUnixSecs: number | null;
  windowSeconds: number;
}

export interface SendClientLogResult {
  ok: boolean;
  submissionId: string | null;
  fileName: string;
  originalSizeBytes: number;
  uploadedSizeBytes: number;
  compressed: boolean;
  truncated: boolean;
  redactedCount: number;
  cooldownSeconds: number;
  message: string;
}

export type {
  NewsCategory,
  AccioNewsDoc,
  AccioNewsPost,
} from '../news-content/types';

export interface CrystalLedgerEntry {
  id: string;
  created_at: string;
  entry_type: 'purchase' | 'bonus' | 'spend' | 'refund' | 'admin_adjustment';
  amount: number;
  balance_after: number;
  package_id?: string | null;
  character_id?: number | null;
  item_sku?: string | null;
  reason: string;
}

export interface CrystalWalletSummary {
  discord_id: string;
  balance: number;
  lifetime_purchased: number;
  lifetime_bonus: number;
  lifetime_spent: number;
  updated_at?: string | null;
  recent_ledger: CrystalLedgerEntry[];
  schemaReady?: boolean;
}

