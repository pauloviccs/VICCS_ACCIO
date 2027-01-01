import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  History,
  Home,
  MapPin,
  RefreshCw,
  Save,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import type {
  HistoryEntry,
  HousingAnchorRecord,
  HousingCoordsResponse,
  HousingOverlandBounds,
  HousingVillageRecord,
  StaffUser,
} from '../types';
import { dashboardApi } from '../lib/api';
import { ArcaneFrame } from './ArcaneOrnaments';
import { HistoryDrawer } from './HistoryDrawer';

interface HousingCoordsSectionProps {
  token: string;
  user: StaffUser;
  onNotify: (type: 'ok' | 'error', message: string) => void;
}

interface CoordDraft {
  x: string;
  y: string;
  z: string;
  yaw: string;
  areaId: string;
  regionId: string;
  map: string;
  reason: string;
  pasteRaw: string;
}

const DEFAULT_MAP_PATH = '/Game/Levels/Overland/Overland';
const COORD_MIN = -2_000_000;
const COORD_MAX = 2_000_000;
const FLOOR_Z_MIN = -150_000;
const FLOOR_Z_MAX = 150_000;
const YAW_MIN = -360;
const YAW_MAX = 360;
const ORIGIN_MIN_DIST_CM = 10;

const DEFAULT_OVERLAND_BOUNDS: HousingOverlandBounds = {
  xMin: 197629,
  xMax: 633041,
  yMin: -638819,
  yMax: 4910,
};

const FORBIDDEN_HOGWARTS_RE =
  /(hogwarts|hw_|dorm|common[_\s-]?room|hospital[_\s-]?wing|hospitalwing|great[_\s-]?hall|greathall|sanctuary_hw|grifin[oó]ria|sonserina|corvinal|lufa|gryffindor|slytherin|ravenclaw|hufflepuff)/i;

function roundCoord(val: number): number {
  if (Math.abs(val) < 1e-12) return 0;
  return Number(val.toFixed(4));
}

function anchorToDraft(anchor: HousingAnchorRecord): CoordDraft {
  return {
    x: anchor.x !== null && anchor.x !== undefined ? String(anchor.x) : '',
    y: anchor.y !== null && anchor.y !== undefined ? String(anchor.y) : '',
    z: anchor.z !== null && anchor.z !== undefined ? String(anchor.z) : '',
    yaw: String(anchor.yaw ?? 0),
    areaId: anchor.areaId || 'Overland',
    regionId: anchor.regionId || '',
    map: anchor.map || DEFAULT_MAP_PATH,
    reason: '',
    pasteRaw: '',
  };
}

function villageToDraft(village: HousingVillageRecord): CoordDraft {
  return {
    x: village.x !== null && village.x !== undefined ? String(village.x) : '',
    y: village.y !== null && village.y !== undefined ? String(village.y) : '',
    z: village.z !== null && village.z !== undefined ? String(village.z) : '',
    yaw: String(village.yaw ?? 0),
    areaId: village.areaId || 'Overland',
    regionId: village.regionId || '',
    map: DEFAULT_MAP_PATH,
    reason: '',
    pasteRaw: '',
  };
}

interface ParsedPaste {
  x: number;
  y: number;
  z: number;
  yaw?: number;
  areaId?: string;
  regionId?: string;
  map?: string;
}

export function parseSmartCoords(raw: string): { ok: true; data: ParsedPaste } | { ok: false; error: string } {
  const text = raw.trim();
  if (!text) {
    return { ok: false, error: 'Cole uma coordenada antes de aplicar.' };
  }

  // 1. JSON format: { x, y, z, yaw?, areaId?, regionId?, map? } or { position: { x, y, z, yaw? } }
  if (text.startsWith('{') && text.endsWith('}')) {
    try {
      const obj = JSON.parse(text) as Record<string, unknown>;
      const src =
        obj.position && typeof obj.position === 'object' && !Array.isArray(obj.position)
          ? (obj.position as Record<string, unknown>)
          : obj;
      const x = Number(src.x);
      const y = Number(src.y);
      const z = Number(src.z);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
        return { ok: false, error: 'JSON precisa conter números finitos x, y e z.' };
      }
      const result: ParsedPaste = { x: roundCoord(x), y: roundCoord(y), z: roundCoord(z) };
      if (src.yaw !== undefined && Number.isFinite(Number(src.yaw))) {
        result.yaw = roundCoord(Number(src.yaw));
      } else if (obj.yaw !== undefined && Number.isFinite(Number(obj.yaw))) {
        result.yaw = roundCoord(Number(obj.yaw));
      }
      if (typeof obj.areaId === 'string') result.areaId = obj.areaId.trim();
      if (typeof obj.regionId === 'string') result.regionId = obj.regionId.trim();
      if (typeof obj.map === 'string') result.map = obj.map.trim();
      return { ok: true, data: result };
    } catch {
      return { ok: false, error: 'JSON inválido. Verifique chaves e aspas.' };
    }
  }

  // 2. Key-value format: x=385297 y=-521734 z=-81896.8 yaw=90 (or x: ...)
  const kvMatch =
    /\bx\s*[:=]\s*(-?\d+(?:\.\d+)?)\b.*?\by\s*[:=]\s*(-?\d+(?:\.\d+)?)\b.*?\bz\s*[:=]\s*(-?\d+(?:\.\d+)?)\b/i.exec(
      text,
    );
  if (kvMatch) {
    const x = Number(kvMatch[1]);
    const y = Number(kvMatch[2]);
    const z = Number(kvMatch[3]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      return { ok: false, error: 'Valores x/y/z inválidos.' };
    }
    const result: ParsedPaste = { x: roundCoord(x), y: roundCoord(y), z: roundCoord(z) };
    const yawMatch = /\byaw\s*[:=]\s*(-?\d+(?:\.\d+)?)\b/i.exec(text);
    if (yawMatch && Number.isFinite(Number(yawMatch[1]))) {
      result.yaw = roundCoord(Number(yawMatch[1]));
    }
    return { ok: true, data: result };
  }

  // 3. Plain list: "385297, -521734, -81896.8" or "385297 -521734 -81896.8 90"
  const numbers = text.match(/-?\d+(?:\.\d+)?/g);
  if (numbers && numbers.length >= 3) {
    const x = Number(numbers[0]);
    const y = Number(numbers[1]);
    const z = Number(numbers[2]);
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      const result: ParsedPaste = { x: roundCoord(x), y: roundCoord(y), z: roundCoord(z) };
      if (numbers.length >= 4 && Number.isFinite(Number(numbers[3]))) {
        result.yaw = roundCoord(Number(numbers[3]));
      }
      return { ok: true, data: result };
    }
  }

  return {
    ok: false,
    error: 'Formato não reconhecido. Use "385297, -521734, -81896.8", "x=... y=... z=..." ou JSON {x,y,z,yaw}.',
  };
}

