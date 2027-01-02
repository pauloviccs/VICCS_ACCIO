import type {
  CatalogItem,
  HistoryEntry,
  HousingAnchorRecord,
  HousingCoordsResponse,
  HousingCoordsUpdatePayload,
  HousingVillageRecord,
  ItemsCatalogResponse,
  ItemsFilterParams,
  LauncherHistoryEntry,
  LauncherManifestInfo,
  LauncherPublishPayload,
  LauncherSignedUploadResponse,
  LauncherStatusResponse,
  LoadingConfigResponse,
  LoadingScreenConfig,
  LoadingVideoItem,
  QueueConfig,
  QueueConfigResponse,
  QueueHistoryEntry,
  QueueRole,
  ResourceDetail,
  ResourceSummary,
  ServerStatus,
  StaffUser,
} from '../types';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function apiRequest<T>(
  path: string,
  token: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      String(data.code || 'API_ERROR'),
      String(data.error || `Erro HTTP ${res.status}`),
    );
  }
  return data as T;
}

export const dashboardApi = {
  getMe(token: string) {
    return apiRequest<{ user: StaffUser }>('/api/me', token);
  },

  listResources(token: string) {
    return apiRequest<{ resources: ResourceSummary[] }>('/api/resources', token);
  },

  getResource(token: string, resourceId: string) {
    return apiRequest<{ resource: ResourceDetail }>(
      `/api/resources/${encodeURIComponent(resourceId)}`,
      token,
    );
  },

  saveOverride(
    token: string,
    resourceId: string,
    payload: { path: string; value?: unknown; reset?: boolean; reason?: string },
  ) {
    return apiRequest<{
      resource: ResourceDetail;
      historyEntry: HistoryEntry | null;
      unchanged?: boolean;
    }>(`/api/resources/${encodeURIComponent(resourceId)}/overrides`, token, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  resolveConflict(
    token: string,
    resourceId: string,
    payload: { path: string; action: 'keep_override' | 'adopt_default'; reason?: string },
  ) {
    return apiRequest<{
      resource: ResourceDetail;
      historyEntry: HistoryEntry;
    }>(`/api/resources/${encodeURIComponent(resourceId)}/resolve-conflict`, token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  archiveOrphan(
    token: string,
    resourceId: string,
    payload: { key: string; reason?: string },
  ) {
    return apiRequest<{
      resource: ResourceDetail;
      archiveFile: string;
      historyEntry: HistoryEntry;
    }>(`/api/resources/${encodeURIComponent(resourceId)}/orphans/archive`, token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listHistory(token: string, resourceId?: string, limit = 80) {
    const url = resourceId
      ? `/api/resources/${encodeURIComponent(resourceId)}/history?limit=${limit}`
      : `/api/history?limit=${limit}`;
    return apiRequest<{ history: HistoryEntry[] }>(url, token);
  },

  undoHistory(
    token: string,
    resourceId: string,
    historyId: string,
    reason = '',
  ) {
    return apiRequest<{
      resource: ResourceDetail;
      historyEntry: HistoryEntry;
    }>(
      `/api/resources/${encodeURIComponent(resourceId)}/history/${encodeURIComponent(historyId)}/undo`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      },
    );
  },

  getServerStatus(token: string) {
    return apiRequest<{ status: ServerStatus }>('/api/server/status', token);
  },

  startServerRestart(
    token: string,
    payload: { countdownSeconds: number; reason: string },
  ) {
    return apiRequest<{ ok: boolean; status: ServerStatus }>(
      '/api/server/restart',
      token,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  cancelServerRestart(token: string, reason = 'Cancelado pela administração') {
    return apiRequest<{ ok: boolean; status: ServerStatus }>(
      '/api/server/restart/cancel',
      token,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      },
    );
  },

  listItems(token: string, filters: ItemsFilterParams = {}) {
    const qs = new URLSearchParams();
    if (filters.q) qs.set('q', filters.q);
    if (filters.category) qs.set('category', filters.category);
    if (filters.stage) qs.set('stage', filters.stage);
    if (filters.tier) qs.set('tier', filters.tier);
    if (filters.rarity) qs.set('rarity', filters.rarity);
    if (filters.owner) qs.set('owner', filters.owner);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<ItemsCatalogResponse>(`/api/items${suffix}`, token);
  },

  getItem(token: string, itemId: string) {
    return apiRequest<{ item: CatalogItem }>(
      `/api/items/${encodeURIComponent(itemId)}`,
      token,
    );
  },

  createItem(token: string, item: Partial<CatalogItem>, reason = '') {
    return apiRequest<{
      item: CatalogItem;
      updatedAt: string | null;
      historyEntry: HistoryEntry;
    }>('/api/items', token, {
      method: 'POST',
      body: JSON.stringify({ ...item, reason }),
    });
  },

  updateItem(token: string, itemId: string, item: Partial<CatalogItem>, reason = '') {
    return apiRequest<{
      item: CatalogItem;
      updatedAt: string | null;
      historyEntry: HistoryEntry | null;
      unchanged?: boolean;
    }>(`/api/items/${encodeURIComponent(itemId)}`, token, {
      method: 'PUT',
      body: JSON.stringify({ ...item, reason }),
    });
  },

  deleteItem(token: string, itemId: string, reason = '') {
    return apiRequest<{
      deleted: boolean;
      mode: 'custom_deleted' | 'override_reverted';
      id: string;
      item: CatalogItem | null;
      updatedAt: string | null;
      historyEntry: HistoryEntry;
    }>(`/api/items/${encodeURIComponent(itemId)}`, token, {
      method: 'DELETE',
      body: JSON.stringify({ reason }),
    });
  },

  listItemsHistory(token: string, limit = 80) {
    return apiRequest<{ history: HistoryEntry[] }>(`/api/items/history?limit=${limit}`, token);
  },

  undoItemHistory(token: string, historyId: string, reason = '') {
    return apiRequest<{
      item: CatalogItem | null;
      updatedAt: string | null;
      historyEntry: HistoryEntry;
      catalog: ItemsCatalogResponse;
    }>(`/api/items/history/${encodeURIComponent(historyId)}/undo`, token, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  getLauncher(token: string, limit = 30) {
    return apiRequest<LauncherStatusResponse>(`/api/launcher?limit=${limit}`, token);
  },

  createLauncherUploadUrl(
    token: string,
    payload: { fileName: string; contentType: string; sizeBytes: number },
  ) {
    return apiRequest<LauncherSignedUploadResponse>('/api/launcher/upload-url', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  publishLauncher(token: string, payload: LauncherPublishPayload) {
    return apiRequest<{
      bucket: string;
      launcher: LauncherManifestInfo;
      updatedAt: string | null;
      preservedKeys: string[];
      historyEntry: LauncherHistoryEntry;
      history: LauncherHistoryEntry[];
    }>('/api/launcher', token, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  undoLauncherHistory(token: string, historyId: string, reason = '') {
    return apiRequest<{
      bucket: string;
      launcher: LauncherManifestInfo;
      updatedAt: string | null;
      preservedKeys: string[];
      historyEntry: LauncherHistoryEntry;
      history: LauncherHistoryEntry[];
    }>(`/api/launcher/history/${encodeURIComponent(historyId)}/undo`, token, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  getHousingCoords(token: string) {
    return apiRequest<HousingCoordsResponse>('/api/housing/coords', token);
  },

  updateHousingAnchor(
    token: string,
    key: string,
    payload: HousingCoordsUpdatePayload,
  ) {
    return apiRequest<{
      anchor: HousingAnchorRecord;
      warnings: string[];
      historyEntry: HistoryEntry | null;
      unchanged?: boolean;
    }>(`/api/housing/coords/anchor/${encodeURIComponent(key)}`, token, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  updateHousingVillage(
    token: string,
    villageId: string,
    payload: HousingCoordsUpdatePayload,
  ) {
    return apiRequest<{
      village: HousingVillageRecord;
      warnings: string[];
      historyEntry: HistoryEntry | null;
      unchanged?: boolean;
    }>(`/api/housing/coords/village/${encodeURIComponent(villageId)}`, token, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  listHousingCoordsHistory(token: string, limit = 80) {
    return apiRequest<{ history: HistoryEntry[] }>(
      `/api/housing/coords/history?limit=${limit}`,
      token,
    );
  },

  undoHousingCoordsHistory(token: string, historyId: string, reason = '') {
    return apiRequest<{
      anchor?: HousingAnchorRecord;
      village?: HousingVillageRecord;
      historyEntry: HistoryEntry;
      data: HousingCoordsResponse;
    }>(
      `/api/housing/coords/history/${encodeURIComponent(historyId)}/undo`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      },
    );
  },

  getLoadingConfig(token: string) {
    return apiRequest<LoadingConfigResponse>('/api/loading/config', token);
  },

  updateLoadingConfig(token: string, config: Partial<LoadingScreenConfig>) {
    return apiRequest<LoadingConfigResponse>('/api/loading/config', token, {
      method: 'PUT',
      body: JSON.stringify(config),
    });
  },

  listLoadingVideos(token: string) {
    return apiRequest<{ videos: LoadingVideoItem[] }>('/api/loading/videos', token);
  },

  uploadLoadingVideo(
    token: string,
    file: File,
    onProgress?: (percent: number) => void,
  ): Promise<{ video: { filename: string; sizeBytes: number; url: string }; videos: LoadingVideoItem[] }> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/loading/videos', true);
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.setRequestHeader('X-Video-Filename', encodeURIComponent(file.name));

      if (onProgress && xhr.upload) {
        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable && evt.total > 0) {
            onProgress(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
          }
        };
      }

      xhr.onload = () => {
        let data: Record<string, unknown> = {};
        try {
          data = JSON.parse(xhr.responseText || '{}') as Record<string, unknown>;
        } catch {
          data = {};
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(
            data as {
              video: { filename: string; sizeBytes: number; url: string };
              videos: LoadingVideoItem[];
            },
          );
          return;
        }
        reject(
          new ApiError(
            xhr.status,
            String(data.code || 'UPLOAD_ERROR'),
            String(data.error || `Falha no upload (HTTP ${xhr.status}).`),
          ),
        );
      };

      xhr.onerror = () => {
        reject(new ApiError(0, 'NETWORK_ERROR', 'Falha de rede durante o envio do vídeo.'));
      };

      xhr.send(file);
    });
  },

  uploadLoadingAsset(
    token: string,
    file: File,
    options?: { targetField?: string; onProgress?: (percent: number) => void },
  ): Promise<{
    asset: { filename: string; sizeBytes: number; url: string; kind: 'video' | 'audio' | 'image'; autoApplied: boolean };
    videos: LoadingVideoItem[];
    configState?: LoadingConfigResponse;
  }> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/loading/assets', true);
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.setRequestHeader('X-Asset-Filename', encodeURIComponent(file.name));
      if (options?.targetField) {
        xhr.setRequestHeader('X-Target-Field', options.targetField);
      }

      if (options?.onProgress && xhr.upload) {
        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable && evt.total > 0) {
            options.onProgress!(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
          }
        };
      }

      xhr.onload = () => {
        let data: Record<string, unknown> = {};
        try {
          data = JSON.parse(xhr.responseText || '{}') as Record<string, unknown>;
        } catch {
          data = {};
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(
            data as {
              asset: { filename: string; sizeBytes: number; url: string; kind: 'video' | 'audio' | 'image'; autoApplied: boolean };
              videos: LoadingVideoItem[];
              configState?: LoadingConfigResponse;
            },
          );
          return;
        }
        reject(
          new ApiError(
            xhr.status,
            String(data.code || 'UPLOAD_ERROR'),
            String(data.error || `Falha no upload (HTTP ${xhr.status}).`),
          ),
        );
      };

      xhr.onerror = () => {
        reject(new ApiError(0, 'NETWORK_ERROR', 'Falha de rede durante o envio do arquivo.'));
      };

      xhr.send(file);
    });
  },

  deleteLoadingVideo(token: string, filename: string) {
    return apiRequest<{ deleted: boolean; filename: string; videos: LoadingVideoItem[] }>(
      `/api/loading/videos/${encodeURIComponent(filename)}`,
      token,
      { method: 'DELETE' },
    );
  },

  getQueueConfig(token: string) {
    return apiRequest<QueueConfigResponse>('/api/queue/config', token);
  },

  updateQueueConfig(
    token: string,
    payload: Partial<Pick<QueueConfig, 'enabled' | 'minLoadScreenMs' | 'entryIntervalMs' | 'maxWaitMs'>>,
  ) {
    return apiRequest<QueueConfigResponse>('/api/queue/config', token, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  createQueueRole(token: string, payload: QueueRole) {
    return apiRequest<QueueConfigResponse>('/api/queue/roles', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateQueueRole(
    token: string,
    roleId: string,
    payload: Partial<Omit<QueueRole, 'id'>>,
  ) {
    return apiRequest<QueueConfigResponse>(
      `/api/queue/roles/${encodeURIComponent(roleId)}`,
      token,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    );
  },

  deleteQueueRole(token: string, roleId: string) {
    return apiRequest<QueueConfigResponse>(
      `/api/queue/roles/${encodeURIComponent(roleId)}`,
      token,
      { method: 'DELETE' },
    );
  },

  upsertQueueAssignment(
    token: string,
    payload: { playerKey: string; label?: string; roleId: string },
  ) {
    return apiRequest<QueueConfigResponse>('/api/queue/assignments', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteQueueAssignment(token: string, playerKey: string) {
    return apiRequest<QueueConfigResponse>(
      `/api/queue/assignments/${encodeURIComponent(playerKey)}`,
      token,
      { method: 'DELETE' },
    );
  },

  listQueueHistory(token: string, limit = 50) {
    return apiRequest<{ history: QueueHistoryEntry[] }>(
      `/api/queue/history?limit=${limit}`,
      token,
    );
  },

  undoQueueHistory(token: string, historyId: string) {
    return apiRequest<QueueConfigResponse>(
      `/api/queue/history/${encodeURIComponent(historyId)}/undo`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({}),
      },
    );
  },
};
