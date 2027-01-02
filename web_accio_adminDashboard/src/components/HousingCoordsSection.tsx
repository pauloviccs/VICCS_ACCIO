import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  DoorOpen,
  History,
  Home,
  Info,
  MapPin,
  RefreshCw,
  Save,
  Sparkles,
  Terminal,
  Trash2,
  Undo2,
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

type InteriorMode = 'sanctuary' | 'legacy';

interface HousingLotDoorCoords {
  x: number;
  y: number;
  z: number;
  yaw: number;
  areaId: string;
  regionId: string;
}

interface HousingLotRecord {
  id: string;
  label: string;
  tierId: string;
  maxProps: number | null;
  rentGalleons: number | null;
  buyGalleons: number | null;
  status: string;
  areaId: string;
  regionId: string;
  coordsStatus: string;
  position: { x: number; y: number; z: number; yaw: number } | null;
  door: HousingLotDoorCoords | null;
  doorConfigured: boolean;
  configured: boolean;
  warnings: string[];
}

interface ExtendedHousingVillageRecord extends HousingVillageRecord {
  lots?: HousingLotRecord[];
  lotsDoorsConfiguredCount?: number;
}

interface ExtendedHousingCoordsResponse extends Omit<HousingCoordsResponse, 'villages' | 'summary'> {
  interiorMode?: InteriorMode;
  villages: ExtendedHousingVillageRecord[];
  summary: HousingCoordsResponse['summary'] & {
    lotsTotal?: number;
    lotsConfigured?: number;
    lotsDoorsConfigured?: number;
  };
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

interface LotMutationResponse {
  village: ExtendedHousingVillageRecord;
  lot: HousingLotRecord;
  warnings: string[];
  historyEntry: HistoryEntry | null;
  unchanged?: boolean;
}

const DEFAULT_MAP_PATH = '/Game/Levels/Overland/Overland';
const COORD_MIN = -2_000_000;
const COORD_MAX = 2_000_000;
const FLOOR_Z_MIN = -150_000;
const FLOOR_Z_MAX = 150_000;
const YAW_MIN = -360;
const YAW_MAX = 360;
const ORIGIN_MIN_DIST_CM = 10;

const LEGACY_INTERIOR_KEYS = new Set([
  'default',
  'cottage_entry',
  'hogsmeade_home',
  'manor_prestige',
]);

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

function emptyDraft(areaId = 'Overland', regionId = '', map = DEFAULT_MAP_PATH): CoordDraft {
  return {
    x: '',
    y: '',
    z: '',
    yaw: '0',
    areaId,
    regionId,
    map,
    reason: '',
    pasteRaw: '',
  };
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

function villageToDraft(village: ExtendedHousingVillageRecord): CoordDraft {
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

function lotToDraft(lot: HousingLotRecord, village: ExtendedHousingVillageRecord): CoordDraft {
  const source = lot.door || lot.position;
  return {
    x: source ? String(source.x) : '',
    y: source ? String(source.y) : '',
    z: source ? String(source.z) : '',
    yaw: source ? String(source.yaw ?? 0) : '0',
    areaId: lot.door?.areaId || lot.areaId || village.areaId || 'Overland',
    regionId: lot.door?.regionId ?? lot.regionId ?? village.regionId ?? '',
    map: DEFAULT_MAP_PATH,
    reason: '',
    pasteRaw: '',
  };
}

function lotDraftKey(villageId: string, lotId: string): string {
  return `${villageId}/${lotId}`;
}

async function lotDoorRequest(
  token: string,
  villageId: string,
  lotId: string,
  method: 'PUT' | 'DELETE',
  body: Record<string, unknown>,
): Promise<LotMutationResponse> {
  const res = await fetch(
    `/api/housing/coords/village/${encodeURIComponent(villageId)}/lot/${encodeURIComponent(lotId)}`,
    {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
  );
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(data.error || `Erro HTTP ${res.status}`));
  }
  return data as unknown as LotMutationResponse;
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

  // 1. JSON format: { x, y, z, yaw?, areaId?, regionId?, map? } or { position/door: { x, y, z, yaw? } }
  if (text.startsWith('{') && text.endsWith('}')) {
    try {
      const obj = JSON.parse(text) as Record<string, unknown>;
      const nested =
        obj.door && typeof obj.door === 'object' && !Array.isArray(obj.door)
          ? (obj.door as Record<string, unknown>)
          : obj.position && typeof obj.position === 'object' && !Array.isArray(obj.position)
            ? (obj.position as Record<string, unknown>)
            : obj;
      const x = Number(nested.x);
      const y = Number(nested.y);
      const z = Number(nested.z);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
        return { ok: false, error: 'JSON precisa conter números finitos x, y e z.' };
      }
      const result: ParsedPaste = { x: roundCoord(x), y: roundCoord(y), z: roundCoord(z) };
      if (nested.yaw !== undefined && Number.isFinite(Number(nested.yaw))) {
        result.yaw = roundCoord(Number(nested.yaw));
      } else if (obj.yaw !== undefined && Number.isFinite(Number(obj.yaw))) {
        result.yaw = roundCoord(Number(obj.yaw));
      }
      if (typeof nested.areaId === 'string') result.areaId = nested.areaId.trim();
      else if (typeof obj.areaId === 'string') result.areaId = obj.areaId.trim();
      if (typeof nested.regionId === 'string') result.regionId = nested.regionId.trim();
      else if (typeof obj.regionId === 'string') result.regionId = obj.regionId.trim();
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

function isDirtyVillage(village: ExtendedHousingVillageRecord, v: DraftValidation): boolean {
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

function isDirtyLot(lot: HousingLotRecord, v: DraftValidation): boolean {
  if (!v.valid) return false;
  if (!lot.door) return true;
  return (
    lot.door.x !== v.x ||
    lot.door.y !== v.y ||
    lot.door.z !== v.z ||
    lot.door.yaw !== v.yaw ||
    lot.door.areaId !== v.areaId ||
    lot.door.regionId !== v.regionId ||
    lot.coordsStatus !== 'verified'
  );
}

function recomputeSummary(
  prev: ExtendedHousingCoordsResponse,
  villages: ExtendedHousingVillageRecord[],
  anchors = prev.anchors,
): ExtendedHousingCoordsResponse['summary'] {
  const lotsTotal = villages.reduce((acc, v) => acc + (v.lots?.length ?? v.lotsCount ?? 0), 0);
  const lotsConfigured = villages.reduce(
    (acc, v) =>
      acc +
      (v.lots ? v.lots.filter((l) => l.configured).length : (v.lotsConfiguredCount ?? 0)),
    0,
  );
  const lotsDoorsConfigured = villages.reduce(
    (acc, v) =>
      acc +
      (v.lots
        ? v.lots.filter((l) => l.doorConfigured).length
        : (v.lotsDoorsConfiguredCount ?? 0)),
    0,
  );
  return {
    anchorsTotal: anchors.length,
    anchorsConfigured: anchors.filter((a) => a.configured).length,
    villagesTotal: villages.length,
    villagesConfigured: villages.filter((v) => v.configured).length,
    lotsTotal,
    lotsConfigured,
    lotsDoorsConfigured,
  };
}

export const HousingCoordsSection: React.FC<HousingCoordsSectionProps> = ({
  token,
  user,
  onNotify,
}) => {
  const [data, setData] = useState<ExtendedHousingCoordsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [anchorDrafts, setAnchorDrafts] = useState<Record<string, CoordDraft>>({});
  const [villageDrafts, setVillageDrafts] = useState<Record<string, CoordDraft>>({});
  const [lotDrafts, setLotDrafts] = useState<Record<string, CoordDraft>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [pasteErrors, setPasteErrors] = useState<Record<string, string | null>>({});
  const [villagesOpen, setVillagesOpen] = useState(true);
  const [selectedVillageId, setSelectedVillageId] = useState<string>('');
  const [lastUndoByTarget, setLastUndoByTarget] = useState<Record<string, HistoryEntry>>({});
  const [lotFeedback, setLotFeedback] = useState<Record<string, { type: 'ok' | 'error'; text: string }>>({});
  const initialModeApplied = useRef(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);

  const syncAllDrafts = useCallback((res: ExtendedHousingCoordsResponse) => {
    const nextAnchors: Record<string, CoordDraft> = {};
    for (const a of res.anchors) nextAnchors[a.key] = anchorToDraft(a);
    setAnchorDrafts(nextAnchors);

    const nextVillages: Record<string, CoordDraft> = {};
    const nextLots: Record<string, CoordDraft> = {};
    for (const v of res.villages) {
      nextVillages[v.id] = villageToDraft(v);
      for (const lot of v.lots || []) {
        nextLots[lotDraftKey(v.id, lot.id)] = lotToDraft(lot, v);
      }
    }
    setVillageDrafts(nextVillages);
    setLotDrafts(nextLots);
  }, []);

  const loadCoords = useCallback(async () => {
    setLoading(true);
    try {
      const res = (await dashboardApi.getHousingCoords(token)) as ExtendedHousingCoordsResponse;
      setData(res);
      syncAllDrafts(res);
      if (!initialModeApplied.current) {
        initialModeApplied.current = true;
        setVillagesOpen((res.interiorMode ?? 'sanctuary') === 'sanctuary');
      }
      setSelectedVillageId((prev) => {
        if (prev && res.villages.some((v) => v.id === prev)) return prev;
        return res.villages[0]?.id || '';
      });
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

  const handleUndo = async (entry: HistoryEntry, feedbackKey?: string) => {
    setUndoingId(entry.id);
    try {
      const res = await dashboardApi.undoHousingCoordsHistory(token, entry.id);
      const nextData = res.data as ExtendedHousingCoordsResponse;
      setData(nextData);
      syncAllDrafts(nextData);
      if (feedbackKey) {
        setLastUndoByTarget((prev) => {
          const copy = { ...prev };
          delete copy[feedbackKey];
          return copy;
        });
        setLotFeedback((prev) => ({
          ...prev,
          [feedbackKey]: { type: 'ok', text: `Desfeito: ${entry.label}.` },
        }));
      }
      if (historyOpen) {
        await loadHistory();
      }
      onNotify('ok', `Alteração desfeita: ${entry.label}. Aplicado em até ${nextData.hotReloadSeconds || 5}s sem restart.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao desfazer alteração.';
      if (feedbackKey) {
        setLotFeedback((prev) => ({ ...prev, [feedbackKey]: { type: 'error', text: msg } }));
      }
      onNotify('error', msg);
    } finally {
      setUndoingId(null);
    }
  };

  const updateAnchorDraft = (key: string, patch: Partial<CoordDraft>) => {
    setAnchorDrafts((prev) => ({
      ...prev,
      [key]: { ...(prev[key] || emptyDraft()), ...patch },
    }));
  };

  const updateVillageDraft = (id: string, patch: Partial<CoordDraft>) => {
    setVillageDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || emptyDraft()), ...patch },
    }));
  };

  const updateLotDraft = (key: string, patch: Partial<CoordDraft>) => {
    setLotDrafts((prev) => ({
      ...prev,
      [key]: { ...(prev[key] || emptyDraft()), ...patch },
    }));
  };

  const applyPasteToTarget = (kind: 'anchor' | 'village' | 'lot', id: string, rawText?: string) => {
    const draft =
      kind === 'anchor' ? anchorDrafts[id] : kind === 'village' ? villageDrafts[id] : lotDrafts[id];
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
    } else if (kind === 'village') {
      updateVillageDraft(id, patch);
    } else {
      updateLotDraft(id, patch);
    }
    onNotify(
      'ok',
      `Coordenadas aplicadas (${parsed.data.x}, ${parsed.data.y}, ${parsed.data.z}). Clique em Salvar para gravar.`,
    );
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
          summary: recomputeSummary(prev, prev.villages, anchors),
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

  const handleSaveVillage = async (village: ExtendedHousingVillageRecord) => {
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
      const updatedVillage = res.village as ExtendedHousingVillageRecord;
      setData((prev) => {
        if (!prev) return prev;
        const villages = prev.villages.map((v) => (v.id === updatedVillage.id ? updatedVillage : v));
        return {
          ...prev,
          villages,
          summary: recomputeSummary(prev, villages),
        };
      });
      setVillageDrafts((prev) => ({ ...prev, [village.id]: villageToDraft(updatedVillage) }));
      if (res.historyEntry) {
        setLastUndoByTarget((prev) => ({ ...prev, [`village:${village.id}`]: res.historyEntry! }));
      }
      onNotify(
        'ok',
        res.unchanged
          ? 'Nenhuma alteração detectada nesta vila.'
          : `${village.label} salva como verified em ${data?.villagesFile || 'viccs-housing-villages.json'}.`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao salvar vila.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveLotDoor = async (village: ExtendedHousingVillageRecord, lot: HousingLotRecord) => {
    const lKey = lotDraftKey(village.id, lot.id);
    const draft = lotDrafts[lKey] || lotToDraft(lot, village);
    const validation = validateDraft(draft, data?.overlandBounds);
    if (!validation.valid) {
      const msg = validation.error || 'Coordenadas da porta inválidas.';
      setLotFeedback((prev) => ({ ...prev, [`lot:${lKey}`]: { type: 'error', text: msg } }));
      onNotify('error', msg);
      return;
    }

    const busyId = `lot:${lKey}`;
    setBusyKey(busyId);
    try {
      const res = await lotDoorRequest(token, village.id, lot.id, 'PUT', {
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
          summary: recomputeSummary(prev, villages),
        };
      });
      setLotDrafts((prev) => ({ ...prev, [lKey]: lotToDraft(res.lot, res.village) }));
      if (res.historyEntry) {
        setLastUndoByTarget((prev) => ({ ...prev, [busyId]: res.historyEntry! }));
      }
      const msg = res.unchanged
        ? 'Nenhuma alteração detectada nesta porta.'
        : `Porta de ${lot.label} salva (verified).`;
      setLotFeedback((prev) => ({ ...prev, [busyId]: { type: 'ok', text: msg } }));
      onNotify('ok', msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao salvar porta do lote.';
      setLotFeedback((prev) => ({ ...prev, [busyId]: { type: 'error', text: msg } }));
      onNotify('error', msg);
    } finally {
      setBusyKey(null);
    }
  };

  const handleClearLotDoor = async (village: ExtendedHousingVillageRecord, lot: HousingLotRecord) => {
    const lKey = lotDraftKey(village.id, lot.id);
    const draft = lotDrafts[lKey] || lotToDraft(lot, village);
    const busyId = `lot:${lKey}`;
    setBusyKey(busyId);
    try {
      const res = await lotDoorRequest(token, village.id, lot.id, 'DELETE', {
        reason: draft.reason.trim() || `Porta limpa via painel: ${lot.label}`,
      });
      setData((prev) => {
        if (!prev) return prev;
        const villages = prev.villages.map((v) => (v.id === res.village.id ? res.village : v));
        return {
          ...prev,
          villages,
          summary: recomputeSummary(prev, villages),
        };
      });
      setLotDrafts((prev) => ({ ...prev, [lKey]: lotToDraft(res.lot, res.village) }));
      if (res.historyEntry) {
        setLastUndoByTarget((prev) => ({ ...prev, [busyId]: res.historyEntry! }));
      }
      const msg = `Porta de ${lot.label} limpa (pending_capture).`;
      setLotFeedback((prev) => ({ ...prev, [busyId]: { type: 'ok', text: msg } }));
      onNotify('ok', msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao limpar porta do lote.';
      setLotFeedback((prev) => ({ ...prev, [busyId]: { type: 'error', text: msg } }));
      onNotify('error', msg);
    } finally {
      setBusyKey(null);
    }
  };

  const hotReloadSec = data?.hotReloadSeconds || 5;
  const interiorMode: InteriorMode = data?.interiorMode === 'legacy' ? 'legacy' : 'sanctuary';
  const isSanctuary = interiorMode === 'sanctuary';
  const bounds = data?.overlandBounds || DEFAULT_OVERLAND_BOUNDS;
  const anchorsConfigured = data?.summary.anchorsConfigured ?? 0;
  const anchorsTotal = data?.summary.anchorsTotal ?? 5;
  const villagesConfigured = data?.summary.villagesConfigured ?? 0;
  const villagesTotal = data?.summary.villagesTotal ?? 0;
  const lotsTotal =
    data?.summary.lotsTotal ??
    (data?.villages.reduce((acc, v) => acc + (v.lots?.length ?? v.lotsCount ?? 0), 0) || 0);
  const lotsDoorsConfigured =
    data?.summary.lotsDoorsConfigured ??
    (data?.villages.reduce((acc, v) => acc + (v.lotsDoorsConfiguredCount ?? 0), 0) || 0);

  const selectedVillage =
    data?.villages.find((v) => v.id === selectedVillageId) || data?.villages[0] || null;
  const selectedVillageLots = selectedVillage?.lots || [];

  return (
    <main className="flex-1 min-w-0 p-4 sm:p-6 space-y-5 max-w-[1680px] w-full mx-auto">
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
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 border text-[10px] font-display font-bold uppercase tracking-[0.1em] ${
                  isSanctuary
                    ? 'border-[#F5D276]/60 bg-[#2B080A] text-[#F5D276]'
                    : 'border-amber-400/50 bg-amber-950/50 text-amber-200'
                }`}
              >
                {isSanctuary ? 'interiorMode: sanctuary' : 'interiorMode: legacy'}
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#F5D276] tracking-[0.06em]">
              Moradias — Âncoras &amp; Vilas
            </h2>
            <p className="font-serif-editorial text-base text-[#c2b6aa] mt-1">
              Gerencie a saída exterior e as portas reais de cada lote gravadas em{' '}
              <span className="font-mono-num text-[#f3ede2]">
                {data?.villagesFile || 'viccs-housing-villages.json'}
              </span>{' '}
              com status <span className="font-mono-num text-emerald-300">verified</span>, além das âncoras em{' '}
              <span className="font-mono-num text-[#f3ede2]">
                {data?.overrideFile || 'viccs-housing.json'}
              </span>
              . Hogwarts, dormitórios e <span className="font-mono-num text-[#f3ede2]">(0, 0, 0)</span> são bloqueados automaticamente.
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
              Histórico &amp; Desfazer
            </button>
          </div>
        </div>

        {/* Sanctuary / Legacy Context Banner */}
        {isSanctuary ? (
          <div className="border border-[#F5D276]/55 bg-[#231112] px-4 py-3.5 flex items-start gap-3">
            <Info className="h-5 w-5 text-[#F5D276] shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <h3 className="font-display text-sm font-bold tracking-[0.06em] uppercase text-[#F5D276]">
                Modo Sala Precisa ativo
              </h3>
              <p className="text-xs sm:text-[13px] text-[#e5dccf] leading-relaxed">
                As 4 âncoras de interior (
                <code className="font-mono-num text-[#F5D276]">default</code>,{' '}
                <code className="font-mono-num text-[#F5D276]">cottage_entry</code>,{' '}
                <code className="font-mono-num text-[#F5D276]">hogsmeade_home</code> e{' '}
                <code className="font-mono-num text-[#F5D276]">manor_prestige</code>) servem apenas como{' '}
                <strong>fallback legado</strong> (caso volte para{' '}
                <code className="font-mono-num text-[#f3ede2]">interiorMode: &apos;legacy&apos;</code>). O foco operacional agora é a{' '}
                <strong>saída exterior</strong> e as{' '}
                <strong>portas reais de entrada/saída de cada lote nos vilarejos</strong>.
              </p>
            </div>
          </div>
        ) : (
          <div className="border border-amber-400/45 bg-amber-950/35 px-4 py-3 flex items-start gap-3">
            <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-100 leading-relaxed">
              <strong>Modo legado ativo (interiorMode: legacy).</strong> As 4 âncoras de interior estão em uso direto neste momento.
            </p>
          </div>
        )}

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
          <div className="border border-[#D89B35]/35 bg-[#1d1414] px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.1em] text-[#D89B35]">Modo interior</div>
            <div className="font-display text-base font-bold text-[#F5D276] mt-0.5">
              {isSanctuary ? 'Sala Precisa' : 'Legado'}
            </div>
          </div>
          <div className="border border-emerald-400/35 bg-[#101814] px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.1em] text-emerald-300">Portas de lotes</div>
            <div className="font-mono-num text-lg font-bold text-emerald-200">
              {lotsDoorsConfigured} / {lotsTotal}
            </div>
          </div>
          <div className="border border-sky-400/30 bg-[#10151b] px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.1em] text-sky-300">Vilas verificadas</div>
            <div className="font-mono-num text-lg font-bold text-sky-200">
              {villagesConfigured} / {villagesTotal}
            </div>
          </div>
          <div className="border border-[#D89B35]/25 bg-[#140f0f] px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.1em] text-[#c2b6aa]">
              {isSanctuary ? 'Âncoras (fallback)' : 'Âncoras configuradas'}
            </div>
            <div className="font-mono-num text-lg font-bold text-[#f3ede2]">
              {anchorsConfigured} / {anchorsTotal}
            </div>
          </div>
        </div>
      </ArcaneFrame>

      {/* Loading State */}
      {loading && !data ? (
        <div className="border border-[#D89B35]/20 bg-[#141010] p-8 text-center text-sm text-[#c2b6aa]">
          Carregando coordenadas de moradias…
        </div>
      ) : (
        <>
          {/* Villages & Lot Doors Section */}
          <section className="border border-[#D89B35]/40 bg-[#141010]">
            <button
              type="button"
              onClick={() => setVillagesOpen((v) => !v)}
              className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-3 bg-[#1c1313] hover:bg-[#241818] transition-colors cursor-pointer text-left"
              aria-expanded={villagesOpen}
            >
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                {villagesOpen ? (
                  <ChevronDown className="h-4 w-4 text-[#F5D276] shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[#F5D276] shrink-0" />
                )}
                <DoorOpen className="h-4 w-4 text-[#F5D276] shrink-0" />
                <span className="font-display text-base font-bold tracking-[0.1em] uppercase text-[#F5D276]">
                  Vilas Externas &amp; Portas dos Lotes ({villagesTotal})
                </span>
                <span className="font-mono-num text-[11px] px-2 py-0.5 border border-emerald-400/40 bg-emerald-950/40 text-emerald-200">
                  {lotsDoorsConfigured}/{lotsTotal} portas verified
                </span>
                <span className="font-mono-num text-[11px] px-2 py-0.5 border border-[#D89B35]/35 bg-[#0A0808] text-[#c2b6aa]">
                  {villagesConfigured}/{villagesTotal} vilas
                </span>
              </div>
              <span className="text-xs text-[#96877a]">
                {data?.villagesFile || 'viccs-housing-villages.json'} · clique para{' '}
                {villagesOpen ? 'recolher' : 'expandir'}
              </span>
            </button>

            {villagesOpen && (
              <div className="p-4 sm:p-5 border-t border-[#D89B35]/20 space-y-5">
                {!data?.villagesAvailable ? (
                  <div className="border border-[#D89B35]/20 bg-[#0d0a0a] p-5 text-sm text-[#96877a]">
                    Arquivo{' '}
                    <code className="font-mono-num text-[#c2b6aa]">
                      {data?.villagesFile || 'viccs-housing-villages.json'}
                    </code>{' '}
                    não encontrado em <code className="font-mono-num text-[#c2b6aa]">server/data/</code>. Quando ele existir, as vilas e seus lotes aparecerão aqui automaticamente.
                  </div>
                ) : data.villages.length === 0 ? (
                  <div className="border border-[#D89B35]/20 bg-[#0d0a0a] p-5 text-sm text-[#96877a]">
                    Nenhuma vila registrada em <code className="font-mono-num text-[#c2b6aa]">{data.villagesFile}</code>.
                  </div>
                ) : (
                  <>
                    {/* Village Selector Strip */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-2">
                      {data.villages.map((village) => {
                        const active = selectedVillage?.id === village.id;
                        const vLots = village.lots || [];
                        const doorsDone =
                          village.lotsDoorsConfiguredCount ??
                          vLots.filter((l) => l.doorConfigured).length;
                        const isVerified = village.configured && village.coordsStatus === 'verified';

                        return (
                          <button
                            key={village.id}
                            type="button"
                            onClick={() => setSelectedVillageId(village.id)}
                            className={`text-left px-3 py-2.5 border transition-colors cursor-pointer min-w-0 ${
                              active
                                ? 'border-[#F5D276] bg-[#2B080A]'
                                : 'border-[#D89B35]/25 bg-[#100c0c] hover:border-[#D89B35]/55 hover:bg-[#191212]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 min-w-0">
                              <span className="font-display text-xs font-bold text-[#f3ede2] truncate">
                                {village.pdfNumber !== null ? `#${village.pdfNumber} ` : ''}
                                {village.label}
                              </span>
                              <span
                                className={`h-2 w-2 rounded-full shrink-0 ${
                                  isVerified ? 'bg-emerald-400' : 'bg-amber-400/80'
                                }`}
                                title={village.coordsStatus || 'pending_capture'}
                              />
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-1 text-[10px] font-mono-num text-[#96877a]">
                              <span>
                                {doorsDone}/{village.lotsCount} porta(s)
                              </span>
                              <span className={isVerified ? 'text-emerald-300' : 'text-amber-300/90'}>
                                {village.coordsStatus || 'pending_capture'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Selected Village Details + Lot Doors Panel */}
                    {selectedVillage && (() => {
                      const vDraft = villageDrafts[selectedVillage.id] || villageToDraft(selectedVillage);
                      const vValidation = validateDraft(vDraft, bounds);
                      const vDirty = isDirtyVillage(selectedVillage, vValidation);
                      const vBusy = busyKey === `village:${selectedVillage.id}`;
                      const vPasteErr = pasteErrors[`village:${selectedVillage.id}`];
                      const vUndoEntry = lastUndoByTarget[`village:${selectedVillage.id}`];
                      const vVerified =
                        selectedVillage.configured && selectedVillage.coordsStatus === 'verified';

                      return (
                        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
                          {/* Village Reference Position */}
                          <article className="xl:col-span-5 border border-[#D89B35]/35 bg-[#110d0d] p-4 space-y-3 min-w-0">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <MapPin className="h-4 w-4 text-[#D89B35] shrink-0" />
                                  {selectedVillage.pdfNumber !== null && (
                                    <span className="font-mono-num text-[10px] px-1.5 py-0.5 border border-[#D89B35]/35 bg-[#2B080A] text-[#F5D276]">
                                      #{selectedVillage.pdfNumber}
                                    </span>
                                  )}
                                  <h4 className="font-display text-sm font-bold text-[#f3ede2] tracking-[0.04em]">
                                    {selectedVillage.label}
                                  </h4>
                                </div>
                                <p className="font-mono-num text-[11px] text-[#96877a] mt-1 break-all">
                                  {selectedVillage.id} · {selectedVillage.lotsCount} lote(s)
                                  {selectedVillage.candidateHlHamlet
                                    ? ` · ${selectedVillage.candidateHlHamlet}`
                                    : ''}
                                </p>
                                {selectedVillage.regionLabel && (
                                  <p className="text-[11px] text-[#c2b6aa] mt-1">
                                    {selectedVillage.regionLabel}
                                  </p>
                                )}
                              </div>

                              {vVerified ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-emerald-400/60 bg-emerald-950/50 text-emerald-200 text-[10px] font-display font-bold uppercase tracking-[0.08em] whitespace-nowrap">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Verified
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-amber-400/50 bg-amber-950/45 text-amber-200 text-[10px] font-display uppercase tracking-[0.08em] whitespace-nowrap">
                                  {selectedVillage.coordsStatus || 'pending_capture'}
                                </span>
                              )}
                            </div>

                            <div className="bg-[#0b0808] border border-[#D89B35]/18 p-2 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <div className="relative flex-1 min-w-[170px]">
                                  <ClipboardPaste className="h-3.5 w-3.5 text-[#D89B35] absolute left-2.5 top-1/2 -translate-y-1/2" />
                                  <input
                                    type="text"
                                    disabled={!user.canWrite || vBusy}
                                    value={vDraft.pasteRaw}
                                    onChange={(e) => {
                                      setPasteErrors((prev) => ({
                                        ...prev,
                                        [`village:${selectedVillage.id}`]: null,
                                      }));
                                      updateVillageDraft(selectedVillage.id, {
                                        pasteRaw: e.target.value,
                                      });
                                    }}
                                    onPaste={(e) => {
                                      const pasted = e.clipboardData.getData('text');
                                      if (pasted && parseSmartCoords(pasted).ok) {
                                        e.preventDefault();
                                        applyPasteToTarget('village', selectedVillage.id, pasted);
                                      }
                                    }}
                                    placeholder="Colar /coords ou JSON {x,y,z,yaw}"
                                    className="w-full bg-[#0A0808] border border-[#D89B35]/25 pl-8 pr-2 py-1 font-mono-num text-[11px] text-[#f3ede2] placeholder-[#96877a] focus:border-[#F5D276] disabled:opacity-50"
                                  />
                                </div>
                                <button
                                  type="button"
                                  disabled={!user.canWrite || !vDraft.pasteRaw.trim() || vBusy}
                                  onClick={() => applyPasteToTarget('village', selectedVillage.id)}
                                  className="btn-secondary py-1 px-2.5 text-[10px] whitespace-nowrap disabled:opacity-40"
                                >
                                  Colar
                                </button>
                              </div>
                              {vPasteErr && <p className="text-[11px] text-red-300">{vPasteErr}</p>}
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              <label className="flex flex-col gap-1 min-w-0">
                                <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">X</span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  disabled={!user.canWrite || vBusy}
                                  value={vDraft.x}
                                  placeholder="—"
                                  onChange={(e) =>
                                    updateVillageDraft(selectedVillage.id, { x: e.target.value })
                                  }
                                  className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/30 px-2 py-1 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                                />
                              </label>
                              <label className="flex flex-col gap-1 min-w-0">
                                <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">Y</span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  disabled={!user.canWrite || vBusy}
                                  value={vDraft.y}
                                  placeholder="—"
                                  onChange={(e) =>
                                    updateVillageDraft(selectedVillage.id, { y: e.target.value })
                                  }
                                  className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/30 px-2 py-1 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                                />
                              </label>
                              <label className="flex flex-col gap-1 min-w-0">
                                <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">Z</span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  disabled={!user.canWrite || vBusy}
                                  value={vDraft.z}
                                  placeholder="—"
                                  onChange={(e) =>
                                    updateVillageDraft(selectedVillage.id, { z: e.target.value })
                                  }
                                  className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/30 px-2 py-1 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                                />
                              </label>
                              <label className="flex flex-col gap-1 min-w-0">
                                <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">Yaw</span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  disabled={!user.canWrite || vBusy}
                                  value={vDraft.yaw}
                                  placeholder="0"
                                  onChange={(e) =>
                                    updateVillageDraft(selectedVillage.id, { yaw: e.target.value })
                                  }
                                  className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/30 px-2 py-1 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                                />
                              </label>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <label className="flex flex-col gap-1 min-w-0">
                                <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#c2b6aa]">areaId</span>
                                <input
                                  type="text"
                                  disabled={!user.canWrite || vBusy}
                                  value={vDraft.areaId}
                                  onChange={(e) =>
                                    updateVillageDraft(selectedVillage.id, { areaId: e.target.value })
                                  }
                                  className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/20 px-2 py-1 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                                />
                              </label>
                              <label className="flex flex-col gap-1 min-w-0">
                                <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#c2b6aa]">regionId</span>
                                <input
                                  type="text"
                                  disabled={!user.canWrite || vBusy}
                                  value={vDraft.regionId}
                                  placeholder="opcional"
                                  onChange={(e) =>
                                    updateVillageDraft(selectedVillage.id, { regionId: e.target.value })
                                  }
                                  className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/20 px-2 py-1 font-mono-num text-xs text-[#f3ede2] placeholder-[#6e6157] focus:border-[#F5D276] disabled:opacity-60"
                                />
                              </label>
                            </div>

                            {!vValidation.valid &&
                              (vDraft.x.trim() ||
                                vDraft.y.trim() ||
                                vDraft.z.trim() ||
                                selectedVillage.configured) && (
                                <div className="flex items-start gap-2 text-xs text-red-200 bg-red-950/45 border border-red-500/45 px-2.5 py-1.5">
                                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-red-300" />
                                  <span>{vValidation.error}</span>
                                </div>
                              )}
                            {vValidation.valid && vValidation.warnings.length > 0 && (
                              <div className="flex items-start gap-2 text-xs text-amber-200 bg-amber-950/40 border border-amber-400/45 px-2.5 py-1.5">
                                <Sparkles className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-300" />
                                <span>{vValidation.warnings.join(' ')}</span>
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                maxLength={240}
                                disabled={!user.canWrite || vBusy}
                                value={vDraft.reason}
                                onChange={(e) =>
                                  updateVillageDraft(selectedVillage.id, { reason: e.target.value })
                                }
                                placeholder="Motivo opcional…"
                                className="flex-1 min-w-[130px] bg-[#0A0808] border border-[#D89B35]/20 px-2 py-1.5 text-xs text-[#f3ede2] placeholder-[#96877a] focus:border-[#D89B35] disabled:opacity-50"
                              />
                              {vUndoEntry && user.canWrite && (
                                <button
                                  type="button"
                                  disabled={undoingId === vUndoEntry.id}
                                  onClick={() =>
                                    void handleUndo(vUndoEntry, `village:${selectedVillage.id}`)
                                  }
                                  className="inline-flex items-center gap-1 border border-amber-400/50 bg-amber-950/40 hover:bg-amber-950/70 text-amber-200 px-2.5 py-1.5 text-[10px] font-display font-bold uppercase tracking-[0.08em] cursor-pointer whitespace-nowrap disabled:opacity-40"
                                >
                                  <Undo2 className="h-3 w-3" />
                                  {undoingId === vUndoEntry.id ? 'Desfazendo…' : 'Desfazer'}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={
                                  !user.canWrite ||
                                  !vValidation.valid ||
                                  (!vDirty && vVerified) ||
                                  vBusy
                                }
                                onClick={() => void handleSaveVillage(selectedVillage)}
                                className="inline-flex items-center gap-1.5 border border-[#F5D276]/80 bg-[#2B080A] hover:bg-[#3e0d10] text-[#F5D276] px-3 py-1.5 text-[10px] font-display font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <Save className="h-3.5 w-3.5" />
                                {vBusy ? 'Salvando…' : 'Salvar vila'}
                              </button>
                            </div>
                          </article>

                          {/* Selected Village Lots & Doors Panel */}
                          <div className="xl:col-span-7 border border-[#D89B35]/35 bg-[#110d0d] p-4 space-y-3 min-w-0">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D89B35]/20 pb-2.5">
                              <div className="flex items-center gap-2 min-w-0">
                                <DoorOpen className="h-4 w-4 text-[#F5D276] shrink-0" />
                                <h4 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-[#F5D276]">
                                  Portas dos Lotes — {selectedVillage.label}
                                </h4>
                              </div>
                              <span className="font-mono-num text-[11px] text-[#c2b6aa]">
                                {selectedVillageLots.filter((l) => l.doorConfigured).length} /{' '}
                                {selectedVillageLots.length} portas configuradas
                              </span>
                            </div>

                            {selectedVillageLots.length === 0 ? (
                              <div className="border border-[#D89B35]/20 bg-[#0d0a0a] p-4 text-xs text-[#96877a]">
                                Esta vila ainda não possui lotes registrados em{' '}
                                <code className="font-mono-num text-[#c2b6aa]">
                                  {data.villagesFile}
                                </code>
                                .
                              </div>
                            ) : (
                              <div className="space-y-3">
                                {selectedVillageLots.map((lot) => {
                                  const lKey = lotDraftKey(selectedVillage.id, lot.id);
                                  const targetKey = `lot:${lKey}`;
                                  const draft = lotDrafts[lKey] || lotToDraft(lot, selectedVillage);
                                  const validation = validateDraft(draft, bounds);
                                  const dirty = isDirtyLot(lot, validation);
                                  const isBusy = busyKey === targetKey;
                                  const pasteErr = pasteErrors[targetKey];
                                  const undoEntry = lastUndoByTarget[targetKey];
                                  const feedback = lotFeedback[targetKey];
                                  const isVerified =
                                    lot.doorConfigured && lot.coordsStatus === 'verified';

                                  return (
                                    <article
                                      key={lot.id}
                                      className={`border p-3.5 space-y-2.5 min-w-0 ${
                                        isVerified
                                          ? 'border-emerald-500/40 bg-[#101613]'
                                          : 'border-[#D89B35]/22 bg-[#0d0a0a]'
                                      }`}
                                    >
                                      <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div className="min-w-0 flex-1">
                                          <div className="flex flex-wrap items-center gap-2">
                                            <h5 className="font-display text-xs font-bold text-[#f3ede2] tracking-[0.04em]">
                                              {lot.label}
                                            </h5>
                                            {lot.tierId && (
                                              <span className="font-mono-num text-[10px] px-1.5 py-0.5 border border-[#D89B35]/30 bg-[#1b1212] text-[#D89B35]">
                                                {lot.tierId}
                                              </span>
                                            )}
                                            {lot.maxProps !== null && (
                                              <span className="font-mono-num text-[10px] text-[#96877a]">
                                                {lot.maxProps} props
                                              </span>
                                            )}
                                          </div>
                                          <p className="font-mono-num text-[10px] text-[#96877a] mt-0.5 break-all">
                                            {lot.id}
                                          </p>
                                        </div>

                                        {isVerified ? (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-emerald-400/60 bg-emerald-950/50 text-emerald-200 text-[10px] font-display font-bold uppercase tracking-[0.08em] whitespace-nowrap">
                                            <CheckCircle2 className="h-3 w-3" />
                                            Porta verified
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-amber-400/50 bg-amber-950/45 text-amber-200 text-[10px] font-display uppercase tracking-[0.08em] whitespace-nowrap">
                                            {lot.coordsStatus || 'pending_capture'}
                                          </span>
                                        )}
                                      </div>

                                      {/* Smart Paste */}
                                      <div className="flex flex-wrap items-center gap-2">
                                        <div className="relative flex-1 min-w-[180px]">
                                          <ClipboardPaste className="h-3.5 w-3.5 text-[#D89B35] absolute left-2.5 top-1/2 -translate-y-1/2" />
                                          <input
                                            type="text"
                                            disabled={!user.canWrite || isBusy}
                                            value={draft.pasteRaw}
                                            onChange={(e) => {
                                              setPasteErrors((prev) => ({ ...prev, [targetKey]: null }));
                                              updateLotDraft(lKey, { pasteRaw: e.target.value });
                                            }}
                                            onPaste={(e) => {
                                              const pasted = e.clipboardData.getData('text');
                                              if (pasted && parseSmartCoords(pasted).ok) {
                                                e.preventDefault();
                                                applyPasteToTarget('lot', lKey, pasted);
                                              }
                                            }}
                                            placeholder="Colar /coords da porta ou JSON {x,y,z,yaw}"
                                            className="w-full bg-[#0A0808] border border-[#D89B35]/25 pl-8 pr-2 py-1 font-mono-num text-[11px] text-[#f3ede2] placeholder-[#96877a] focus:border-[#F5D276] disabled:opacity-50"
                                          />
                                        </div>
                                        <button
                                          type="button"
                                          disabled={!user.canWrite || !draft.pasteRaw.trim() || isBusy}
                                          onClick={() => applyPasteToTarget('lot', lKey)}
                                          className="btn-secondary py-1 px-2 text-[10px] whitespace-nowrap disabled:opacity-40"
                                        >
                                          Colar
                                        </button>
                                      </div>
                                      {pasteErr && <p className="text-[11px] text-red-300">{pasteErr}</p>}

                                      {/* Door Coords */}
                                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                        <label className="flex flex-col gap-1 min-w-0">
                                          <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">
                                            Door X
                                          </span>
                                          <input
                                            type="text"
                                            inputMode="decimal"
                                            disabled={!user.canWrite || isBusy}
                                            value={draft.x}
                                            placeholder="—"
                                            onChange={(e) => updateLotDraft(lKey, { x: e.target.value })}
                                            className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/30 px-2 py-1 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                                          />
                                        </label>
                                        <label className="flex flex-col gap-1 min-w-0">
                                          <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">
                                            Door Y
                                          </span>
                                          <input
                                            type="text"
                                            inputMode="decimal"
                                            disabled={!user.canWrite || isBusy}
                                            value={draft.y}
                                            placeholder="—"
                                            onChange={(e) => updateLotDraft(lKey, { y: e.target.value })}
                                            className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/30 px-2 py-1 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                                          />
                                        </label>
                                        <label className="flex flex-col gap-1 min-w-0">
                                          <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">
                                            Door Z
                                          </span>
                                          <input
                                            type="text"
                                            inputMode="decimal"
                                            disabled={!user.canWrite || isBusy}
                                            value={draft.z}
                                            placeholder="—"
                                            onChange={(e) => updateLotDraft(lKey, { z: e.target.value })}
                                            className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/30 px-2 py-1 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                                          />
                                        </label>
                                        <label className="flex flex-col gap-1 min-w-0">
                                          <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#D89B35]">
                                            Yaw
                                          </span>
                                          <input
                                            type="text"
                                            inputMode="decimal"
                                            disabled={!user.canWrite || isBusy}
                                            value={draft.yaw}
                                            placeholder="0"
                                            onChange={(e) => updateLotDraft(lKey, { yaw: e.target.value })}
                                            className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/30 px-2 py-1 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                                          />
                                        </label>
                                      </div>

                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        <label className="flex flex-col gap-1 min-w-0">
                                          <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#c2b6aa]">
                                            areaId
                                          </span>
                                          <input
                                            type="text"
                                            disabled={!user.canWrite || isBusy}
                                            value={draft.areaId}
                                            onChange={(e) => updateLotDraft(lKey, { areaId: e.target.value })}
                                            className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/20 px-2 py-1 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                                          />
                                        </label>
                                        <label className="flex flex-col gap-1 min-w-0">
                                          <span className="text-[10px] font-display uppercase tracking-[0.1em] text-[#c2b6aa]">
                                            regionId
                                          </span>
                                          <input
                                            type="text"
                                            disabled={!user.canWrite || isBusy}
                                            value={draft.regionId}
                                            placeholder="opcional"
                                            onChange={(e) => updateLotDraft(lKey, { regionId: e.target.value })}
                                            className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/20 px-2 py-1 font-mono-num text-xs text-[#f3ede2] placeholder-[#6e6157] focus:border-[#F5D276] disabled:opacity-60"
                                          />
                                        </label>
                                      </div>

                                      {!validation.valid &&
                                        (draft.x.trim() || draft.y.trim() || draft.z.trim() || lot.doorConfigured) && (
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
                                      {feedback && (
                                        <div
                                          className={`flex items-center gap-1.5 text-[11px] px-2.5 py-1 border ${
                                            feedback.type === 'ok'
                                              ? 'border-emerald-400/45 bg-emerald-950/40 text-emerald-200'
                                              : 'border-red-400/45 bg-red-950/40 text-red-200'
                                          }`}
                                        >
                                          {feedback.type === 'ok' ? (
                                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                          ) : (
                                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                          )}
                                          <span>{feedback.text}</span>
                                        </div>
                                      )}

                                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                        <input
                                          type="text"
                                          maxLength={240}
                                          disabled={!user.canWrite || isBusy}
                                          value={draft.reason}
                                          onChange={(e) => updateLotDraft(lKey, { reason: e.target.value })}
                                          placeholder="Motivo opcional…"
                                          className="flex-1 min-w-[120px] bg-[#0A0808] border border-[#D89B35]/20 px-2 py-1 text-xs text-[#f3ede2] placeholder-[#96877a] focus:border-[#D89B35] disabled:opacity-50"
                                        />
                                        {undoEntry && user.canWrite && (
                                          <button
                                            type="button"
                                            disabled={undoingId === undoEntry.id || isBusy}
                                            onClick={() => void handleUndo(undoEntry, targetKey)}
                                            className="inline-flex items-center gap-1 border border-amber-400/50 bg-amber-950/40 hover:bg-amber-950/70 text-amber-200 px-2.5 py-1 text-[10px] font-display font-bold uppercase tracking-[0.08em] cursor-pointer whitespace-nowrap disabled:opacity-40"
                                          >
                                            <Undo2 className="h-3 w-3" />
                                            {undoingId === undoEntry.id ? 'Desfazendo…' : 'Desfazer'}
                                          </button>
                                        )}
                                        {lot.configured && user.canWrite && (
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => void handleClearLotDoor(selectedVillage, lot)}
                                            className="inline-flex items-center gap-1 border border-red-400/45 bg-red-950/35 hover:bg-red-950/65 text-red-200 px-2.5 py-1 text-[10px] font-display font-bold uppercase tracking-[0.08em] cursor-pointer whitespace-nowrap disabled:opacity-40"
                                          >
                                            <Trash2 className="h-3 w-3" />
                                            Limpar
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          disabled={!user.canWrite || !validation.valid || (!dirty && isVerified) || isBusy}
                                          onClick={() => void handleSaveLotDoor(selectedVillage, lot)}
                                          className="inline-flex items-center gap-1.5 border border-[#F5D276]/80 bg-[#2B080A] hover:bg-[#3e0d10] text-[#F5D276] px-3 py-1 text-[10px] font-display font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                                        >
                                          <Save className="h-3.5 w-3.5" />
                                          {isBusy ? 'Salvando…' : 'Salvar porta'}
                                        </button>
                                      </div>
                                    </article>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>
            )}
          </section>

          {/* Anchors Grid */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#D89B35]/30 pb-2">
              <div className="flex flex-wrap items-center gap-2">
                <Home className="h-4 w-4 text-[#F5D276]" />
                <h3 className="font-display text-base font-bold tracking-[0.12em] uppercase text-[#F5D276]">
                  Âncoras de Instância &amp; Tiers
                </h3>
                <span className="font-mono-num text-xs text-[#D89B35] border border-[#D89B35]/35 bg-[#2B080A] px-1.5 py-0.5">
                  {data?.anchors.length ?? 0}
                </span>
                {isSanctuary && (
                  <span className="text-[11px] text-[#c2b6aa]">
                    · <strong className="text-[#F5D276]">Saída Exterior</strong> ativa · 4 interiores em fallback legado
                  </span>
                )}
              </div>
              <p className="text-xs text-[#96877a]">
                Capture in-game com{' '}
                <code className="font-mono-num text-[#F5D276]">/housinganchor &lt;key&gt;</code> ou cole a saída de{' '}
                <code className="font-mono-num text-[#c2b6aa]">/coords</code>.
              </p>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {(data?.anchors || []).map((anchor) => {
                const draft = anchorDrafts[anchor.key] || anchorToDraft(anchor);
                const validation = validateDraft(draft, bounds);
                const dirty = isDirtyAnchor(anchor, validation);
                const isBusy = busyKey === `anchor:${anchor.key}`;
                const pasteErr = pasteErrors[`anchor:${anchor.key}`];
                const isLegacyFallback = isSanctuary && LEGACY_INTERIOR_KEYS.has(anchor.key);
                const isActiveExterior = isSanctuary && anchor.key === 'exterior';

                return (
                  <article
                    key={anchor.key}
                    className={`border p-4 flex flex-col gap-3.5 transition-colors min-w-0 ${
                      isActiveExterior
                        ? 'border-[#F5D276]/75 bg-[#201313]'
                        : isLegacyFallback
                          ? 'border-[#D89B35]/25 bg-[#120e0e] opacity-95'
                          : anchor.configured
                            ? 'border-[#D89B35]/65 bg-[#1b1212]'
                            : 'border-amber-500/40 bg-[#16100e]'
                    }`}
                  >
                    {/* Card Header */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-display text-base font-bold text-[#f3ede2] tracking-[0.04em] leading-snug">
                            {anchor.label}
                          </h4>
                          {isActiveExterior && (
                            <span className="px-2 py-0.5 border border-[#F5D276]/60 bg-[#2B080A] text-[#F5D276] text-[9px] font-display font-bold uppercase tracking-[0.08em]">
                              Foco ativo · Saída
                            </span>
                          )}
                          {isLegacyFallback && (
                            <span className="px-2 py-0.5 border border-[#96877a]/45 bg-[#1a1515] text-[#c2b6aa] text-[9px] font-display uppercase tracking-[0.08em]">
                              Fallback legado
                            </span>
                          )}
                        </div>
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
                              setPasteErrors((prev) => ({
                                ...prev,
                                [`anchor:${anchor.key}`]: null,
                              }));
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
                      {pasteErr && <p className="text-[11px] text-red-300">{pasteErr}</p>}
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
                    {!validation.valid &&
                      (draft.x.trim() ||
                        draft.y.trim() ||
                        draft.z.trim() ||
                        dirty ||
                        anchor.configured) && (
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
