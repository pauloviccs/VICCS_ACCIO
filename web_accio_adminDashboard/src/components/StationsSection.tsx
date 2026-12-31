import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  History,
  MapPin,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { ActorInfo, HistoryEntry, StaffUser } from '../types';
import { ArcaneFrame } from './ArcaneOrnaments';
import { HistoryDrawer } from './HistoryDrawer';

export type StationAreaGroup = 'Hogwarts' | 'Hogsmeade' | 'Outros';

export interface StationRecord {
  id: string;
  label: string;
  chainId: string;
  chainFile: string;
  skillId: string;
  kind: string;
  locationLabel: string;
  area: string;
  areaGroup: StationAreaGroup;
  mapId: string;
  x: number;
  y: number;
  z: number;
  minTier: number;
  maxTier: number;
  feeGalleons: number;
  icon: string;
  mapIcon: string;
  defaultPosition: { x: number; y: number; z: number };
  defaultMapId: string;
  defaultArea: StationAreaGroup;
  hasOverride: boolean;
  source: 'default' | 'override';
  updatedAt: string | null;
  updatedBy: ActorInfo | null;
}

interface StationsListResponse {
  stations: StationRecord[];
  grouped: Record<StationAreaGroup, StationRecord[]>;
  areas: StationAreaGroup[];
  total: number;
  filteredTotal: number;
  seedCount: number;
  overrideCount: number;
  seedAvailable: boolean;
  updatedAt: string | null;
  overrideFile: string;
  hotReloadSeconds: number;
}

interface StationMutationResponse {
  station: StationRecord;
  updatedAt: string | null;
  historyEntry: HistoryEntry | null;
  unchanged?: boolean;
}

interface StationUndoResponse {
  station: StationRecord | null;
  updatedAt: string | null;
  historyEntry: HistoryEntry;
  catalog: StationsListResponse;
}

interface StationsSectionProps {
  token: string;
  user: StaffUser;
  onNotify: (type: 'ok' | 'error', message: string) => void;
}

const AREA_ORDER: StationAreaGroup[] = ['Hogwarts', 'Hogsmeade', 'Outros'];
const COORD_MIN = -2_000_000;
const COORD_MAX = 2_000_000;
const MAP_ID_RE = /^[A-Za-z0-9_.-]{1,64}$/;

const SKILL_LABELS: Record<string, string> = {
  herbology: 'Herbologia',
  potions: 'Poções',
  mining: 'Mineração',
  blacksmithing: 'Forja',
  woodcutting: 'Lenha',
  carpentry: 'Marcenaria',
};

const AREA_DESCRIPTIONS: Record<StationAreaGroup, string> = {
  Hogwarts: 'Estações acadêmicas gratuitas dentro dos terrenos do castelo.',
  Hogsmeade: 'Oficinas mestras do vilarejo com taxa operacional em Galeões.',
  Outros: 'Estações adicionais registradas fora dos dois polos principais.',
};

async function stationsRequest<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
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
    throw new Error(String(data.error || `Erro HTTP ${res.status}`));
  }
  return data as T;
}

