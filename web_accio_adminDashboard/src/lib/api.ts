import type { HistoryEntry, ResourceDetail, ResourceSummary, ServerStatus, StaffUser } from '../types';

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
};
