export type StaffRole = 'mod' | 'admin' | 'super_admin';

export interface StaffUser {
  userId: string | null;
  discordId: string;
  username: string;
  avatarUrl: string | null;
  role: StaffRole;
  canWrite: boolean;
  canEditCritical: boolean;
}

export type FieldType = 'number' | 'integer' | 'boolean' | 'enum' | 'string';
export type FieldStatus = 'default' | 'override' | 'conflict';

export interface FieldOption {
  value: string | number | boolean;
  label: string;
}

export interface ActorInfo {
  discordId: string;
  username: string;
  role: string;
}

export interface BalanceField {
  path: string;
  key: string;
  label: string;
  description: string;
  category: string;
  type: FieldType;
  min?: number;
  max?: number;
  step?: number;
  sliderStep?: number;
  minLength?: number;
  maxLength?: number;
  unit: string;
  options?: FieldOption[];
  critical: boolean;
  locked?: boolean;
  requiresRestart: boolean;
  modifiedSinceBoot?: boolean;
  defaultValue: unknown;
  effectiveValue: unknown;
  overrideValue: unknown;
  defaultSnapshot: unknown;
  status: FieldStatus;
  conflict: boolean;
  updatedAt: string | null;
  updatedBy: ActorInfo | null;
  reason: string | null;
}

export interface CollectionItemFieldSpec {
  key: string;
  label: string;
  type: FieldType;
  unit: string;
  min?: number;
  max?: number;
  step?: number;
  sliderStep?: number;
  critical: boolean;
}

export interface CollectionItem {
  id: string;
  label: string;
  meta: string;
  fields: BalanceField[];
}

export interface BalanceCollection {
  path: string;
  label: string;
  description: string;
  category: string;
  kind: 'map' | 'array';
  count: number;
  itemFields: CollectionItemFieldSpec[];
  items: CollectionItem[];
}

export interface OrphanEntry {
  key: string;
  value: unknown;
  defaultSnapshot: unknown;
  updatedAt: string | null;
  updatedBy: ActorInfo | null;
  reason: string | null;
  status: 'orphan';
}

export interface ResourceStats {
  totalFields: number;
  overrideCount: number;
  conflictCount: number;
  orphanCount: number;
  restartPendingCount: number;
  modifiedSinceBootCount?: number;
}

export interface ResourceSummary {
  resource: string;
  label: string;
  description: string;
  category: string;
  icon: string;
  version: string;
  requiresRestart: boolean;
  updatedAt: string | null;
  bootedAt?: string | null;
  bootedAtSource?: 'server' | 'dashboard';
  modifiedSinceBoot?: boolean;
  categories: string[];
  stats: ResourceStats;
  collectionSummary: Array<{ path: string; label: string; count: number }>;
}

export interface ResourceDetail {
  resource: string;
  label: string;
  description: string;
  category: string;
  icon: string;
  version: string;
  defaultFile: string;
  requiresRestart: boolean;
  updatedAt: string | null;
  bootedAt?: string | null;
  bootedAtSource?: 'server' | 'dashboard';
  modifiedSinceBoot?: boolean;
  overrideFileExists: boolean;
  categories: string[];
  stats: ResourceStats;
  fields: BalanceField[];
  collections: BalanceCollection[];
  orphans: OrphanEntry[];
}

export interface ActiveRestartInfo {
  id: string;
  totalSeconds: number;
  remainingSeconds: number;
  reason: string;
  startedAt: string;
  targetAt?: string;
  state: 'countdown' | 'saving' | 'stopping' | string;
  requestedBy?: ActorInfo | null;
}

export interface ServerStatus {
  online: boolean;
  stale: boolean;
  state: 'online' | 'countdown' | 'saving' | 'stopping' | 'offline' | string;
  heartbeatAgeMs: number | null;
  bootedAt: string | null;
  lastHeartbeatAt: string | null;
  onlinePlayers: number;
  autoRestart: boolean;
  serverShutdownSupported: boolean;
  activeRestart: ActiveRestartInfo | null;
  stopReadyAt: string | null;
  pendingRequest: {
    id: string;
    action: 'start' | 'cancel' | string;
    countdownSeconds?: number;
    reason?: string;
    requestedAt?: string;
    requestedBy?: ActorInfo;
  } | null;
}