const stationsApi = {
  list(token: string) {
    return stationsRequest<StationsListResponse>('/api/stations', token);
  },
  update(
    token: string,
    id: string,
    payload: { x: number; y: number; z: number; mapId: string; area: string; reason?: string },
  ) {
    return stationsRequest<StationMutationResponse>(`/api/stations/${encodeURIComponent(id)}`, token, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  reset(token: string, id: string, reason = '') {
    return stationsRequest<StationMutationResponse>(`/api/stations/${encodeURIComponent(id)}/reset`, token, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },
  history(token: string, limit = 80) {
    return stationsRequest<{ history: HistoryEntry[] }>(`/api/stations/history?limit=${limit}`, token);
  },
  undo(token: string, historyId: string, reason = '') {
    return stationsRequest<StationUndoResponse>(
      `/api/stations/history/${encodeURIComponent(historyId)}/undo`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      },
    );
  },
};

function resolveAssetUrl(raw: string): string | null {
  const clean = (raw || '').trim();
  if (!clean) return null;
  if (clean.startsWith('/assets/')) return clean;
  const fwMatch = clean.match(/^fw:\/\/resources\/((?:viccs|hmp)-[a-z0-9-]+\/(?:ui\/assets|dist\/icons)\/.+)$/i);
  if (fwMatch) {
    return `/api/item-assets/${fwMatch[1]}`;
  }
  return null;
}

function StationIcon({ src, label }: { src: string; label: string }) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [src]);

  const url = resolveAssetUrl(src);
  if (!url || broken) {
    return (
      <div className="h-12 w-12 shrink-0 border border-[#D89B35]/35 bg-[#0A0808] flex items-center justify-center text-[#D89B35]">
        <MapPin className="h-5 w-5" />
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={label}
      loading="lazy"
      onError={() => setBroken(true)}
      className="h-12 w-12 shrink-0 border border-[#D89B35]/40 bg-[#0A0808] object-contain p-1"
    />
  );
}

interface DraftState {
  x: string;
  y: string;
  z: string;
  mapId: string;
  reason: string;
}

function stationToDraft(st: StationRecord): DraftState {
  return {
    x: String(st.x),
    y: String(st.y),
    z: String(st.z),
    mapId: st.mapId,
    reason: '',
  };
}

function parseDraft(draft: DraftState): {
  valid: boolean;
  error: string | null;
  x: number;
  y: number;
  z: number;
  mapId: string;
} {
  const parseNum = (raw: string, axis: string) => {
    const trimmed = raw.trim().replace(',', '.');
    if (!trimmed) return { ok: false as const, error: `Informe ${axis}.`, value: 0 };
    const n = Number(trimmed);
    if (!Number.isFinite(n)) return { ok: false as const, error: `${axis} inválido.`, value: 0 };
    if (n < COORD_MIN || n > COORD_MAX) {
      return { ok: false as const, error: `${axis} fora de [${COORD_MIN}, ${COORD_MAX}].`, value: 0 };
    }
    return { ok: true as const, value: Math.abs(n) < 1e-12 ? 0 : Number(n.toFixed(4)) };
  };

  const rx = parseNum(draft.x, 'X');
  if (!rx.ok) return { valid: false, error: rx.error, x: 0, y: 0, z: 0, mapId: draft.mapId };
  const ry = parseNum(draft.y, 'Y');
  if (!ry.ok) return { valid: false, error: ry.error, x: 0, y: 0, z: 0, mapId: draft.mapId };
  const rz = parseNum(draft.z, 'Z');
  if (!rz.ok) return { valid: false, error: rz.error, x: 0, y: 0, z: 0, mapId: draft.mapId };

  const cleanMap = draft.mapId.trim();
  if (!MAP_ID_RE.test(cleanMap) || cleanMap.includes('..')) {
    return {
      valid: false,
      error: 'mapId inválido (use letras, números, "_", "." ou "-", sem "..").',
      x: rx.value,
      y: ry.value,
      z: rz.value,
      mapId: cleanMap,
    };
  }

  return { valid: true, error: null, x: rx.value, y: ry.value, z: rz.value, mapId: cleanMap };
}

function formatDateShort(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const StationsSection: React.FC<StationsSectionProps> = ({ token, user, onNotify }) => {
  const [data, setData] = useState<StationsListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedArea, setSelectedArea] = useState<'Todas' | StationAreaGroup>('Todas');
  const [onlyOverrides, setOnlyOverrides] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, DraftState>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);

  const syncDrafts = useCallback((stations: StationRecord[]) => {
    setDrafts((prev) => {
      const next: Record<string, DraftState> = { ...prev };
      for (const st of stations) {
        next[st.id] = stationToDraft(st);
      }
      return next;
    });
  }, []);

  const loadStations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await stationsApi.list(token);
      setData(res);
      syncDrafts(res.stations);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao carregar estações.');
    } finally {
      setLoading(false);
    }
  }, [token, syncDrafts, onNotify]);

  useEffect(() => {
    void loadStations();
  }, [loadStations]);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await stationsApi.history(token, 80);
      setHistoryEntries(res.history);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao carregar histórico de estações.');
    } finally {
      setLoadingHistory(false);
    }
  }, [token, onNotify]);

  const handleOpenHistory = () => {
    setHistoryOpen(true);
    void loadHistory();
  };

  const updateDraft = (id: string, patch: Partial<DraftState>) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || { x: '0', y: '0', z: '0', mapId: 'Overland', reason: '' }), ...patch },
    }));
  };

  const applyStationUpdate = (updated: StationRecord, updatedAt: string | null) => {
    setData((prev) => {
      if (!prev) return prev;
      const stations = prev.stations.map((s) => (s.id === updated.id ? updated : s));
      const grouped: Record<StationAreaGroup, StationRecord[]> = {
        Hogwarts: [],
        Hogsmeade: [],
        Outros: [],
      };
      for (const st of stations) {
        grouped[st.areaGroup].push(st);
      }
      return {
        ...prev,
        stations,
        grouped,
        overrideCount: stations.filter((s) => s.hasOverride).length,
        updatedAt,
      };
    });
    setDrafts((prev) => ({
      ...prev,
      [updated.id]: stationToDraft(updated),
    }));
  };

  const handleSave = async (st: StationRecord) => {
    const draft = drafts[st.id] || stationToDraft(st);
    const parsed = parseDraft(draft);
    if (!parsed.valid) {
      onNotify('error', parsed.error || 'Coordenadas inválidas.');
      return;
    }

    setBusyId(st.id);
    try {
      const res = await stationsApi.update(token, st.id, {
        x: parsed.x,
        y: parsed.y,
        z: parsed.z,
        mapId: parsed.mapId,
        area: st.areaGroup,
        reason: draft.reason.trim(),
      });
      applyStationUpdate(res.station, res.updatedAt);
      onNotify(
        'ok',
        res.unchanged
          ? 'Nenhuma alteração de coordenada detectada.'
          : `Estação salva: ${st.label}. Aplicado em até 5s sem restart.`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao salvar coordenadas.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReset = async (st: StationRecord) => {
    const draft = drafts[st.id] || stationToDraft(st);
    setBusyId(st.id);
    try {
      const res = await stationsApi.reset(token, st.id, draft.reason.trim());
      applyStationUpdate(res.station, res.updatedAt);
      onNotify(
        'ok',
        res.unchanged
          ? 'Esta estação já está nas coordenadas padrão.'
          : `Padrão restaurado: ${st.label}. Aplicado em até 5s sem restart.`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao restaurar coordenadas.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUndo = async (entry: HistoryEntry) => {
    setUndoingId(entry.id);
    try {
      const res = await stationsApi.undo(token, entry.id);
      setData(res.catalog);
      syncDrafts(res.catalog.stations);
      await loadHistory();
      onNotify('ok', `Alteração desfeita: ${entry.label}. Aplicado em até 5s sem restart.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao desfazer alteração.');
    } finally {
      setUndoingId(null);
    }
  };

  const filteredGrouped = useMemo(() => {
    const buckets: Record<StationAreaGroup, StationRecord[]> = {
      Hogwarts: [],
      Hogsmeade: [],
      Outros: [],
    };
    const q = searchQuery.trim().toLowerCase();
    for (const st of data?.stations || []) {
      if (selectedArea !== 'Todas' && st.areaGroup !== selectedArea) continue;
      if (onlyOverrides && !st.hasOverride) continue;
      if (q) {
        const hay = [
          st.id,
          st.label,
          st.skillId,
          SKILL_LABELS[st.skillId] || '',
          st.locationLabel,
          st.areaGroup,
          st.mapId,
          st.chainId,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) continue;
      }
      buckets[st.areaGroup].push(st);
    }
    return buckets;
  }, [data, searchQuery, selectedArea, onlyOverrides]);

  const totalFiltered =
    filteredGrouped.Hogwarts.length +
    filteredGrouped.Hogsmeade.length +
    filteredGrouped.Outros.length;

  const visibleGroups = AREA_ORDER.filter((area) => filteredGrouped[area].length > 0);
  const hotReloadSec = data?.hotReloadSeconds || 5;

  return (
    <main className="flex-1 min-w-0 p-4 sm:p-6 space-y-5 max-w-[1520px] w-full mx-auto">
      {/* Header & Hot-Reload Banner */}
      <ArcaneFrame className="p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="eyebrow text-[10px]">Life Skills · Coordenadas</span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 border border-emerald-400/50 bg-emerald-950/45 text-emerald-200 text-[10px] font-display font-bold uppercase tracking-[0.1em]">
                <Zap className="h-3 w-3 text-emerald-300" />
                Aplicado em até {hotReloadSec}s sem restart
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#F5D276] tracking-[0.06em]">
              Estações de Ofício
            </h2>
            <p className="font-serif-editorial text-base text-[#c2b6aa] mt-1">
              Ajuste fino das coordenadas <span className="font-mono-num text-[#f3ede2]">X, Y, Z</span> e{' '}
              <span className="font-mono-num text-[#f3ede2]">mapId</span> das bancadas, fornalhas, bigornas,
              serrarias e marcenarias. Os marcadores no mapa são republicados automaticamente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadStations()}
              disabled={loading}
              className="btn-secondary text-[10px] py-2 px-3"
              title="Recarregar estações"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
            <button
              type="button"
              onClick={handleOpenHistory}
              className="btn-secondary text-[10px] py-2 px-3"
            >
              <History className="h-3.5 w-3.5" />
              Histórico & Desfazer
            </button>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
          <div className="border border-[#D89B35]/20 bg-[#0f0b0b] px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">Estações</div>
            <div className="font-mono-num text-lg font-bold text-[#f3ede2]">{data?.total ?? 0}</div>
          </div>
          <div className="border border-[#D89B35]/35 bg-[#1d1414] px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.1em] text-[#D89B35]">Overrides ativos</div>
            <div className="font-mono-num text-lg font-bold text-[#F5D276]">
              {data?.overrideCount ?? 0}
            </div>
          </div>
          <div className="border border-sky-400/30 bg-[#10151b] px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.1em] text-sky-300">Hogwarts</div>
            <div className="font-mono-num text-lg font-bold text-sky-200">
              {data?.grouped.Hogwarts.length ?? 0}
            </div>
          </div>
          <div className="border border-amber-400/30 bg-[#1b140d] px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.1em] text-amber-300">Hogsmeade</div>
            <div className="font-mono-num text-lg font-bold text-amber-200">
              {data?.grouped.Hogsmeade.length ?? 0}
            </div>
          </div>
        </div>
      </ArcaneFrame>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#141010] border border-[#D89B35]/22 p-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(['Todas', ...AREA_ORDER] as const).map((area) => {
            const count =
              area === 'Todas'
                ? data?.total ?? 0
                : data?.grouped[area]?.length ?? 0;
            return (
              <button
                key={area}
                type="button"
                onClick={() => setSelectedArea(area)}
                className={`px-2.5 py-1 text-[11px] font-display tracking-[0.08em] uppercase border transition-colors cursor-pointer whitespace-nowrap ${
                  selectedArea === area
                    ? 'border-[#F5D276] bg-[#2B080A] text-[#F5D276]'
                    : 'border-[#D89B35]/20 bg-[#0A0808] text-[#c2b6aa] hover:border-[#D89B35]/50'
                }`}
              >
                {area} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:flex-none">
            <Search className="h-3.5 w-3.5 text-[#96877a] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar estação, ID, ofício…"
              className="w-full sm:w-64 bg-[#0A0808] border border-[#D89B35]/30 pl-8 pr-3 py-1.5 text-xs text-[#f3ede2] placeholder-[#96877a] focus:border-[#F5D276]"
            />
          </div>
          <button
            type="button"
            onClick={() => setOnlyOverrides((v) => !v)}
            className={`px-2.5 py-1.5 text-[10px] font-display uppercase tracking-[0.1em] border transition-colors cursor-pointer whitespace-nowrap ${
              onlyOverrides
                ? 'border-[#F5D276] bg-[#2B080A] text-[#F5D276]'
                : 'border-[#D89B35]/25 bg-[#0A0808] text-[#c2b6aa]'
            }`}
          >
            Apenas overrides
          </button>
        </div>
      </div>

      {/* Empty / Loading State */}
      {loading && !data ? (
        <div className="border border-[#D89B35]/20 bg-[#141010] p-8 text-center text-sm text-[#c2b6aa]">
          Carregando estações das cadeias de ofício…
        </div>
      ) : totalFiltered === 0 ? (
        <div className="border border-[#D89B35]/20 bg-[#141010] p-8 text-center text-sm text-[#96877a]">
          Nenhuma estação encontrada com os filtros atuais.
        </div>
      ) : (
        <div className="space-y-6">
          {visibleGroups.map((area) => {
            const stations = filteredGrouped[area];
            return (
              <section key={area} className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#D89B35]/30 pb-2">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-[#F5D276]" />
                    <h3 className="font-display text-base font-bold tracking-[0.12em] uppercase text-[#F5D276]">
                      {area}
                    </h3>
                    <span className="font-mono-num text-xs text-[#D89B35] border border-[#D89B35]/35 bg-[#2B080A] px-1.5 py-0.5">
                      {stations.length}
                    </span>
                  </div>
                  <p className="text-xs text-[#96877a]">{AREA_DESCRIPTIONS[area]}</p>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  {stations.map((st) => {
                    const draft = drafts[st.id] || stationToDraft(st);
                    const parsed = parseDraft(draft);
                    const isDirty =
                      parsed.valid &&
                      (parsed.x !== st.x ||
                        parsed.y !== st.y ||
                        parsed.z !== st.z ||
                        parsed.mapId !== st.mapId);
                    const isBusy = busyId === st.id;

                    return (
                      <article
                        key={st.id}
                        className={`border bg-[#141010] p-4 flex flex-col gap-3.5 transition-colors ${
                          st.hasOverride
                            ? 'border-[#D89B35]/70 bg-[#1b1212]'
                            : 'border-[#D89B35]/22 hover:border-[#D89B35]/45'
                        }`}
                      >
                        {/* Card Header */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <StationIcon src={st.icon} label={st.label} />
                            <div className="min-w-0">
                              <h4 className="font-display text-sm font-bold text-[#f3ede2] tracking-[0.04em] leading-snug">
                                {st.label}
                              </h4>
                              <p className="font-mono-num text-[11px] text-[#96877a] break-all">
                                {st.id}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                <span className="text-[10px] font-display uppercase tracking-[0.08em] px-1.5 py-0.5 border border-[#D89B35]/30 bg-[#0A0808] text-[#D89B35]">
                                  {SKILL_LABELS[st.skillId] || st.skillId || 'Ofício'}
                                </span>
                                <span className="font-mono-num text-[10px] px-1.5 py-0.5 border border-[#96877a]/35 bg-[#0A0808] text-[#c2b6aa]">
                                  T{st.minTier}–T{st.maxTier}
                                </span>
                                <span className="font-mono-num text-[10px] px-1.5 py-0.5 border border-[#D89B35]/25 bg-[#0A0808] text-[#F5D276]">
                                  {st.feeGalleons === 0 ? 'Grátis (0 G)' : `${st.feeGalleons} G`}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="shrink-0 flex flex-col items-end gap-1">
                            {st.hasOverride ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#F5D276]/70 bg-[#2B080A] text-[#F5D276] text-[10px] font-display font-bold uppercase tracking-[0.08em] whitespace-nowrap">
                                <Sparkles className="h-3 w-3" />
                                Override ativo
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 border border-[#96877a]/35 bg-[#0A0808] text-[#c2b6aa] text-[10px] font-display uppercase tracking-[0.08em] whitespace-nowrap">
                                Padrão
                              </span>
                            )}
                            {st.hasOverride && st.updatedAt && (
                              <span className="font-mono-num text-[10px] text-[#96877a] whitespace-nowrap">
                                {formatDateShort(st.updatedAt)}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Coordinates Inputs — always wide enough to prevent clipping */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          <label className="flex flex-col gap-1 min-w-0">
                            <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">
                              X
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={!user.canWrite || isBusy}
                              value={draft.x}
                              onChange={(e) => updateDraft(st.id, { x: e.target.value })}
                              className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/35 px-2.5 py-1.5 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                            />
                          </label>
                          <label className="flex flex-col gap-1 min-w-0">
                            <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">
                              Y
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={!user.canWrite || isBusy}
                              value={draft.y}
                              onChange={(e) => updateDraft(st.id, { y: e.target.value })}
                              className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/35 px-2.5 py-1.5 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                            />
                          </label>
                          <label className="flex flex-col gap-1 min-w-0">
                            <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">
                              Z
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={!user.canWrite || isBusy}
                              value={draft.z}
                              onChange={(e) => updateDraft(st.id, { z: e.target.value })}
                              className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/35 px-2.5 py-1.5 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                            />
                          </label>
                          <label className="flex flex-col gap-1 min-w-0">
                            <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">
                              mapId
                            </span>
                            <input
                              type="text"
                              disabled={!user.canWrite || isBusy}
                              value={draft.mapId}
                              onChange={(e) => updateDraft(st.id, { mapId: e.target.value })}
                              className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/35 px-2.5 py-1.5 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                            />
                          </label>
                        </div>

                        {/* Default reference & validation */}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-[#0d0a0a] border border-[#D89B35]/15 px-3 py-1.5">
                          <span className="text-[#96877a]">
                            Padrão:{' '}
                            <span className="font-mono-num text-[#c2b6aa]">
                              {st.defaultPosition.x}, {st.defaultPosition.y}, {st.defaultPosition.z}
                            </span>{' '}
                            · <span className="font-mono-num text-[#c2b6aa]">{st.defaultMapId}</span>
                          </span>
                          <span className="text-[#96877a]">{st.locationLabel}</span>
                        </div>

                        {!parsed.valid && (
                          <div className="flex items-center gap-1.5 text-xs text-red-300 bg-red-950/40 border border-red-500/40 px-2.5 py-1.5">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>{parsed.error}</span>
                          </div>
                        )}

                        {/* Actions */}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <input
                            type="text"
                            maxLength={240}
                            disabled={!user.canWrite || isBusy}
                            value={draft.reason}
                            onChange={(e) => updateDraft(st.id, { reason: e.target.value })}
                            placeholder="Motivo opcional (auditoria)…"
                            className="flex-1 min-w-[160px] bg-[#0A0808] border border-[#D89B35]/20 px-2.5 py-1.5 text-xs text-[#f3ede2] placeholder-[#96877a] focus:border-[#D89B35] disabled:opacity-50"
                          />
                          <button
                            type="button"
                            disabled={!user.canWrite || !st.hasOverride || isBusy}
                            onClick={() => void handleReset(st)}
                            className="btn-secondary py-1.5 px-3 text-[10px] whitespace-nowrap disabled:opacity-40"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Restaurar Padrão
                          </button>
                          <button
                            type="button"
                            disabled={!user.canWrite || !parsed.valid || !isDirty || isBusy}
                            onClick={() => void handleSave(st)}
                            className="inline-flex items-center gap-1.5 border border-[#F5D276]/80 bg-[#2B080A] hover:bg-[#3e0d10] text-[#F5D276] px-3 py-1.5 text-[10px] font-display font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Save className="h-3.5 w-3.5" />
                            {isBusy ? 'Salvando…' : 'Salvar'}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <HistoryDrawer
        open={historyOpen}
        resourceLabel="Estações de Ofício"
        entries={historyEntries}
        loading={loadingHistory}
        canWrite={user.canWrite}
        undoingId={undoingId}
        onClose={() => setHistoryOpen(false)}
        onUndo={handleUndo}
      />
    </main>
  );
};