interface DraftValidation {
  valid: boolean;
  error: string | null;
  warnings: string[];
  x: number;
  y: number;
  z: number;
  yaw: number;
  areaId: string;
  regionId: string;
  map: string;
}

function validateDraft(
  draft: CoordDraft,
  bounds: HousingOverlandBounds = DEFAULT_OVERLAND_BOUNDS,
): DraftValidation {
  const empty = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    areaId: draft.areaId.trim(),
    regionId: draft.regionId.trim(),
    map: draft.map.trim() || DEFAULT_MAP_PATH,
  };

  if (!draft.x.trim() || !draft.y.trim() || !draft.z.trim()) {
    return { valid: false, error: 'Preencha X, Y e Z antes de salvar.', warnings: [], ...empty };
  }

  const parseNum = (raw: string, axis: string) => {
    const n = Number(raw.trim().replace(',', '.'));
    if (!Number.isFinite(n)) return { ok: false as const, error: `${axis} deve ser um número finito.` };
    if (n < COORD_MIN || n > COORD_MAX) {
      return { ok: false as const, error: `${axis} fora de [${COORD_MIN}, ${COORD_MAX}].` };
    }
    return { ok: true as const, value: roundCoord(n) };
  };

  const rx = parseNum(draft.x, 'X');
  if (!rx.ok) return { valid: false, error: rx.error, warnings: [], ...empty };
  const ry = parseNum(draft.y, 'Y');
  if (!ry.ok) return { valid: false, error: ry.error, warnings: [], ...empty };
  const rz = parseNum(draft.z, 'Z');
  if (!rz.ok) return { valid: false, error: rz.error, warnings: [], ...empty };

  if (Math.hypot(rx.value, ry.value, rz.value) < ORIGIN_MIN_DIST_CM) {
    return {
      valid: false,
      error: 'Origem (0, 0, 0) é proibida. Use uma coordenada real capturada no jogo.',
      warnings: [],
      ...empty,
      x: rx.value,
      y: ry.value,
      z: rz.value,
    };
  }

  if (rz.value < FLOOR_Z_MIN || rz.value > FLOOR_Z_MAX) {
    return {
      valid: false,
      error: `Z (${rz.value}) fora da faixa de piso [${FLOOR_Z_MIN}, ${FLOOR_Z_MAX}].`,
      warnings: [],
      ...empty,
      x: rx.value,
      y: ry.value,
      z: rz.value,
    };
  }

  const yawRaw = draft.yaw.trim() ? draft.yaw.trim().replace(',', '.') : '0';
  const yawNum = Number(yawRaw);
  if (!Number.isFinite(yawNum) || yawNum < YAW_MIN || yawNum > YAW_MAX) {
    return {
      valid: false,
      error: `Yaw deve ser finito entre ${YAW_MIN} e ${YAW_MAX}.`,
      warnings: [],
      ...empty,
      x: rx.value,
      y: ry.value,
      z: rz.value,
    };
  }
  const yaw = roundCoord(yawNum);

  const areaId = draft.areaId.trim();
  const regionId = draft.regionId.trim();
  if (FORBIDDEN_HOGWARTS_RE.test(areaId) || FORBIDDEN_HOGWARTS_RE.test(regionId)) {
    return {
      valid: false,
      error: 'Áreas de Hogwarts, dormitórios ou salas comunais são proibidas em moradias.',
      warnings: [],
      x: rx.value,
      y: ry.value,
      z: rz.value,
      yaw,
      areaId,
      regionId,
      map: empty.map,
    };
  }

  const warnings: string[] = [];
  if (
    rx.value < bounds.xMin ||
    rx.value > bounds.xMax ||
    ry.value < bounds.yMin ||
    ry.value > bounds.yMax
  ) {
    warnings.push(
      `Fora dos bounds de Overland (x: ${bounds.xMin}..${bounds.xMax}, y: ${bounds.yMin}..${bounds.yMax}). Permitido para interior custom.`,
    );
  }

  return {
    valid: true,
    error: null,
    warnings,
    x: rx.value,
    y: ry.value,
    z: rz.value,
    yaw,
    areaId,
    regionId,
    map: empty.map,
  };
}