export interface HistoryEntry {
  id: string;
  timestamp: string;
  resource: string;
  path: string;
  label: string;
  action:
    | 'update'
    | 'reset'
    | 'undo'
    | 'resolve_keep_override'
    | 'resolve_adopt_default'
    | 'archive_orphan'
    | string;
  actor: ActorInfo;
  reason: string;
  before: { value: unknown; defaultSnapshot?: unknown } | null;
  after: { value: unknown; defaultSnapshot?: unknown } | null;
  diff: {
    valueChanged: boolean;
    defaultSnapshotChanged: boolean;
    from: unknown;
    to: unknown;
  };
  undoneHistoryId?: string;
}

export type ItemStage = 'raw' | 'refined' | 'final' | 'none';
export type ItemQuality = 'common' | 'fine' | 'superior' | 'masterwork';
export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'arcane' | 'legendary';
export type ItemKind = 'item' | 'gear' | 'tool' | 'mount' | 'consumable';
export type ItemSource = 'base' | 'override' | 'custom';

export interface CatalogItem {
  id: string;
  label: string;
  description: string;
  category: string;
  stage: ItemStage;
  tier: number;
  quality: ItemQuality;
  rarity: ItemRarity;
  kind: ItemKind;
  icon: string;
  image: string;
  w: number;
  h: number;
  rotatable: boolean;
  weightKg: number;
  maxStack: number;
  buyPrice: number;
  sellPrice: number;
  equipable: boolean;
  equipSlot: string | null;
  nativeGearId: string | null;
  consumable: boolean;
  effect: Record<string, unknown> | null;
  recipeMaterial: boolean;
  durabilityMax: number | null;
  repairMaterial: string | null;
  aliases: string[];
  nativePatterns: string[];
  owner: string;
  crystalAllowed: false;
  source?: ItemSource;
  isBase?: boolean;
  hasOverride?: boolean;
}

export interface ItemsCatalogResponse {
  items: CatalogItem[];
  total: number;
  filteredTotal: number;
  categories: string[];
  owners: string[];
  seedCount: number;
  overrideCount: number;
  seedAvailable: boolean;
  updatedAt: string | null;
  overrideFile: string;
}

export interface ItemsFilterParams {
  q?: string;
  category?: string;
  stage?: string;
  tier?: string;
  rarity?: string;
  owner?: string;
}

export type LauncherChannel = 'alpha' | 'beta' | 'rc' | 'stable';

export interface LauncherManifestInfo {
  semver?: string;
  displayVersion?: string;
  channel?: LauncherChannel | string;
  githubRepo?: string;
  releaseTag?: string;
  installerUrl?: string;
  installerSha256?: string;
  releaseNotes?: string;
  [key: string]: unknown;
}

export interface LauncherHistoryEntry {
  id: string;
  timestamp: string;
  resource: string;
  path: string;
  label: string;
  action: 'publish' | 'undo' | string;
  actor: ActorInfo;
  reason: string;
  diff?: {
    valueChanged: boolean;
    from: unknown;
    to: unknown;
  };
  undoneHistoryId?: string;
}

export interface LauncherStatusResponse {
  bucket: string;
  settingsKey: string;
  launcher: LauncherManifestInfo;
  updatedAt: string | null;
  preservedKeys: string[];
  history: LauncherHistoryEntry[];
}

export interface LauncherSignedUploadResponse {
  bucket: string;
  objectPath: string;
  safeFileName: string;
  contentType: string;
  sizeBytes: number;
  signedUrl: string;
  publicUrl: string;
}

export interface LauncherPublishPayload {
  semver: string;
  displayVersion: string;
  channel: LauncherChannel | string;
  githubRepo?: string;
  releaseTag?: string;
  installerUrl: string;
  installerSha256: string;
  releaseNotes?: string;
  reason?: string;
}

export type HousingAnchorKey =
  | 'default'
  | 'exterior'
  | 'cottage_entry'
  | 'hogsmeade_home'
  | 'manor_prestige';

export interface HousingOverlandBounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface HousingAnchorRecord {
  key: HousingAnchorKey;
  label: string;
  description: string;
  command: string;
  configPath: string;
  configured: boolean;
  status: 'configured' | 'pending';
  map: string;
  areaId: string;
  regionId: string;
  x: number | null;
  y: number | null;
  z: number | null;
  yaw: number;
  warnings: string[];
}

