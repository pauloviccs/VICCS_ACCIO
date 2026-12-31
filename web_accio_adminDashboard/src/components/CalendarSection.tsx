import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CloudSun,
  History,
  Leaf,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldBan,
  Snowflake,
  Sparkles,
  Sun,
  Undo2,
  X,
  Zap,
} from 'lucide-react';
import { ArcaneFrame } from './ArcaneOrnaments';

export type CalendarSeasonKey = 'spring' | 'summer' | 'autumn' | 'winter';
export type CalendarDecorKey = 'game' | 'none' | 'halloween' | 'christmas';
export type CalendarSeasonSelect = 'auto' | CalendarSeasonKey;
export type CalendarDecorSelect = 'auto' | CalendarDecorKey;

export interface SeasonMultipliers {
  herbology: number;
  mining: number;
  woodcutting: number;
  shopPrice: number;
  classXp: number;
  questXp: number;
  rareDropChanceBonus: number;
}

export interface CalendarEventItem {
  id: string;
  name: string;
  enabled: boolean;
  month: number;
  decor: CalendarDecorKey;
  xpBonus: number;
}

export interface CalendarConfig {
  seasonLabel: string;
  startYear: number;
  startMonth: number;
  endYear: number;
  endMonth: number;
  daysPerMonth: number;
  timeScale: number;
  season: CalendarSeasonSelect;
  decor: CalendarDecorSelect;
  crystalAllowed: false;
  weatherBySeason: Record<CalendarSeasonKey, string>;
  multipliers: Record<CalendarSeasonKey, SeasonMultipliers>;
  events: CalendarEventItem[];
}

export interface CalendarActorInfo {
  discordId?: string;
  username?: string;
  role?: string;
}

export interface CalendarHistoryEntry {
  id: string;
  timestamp: string;
  resource?: string;
  path?: string;
  label: string;
  action: string;
  actor: CalendarActorInfo;
  reason?: string;
  diff?: {
    valueChanged?: boolean;
    from?: string;
    to?: string;
    fields?: string[];
  };
  undoneHistoryId?: string;
}

interface CalendarResponse {
  baseline: CalendarConfig;
  current: CalendarConfig;
  overrideExists: boolean;
  hotReloadSeconds: number;
  seasons: CalendarSeasonKey[];
  decors: CalendarDecorKey[];
  crystalAllowed: false;
  updatedAt?: string | null;
  updatedBy?: CalendarActorInfo | null;
  overrideFile?: string;
  historyEntry?: CalendarHistoryEntry | null;
  unchanged?: boolean;
}

interface CalendarSectionProps {
  token: string;
  user: { role?: string; email?: string; name?: string } | null;
  onNotify: (kind: 'success' | 'error' | 'info', text: string) => void;
}

const SEASON_ORDER: CalendarSeasonKey[] = ['spring', 'summer', 'autumn', 'winter'];
const DECOR_OPTIONS: CalendarDecorKey[] = ['game', 'none', 'halloween', 'christmas'];

const SEASON_META: Record<
  CalendarSeasonKey,
  { label: string; accent: string; border: string; bg: string; icon: React.ReactNode }
> = {
  spring: {
    label: 'Primavera',
    accent: 'text-emerald-200',
    border: 'border-emerald-400/35',
    bg: 'bg-[#101914]',
    icon: <Leaf className="h-4 w-4 text-emerald-300" />,
  },
  summer: {
    label: 'Verão',
    accent: 'text-amber-200',
    border: 'border-amber-400/35',
    bg: 'bg-[#1c150c]',
    icon: <Sun className="h-4 w-4 text-amber-300" />,
  },
  autumn: {
    label: 'Outono',
    accent: 'text-orange-200',
    border: 'border-orange-400/35',
    bg: 'bg-[#1d120c]',
    icon: <CloudSun className="h-4 w-4 text-orange-300" />,
  },
  winter: {
    label: 'Inverno',
    accent: 'text-sky-200',
    border: 'border-sky-400/35',
    bg: 'bg-[#0f161f]',
    icon: <Snowflake className="h-4 w-4 text-sky-300" />,
  },
};

const DECOR_LABELS: Record<CalendarDecorSelect, string> = {
  auto: 'Automático (por data/evento)',
  game: 'Padrão do jogo',
  none: 'Nenhuma',
  halloween: 'Halloween',
  christmas: 'Natal',
};