function isDirtyAnchor(anchor: HousingAnchorRecord, v: DraftValidation): boolean {
  if (!v.valid) return false;
  return (
    anchor.x !== v.x ||
    anchor.y !== v.y ||
    anchor.z !== v.z ||
    anchor.yaw !== v.yaw ||
    anchor.areaId !== v.areaId ||
    anchor.regionId !== v.regionId ||
    anchor.map !== v.map
  );
}

function isDirtyVillage(village: HousingVillageRecord, v: DraftValidation): boolean {
  if (!v.valid) return false;
  return (
    village.x !== v.x ||
    village.y !== v.y ||
    village.z !== v.z ||
    village.yaw !== v.yaw ||
    village.areaId !== v.areaId ||
    village.regionId !== v.regionId
  );
}

export const HousingCoordsSection: React.FC<HousingCoordsSectionProps> = ({
  token,
  user,
  onNotify,
}) => {
  const [data, setData] = useState<HousingCoordsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [anchorDrafts, setAnchorDrafts] = useState<Record<string, CoordDraft>>({});
  const [villageDrafts, setVillageDrafts] = useState<Record<string, CoordDraft>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [pasteErrors, setPasteErrors] = useState<Record<string, string | null>>({});
  const [villagesOpen, setVillagesOpen] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);

  const syncAllDrafts = useCallback((res: HousingCoordsResponse) => {
    const nextAnchors: Record<string, CoordDraft> = {};
    for (const a of res.anchors) nextAnchors[a.key] = anchorToDraft(a);
    setAnchorDrafts(nextAnchors);

    const nextVillages: Record<string, CoordDraft> = {};
    for (const v of res.villages) nextVillages[v.id] = villageToDraft(v);
    setVillageDrafts(nextVillages);
  }, []);

  const loadCoords = useCallback(async () => {
    setLoading(true);
    try {
      const res = await dashboardApi.getHousingCoords(token);
      setData(res);
      syncAllDrafts(res);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao carregar coordenadas de moradias.');
    } finally {
      setLoading(false);
    }
  }, [token, syncAllDrafts, onNotify]);

  useEffect(() => {
    void loadCoords();
  }, [loadCoords]);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await dashboardApi.listHousingCoordsHistory(token, 80);
      setHistoryEntries(res.history);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao carregar histórico de moradias.');
    } finally {
      setLoadingHistory(false);
    }
  }, [token, onNotify]);

  const handleOpenHistory = () => {
    setHistoryOpen(true);
    void loadHistory();
  };

  const handleUndo = async (entry: HistoryEntry) => {
    setUndoingId(entry.id);
    try {
      const res = await dashboardApi.undoHousingCoordsHistory(token, entry.id);
      setData(res.data);
      syncAllDrafts(res.data);
      await loadHistory();
      onNotify('ok', `Alteração desfeita: ${entry.label}. Aplicado em até 5s sem restart.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao desfazer alteração.');
    } finally {
      setUndoingId(null);
    }
  };

  const updateAnchorDraft = (key: string, patch: Partial<CoordDraft>) => {
    setAnchorDrafts((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || {
          x: '',
          y: '',
          z: '',
          yaw: '0',
          areaId: 'Overland',
          regionId: '',
          map: DEFAULT_MAP_PATH,
          reason: '',
          pasteRaw: '',
        }),
        ...patch,
      },
    }));
  };

  const updateVillageDraft = (id: string, patch: Partial<CoordDraft>) => {
    setVillageDrafts((prev) => ({
      ...prev,
      [id]: {
        ...(prev[id] || {
          x: '',
          y: '',
          z: '',
          yaw: '0',
          areaId: 'Overland',
          regionId: '',
          map: DEFAULT_MAP_PATH,
          reason: '',
          pasteRaw: '',
        }),
        ...patch,
      },
    }));
  };

  const applyPasteToTarget = (kind: 'anchor' | 'village', id: string, rawText?: string) => {
    const draft = kind === 'anchor' ? anchorDrafts[id] : villageDrafts[id];
    const source = rawText !== undefined ? rawText : draft?.pasteRaw || '';
    const parsed = parseSmartCoords(source);
    const errKey = `${kind}:${id}`;

    if (!parsed.ok) {
      setPasteErrors((prev) => ({ ...prev, [errKey]: parsed.error }));
      return;
    }

    setPasteErrors((prev) => ({ ...prev, [errKey]: null }));
    const patch: Partial<CoordDraft> = {
      x: String(parsed.data.x),
      y: String(parsed.data.y),
      z: String(parsed.data.z),
      pasteRaw: '',
    };
    if (parsed.data.yaw !== undefined) patch.yaw = String(parsed.data.yaw);
    if (parsed.data.areaId !== undefined) patch.areaId = parsed.data.areaId;
    if (parsed.data.regionId !== undefined) patch.regionId = parsed.data.regionId;
    if (kind === 'anchor' && parsed.data.map !== undefined) patch.map = parsed.data.map;

    if (kind === 'anchor') {
      updateAnchorDraft(id, patch);
    } else {
      updateVillageDraft(id, patch);
    }
    onNotify('ok', `Coordenadas aplicadas (${parsed.data.x}, ${parsed.data.y}, ${parsed.data.z}). Clique em Salvar para gravar.`);
  };

  const handleCopyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      onNotify('ok', `Comando copiado: ${cmd}`);
    } catch {
      onNotify('error', 'Não foi possível copiar automaticamente.');
    }
  };

  const handleSaveAnchor = async (anchor: HousingAnchorRecord) => {
    const draft = anchorDrafts[anchor.key] || anchorToDraft(anchor);
    const validation = validateDraft(draft, data?.overlandBounds);
    if (!validation.valid) {
      onNotify('error', validation.error || 'Coordenadas inválidas.');
      return;
    }

    const busyId = `anchor:${anchor.key}`;
    setBusyKey(busyId);
    try {
      const res = await dashboardApi.updateHousingAnchor(token, anchor.key, {
        x: validation.x,
        y: validation.y,
        z: validation.z,
        yaw: validation.yaw,
        areaId: validation.areaId,
        regionId: validation.regionId,
        map: validation.map,
        reason: draft.reason.trim(),
      });
      setData((prev) => {
        if (!prev) return prev;
        const anchors = prev.anchors.map((a) => (a.key === res.anchor.key ? res.anchor : a));
        return {
          ...prev,
          anchors,
          housingConfigExists: true,
          summary: {
            ...prev.summary,
            anchorsConfigured: anchors.filter((a) => a.configured).length,
          },
        };
      });
      setAnchorDrafts((prev) => ({ ...prev, [anchor.key]: anchorToDraft(res.anchor) }));
      onNotify(
        'ok',
        res.unchanged
          ? 'Nenhuma alteração detectada nesta âncora.'
          : `${anchor.label} salva! Aplicado em até ${data?.hotReloadSeconds || 5}s sem restart.`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao salvar âncora.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveVillage = async (village: HousingVillageRecord) => {
    const draft = villageDrafts[village.id] || villageToDraft(village);
    const validation = validateDraft(draft, data?.overlandBounds);
    if (!validation.valid) {
      onNotify('error', validation.error || 'Coordenadas inválidas.');
      return;
    }

    const busyId = `village:${village.id}`;
    setBusyKey(busyId);
    try {
      const res = await dashboardApi.updateHousingVillage(token, village.id, {
        x: validation.x,
        y: validation.y,
        z: validation.z,
        yaw: validation.yaw,
        areaId: validation.areaId,
        regionId: validation.regionId,
        reason: draft.reason.trim(),
      });
      setData((prev) => {
        if (!prev) return prev;
        const villages = prev.villages.map((v) => (v.id === res.village.id ? res.village : v));
        return {
          ...prev,
          villages,
          summary: {
            ...prev.summary,
            villagesConfigured: villages.filter((v) => v.configured).length,
          },
        };
      });
      setVillageDrafts((prev) => ({ ...prev, [village.id]: villageToDraft(res.village) }));
      onNotify(
        'ok',
        res.unchanged
          ? 'Nenhuma alteração detectada nesta vila.'
          : `${village.label} salva em ${data?.villagesFile || 'viccs-housing-villages.json'}.`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao salvar vila.');
    } finally {
      setBusyKey(null);
    }
  };

  const hotReloadSec = data?.hotReloadSeconds || 5;
  const bounds = data?.overlandBounds || DEFAULT_OVERLAND_BOUNDS;
  const anchorsConfigured = data?.summary.anchorsConfigured ?? 0;
  const anchorsTotal = data?.summary.anchorsTotal ?? 5;
  const villagesConfigured = data?.summary.villagesConfigured ?? 0;
  const villagesTotal = data?.summary.villagesTotal ?? 0;

  return (
    <main className="flex-1 min-w-0 p-4 sm:p-6 space-y-5 max-w-[1520px] w-full mx-auto">
      {/* Header & Hot-Reload Banner */}
      <ArcaneFrame className="p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="eyebrow text-[10px]">Housing · Coordenadas</span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 border border-emerald-400/50 bg-emerald-950/45 text-emerald-200 text-[10px] font-display font-bold uppercase tracking-[0.1em]">
                <Zap className="h-3 w-3 text-emerald-300" />
                Hot-reload em até {hotReloadSec}s sem restart
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#F5D276] tracking-[0.06em]">
              Moradias — Âncoras & Vilas
            </h2>
            <p className="font-serif-editorial text-base text-[#c2b6aa] mt-1">
              Configure as 5 âncoras de interior/saída gravadas em{' '}
              <span className="font-mono-num text-[#f3ede2]">
                {data?.overrideFile || 'viccs-housing.json'}
              </span>{' '}
              e as coordenadas das vilas externas. Coordenadas de Hogwarts, dormitórios e a origem{' '}
              <span className="font-mono-num text-[#f3ede2]">(0, 0, 0)</span> são bloqueadas automaticamente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadCoords()}
              disabled={loading}
              className="btn-secondary text-[10px] py-2 px-3"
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
          <div className="border border-[#D89B35]/35 bg-[#1d1414] px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.1em] text-[#D89B35]">Âncoras configuradas</div>
            <div className="font-mono-num text-lg font-bold text-[#F5D276]">
              {anchorsConfigured} / {anchorsTotal}
            </div>
          </div>
          <div className="border border-amber-400/30 bg-[#1b140d] px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.1em] text-amber-300">Âncoras pendentes</div>
            <div className="font-mono-num text-lg font-bold text-amber-200">
              {Math.max(0, anchorsTotal - anchorsConfigured)}
            </div>
          </div>
          <div className="border border-sky-400/30 bg-[#10151b] px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.1em] text-sky-300">Vilas capturadas</div>
            <div className="font-mono-num text-lg font-bold text-sky-200">
              {villagesConfigured} / {villagesTotal}
            </div>
          </div>
          <div className="border border-[#D89B35]/20 bg-[#0f0b0b] px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">Bounds Overland</div>
            <div className="font-mono-num text-[11px] font-semibold text-[#c2b6aa] leading-snug mt-0.5">
              X {bounds.xMin}..{bounds.xMax}
              <br />
              Y {bounds.yMin}..{bounds.yMax}
            </div>
          </div>
        </div>
      </ArcaneFrame>

      {/* Loading / Anchors Grid */}
      {loading && !data ? (
        <div className="border border-[#D89B35]/20 bg-[#141010] p-8 text-center text-sm text-[#c2b6aa]">
          Carregando coordenadas de moradias…
        </div>
      ) : (
        <>
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#D89B35]/30 pb-2">
              <div className="flex items-center gap-2">
                <Home className="h-4 w-4 text-[#F5D276]" />
                <h3 className="font-display text-base font-bold tracking-[0.12em] uppercase text-[#F5D276]">
                  Âncoras de Instância & Tiers
                </h3>
                <span className="font-mono-num text-xs text-[#D89B35] border border-[#D89B35]/35 bg-[#2B080A] px-1.5 py-0.5">
                  {data?.anchors.length ?? 0}
                </span>
              </div>
              <p className="text-xs text-[#96877a]">
                Capture in-game com <code className="font-mono-num text-[#F5D276]">/housinganchor &lt;key&gt;</code> ou cole a saída de <code className="font-mono-num text-[#c2b6aa]">/coords</code>.
              </p>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {(data?.anchors || []).map((anchor) => {
                const draft = anchorDrafts[anchor.key] || anchorToDraft(anchor);
                const validation = validateDraft(draft, bounds);
                const dirty = isDirtyAnchor(anchor, validation);
                const isBusy = busyKey === `anchor:${anchor.key}`;
                const pasteErr = pasteErrors[`anchor:${anchor.key}`];

                return (
                  <article
                    key={anchor.key}
                    className={`border bg-[#141010] p-4 flex flex-col gap-3.5 transition-colors min-w-0 ${
                      anchor.configured
                        ? 'border-[#D89B35]/65 bg-[#1b1212]'
                        : 'border-amber-500/40 bg-[#16100e]'
                    }`}
                  >
                    {/* Card Header */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h4 className="font-display text-base font-bold text-[#f3ede2] tracking-[0.04em] leading-snug">
                          {anchor.label}
                        </h4>
                        <p className="text-xs text-[#c2b6aa] mt-0.5 leading-relaxed">
                          {anchor.description}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-2">
                          <span className="font-mono-num text-[11px] px-2 py-0.5 border border-[#D89B35]/25 bg-[#0A0808] text-[#96877a] break-all">
                            {anchor.configPath}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyCommand(anchor.command)}
                            title="Copiar comando in-game"
                            className="inline-flex items-center gap-1.5 font-mono-num text-[11px] px-2 py-0.5 border border-[#D89B35]/40 bg-[#2B080A]/70 hover:bg-[#2B080A] text-[#F5D276] cursor-pointer transition-colors"
                          >
                            <Terminal className="h-3 w-3 shrink-0" />
                            <span>{anchor.command}</span>
                            <Copy className="h-3 w-3 shrink-0 opacity-75" />
                          </button>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {anchor.configured ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 border border-emerald-400/60 bg-emerald-950/50 text-emerald-200 text-[10px] font-display font-bold uppercase tracking-[0.08em] whitespace-nowrap">
                            <CheckCircle2 className="h-3 w-3" />
                            Configurada
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 border border-amber-400/60 bg-amber-950/55 text-amber-200 text-[10px] font-display font-bold uppercase tracking-[0.08em] whitespace-nowrap">
                            <AlertTriangle className="h-3 w-3" />
                            Pendente (0,0,0)
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Smart Paste Bar */}
                    <div className="bg-[#0d0a0a] border border-[#D89B35]/20 p-2.5 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="relative flex-1 min-w-[200px]">
                          <ClipboardPaste className="h-3.5 w-3.5 text-[#D89B35] absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            disabled={!user.canWrite || isBusy}
                            value={draft.pasteRaw}
                            onChange={(e) => {
                              setPasteErrors((prev) => ({ ...prev, [`anchor:${anchor.key}`]: null }));
                              updateAnchorDraft(anchor.key, { pasteRaw: e.target.value });
                            }}
                            onPaste={(e) => {
                              const pasted = e.clipboardData.getData('text');
                              if (pasted && parseSmartCoords(pasted).ok) {
                                e.preventDefault();
                                applyPasteToTarget('anchor', anchor.key, pasted);
                              }
                            }}
                            placeholder="Colar /coords (ex: 385297, -521734, -81896.8 | x=... y=... z=... | JSON)"
                            className="w-full bg-[#0A0808] border border-[#D89B35]/30 pl-8 pr-2.5 py-1.5 font-mono-num text-[11px] text-[#f3ede2] placeholder-[#96877a] focus:border-[#F5D276] disabled:opacity-50"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={!user.canWrite || !draft.pasteRaw.trim() || isBusy}
                          onClick={() => applyPasteToTarget('anchor', anchor.key)}
                          className="btn-secondary py-1.5 px-2.5 text-[10px] whitespace-nowrap disabled:opacity-40"
                        >
                          Colar /coords
                        </button>
                      </div>
                      {pasteErr && (
                        <p className="text-[11px] text-red-300">{pasteErr}</p>
                      )}
                    </div>

                    {/* Coordinates Inputs */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <label className="flex flex-col gap-1 min-w-0">
                        <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">X</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={!user.canWrite || isBusy}
                          value={draft.x}
                          placeholder="ex: 385297"
                          onChange={(e) => updateAnchorDraft(anchor.key, { x: e.target.value })}
                          className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/35 px-2.5 py-1.5 font-mono-num text-xs text-[#f3ede2] placeholder-[#6e6157] focus:border-[#F5D276] disabled:opacity-60"
                        />
                      </label>
                      <label className="flex flex-col gap-1 min-w-0">
                        <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">Y</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={!user.canWrite || isBusy}
                          value={draft.y}
                          placeholder="ex: -521734"
                          onChange={(e) => updateAnchorDraft(anchor.key, { y: e.target.value })}
                          className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/35 px-2.5 py-1.5 font-mono-num text-xs text-[#f3ede2] placeholder-[#6e6157] focus:border-[#F5D276] disabled:opacity-60"
                        />
                      </label>
                      <label className="flex flex-col gap-1 min-w-0">
                        <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">Z</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={!user.canWrite || isBusy}
                          value={draft.z}
                          placeholder="ex: -81896.8"
                          onChange={(e) => updateAnchorDraft(anchor.key, { z: e.target.value })}
                          className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/35 px-2.5 py-1.5 font-mono-num text-xs text-[#f3ede2] placeholder-[#6e6157] focus:border-[#F5D276] disabled:opacity-60"
                        />
                      </label>
                      <label className="flex flex-col gap-1 min-w-0">
                        <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">Yaw</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={!user.canWrite || isBusy}
                          value={draft.yaw}
                          placeholder="0"
                          onChange={(e) => updateAnchorDraft(anchor.key, { yaw: e.target.value })}
                          className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/35 px-2.5 py-1.5 font-mono-num text-xs text-[#f3ede2] placeholder-[#6e6157] focus:border-[#F5D276] disabled:opacity-60"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <label className="flex flex-col gap-1 min-w-0">
                        <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#c2b6aa]">areaId</span>
                        <input
                          type="text"
                          disabled={!user.canWrite || isBusy}
                          value={draft.areaId}
                          onChange={(e) => updateAnchorDraft(anchor.key, { areaId: e.target.value })}
                          className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/25 px-2.5 py-1.5 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                        />
                      </label>
                      <label className="flex flex-col gap-1 min-w-0">
                        <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#c2b6aa]">regionId</span>
                        <input
                          type="text"
                          disabled={!user.canWrite || isBusy}
                          value={draft.regionId}
                          placeholder="ex: FT_CentralHogsmeade"
                          onChange={(e) => updateAnchorDraft(anchor.key, { regionId: e.target.value })}
                          className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/25 px-2.5 py-1.5 font-mono-num text-xs text-[#f3ede2] placeholder-[#6e6157] focus:border-[#F5D276] disabled:opacity-60"
                        />
                      </label>
                      <label className="flex flex-col gap-1 min-w-0">
                        <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#c2b6aa]">map</span>
                        <input
                          type="text"
                          disabled={!user.canWrite || isBusy}
                          value={draft.map}
                          onChange={(e) => updateAnchorDraft(anchor.key, { map: e.target.value })}
                          className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/25 px-2.5 py-1.5 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                        />
                      </label>
                    </div>

                    {/* Inline Validation & Overland Warnings */}
                    {!validation.valid && (draft.x.trim() || draft.y.trim() || draft.z.trim() || dirty || anchor.configured) && (
                      <div className="flex items-start gap-2 text-xs text-red-200 bg-red-950/45 border border-red-500/45 px-3 py-2">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-red-300" />
                        <span>{validation.error}</span>
                      </div>
                    )}
                    {validation.valid && validation.warnings.length > 0 && (
                      <div className="flex items-start gap-2 text-xs text-amber-200 bg-amber-950/40 border border-amber-400/45 px-3 py-2">
                        <Sparkles className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-300" />
                        <span>{validation.warnings.join(' ')}</span>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <input
                        type="text"
                        maxLength={240}
                        disabled={!user.canWrite || isBusy}
                        value={draft.reason}
                        onChange={(e) => updateAnchorDraft(anchor.key, { reason: e.target.value })}
                        placeholder="Motivo opcional (auditoria)…"
                        className="flex-1 min-w-[160px] bg-[#0A0808] border border-[#D89B35]/20 px-2.5 py-1.5 text-xs text-[#f3ede2] placeholder-[#96877a] focus:border-[#D89B35] disabled:opacity-50"
                      />
                      <button
                        type="button"
                        disabled={!user.canWrite || !validation.valid || (!dirty && anchor.configured) || isBusy}
                        onClick={() => void handleSaveAnchor(anchor)}
                        className="inline-flex items-center gap-1.5 border border-[#F5D276]/80 bg-[#2B080A] hover:bg-[#3e0d10] text-[#F5D276] px-3.5 py-1.5 text-[10px] font-display font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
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

          {/* Collapsible 7 Villages Section */}
          <section className="border border-[#D89B35]/30 bg-[#141010]">
            <button
              type="button"
              onClick={() => setVillagesOpen((v) => !v)}
              className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-3 bg-[#1a1313] hover:bg-[#221717] transition-colors cursor-pointer text-left"
              aria-expanded={villagesOpen}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {villagesOpen ? (
                  <ChevronDown className="h-4 w-4 text-[#F5D276] shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[#F5D276] shrink-0" />
                )}
                <MapPin className="h-4 w-4 text-[#D89B35] shrink-0" />
                <span className="font-display text-base font-bold tracking-[0.1em] uppercase text-[#F5D276]">
                  Vilas Externas ({villagesTotal})
                </span>
                <span className="font-mono-num text-[11px] px-2 py-0.5 border border-[#D89B35]/35 bg-[#0A0808] text-[#c2b6aa]">
                  {villagesConfigured}/{villagesTotal} capturadas
                </span>
              </div>
              <span className="text-xs text-[#96877a]">
                {data?.villagesFile || 'viccs-housing-villages.json'} · clique para {villagesOpen ? 'recolher' : 'expandir'}
              </span>
            </button>

            {villagesOpen && (
              <div className="p-4 sm:p-5 border-t border-[#D89B35]/20 space-y-4">
                {!data?.villagesAvailable ? (
                  <div className="border border-[#D89B35]/20 bg-[#0d0a0a] p-5 text-sm text-[#96877a]">
                    Arquivo <code className="font-mono-num text-[#c2b6aa]">{data?.villagesFile || 'viccs-housing-villages.json'}</code> não encontrado em <code className="font-mono-num text-[#c2b6aa]">server/data/</code>. Quando ele existir, as vilas aparecerão aqui automaticamente.
                  </div>
                ) : data.villages.length === 0 ? (
                  <div className="border border-[#D89B35]/20 bg-[#0d0a0a] p-5 text-sm text-[#96877a]">
                    Nenhuma vila registrada em <code className="font-mono-num text-[#c2b6aa]">{data.villagesFile}</code>.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {data.villages.map((village) => {
                      const draft = villageDrafts[village.id] || villageToDraft(village);
                      const validation = validateDraft(draft, bounds);
                      const dirty = isDirtyVillage(village, validation);
                      const isBusy = busyKey === `village:${village.id}`;
                      const pasteErr = pasteErrors[`village:${village.id}`];

                      return (
                        <article
                          key={village.id}
                          className={`border bg-[#110d0d] p-4 flex flex-col gap-3 min-w-0 ${
                            village.configured
                              ? 'border-[#D89B35]/60 bg-[#181111]'
                              : 'border-[#D89B35]/22'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                {village.pdfNumber !== null && (
                                  <span className="font-mono-num text-[10px] px-1.5 py-0.5 border border-[#D89B35]/35 bg-[#2B080A] text-[#F5D276]">
                                    #{village.pdfNumber}
                                  </span>
                                )}
                                <h4 className="font-display text-sm font-bold text-[#f3ede2] tracking-[0.04em]">
                                  {village.label}
                                </h4>
                              </div>
                              <p className="font-mono-num text-[11px] text-[#96877a] mt-0.5 break-all">
                                {village.id} · {village.lotsCount} lote(s)
                                {village.candidateHlHamlet ? ` · ${village.candidateHlHamlet}` : ''}
                              </p>
                              {village.regionLabel && (
                                <p className="text-[11px] text-[#c2b6aa] mt-1">{village.regionLabel}</p>
                              )}
                            </div>

                            {village.configured ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-emerald-400/60 bg-emerald-950/50 text-emerald-200 text-[10px] font-display font-bold uppercase tracking-[0.08em] whitespace-nowrap">
                                <CheckCircle2 className="h-3 w-3" />
                                Capturada
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-amber-400/50 bg-amber-950/45 text-amber-200 text-[10px] font-display uppercase tracking-[0.08em] whitespace-nowrap">
                                {village.coordsStatus || 'pending_capture'}
                              </span>
                            )}
                          </div>

                          {/* Smart Paste Bar */}
                          <div className="bg-[#0b0808] border border-[#D89B35]/18 p-2 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="relative flex-1 min-w-[190px]">
                                <ClipboardPaste className="h-3.5 w-3.5 text-[#D89B35] absolute left-2.5 top-1/2 -translate-y-1/2" />
                                <input
                                  type="text"
                                  disabled={!user.canWrite || isBusy}
                                  value={draft.pasteRaw}
                                  onChange={(e) => {
                                    setPasteErrors((prev) => ({ ...prev, [`village:${village.id}`]: null }));
                                    updateVillageDraft(village.id, { pasteRaw: e.target.value });
                                  }}
                                  onPaste={(e) => {
                                    const pasted = e.clipboardData.getData('text');
                                    if (pasted && parseSmartCoords(pasted).ok) {
                                      e.preventDefault();
                                      applyPasteToTarget('village', village.id, pasted);
                                    }
                                  }}
                                  placeholder="Colar /coords ou JSON {x,y,z,yaw}"
                                  className="w-full bg-[#0A0808] border border-[#D89B35]/25 pl-8 pr-2 py-1 font-mono-num text-[11px] text-[#f3ede2] placeholder-[#96877a] focus:border-[#F5D276] disabled:opacity-50"
                                />
                              </div>
                              <button
                                type="button"
                                disabled={!user.canWrite || !draft.pasteRaw.trim() || isBusy}
                                onClick={() => applyPasteToTarget('village', village.id)}
                                className="btn-secondary py-1 px-2.5 text-[10px] whitespace-nowrap disabled:opacity-40"
                              >
                                Colar /coords
                              </button>
                            </div>
                            {pasteErr && <p className="text-[11px] text-red-300">{pasteErr}</p>}
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <label className="flex flex-col gap-1 min-w-0">
                              <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">X</span>
                              <input
                                type="text"
                                inputMode="decimal"
                                disabled={!user.canWrite || isBusy}
                                value={draft.x}
                                placeholder="—"
                                onChange={(e) => updateVillageDraft(village.id, { x: e.target.value })}
                                className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/30 px-2 py-1 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                              />
                            </label>
                            <label className="flex flex-col gap-1 min-w-0">
                              <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">Y</span>
                              <input
                                type="text"
                                inputMode="decimal"
                                disabled={!user.canWrite || isBusy}
                                value={draft.y}
                                placeholder="—"
                                onChange={(e) => updateVillageDraft(village.id, { y: e.target.value })}
                                className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/30 px-2 py-1 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                              />
                            </label>
                            <label className="flex flex-col gap-1 min-w-0">
                              <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">Z</span>
                              <input
                                type="text"
                                inputMode="decimal"
                                disabled={!user.canWrite || isBusy}
                                value={draft.z}
                                placeholder="—"
                                onChange={(e) => updateVillageDraft(village.id, { z: e.target.value })}
                                className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/30 px-2 py-1 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                              />
                            </label>
                            <label className="flex flex-col gap-1 min-w-0">
                              <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">Yaw</span>
                              <input
                                type="text"
                                inputMode="decimal"
                                disabled={!user.canWrite || isBusy}
                                value={draft.yaw}
                                placeholder="0"
                                onChange={(e) => updateVillageDraft(village.id, { yaw: e.target.value })}
                                className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/30 px-2 py-1 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                              />
                            </label>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <label className="flex flex-col gap-1 min-w-0">
                              <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#c2b6aa]">areaId</span>
                              <input
                                type="text"
                                disabled={!user.canWrite || isBusy}
                                value={draft.areaId}
                                onChange={(e) => updateVillageDraft(village.id, { areaId: e.target.value })}
                                className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/20 px-2 py-1 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                              />
                            </label>
                            <label className="flex flex-col gap-1 min-w-0">
                              <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#c2b6aa]">regionId</span>
                              <input
                                type="text"
                                disabled={!user.canWrite || isBusy}
                                value={draft.regionId}
                                placeholder="opcional"
                                onChange={(e) => updateVillageDraft(village.id, { regionId: e.target.value })}
                                className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/20 px-2 py-1 font-mono-num text-xs text-[#f3ede2] placeholder-[#6e6157] focus:border-[#F5D276] disabled:opacity-60"
                              />
                            </label>
                          </div>

                          {!validation.valid && (draft.x.trim() || draft.y.trim() || draft.z.trim() || village.configured) && (
                            <div className="flex items-start gap-2 text-xs text-red-200 bg-red-950/45 border border-red-500/45 px-2.5 py-1.5">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-red-300" />
                              <span>{validation.error}</span>
                            </div>
                          )}
                          {validation.valid && validation.warnings.length > 0 && (
                            <div className="flex items-start gap-2 text-xs text-amber-200 bg-amber-950/40 border border-amber-400/45 px-2.5 py-1.5">
                              <Sparkles className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-300" />
                              <span>{validation.warnings.join(' ')}</span>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              maxLength={240}
                              disabled={!user.canWrite || isBusy}
                              value={draft.reason}
                              onChange={(e) => updateVillageDraft(village.id, { reason: e.target.value })}
                              placeholder="Motivo opcional…"
                              className="flex-1 min-w-[140px] bg-[#0A0808] border border-[#D89B35]/20 px-2 py-1 text-xs text-[#f3ede2] placeholder-[#96877a] focus:border-[#D89B35] disabled:opacity-50"
                            />
                            <button
                              type="button"
                              disabled={!user.canWrite || !validation.valid || (!dirty && village.configured) || isBusy}
                              onClick={() => void handleSaveVillage(village)}
                              className="inline-flex items-center gap-1.5 border border-[#F5D276]/80 bg-[#2B080A] hover:bg-[#3e0d10] text-[#F5D276] px-3 py-1 text-[10px] font-display font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <Save className="h-3.5 w-3.5" />
                              {isBusy ? 'Salvando…' : 'Salvar'}
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        </>
      )}

      <HistoryDrawer
        open={historyOpen}
        resourceLabel="Moradias (Coordenadas)"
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