export interface HousingVillageRecord {
  id: string;
  pdfNumber: number | null;
  label: string;
  candidateHlHamlet: string;
  regionLabel: string;
  description: string;
  commonArea: string;
  areaId: string;
  regionId: string;
  coordsStatus: string;
  configured: boolean;
  status: 'configured' | 'pending';
  x: number | null;
  y: number | null;
  z: number | null;
  yaw: number;
  lotsCount: number;
  lotsConfiguredCount: number;
  warnings: string[];
}

export interface HousingCoordsResponse {
  anchors: HousingAnchorRecord[];
  villages: HousingVillageRecord[];
  villagesAvailable: boolean;
  housingConfigExists: boolean;
  overrideFile: string;
  villagesFile: string;
  hotReloadSeconds: number;
  overlandBounds: HousingOverlandBounds;
  summary: {
    anchorsTotal: number;
    anchorsConfigured: number;
    villagesTotal: number;
    villagesConfigured: number;
  };
  warnings: string[];
}

export interface HousingCoordsUpdatePayload {
  x: number;
  y: number;
  z: number;
  yaw: number;
  areaId: string;
  regionId: string;
  map?: string;
  reason?: string;
}

export interface LoadingScreenConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  videoUrl: string;
  audioUrl: string;
  posterUrl: string;
  audioVolume: number;
  loop: boolean;
  muted: boolean;
  autoPlay: boolean;
  tipText: string;
  websiteNoticeTitle: string;
  websiteNoticeBody: string;
  btn1Label: string;
  btn1Url: string;
  btn2Label: string;
  btn2Url: string;
  btn3Label: string;
  btn3Url: string;
  minDisplayMs: number;
  fadeOutMs: number;
  [key: string]: unknown;
}

export interface LoadingVideoItem {
  filename: string;
  sizeBytes: number;
  modifiedAt: string;
  url: string;
  isActive: boolean;
}

export interface LoadingConfigResponse {
  config: LoadingScreenConfig;
  defaults?: LoadingScreenConfig;
  overrideExists: boolean;
  overrideFile: string;
  hotReloadSeconds: number;
  youtubeVideoId: string | null;
  updatedAt: string | null;
  videos: LoadingVideoItem[];
}

export interface QueueRole {
  id: string;
  name: string;
  priority: number;
  color: string;
  enabled: boolean;
}

export interface QueueAssignment {
  playerKey: string;
  label: string;
  roleId: string;
  assignedAt: string;
  assignedBy: string;
}

export interface QueueConfig {
  enabled: boolean;
  minLoadScreenMs: number;
  entryIntervalMs: number;
  maxWaitMs: number;
  roles: QueueRole[];
  assignments: QueueAssignment[];
}

export interface QueueHistoryEntry {
  id: string;
  timestamp: string;
  action:
    | 'config.update'
    | 'role.create'
    | 'role.update'
    | 'role.delete'
    | 'assignment.upsert'
    | 'assignment.delete'
    | 'undo'
    | string;
  summary: string;
  actor: ActorInfo;
  before: QueueConfig;
  after: QueueConfig;
  undoneHistoryId?: string;
}

export interface QueueLimits {
  minLoadScreenMs: { min: number; max: number };
  entryIntervalMs: { min: number; max: number };
  maxWaitMs: { min: number; max: number };
  rolePriority: { min: number; max: number };
  roleNameMaxLen: number;
  roleIdMaxLen: number;
  playerKeyMaxLen: number;
  labelMaxLen: number;
}

export interface QueueConfigResponse {
  config: QueueConfig;
  defaults?: QueueConfig;
  overrideExists: boolean;
  overrideFile: string;
  hotReloadSeconds: number;
  updatedAt: string | null;
  limits: QueueLimits;
  history: QueueHistoryEntry[];
  role?: QueueRole;
  deletedRole?: QueueRole;
  reassignedCount?: number;
  assignment?: QueueAssignment;
  updatedExisting?: boolean;
  deletedAssignment?: QueueAssignment;
  historyEntry?: QueueHistoryEntry;
  undoneEntry?: QueueHistoryEntry;
}