const MULTIPLIER_FIELDS: Array<{
  key: keyof SeasonMultipliers;
  label: string;
  min: number;
  max: number;
  step: number;
  suffix: string;
}> = [
  { key: 'herbology', label: 'Herbologia', min: 0.5, max: 2.5, step: 0.05, suffix: 'x' },
  { key: 'mining', label: 'Mineração', min: 0.5, max: 2.5, step: 0.05, suffix: 'x' },
  { key: 'woodcutting', label: 'Lenha', min: 0.5, max: 2.5, step: 0.05, suffix: 'x' },
  { key: 'shopPrice', label: 'Preço Lojas', min: 0.5, max: 2.5, step: 0.05, suffix: 'x' },
  { key: 'classXp', label: 'XP Aulas', min: 0.5, max: 2.5, step: 0.05, suffix: 'x' },
  { key: 'questXp', label: 'XP Quests', min: 0.5, max: 2.5, step: 0.05, suffix: 'x' },
  { key: 'rareDropChanceBonus', label: 'Bônus Raro', min: 0, max: 0.5, step: 0.01, suffix: 'prob.' },
];

const WEATHER_PRESETS = ['clear', 'sunny', 'overcast', 'rain', 'fog', 'storm', 'snow', 'blizzard'];
const WEATHER_LABELS: Record<string, string> = {
  clear: 'Céu limpo',
  sunny: 'Ensolarado',
  overcast: 'Nublado',
  rain: 'Chuva',
  fog: 'Neblina',
  storm: 'Tempestade',
  snow: 'Neve',
  blizzard: 'Nevasca',
};

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const MONTH_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

const ACTION_LABELS: Record<string, string> = {
  update: 'Ajuste salvo',
  reset: 'Restaurado ao padrão',
  undo: 'Desfeito',
};

const WEATHER_RE = /^[A-Za-z0-9_-]{1,40}$/;

function cloneConfig(cfg: CalendarConfig): CalendarConfig {
  return JSON.parse(JSON.stringify(cfg)) as CalendarConfig;
}

function formatPeriod(cfg: CalendarConfig): string {
  const sm = MONTH_SHORT[(cfg.startMonth - 1 + 12) % 12] || `M${cfg.startMonth}`;
  const em = MONTH_SHORT[(cfg.endMonth - 1 + 12) % 12] || `M${cfg.endMonth}`;
  return `${sm} ${cfg.startYear} → ${em} ${cfg.endYear}`;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function validateDraft(cfg: CalendarConfig): string | null {
  if (!Number.isInteger(cfg.daysPerMonth) || cfg.daysPerMonth < 1 || cfg.daysPerMonth > 31) {
    return 'Duração do mês (daysPerMonth) deve ser um número inteiro entre 1 e 31.';
  }
  if (!Number.isFinite(cfg.timeScale) || cfg.timeScale < 0 || cfg.timeScale > 60) {
    return 'Escala de tempo (timeScale) deve estar entre 0 e 60.';
  }
  for (const season of SEASON_ORDER) {
    const weather = (cfg.weatherBySeason[season] || '').trim();
    if (!WEATHER_RE.test(weather)) {
      return `Clima inválido em ${SEASON_META[season].label}: use letras, números, "_" ou "-" (1 a 40 caracteres).`;
    }
    const mult = cfg.multipliers[season];
    for (const field of MULTIPLIER_FIELDS) {
      const val = mult[field.key];
      if (!Number.isFinite(val) || val < field.min || val > field.max) {
        return `${field.label} (${SEASON_META[season].label}) deve estar entre ${field.min} e ${field.max}.`;
      }
    }
  }
  for (const ev of cfg.events) {
    if (!ev.name.trim()) return `Informe um nome válido para o evento "${ev.id}".`;
    if (!Number.isInteger(ev.month) || ev.month < 1 || ev.month > 12) {
      return `Mês inválido para o evento "${ev.name}" (1 a 12).`;
    }
    if (!Number.isFinite(ev.xpBonus) || ev.xpBonus < 0.5 || ev.xpBonus > 2.5) {
      return `Bônus de XP do evento "${ev.name}" deve estar entre 0.5 e 2.5.`;
    }
  }
  return null;
}

async function calendarRequest<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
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
    throw new Error(String((data as { error?: string }).error || `Erro HTTP ${res.status}`));
  }
  return data as T;
}

