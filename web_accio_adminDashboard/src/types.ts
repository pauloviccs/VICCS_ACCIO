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
  minLength?: number;
  maxLength?: number;
  unit: string;
  options?: FieldOption[];
  critical: boolean;
  locked?: boolean;
  requiresRestart: boolean;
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
  overrideFileExists: boolean;
  categories: string[];
  stats: ResourceStats;
  fields: BalanceField[];
  collections: BalanceCollection[];
  orphans: OrphanEntry[];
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