const calendarApi = {
  get(token: string) {
    return calendarRequest<CalendarResponse>('/api/calendar', token);
  },
  update(token: string, patch: Partial<CalendarConfig>, reason: string) {
    return calendarRequest<CalendarResponse>('/api/calendar', token, {
      method: 'PUT',
      body: JSON.stringify({ patch, reason }),
    });
  },
  reset(token: string, reason: string) {
    return calendarRequest<CalendarResponse>('/api/calendar/reset', token, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },
  history(token: string, limit = 80) {
    return calendarRequest<{ history: CalendarHistoryEntry[] }>(
      `/api/calendar/history?limit=${limit}`,
      token,
    );
  },
  undo(token: string, historyId: string, reason = '') {
    return calendarRequest<CalendarResponse>(
      `/api/calendar/history/${encodeURIComponent(historyId)}/undo`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      },
    );
  },
};

export const CalendarSection: React.FC<CalendarSectionProps> = ({ token, user, onNotify }) => {
  const [data, setData] = useState<CalendarResponse | null>(null);
  const [draft, setDraft] = useState<CalendarConfig | null>(null);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<CalendarHistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);

  const normalizedRole = (user?.role || '').trim().toLowerCase();
  const canEdit =
    normalizedRole === 'admin' ||
    normalizedRole === 'owner' ||
    normalizedRole === 'super_admin';

  const loadCalendar = useCallback(async () => {
    setLoading(true);
    try {
      const res = await calendarApi.get(token);
      setData(res);
      setDraft(cloneConfig(res.current));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao carregar calendário.');
    } finally {
      setLoading(false);
    }
  }, [token, onNotify]);

  useEffect(() => {
    void loadCalendar();
  }, [loadCalendar]);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await calendarApi.history(token, 80);
      setHistoryEntries(Array.isArray(res.history) ? res.history : []);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao carregar histórico do calendário.');
    } finally {
      setLoadingHistory(false);
    }
  }, [token, onNotify]);

  useEffect(() => {
    if (!historyOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHistoryOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [historyOpen]);

  const handleOpenHistory = () => {
    setHistoryOpen(true);
    void loadHistory();
  };

  const validationError = useMemo(() => (draft ? validateDraft(draft) : null), [draft]);

  const isDirty = useMemo(() => {
    if (!data || !draft) return false;
    return JSON.stringify(data.current) !== JSON.stringify(draft);
  }, [data, draft]);

  const activeEventsCount = useMemo(
    () => (draft?.events || []).filter((ev) => ev.enabled).length,
    [draft],
  );

  const handleMultiplierChange = (
    season: CalendarSeasonKey,
    field: keyof SeasonMultipliers,
    raw: string,
  ) => {
    const parsed = Number(raw.replace(',', '.'));
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        multipliers: {
          ...prev.multipliers,
          [season]: {
            ...prev.multipliers[season],
            [field]: Number.isFinite(parsed) ? parsed : 0,
          },
        },
      };
    });
  };

  const handleWeatherChange = (season: CalendarSeasonKey, value: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        weatherBySeason: {
          ...prev.weatherBySeason,
          [season]: value.toLowerCase(),
        },
      };
    });
  };

  const handleEventPatch = (eventId: string, patch: Partial<CalendarEventItem>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        events: prev.events.map((ev) => (ev.id === eventId ? { ...ev, ...patch } : ev)),
      };
    });
  };

  const handleSave = async () => {
    if (!draft || !canEdit) return;
    const errText = validateDraft(draft);
    if (errText) {
      onNotify('error', errText);
      return;
    }

    setSaving(true);
    try {
      const patch: Partial<CalendarConfig> = {
        seasonLabel: draft.seasonLabel,
        startYear: draft.startYear,
        startMonth: draft.startMonth,
        endYear: draft.endYear,
        endMonth: draft.endMonth,
        daysPerMonth: draft.daysPerMonth,
        timeScale: draft.timeScale,
        season: draft.season,
        decor: draft.decor,
        weatherBySeason: draft.weatherBySeason,
        multipliers: draft.multipliers,
        events: draft.events,
      };
      const res = await calendarApi.update(token, patch, reason.trim());
      setData(res);
      setDraft(cloneConfig(res.current));
      setReason('');
      onNotify(
        res.unchanged ? 'info' : 'success',
        res.unchanged
          ? 'Nenhuma alteração detectada no calendário.'
          : `Calendário salvo. Aplicado em até ${res.hotReloadSeconds || 5}s sem restart.`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao salvar calendário.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!canEdit) return;
    setResetting(true);
    try {
      const res = await calendarApi.reset(token, reason.trim());
      setData(res);
      setDraft(cloneConfig(res.current));
      setReason('');
      onNotify(
        res.unchanged ? 'info' : 'success',
        res.unchanged
          ? 'O calendário já está nos valores padrão.'
          : `Padrão restaurado. Aplicado em até ${res.hotReloadSeconds || 5}s sem restart.`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao restaurar padrão.');
    } finally {
      setResetting(false);
    }
  };

  const handleUndo = async (entry: CalendarHistoryEntry) => {
    if (!canEdit) return;
    setUndoingId(entry.id);
    try {
      const res = await calendarApi.undo(token, entry.id);
      setData(res);
      setDraft(cloneConfig(res.current));
      await loadHistory();
      onNotify(
        'success',
        `Alteração desfeita (${entry.label}). Aplicado em até ${res.hotReloadSeconds || 5}s sem restart.`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao desfazer alteração.');
    } finally {
      setUndoingId(null);
    }
  };

  const hotReloadSec = data?.hotReloadSeconds || 5;
  const baseline = data?.baseline;

  return (
    <main className="flex-1 min-w-0 p-4 sm:p-6 space-y-5 max-w-[1520px] w-full mx-auto">
      {/* Header & Hot-Reload + Crystal Prohibition */}
      <ArcaneFrame className="p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="eyebrow text-[10px]">Mundo · Calendário &amp; Estações</span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 border border-emerald-400/50 bg-emerald-950/45 text-emerald-200 text-[10px] font-display font-bold uppercase tracking-[0.1em]">
                <Zap className="h-3 w-3 text-emerald-300" />
                Aplicado em até {hotReloadSec}s sem restart
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 border border-red-400/60 bg-red-950/55 text-red-200 text-[10px] font-display font-bold uppercase tracking-[0.1em]">
                <ShieldBan className="h-3 w-3 text-red-300" />
                Cristais proibidos
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#F5D276] tracking-[0.06em] flex flex-wrap items-center gap-2.5">
              <Calendar className="h-5 w-5 text-[#D89B35] shrink-0" />
              Calendário &amp; Estações
            </h2>
            <p className="font-serif-editorial text-base text-[#c2b6aa]">
              Controle da duração do mês, escala de tempo, estação e decoração forçadas ou automáticas,
              bônus sazonais, eventos e clima padrão. Regras econômicas aceitam apenas Galeões —
              <span className="text-red-200 font-semibold"> cristais são estritamente proibidos</span> neste módulo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadCalendar()}
              disabled={loading}
              className="btn-secondary text-[10px] py-2 px-3 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
            <button
              type="button"
              onClick={handleOpenHistory}
              className="btn-secondary text-[10px] py-2 px-3 whitespace-nowrap"
            >
              <History className="h-3.5 w-3.5" />
              Histórico &amp; Desfazer
            </button>
          </div>
        </div>

        {/* RBAC Read-Only Banner */}
        {!canEdit && (
          <div className="flex flex-wrap items-center gap-2 border border-amber-400/45 bg-[#23190c] px-3.5 py-2 text-xs text-amber-200">
            <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0" />
            <span>
              Modo somente leitura ({user?.role || 'viewer'}). Apenas administradores ou proprietários
              podem editar, restaurar ou desfazer alterações do calendário.
            </span>
          </div>
        )}

        {/* KPI Strip */}
        {draft && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
            <div className="border border-[#D89B35]/35 bg-[#1d1414] px-3 py-2.5">
              <div className="text-[10px] uppercase tracking-[0.1em] text-[#D89B35]">
                {draft.seasonLabel || 'Season 1'}
              </div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-[#F5D276] mt-0.5 break-words">
                {formatPeriod(draft)}
              </div>
            </div>
            <div className="border border-[#D89B35]/20 bg-[#0f0b0b] px-3 py-2.5">
              <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">Status</div>
              <div className="font-display text-sm font-bold mt-0.5 text-[#f3ede2] flex items-center gap-1.5">
                {data?.overrideExists ? (
                  <>
                    <Sparkles className="h-3.5 w-3.5 text-[#F5D276] shrink-0" />
                    <span className="text-[#F5D276]">Override ativo</span>
                  </>
                ) : (
                  <span>Baseline padrão</span>
                )}
              </div>
            </div>
            <div className="border border-[#D89B35]/20 bg-[#0f0b0b] px-3 py-2.5">
              <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">Ciclo</div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-[#f3ede2] mt-0.5">
                {draft.daysPerMonth} dias · {draft.timeScale}x
              </div>
            </div>
            <div className="border border-[#D89B35]/20 bg-[#0f0b0b] px-3 py-2.5">
              <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">
                Eventos ativos
              </div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-[#f3ede2] mt-0.5">
                {activeEventsCount} / {draft.events.length}
              </div>
            </div>
          </div>
        )}
      </ArcaneFrame>

      {loading && !draft ? (
        <div className="border border-[#D89B35]/20 bg-[#141010] p-8 text-center text-sm text-[#c2b6aa]">
          Carregando configuração do calendário e estações…
        </div>
      ) : !draft ? (
        <div className="border border-[#D89B35]/20 bg-[#141010] p-8 text-center text-sm text-[#96877a]">
          Não foi possível carregar os dados do calendário.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Quick Controls */}
          <section className="border border-[#D89B35]/30 bg-[#141010] p-5 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#D89B35]/25 pb-2.5">
              <h3 className="font-display text-base font-bold tracking-[0.1em] uppercase text-[#F5D276]">
                Controle Rápido
              </h3>
              <span className="font-mono-num text-xs text-[#c2b6aa]">
                Season 1 · {formatPeriod(draft)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <label className="flex flex-col gap-1.5 min-w-0">
                <span className="text-[11px] font-display uppercase tracking-[0.08em] text-[#D89B35]">
                  Duração do mês (daysPerMonth)
                </span>
                <input
                  type="number"
                  min={1}
                  max={31}
                  step={1}
                  disabled={!canEdit || saving || resetting}
                  value={Number.isFinite(draft.daysPerMonth) ? draft.daysPerMonth : ''}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setDraft((prev) =>
                      prev ? { ...prev, daysPerMonth: Number.isFinite(v) ? Math.trunc(v) : 0 } : prev,
                    );
                  }}
                  className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 font-mono-num text-sm text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                />
                <span className="text-[11px] text-[#96877a]">
                  Intervalo: 1 a 31 dias (padrão: {baseline?.daysPerMonth ?? 30})
                </span>
              </label>

              <label className="flex flex-col gap-1.5 min-w-0">
                <span className="text-[11px] font-display uppercase tracking-[0.08em] text-[#D89B35]">
                  Escala de tempo (timeScale)
                </span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  step={0.5}
                  disabled={!canEdit || saving || resetting}
                  value={Number.isFinite(draft.timeScale) ? draft.timeScale : ''}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setDraft((prev) =>
                      prev ? { ...prev, timeScale: Number.isFinite(v) ? v : 0 } : prev,
                    );
                  }}
                  className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 font-mono-num text-sm text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                />
                <span className="text-[11px] text-[#96877a]">
                  Intervalo: 0 (pausado) a 60x (padrão: {baseline?.timeScale ?? 1})
                </span>
              </label>

              <label className="flex flex-col gap-1.5 min-w-0">
                <span className="text-[11px] font-display uppercase tracking-[0.08em] text-[#D89B35]">
                  Estação ativa (season)
                </span>
                <select
                  disabled={!canEdit || saving || resetting}
                  value={draft.season}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev ? { ...prev, season: e.target.value as CalendarSeasonSelect } : prev,
                    )
                  }
                  className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 text-sm text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                >
                  <option value="auto">Automática (calendário)</option>
                  {SEASON_ORDER.map((s) => (
                    <option key={s} value={s}>
                      {SEASON_META[s].label} (forçada)
                    </option>
                  ))}
                </select>
                <span className="text-[11px] text-[#96877a]">
                  Padrão: {baseline?.season === 'auto' ? 'Automática' : SEASON_META[baseline?.season || 'spring']?.label}
                </span>
              </label>

              <label className="flex flex-col gap-1.5 min-w-0">
                <span className="text-[11px] font-display uppercase tracking-[0.08em] text-[#D89B35]">
                  Decoração sazonal (decor)
                </span>
                <select
                  disabled={!canEdit || saving || resetting}
                  value={draft.decor}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev ? { ...prev, decor: e.target.value as CalendarDecorSelect } : prev,
                    )
                  }
                  className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 text-sm text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                >
                  <option value="auto">{DECOR_LABELS.auto}</option>
                  {DECOR_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {DECOR_LABELS[d]}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] text-[#96877a]">
                  Padrão: {DECOR_LABELS[baseline?.decor || 'auto']}
                </span>
              </label>
            </div>
          </section>

          {/* Multipliers Grid for the 4 Seasons */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#D89B35]/30 pb-2">
              <h3 className="font-display text-base font-bold tracking-[0.1em] uppercase text-[#F5D276]">
                Multiplicadores das 4 Estações
              </h3>
              <p className="text-xs text-[#96877a]">
                Multiplicadores: 0.5x a 2.5x · Bônus Raro: 0 a 0.5 (probabilidade adicional)
              </p>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {SEASON_ORDER.map((season) => {
                const meta = SEASON_META[season];
                const mults = draft.multipliers[season];
                const baseMults = baseline?.multipliers[season];

                return (
                  <article
                    key={season}
                    className={`border ${meta.border} ${meta.bg} p-4 space-y-3.5`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D89B35]/20 pb-2">
                      <div className="flex items-center gap-2">
                        {meta.icon}
                        <h4 className={`font-display text-sm font-bold uppercase tracking-[0.1em] ${meta.accent}`}>
                          {meta.label}
                        </h4>
                      </div>
                      <span className="font-mono-num text-[11px] text-[#c2b6aa]">
                        Clima: {WEATHER_LABELS[draft.weatherBySeason[season]] || draft.weatherBySeason[season]}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                      {MULTIPLIER_FIELDS.map((field) => {
                        const val = mults[field.key];
                        const baseVal = baseMults?.[field.key];
                        const modified = baseVal !== undefined && val !== baseVal;
                        return (
                          <label key={field.key} className="flex flex-col gap-1 min-w-0">
                            <span className="text-[11px] text-[#f3ede2] font-medium leading-snug">
                              {field.label}
                            </span>
                            <input
                              type="number"
                              min={field.min}
                              max={field.max}
                              step={field.step}
                              disabled={!canEdit || saving || resetting}
                              value={Number.isFinite(val) ? val : ''}
                              onChange={(e) => handleMultiplierChange(season, field.key, e.target.value)}
                              className={`w-full bg-[#0A0808] border px-2.5 py-1.5 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60 ${
                                modified ? 'border-[#F5D276]/80' : 'border-[#D89B35]/30'
                              }`}
                            />
                            <span className="font-mono-num text-[10px] text-[#96877a]">
                              {field.min}–{field.max} {field.suffix}
                              {baseVal !== undefined ? ` · base ${baseVal}` : ''}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Seasonal Events */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#D89B35]/30 pb-2">
              <h3 className="font-display text-base font-bold tracking-[0.1em] uppercase text-[#F5D276]">
                Eventos Sazonais
              </h3>
              <p className="text-xs text-[#96877a]">
                Halloween (Outubro), Natal (Dezembro) e eventos configurados no baseline
              </p>
            </div>

            {draft.events.length === 0 ? (
              <div className="border border-[#D89B35]/20 bg-[#141010] p-6 text-center text-sm text-[#96877a]">
                Nenhum evento sazonal configurado.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {draft.events.map((ev) => (
                  <article
                    key={ev.id}
                    className={`border p-4 space-y-3.5 transition-colors ${
                      ev.enabled
                        ? 'border-[#D89B35]/55 bg-[#1b1212]'
                        : 'border-[#D89B35]/20 bg-[#110d0d]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="font-display text-sm font-bold text-[#F5D276] tracking-[0.06em]">
                          {ev.name}
                        </h4>
                        <p className="font-mono-num text-[11px] text-[#96877a] break-all">
                          ID: {ev.id}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={!canEdit || saving || resetting}
                        onClick={() => handleEventPatch(ev.id, { enabled: !ev.enabled })}
                        className={`px-3 py-1.5 text-[10px] font-display font-bold uppercase tracking-[0.1em] border transition-colors whitespace-nowrap disabled:opacity-50 ${
                          ev.enabled
                            ? 'border-emerald-400/60 bg-emerald-950/50 text-emerald-200 cursor-pointer'
                            : 'border-[#96877a]/45 bg-[#0A0808] text-[#c2b6aa] cursor-pointer'
                        }`}
                      >
                        {ev.enabled ? 'Ativado' : 'Desativado'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="flex flex-col gap-1 min-w-0">
                        <span className="text-[10px] font-display uppercase tracking-[0.08em] text-[#D89B35]">
                          Mês
                        </span>
                        <select
                          disabled={!canEdit || saving || resetting}
                          value={ev.month}
                          onChange={(e) =>
                            handleEventPatch(ev.id, { month: Number(e.target.value) })
                          }
                          className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-2.5 py-1.5 text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                        >
                          {MONTH_NAMES.map((label, idx) => (
                            <option key={label} value={idx + 1}>
                              {idx + 1} — {label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex flex-col gap-1 min-w-0">
                        <span className="text-[10px] font-display uppercase tracking-[0.08em] text-[#D89B35]">
                          Decoração
                        </span>
                        <select
                          disabled={!canEdit || saving || resetting}
                          value={ev.decor}
                          onChange={(e) =>
                            handleEventPatch(ev.id, { decor: e.target.value as CalendarDecorKey })
                          }
                          className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-2.5 py-1.5 text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                        >
                          {DECOR_OPTIONS.map((d) => (
                            <option key={d} value={d}>
                              {DECOR_LABELS[d]}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex flex-col gap-1 min-w-0">
                        <span className="text-[10px] font-display uppercase tracking-[0.08em] text-[#D89B35]">
                          Bônus XP (0.5–2.5)
                        </span>
                        <input
                          type="number"
                          min={0.5}
                          max={2.5}
                          step={0.05}
                          disabled={!canEdit || saving || resetting}
                          value={Number.isFinite(ev.xpBonus) ? ev.xpBonus : ''}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            handleEventPatch(ev.id, { xpBonus: Number.isFinite(val) ? val : 0 });
                          }}
                          className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-2.5 py-1.5 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                        />
                      </label>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Default Weather by Season */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#D89B35]/30 pb-2">
              <h3 className="font-display text-base font-bold tracking-[0.1em] uppercase text-[#F5D276]">
                Clima Padrão por Estação
              </h3>
              <p className="text-xs text-[#96877a]">
                Selecione um preset ou digite o identificador de clima suportado pelo servidor
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {SEASON_ORDER.map((season) => {
                const meta = SEASON_META[season];
                const currentWeather = draft.weatherBySeason[season];
                return (
                  <article
                    key={season}
                    className={`border ${meta.border} ${meta.bg} p-4 space-y-3`}
                  >
                    <div className="flex items-center gap-2">
                      {meta.icon}
                      <h4 className={`font-display text-sm font-bold uppercase tracking-[0.08em] ${meta.accent}`}>
                        {meta.label}
                      </h4>
                    </div>

                    <input
                      type="text"
                      maxLength={40}
                      disabled={!canEdit || saving || resetting}
                      value={currentWeather}
                      onChange={(e) => handleWeatherChange(season, e.target.value)}
                      placeholder="Ex: clear, rain, snow"
                      className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-2.5 py-1.5 font-mono-num text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-60"
                    />

                    <div className="flex flex-wrap gap-1.5">
                      {WEATHER_PRESETS.map((preset) => {
                        const active = currentWeather === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            disabled={!canEdit || saving || resetting}
                            onClick={() => handleWeatherChange(season, preset)}
                            className={`px-2 py-0.5 text-[10px] border transition-colors whitespace-nowrap disabled:opacity-50 ${
                              active
                                ? 'border-[#F5D276] bg-[#2B080A] text-[#F5D276] cursor-pointer'
                                : 'border-[#D89B35]/20 bg-[#0A0808] text-[#c2b6aa] hover:border-[#D89B35]/50 cursor-pointer'
                            }`}
                          >
                            {WEATHER_LABELS[preset]}
                          </button>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Action Bar */}
          <section className="border border-[#D89B35]/40 bg-[#181111] p-4 space-y-3">
            {validationError && (
              <div className="flex items-center gap-2 border border-red-500/45 bg-red-950/45 px-3 py-2 text-xs text-red-200">
                <AlertTriangle className="h-4 w-4 text-red-300 shrink-0" />
                <span>{validationError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                maxLength={240}
                disabled={!canEdit || saving || resetting}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Motivo opcional para auditoria…"
                className="flex-1 min-w-[220px] bg-[#0A0808] border border-[#D89B35]/25 px-3 py-2 text-xs text-[#f3ede2] placeholder-[#96877a] focus:border-[#F5D276] disabled:opacity-50"
              />

              <button
                type="button"
                disabled={!canEdit || !data?.overrideExists || saving || resetting}
                onClick={() => void handleReset()}
                className="btn-secondary py-2 px-3.5 text-[10px] whitespace-nowrap disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {resetting ? 'Restaurando…' : 'Restaurar Padrão'}
              </button>

              <button
                type="button"
                disabled={!canEdit || Boolean(validationError) || !isDirty || saving || resetting}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 border border-[#F5D276]/85 bg-[#2B080A] hover:bg-[#3e0d10] text-[#F5D276] px-4 py-2 text-[10px] font-display font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Salvando…' : 'Salvar Alterações'}
              </button>
            </div>

            {data?.updatedAt && (
              <p className="text-[11px] text-[#96877a]">
                Última atualização:{' '}
                <span className="font-mono-num text-[#c2b6aa]">{formatDateTime(data.updatedAt)}</span>
                {data.updatedBy?.username ? (
                  <>
                    {' '}
                    por <strong className="text-[#c2b6aa]">{data.updatedBy.username}</strong>
                  </>
                ) : null}
              </p>
            )}
          </section>
        </div>
      )}

      {/* Inline History Drawer (zero backdrop-filter, zero truncation) */}
      {historyOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#050303]/85">
          <div className="w-full max-w-xl bg-[#141010] border-l border-[#D89B35]/45 h-full flex flex-col">
            <header className="px-5 py-4 border-b border-[#D89B35]/25 flex items-center justify-between gap-3 bg-[#1D1515]">
              <div className="min-w-0">
                <p className="eyebrow">Auditoria &amp; Rollback</p>
                <h3 className="font-display text-lg font-bold text-[#F5D276] flex items-center gap-2 flex-wrap">
                  <History className="h-4 w-4 shrink-0" />
                  Histórico — Calendário &amp; Estações
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="btn-secondary p-2 shrink-0"
                aria-label="Fechar histórico"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-3">
              {loadingHistory ? (
                <p className="text-sm text-[#96877a]">Carregando histórico…</p>
              ) : historyEntries.length === 0 ? (
                <div className="border border-[#D89B35]/20 bg-[#0A0808] p-6 text-center text-sm text-[#96877a]">
                  Nenhuma alteração registrada ainda para o calendário.
                </div>
              ) : (
                historyEntries.map((entry) => (
                  <article
                    key={entry.id}
                    className="border border-[#D89B35]/22 bg-[#0f0b0b] p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <span className="inline-block text-[10px] font-display uppercase tracking-[0.12em] px-2 py-0.5 border border-[#D89B35]/40 bg-[#2B080A] text-[#F5D276]">
                          {ACTION_LABELS[entry.action] || entry.action}
                        </span>
                        <h4 className="text-sm font-semibold text-[#f3ede2] break-words">
                          {entry.label}
                        </h4>
                      </div>

                      {canEdit && (
                        <button
                          type="button"
                          disabled={undoingId === entry.id}
                          onClick={() => void handleUndo(entry)}
                          className="btn-secondary py-1.5 px-2.5 text-[10px] shrink-0 whitespace-nowrap disabled:opacity-50"
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                          {undoingId === entry.id ? 'Desfazendo…' : 'Desfazer'}
                        </button>
                      )}
                    </div>

                    {entry.diff && (
                      <div className="flex flex-wrap items-center gap-2 font-mono-num text-xs bg-[#141010] border border-[#D89B35]/15 px-3 py-2 break-words">
                        <span className="text-[#96877a]">antes:</span>
                        <span className="text-red-300">{entry.diff.from || 'padrão'}</span>
                        <span className="text-[#D89B35]">→</span>
                        <span className="text-[#96877a]">depois:</span>
                        <span className="text-emerald-300">{entry.diff.to || 'padrão'}</span>
                      </div>
                    )}

                    {entry.reason && (
                      <p className="text-xs text-[#c2b6aa] italic break-words">“{entry.reason}”</p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#96877a]">
                      <span className="break-words">
                        <strong className="text-[#c2b6aa]">
                          {entry.actor?.username || 'staff'}
                        </strong>{' '}
                        ({entry.actor?.role || 'unknown'})
                      </span>
                      <span className="font-mono-num">{formatDateTime(entry.timestamp)}</span>
                    </div>
                  </article>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
