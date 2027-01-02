import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Edit3,
  History,
  ListOrdered,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ArcaneFrame } from './ArcaneOrnaments';
import { dashboardApi } from '../lib/api';
import type {
  QueueAssignment,
  QueueConfig,
  QueueConfigResponse,
  QueueHistoryEntry,
  QueueRole,
  StaffUser,
} from '../types';

interface QueueSectionProps {
  token: string;
  user: StaffUser;
  onNotify: (type: 'ok' | 'error', message: string) => void;
}

const DEFAULT_CONFIG: QueueConfig = {
  enabled: true,
  minLoadScreenMs: 8000,
  entryIntervalMs: 1500,
  maxWaitMs: 45000,
  roles: [
    { id: 'founder', name: 'Fundador', priority: 100, color: '#F5D276', enabled: true },
    { id: 'staff', name: 'Staff', priority: 80, color: '#D89B35', enabled: true },
    { id: 'vip', name: 'VIP', priority: 50, color: '#7C3AED', enabled: true },
    { id: 'default', name: 'Padrão', priority: 0, color: '#8C7F73', enabled: true },
  ],
  assignments: [],
};

const QUICK_MIN_LOAD_PRESETS = [
  { label: '0s', value: 0 },
  { label: '4s', value: 4000 },
  { label: '8s', value: 8000 },
  { label: '12s', value: 12000 },
  { label: '15s', value: 15000 },
];

const ACTION_BADGE_MAP: Record<string, { label: string; className: string }> = {
  'config.update': {
    label: 'Config',
    className: 'border-[#D89B35]/50 bg-[#2B080A] text-[#F5D276]',
  },
  'role.create': {
    label: 'Cargo +',
    className: 'border-emerald-500/50 bg-emerald-950/60 text-emerald-200',
  },
  'role.update': {
    label: 'Cargo ✎',
    className: 'border-amber-400/50 bg-amber-950/60 text-amber-200',
  },
  'role.delete': {
    label: 'Cargo −',
    className: 'border-red-500/50 bg-red-950/60 text-red-200',
  },
  'assignment.upsert': {
    label: 'Jogador +',
    className: 'border-purple-400/50 bg-purple-950/60 text-purple-200',
  },
  'assignment.delete': {
    label: 'Jogador −',
    className: 'border-orange-400/50 bg-orange-950/60 text-orange-200',
  },
  undo: {
    label: 'Undo',
    className: 'border-sky-400/50 bg-sky-950/60 text-sky-200',
  },
};

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function slugifyId(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

function safeHexColor(color: string): string {
  return /^#[0-9A-Fa-f]{6}$/.test(color) ? color.toUpperCase() : '#8C7F73';
}

export function QueueSection({ token, user, onNotify }: QueueSectionProps) {
  const canWrite = Boolean(user.canWrite);

  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [data, setData] = useState<QueueConfigResponse | null>(null);
  const [config, setConfig] = useState<QueueConfig>(DEFAULT_CONFIG);
  const [history, setHistory] = useState<QueueHistoryEntry[]>([]);

  // Timing draft
  const [draftEnabled, setDraftEnabled] = useState(true);
  const [draftMinLoad, setDraftMinLoad] = useState('8000');
  const [draftEntryInterval, setDraftEntryInterval] = useState('1500');
  const [draftMaxWait, setDraftMaxWait] = useState('45000');

  // Role create form
  const [newRoleOpen, setNewRoleOpen] = useState(false);
  const [newRoleId, setNewRoleId] = useState('');
  const [newRoleIdTouched, setNewRoleIdTouched] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRolePriority, setNewRolePriority] = useState('60');
  const [newRoleColor, setNewRoleColor] = useState('#D89B35');
  const [newRoleEnabled, setNewRoleEnabled] = useState(true);

  // Role edit state
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [editRoleName, setEditRoleName] = useState('');
  const [editRolePriority, setEditRolePriority] = useState('0');
  const [editRoleColor, setEditRoleColor] = useState('#8C7F73');
  const [editRoleEnabled, setEditRoleEnabled] = useState(true);

  // Assignment form + filters
  const [assignKey, setAssignKey] = useState('');
  const [assignLabel, setAssignLabel] = useState('');
  const [assignRoleId, setAssignRoleId] = useState('vip');
  const [assignSearch, setAssignSearch] = useState('');
  const [assignRoleFilter, setAssignRoleFilter] = useState('all');

  const syncFromResponse = useCallback((res: QueueConfigResponse, resetDraft = false) => {
    setData(res);
    setConfig(res.config);
    setHistory(res.history || []);
    if (resetDraft) {
      setDraftEnabled(Boolean(res.config.enabled));
      setDraftMinLoad(String(res.config.minLoadScreenMs));
      setDraftEntryInterval(String(res.config.entryIntervalMs));
      setDraftMaxWait(String(res.config.maxWaitMs));
    }
    setAssignRoleId((prev) =>
      res.config.roles.some((r) => r.id === prev)
        ? prev
        : res.config.roles[0]?.id || 'default',
    );
  }, []);

  const fetchConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await dashboardApi.getQueueConfig(token);
      syncFromResponse(res, true);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Falha ao carregar configuração da fila.',
      );
    } finally {
      setLoading(false);
    }
  }, [token, syncFromResponse, onNotify]);

  useEffect(() => {
    void fetchConfig();
  }, [fetchConfig]);

  const sortedRoles = useMemo(() => {
    return [...config.roles].sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return a.id.localeCompare(b.id);
    });
  }, [config.roles]);

  const roleMap = useMemo(() => {
    const map = new Map<string, QueueRole>();
    for (const r of sortedRoles) map.set(r.id, r);
    return map;
  }, [sortedRoles]);

  const assignmentCountsByRole = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of config.assignments) {
      counts.set(a.roleId, (counts.get(a.roleId) || 0) + 1);
    }
    return counts;
  }, [config.assignments]);

  const filteredAssignments = useMemo(() => {
    const q = assignSearch.trim().toLowerCase();
    return config.assignments.filter((a) => {
      if (assignRoleFilter !== 'all' && a.roleId !== assignRoleFilter) return false;
      if (!q) return true;
      const roleName = roleMap.get(a.roleId)?.name || a.roleId;
      return (
        a.playerKey.toLowerCase().includes(q) ||
        a.label.toLowerCase().includes(q) ||
        a.roleId.toLowerCase().includes(q) ||
        roleName.toLowerCase().includes(q) ||
        a.assignedBy.toLowerCase().includes(q)
      );
    });
  }, [config.assignments, assignSearch, assignRoleFilter, roleMap]);

  const isConfigDirty = useMemo(() => {
    return (
      draftEnabled !== config.enabled ||
      draftMinLoad !== String(config.minLoadScreenMs) ||
      draftEntryInterval !== String(config.entryIntervalMs) ||
      draftMaxWait !== String(config.maxWaitMs)
    );
  }, [draftEnabled, draftMinLoad, draftEntryInterval, draftMaxWait, config]);

  const handleResetConfigDraft = () => {
    setDraftEnabled(config.enabled);
    setDraftMinLoad(String(config.minLoadScreenMs));
    setDraftEntryInterval(String(config.entryIntervalMs));
    setDraftMaxWait(String(config.maxWaitMs));
  };

  const handleSaveConfig = async () => {
    if (!canWrite) return;
    const minLoadScreenMs = Number(draftMinLoad);
    const entryIntervalMs = Number(draftEntryInterval);
    const maxWaitMs = Number(draftMaxWait);

    if (!Number.isInteger(minLoadScreenMs) || minLoadScreenMs < 0 || minLoadScreenMs > 30000) {
      onNotify('error', 'Tempo mínimo deve ser um inteiro entre 0 e 30000 ms.');
      return;
    }
    if (!Number.isInteger(entryIntervalMs) || entryIntervalMs < 200 || entryIntervalMs > 15000) {
      onNotify('error', 'Ritmo de entrada deve ser um inteiro entre 200 e 15000 ms.');
      return;
    }
    if (!Number.isInteger(maxWaitMs) || maxWaitMs < 5000 || maxWaitMs > 180000) {
      onNotify('error', 'Fallback máximo deve ser um inteiro entre 5000 e 180000 ms.');
      return;
    }

    setSavingConfig(true);
    try {
      const res = await dashboardApi.updateQueueConfig(token, {
        enabled: draftEnabled,
        minLoadScreenMs,
        entryIntervalMs,
        maxWaitMs,
      });
      syncFromResponse(res, true);
      onNotify('ok', 'Configurações da fila salvas (hot-reload em até 5s).');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erro ao salvar configurações da fila.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    const id = (newRoleId || slugifyId(newRoleName)).trim().toLowerCase();
    const name = newRoleName.trim();
    const priority = Number(newRolePriority);
    const color = newRoleColor.trim().toUpperCase();

    if (!/^[a-z0-9_-]{1,32}$/.test(id)) {
      onNotify('error', 'ID do cargo inválido. Use slug [a-z0-9_-] de 1 a 32 caracteres.');
      return;
    }
    if (!name || name.length > 40) {
      onNotify('error', 'Nome do cargo deve ter entre 1 e 40 caracteres.');
      return;
    }
    if (!Number.isInteger(priority) || priority < 0 || priority > 1000) {
      onNotify('error', 'Prioridade deve ser um número inteiro entre 0 e 1000.');
      return;
    }
    if (!/^#[0-9A-F]{6}$/.test(color)) {
      onNotify('error', 'Cor deve estar no formato hexadecimal #RRGGBB.');
      return;
    }

    setBusyKey('role:create');
    try {
      const res = await dashboardApi.createQueueRole(token, {
        id,
        name,
        priority,
        color,
        enabled: newRoleEnabled,
      });
      syncFromResponse(res, false);
      setNewRoleId('');
      setNewRoleIdTouched(false);
      setNewRoleName('');
      setNewRolePriority('60');
      setNewRoleColor('#D89B35');
      setNewRoleEnabled(true);
      setNewRoleOpen(false);
      onNotify('ok', `Cargo "${name}" criado.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao criar cargo.');
    } finally {
      setBusyKey(null);
    }
  };

  const startEditRole = (role: QueueRole) => {
    setEditingRoleId(role.id);
    setEditRoleName(role.name);
    setEditRolePriority(String(role.priority));
    setEditRoleColor(safeHexColor(role.color));
    setEditRoleEnabled(role.enabled);
  };

  const cancelEditRole = () => {
    setEditingRoleId(null);
  };

  const handleSaveEditRole = async (roleId: string) => {
    if (!canWrite) return;
    const name = editRoleName.trim();
    const priority = Number(editRolePriority);
    const color = editRoleColor.trim().toUpperCase();

    if (!name || name.length > 40) {
      onNotify('error', 'Nome do cargo deve ter entre 1 e 40 caracteres.');
      return;
    }
    if (!Number.isInteger(priority) || priority < 0 || priority > 1000) {
      onNotify('error', 'Prioridade deve ser um inteiro entre 0 e 1000.');
      return;
    }
    if (!/^#[0-9A-F]{6}$/.test(color)) {
      onNotify('error', 'Cor inválida. Use #RRGGBB.');
      return;
    }

    setBusyKey(`role:edit:${roleId}`);
    try {
      const res = await dashboardApi.updateQueueRole(token, roleId, {
        name,
        priority,
        color,
        enabled: editRoleEnabled,
      });
      syncFromResponse(res, false);
      setEditingRoleId(null);
      onNotify('ok', `Cargo "${name}" atualizado.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao atualizar cargo.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleRoleEnabled = async (role: QueueRole) => {
    if (!canWrite) return;
    setBusyKey(`role:toggle:${role.id}`);
    try {
      const res = await dashboardApi.updateQueueRole(token, role.id, {
        enabled: !role.enabled,
      });
      syncFromResponse(res, false);
      onNotify('ok', `Cargo "${role.name}" ${!role.enabled ? 'ativado' : 'desativado'}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao alterar status do cargo.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteRole = async (role: QueueRole) => {
    if (!canWrite || role.id === 'default') return;
    const count = assignmentCountsByRole.get(role.id) || 0;
    const confirmMsg =
      count > 0
        ? `Excluir o cargo "${role.name}" (${role.id})?\n${count} jogador(es) atribuído(s) serão movidos para o cargo Padrão.`
        : `Excluir o cargo "${role.name}" (${role.id})?`;
    if (!window.confirm(confirmMsg)) return;

    setBusyKey(`role:del:${role.id}`);
    try {
      const res = await dashboardApi.deleteQueueRole(token, role.id);
      syncFromResponse(res, false);
      onNotify('ok', `Cargo "${role.name}" removido.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao excluir cargo.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpsertAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    const playerKey = assignKey.trim();
    const label = assignLabel.trim();

    if (!playerKey || playerKey.length > 80) {
      onNotify('error', 'Informe o Discord ID, Nick ou CharID (1 a 80 caracteres).');
      return;
    }

    setBusyKey('assign:upsert');
    try {
      const res = await dashboardApi.upsertQueueAssignment(token, {
        playerKey,
        label,
        roleId: assignRoleId,
      });
      syncFromResponse(res, false);
      setAssignKey('');
      setAssignLabel('');
      onNotify(
        'ok',
        res.updatedExisting
          ? `Cargo atualizado para "${playerKey}".`
          : `Jogador "${playerKey}" atribuído com sucesso.`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao atribuir jogador.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickChangeRole = async (assignment: QueueAssignment, nextRoleId: string) => {
    if (!canWrite || nextRoleId === assignment.roleId) return;
    setBusyKey(`assign:role:${assignment.playerKey}`);
    try {
      const res = await dashboardApi.upsertQueueAssignment(token, {
        playerKey: assignment.playerKey,
        label: assignment.label,
        roleId: nextRoleId,
      });
      syncFromResponse(res, false);
      const roleName = roleMap.get(nextRoleId)?.name || nextRoleId;
      onNotify('ok', `"${assignment.playerKey}" movido para ${roleName}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao trocar cargo do jogador.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteAssignment = async (assignment: QueueAssignment) => {
    if (!canWrite) return;
    setBusyKey(`assign:del:${assignment.playerKey}`);
    try {
      const res = await dashboardApi.deleteQueueAssignment(token, assignment.playerKey);
      syncFromResponse(res, false);
      onNotify('ok', `Atribuição removida: "${assignment.playerKey}".`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao remover atribuição.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUndo = async (entry: QueueHistoryEntry) => {
    if (!canWrite) return;
    setBusyKey(`undo:${entry.id}`);
    try {
      const res = await dashboardApi.undoQueueHistory(token, entry.id);
      syncFromResponse(res, true);
      onNotify('ok', `Ação desfeita: ${entry.summary}`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao desfazer alteração.');
    } finally {
      setBusyKey(null);
    }
  };

  const activeRolesCount = sortedRoles.filter((r) => r.enabled).length;

  return (
    <main className="flex-1 min-w-0 p-4 sm:p-6 space-y-5 max-w-[1600px] w-full mx-auto">
      {/* Header & KPI Strip */}
      <ArcaneFrame className="p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="eyebrow text-[10px]">
                Fila de Login · Hot-reload {data?.hotReloadSeconds ?? 5}s
              </span>
              <span className="text-[#96877a]">·</span>
              <span className="font-mono-num text-[11px] text-[#c2b6aa] break-all">
                {data?.overrideFile || 'viccs-loading-queue.json'}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-display uppercase tracking-[0.1em] border ${
                  config.enabled
                    ? 'border-emerald-400/50 bg-emerald-950/50 text-emerald-200'
                    : 'border-amber-400/50 bg-amber-950/50 text-amber-200'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${config.enabled ? 'bg-emerald-400' : 'bg-amber-400'}`}
                />
                {config.enabled ? 'Fila Ativa' : 'Fila Desativada'}
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#F5D276] tracking-[0.06em] flex items-center gap-2.5">
              <ListOrdered className="h-6 w-6 text-[#D89B35] shrink-0" />
              <span>Fila &amp; Cargos de Prioridade</span>
            </h2>
            <p className="font-serif-editorial text-base text-[#c2b6aa] leading-snug">
              Controle o tempo mínimo da tela de carregamento, o ritmo de liberação da fila e a prioridade de entrada por cargo e jogador.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void fetchConfig()}
              disabled={loading}
              className="btn-secondary text-[10px] py-2 px-3 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Recarregar
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="border border-[#D89B35]/25 bg-[#0f0b0b] px-3.5 py-2.5">
            <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">Tempo Mínimo</div>
            <div className="font-mono-num text-lg font-bold text-[#F5D276]">
              {(config.minLoadScreenMs / 1000).toFixed(1).replace(/\.0$/, '')}s
              <span className="text-xs font-normal text-[#96877a] ml-1.5">
                ({config.minLoadScreenMs} ms)
              </span>
            </div>
          </div>
          <div className="border border-[#D89B35]/25 bg-[#0f0b0b] px-3.5 py-2.5">
            <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">Ritmo de Entrada</div>
            <div className="font-mono-num text-lg font-bold text-[#f3ede2]">
              {config.entryIntervalMs} ms
            </div>
          </div>
          <div className="border border-[#D89B35]/25 bg-[#0f0b0b] px-3.5 py-2.5">
            <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">Cargos Ativos</div>
            <div className="font-mono-num text-lg font-bold text-[#D89B35]">
              {activeRolesCount} / {sortedRoles.length}
            </div>
          </div>
          <div className="border border-[#D89B35]/25 bg-[#0f0b0b] px-3.5 py-2.5">
            <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">Jogadores Atribuídos</div>
            <div className="font-mono-num text-lg font-bold text-[#f3ede2]">
              {config.assignments.length}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#96877a] pt-1 border-t border-[#D89B35]/15">
          <span>
            Última atualização: <span className="font-mono-num text-[#c2b6aa]">{formatDate(data?.updatedAt)}</span>
          </span>
          {!canWrite && (
            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Modo leitura (apenas admin / super_admin pode alterar).
            </span>
          )}
        </div>
      </ArcaneFrame>

      {/* Main Grid: Settings + Roles */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Panel 1: Queue Timing Settings */}
        <ArcaneFrame className="p-5 space-y-4 xl:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#D89B35]/25 pb-2.5">
            <h3 className="font-display text-sm font-bold tracking-[0.12em] uppercase text-[#F5D276] flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#D89B35] shrink-0" />
              <span>Configurações da Fila</span>
            </h3>
            {isConfigDirty && (
              <span className="text-[10px] font-mono-num px-2 py-0.5 border border-amber-400/50 bg-amber-950/60 text-amber-200 whitespace-nowrap">
                Não salvo
              </span>
            )}
          </div>

          {/* Toggle Enabled */}
          <button
            type="button"
            disabled={!canWrite || savingConfig}
            onClick={() => setDraftEnabled((v) => !v)}
            aria-pressed={draftEnabled}
            className={`w-full text-left border px-3.5 py-3 flex items-center justify-between gap-3 transition-colors ${
              draftEnabled
                ? 'border-[#D89B35]/65 bg-[#2B080A]/65 text-[#F5D276]'
                : 'border-[#D89B35]/20 bg-[#0f0b0b] text-[#c2b6aa]'
            } ${!canWrite ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:border-[#F5D276]/70'}`}
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#f3ede2]">Fila de Prioridade Ativa</div>
              <div className="text-[11px] text-[#96877a] leading-snug mt-0.5">
                Quando desativada, os jogadores entram sem aguardar o escalonamento por prioridade.
              </div>
            </div>
            <span
              className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full border transition-colors ${
                draftEnabled
                  ? 'border-[#F5D276]/80 bg-[#D89B35]'
                  : 'border-[#D89B35]/30 bg-[#1D1515]'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                  draftEnabled ? 'translate-x-5 bg-[#0A0808]' : 'translate-x-0.5 bg-[#96877a]'
                }`}
              />
            </span>
          </button>

          {/* Min Load Screen ms + 8s shortcut */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="queue-min-load" className="text-xs font-semibold text-[#f3ede2]">
                Tempo mínimo na tela de carregamento (ms)
              </label>
              <span className="font-mono-num text-[11px] text-[#96877a]">0 .. 30000</span>
            </div>
            <input
              id="queue-min-load"
              type="number"
              min={0}
              max={30000}
              step={500}
              value={draftMinLoad}
              disabled={!canWrite || savingConfig}
              onChange={(e) => setDraftMinLoad(e.target.value)}
              className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 text-sm font-mono-num text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-55"
            />
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[10px] uppercase tracking-[0.08em] text-[#96877a] mr-1">
                Atalhos:
              </span>
              {QUICK_MIN_LOAD_PRESETS.map((preset) => {
                const active = draftMinLoad === String(preset.value);
                return (
                  <button
                    key={preset.value}
                    type="button"
                    disabled={!canWrite || savingConfig}
                    onClick={() => setDraftMinLoad(String(preset.value))}
                    className={`px-2 py-1 text-[10px] font-mono-num border transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#F5D276] bg-[#2B080A] text-[#F5D276] font-bold'
                        : 'border-[#D89B35]/25 bg-[#0A0808] text-[#c2b6aa] hover:border-[#D89B35]/60'
                    } ${!canWrite ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Entry Interval ms */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="queue-entry-interval" className="text-xs font-semibold text-[#f3ede2]">
                Ritmo de entrada entre jogadores (ms)
              </label>
              <span className="font-mono-num text-[11px] text-[#96877a]">200 .. 15000</span>
            </div>
            <input
              id="queue-entry-interval"
              type="number"
              min={200}
              max={15000}
              step={100}
              value={draftEntryInterval}
              disabled={!canWrite || savingConfig}
              onChange={(e) => setDraftEntryInterval(e.target.value)}
              className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 text-sm font-mono-num text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-55"
            />
            <p className="text-[11px] text-[#96877a] leading-snug">
              Intervalo mínimo entre liberações consecutivas para evitar pico no spawn.
            </p>
          </div>

          {/* Max Wait ms */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="queue-max-wait" className="text-xs font-semibold text-[#f3ede2]">
                Fallback máximo de espera (ms)
              </label>
              <span className="font-mono-num text-[11px] text-[#96877a]">5000 .. 180000</span>
            </div>
            <input
              id="queue-max-wait"
              type="number"
              min={5000}
              max={180000}
              step={1000}
              value={draftMaxWait}
              disabled={!canWrite || savingConfig}
              onChange={(e) => setDraftMaxWait(e.target.value)}
              className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 text-sm font-mono-num text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-55"
            />
            <p className="text-[11px] text-[#96877a] leading-snug">
              Tempo limite de segurança para liberar o jogador mesmo em fila cheia ou falha de sinal.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#D89B35]/20">
            <button
              type="button"
              onClick={handleResetConfigDraft}
              disabled={!isConfigDirty || savingConfig}
              className="btn-secondary text-[10px] py-2 px-3 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reverter
            </button>
            <button
              type="button"
              onClick={() => void handleSaveConfig()}
              disabled={!canWrite || !isConfigDirty || savingConfig}
              className="btn-primary text-[10px] py-2 px-4 whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              {savingConfig ? 'Salvando…' : 'Salvar configurações'}
            </button>
          </div>
        </ArcaneFrame>

        {/* Panel 2: Priority Roles CRUD */}
        <ArcaneFrame className="p-5 space-y-4 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D89B35]/25 pb-2.5">
            <h3 className="font-display text-sm font-bold tracking-[0.12em] uppercase text-[#F5D276] flex items-center gap-2">
              <ListOrdered className="h-4 w-4 text-[#D89B35] shrink-0" />
              <span>Cargos de Prioridade ({sortedRoles.length})</span>
            </h3>
            {canWrite && (
              <button
                type="button"
                onClick={() => setNewRoleOpen((v) => !v)}
                className="btn-secondary text-[10px] py-1.5 px-3 border-[#D89B35]/60 text-[#F5D276] whitespace-nowrap"
              >
                {newRoleOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                {newRoleOpen ? 'Fechar' : 'Novo cargo'}
              </button>
            )}
          </div>

          {newRoleOpen && canWrite && (
            <form
              onSubmit={handleCreateRole}
              className="border border-[#D89B35]/45 bg-[#2B080A]/35 p-4 space-y-3"
            >
              <div className="text-[11px] font-display uppercase tracking-[0.1em] text-[#F5D276]">
                Criar Cargo de Prioridade
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label htmlFor="new-role-name" className="text-[11px] text-[#c2b6aa]">
                    Nome (1..40)
                  </label>
                  <input
                    id="new-role-name"
                    type="text"
                    required
                    maxLength={40}
                    placeholder="Ex.: Patrono"
                    value={newRoleName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewRoleName(val);
                      if (!newRoleIdTouched) {
                        setNewRoleId(slugifyId(val));
                      }
                    }}
                    className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-2.5 py-1.5 text-xs text-[#f3ede2] focus:border-[#F5D276]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="new-role-id" className="text-[11px] text-[#c2b6aa]">
                    ID slug [a-z0-9_-]
                  </label>
                  <input
                    id="new-role-id"
                    type="text"
                    required
                    maxLength={32}
                    placeholder="ex.: patrono"
                    value={newRoleId}
                    onChange={(e) => {
                      setNewRoleIdTouched(true);
                      setNewRoleId(e.target.value.toLowerCase());
                    }}
                    className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-2.5 py-1.5 text-xs font-mono-num text-[#f3ede2] focus:border-[#F5D276]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="new-role-priority" className="text-[11px] text-[#c2b6aa]">
                    Prioridade (0..1000)
                  </label>
                  <input
                    id="new-role-priority"
                    type="number"
                    required
                    min={0}
                    max={1000}
                    step={1}
                    value={newRolePriority}
                    onChange={(e) => setNewRolePriority(e.target.value)}
                    className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-2.5 py-1.5 text-xs font-mono-num text-[#f3ede2] focus:border-[#F5D276]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="new-role-color" className="text-[11px] text-[#c2b6aa]">
                    Cor (#RRGGBB)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      aria-label="Seletor de cor do novo cargo"
                      value={safeHexColor(newRoleColor)}
                      onChange={(e) => setNewRoleColor(e.target.value.toUpperCase())}
                      className="h-8 w-9 shrink-0 bg-[#0A0808] border border-[#D89B35]/35 p-0.5 cursor-pointer"
                    />
                    <input
                      id="new-role-color"
                      type="text"
                      required
                      maxLength={7}
                      value={newRoleColor}
                      onChange={(e) => setNewRoleColor(e.target.value.toUpperCase())}
                      className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/35 px-2 py-1.5 text-xs font-mono-num text-[#f3ede2] focus:border-[#F5D276]"
                    />
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-[#c2b6aa] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newRoleEnabled}
                    onChange={(e) => setNewRoleEnabled(e.target.checked)}
                    className="accent-[#D89B35]"
                  />
                  Cargo ativo imediatamente
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNewRoleOpen(false)}
                    className="btn-secondary text-[10px] py-1.5 px-3"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={busyKey === 'role:create'}
                    className="btn-primary text-[10px] py-1.5 px-4"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {busyKey === 'role:create' ? 'Criando…' : 'Criar cargo'}
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="space-y-2.5">
            {sortedRoles.map((role) => {
              const isEditing = editingRoleId === role.id;
              const isDefault = role.id === 'default';
              const assignedCount = assignmentCountsByRole.get(role.id) || 0;
              const hex = safeHexColor(role.color);

              if (isEditing) {
                return (
                  <div
                    key={role.id}
                    className="border border-[#F5D276]/60 bg-[#2B080A]/50 p-3.5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-num text-xs text-[#F5D276]">
                        Editando: <strong>{role.id}</strong>
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-xs text-[#c2b6aa] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editRoleEnabled}
                          onChange={(e) => setEditRoleEnabled(e.target.checked)}
                          className="accent-[#D89B35]"
                        />
                        Ativo
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="space-y-1">
                        <label className="text-[11px] text-[#c2b6aa]">Nome</label>
                        <input
                          type="text"
                          maxLength={40}
                          value={editRoleName}
                          onChange={(e) => setEditRoleName(e.target.value)}
                          className="w-full bg-[#0A0808] border border-[#D89B35]/40 px-2.5 py-1.5 text-xs text-[#f3ede2] focus:border-[#F5D276]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] text-[#c2b6aa]">Prioridade (0..1000)</label>
                        <input
                          type="number"
                          min={0}
                          max={1000}
                          step={1}
                          value={editRolePriority}
                          onChange={(e) => setEditRolePriority(e.target.value)}
                          className="w-full bg-[#0A0808] border border-[#D89B35]/40 px-2.5 py-1.5 text-xs font-mono-num text-[#f3ede2] focus:border-[#F5D276]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] text-[#c2b6aa]">Cor</label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            aria-label={`Seletor de cor para ${role.id}`}
                            value={safeHexColor(editRoleColor)}
                            onChange={(e) => setEditRoleColor(e.target.value.toUpperCase())}
                            className="h-8 w-9 shrink-0 bg-[#0A0808] border border-[#D89B35]/40 p-0.5 cursor-pointer"
                          />
                          <input
                            type="text"
                            maxLength={7}
                            value={editRoleColor}
                            onChange={(e) => setEditRoleColor(e.target.value.toUpperCase())}
                            className="w-full min-w-0 bg-[#0A0808] border border-[#D89B35]/40 px-2 py-1.5 text-xs font-mono-num text-[#f3ede2] focus:border-[#F5D276]"
                          />
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={cancelEditRole}
                        className="btn-secondary text-[10px] py-1.5 px-3"
                      >
                        <X className="h-3.5 w-3.5" />
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `role:edit:${role.id}`}
                        onClick={() => void handleSaveEditRole(role.id)}
                        className="btn-primary text-[10px] py-1.5 px-3.5"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {busyKey === `role:edit:${role.id}` ? 'Salvando…' : 'Salvar cargo'}
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={role.id}
                  className={`border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                    role.enabled
                      ? 'border-[#D89B35]/30 bg-[#0f0b0b]'
                      : 'border-[#D89B35]/15 bg-[#0A0808] opacity-75'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-3 min-w-0 flex-1">
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-display font-bold uppercase tracking-[0.06em] border whitespace-nowrap"
                      style={{
                        borderColor: `${hex}99`,
                        backgroundColor: `${hex}22`,
                        color: hex,
                      }}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: hex }}
                      />
                      {role.name}
                    </span>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className="font-mono-num text-[#c2b6aa]">
                        ID: <strong className="text-[#f3ede2]">{role.id}</strong>
                      </span>
                      <span className="font-mono-num text-[#D89B35]">
                        Prioridade: <strong>{role.priority}</strong>
                      </span>
                      <span className="font-mono-num text-[#96877a]">{hex}</span>
                      <span className="text-[#96877a] whitespace-nowrap">
                        {assignedCount} jogador{assignedCount === 1 ? '' : 'es'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={!canWrite || busyKey === `role:toggle:${role.id}`}
                      onClick={() => void handleToggleRoleEnabled(role)}
                      className={`px-2 py-1 text-[10px] font-mono-num border transition-colors whitespace-nowrap ${
                        role.enabled
                          ? 'border-emerald-500/45 bg-emerald-950/40 text-emerald-200'
                          : 'border-[#96877a]/40 bg-[#1D1515] text-[#96877a]'
                      } ${!canWrite ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:border-[#F5D276]/70'}`}
                    >
                      {role.enabled ? 'Ativo' : 'Inativo'}
                    </button>
                    {canWrite && (
                      <>
                        <button
                          type="button"
                          onClick={() => startEditRole(role)}
                          className="btn-secondary text-[10px] py-1 px-2.5 whitespace-nowrap"
                          title={`Editar ${role.name}`}
                        >
                          <Edit3 className="h-3 w-3" />
                          Editar
                        </button>
                        <button
                          type="button"
                          disabled={isDefault || busyKey === `role:del:${role.id}`}
                          onClick={() => void handleDeleteRole(role)}
                          className="inline-flex items-center gap-1 border border-red-500/40 bg-red-950/30 hover:bg-red-900/50 text-red-200 px-2.5 py-1 text-[10px] font-display uppercase tracking-[0.08em] transition-colors whitespace-nowrap disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                          title={isDefault ? 'O cargo default não pode ser excluído' : `Excluir ${role.name}`}
                        >
                          <Trash2 className="h-3 w-3" />
                          Excluir
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-[#96877a] leading-snug">
            Cargos são exibidos e avaliados em ordem decrescente de prioridade. O cargo <code className="font-mono-num text-[#c2b6aa]">default</code> é protegido e não pode ser removido.
          </p>
        </ArcaneFrame>
      </div>

      {/* Panel 3: Player Assignments */}
      <ArcaneFrame className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D89B35]/25 pb-2.5">
          <h3 className="font-display text-sm font-bold tracking-[0.12em] uppercase text-[#F5D276] flex items-center gap-2">
            <Users className="h-4 w-4 text-[#D89B35] shrink-0" />
            <span>Atribuição de Jogadores ({config.assignments.length})</span>
          </h3>
          <span className="text-[11px] text-[#96877a]">
            Aceita Discord ID, accountId, characterId ou nickname. Mesmo identificador atualiza o cargo.
          </span>
        </div>

        {/* Quick Assign Form */}
        <form
          onSubmit={handleUpsertAssignment}
          className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-[#0f0b0b] border border-[#D89B35]/25 p-3.5 items-end"
        >
          <div className="md:col-span-4 space-y-1">
            <label htmlFor="assign-player-key" className="text-[11px] font-semibold text-[#c2b6aa]">
              Discord ID / Nick / CharID
            </label>
            <input
              id="assign-player-key"
              type="text"
              required
              maxLength={80}
              disabled={!canWrite || busyKey === 'assign:upsert'}
              placeholder="Ex.: 123456789012345678 ou HarryPotter"
              value={assignKey}
              onChange={(e) => setAssignKey(e.target.value)}
              className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 text-xs font-mono-num text-[#f3ede2] placeholder-[#96877a] focus:border-[#F5D276] disabled:opacity-55"
            />
          </div>
          <div className="md:col-span-3 space-y-1">
            <label htmlFor="assign-label" className="text-[11px] font-semibold text-[#c2b6aa]">
              Nome / Rótulo (opcional)
            </label>
            <input
              id="assign-label"
              type="text"
              maxLength={80}
              disabled={!canWrite || busyKey === 'assign:upsert'}
              placeholder="Ex.: João · Streamer"
              value={assignLabel}
              onChange={(e) => setAssignLabel(e.target.value)}
              className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 text-xs text-[#f3ede2] placeholder-[#96877a] focus:border-[#F5D276] disabled:opacity-55"
            />
          </div>
          <div className="md:col-span-3 space-y-1">
            <label htmlFor="assign-role" className="text-[11px] font-semibold text-[#c2b6aa]">
              Cargo de Prioridade
            </label>
            <select
              id="assign-role"
              value={assignRoleId}
              disabled={!canWrite || busyKey === 'assign:upsert'}
              onChange={(e) => setAssignRoleId(e.target.value)}
              className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-55"
            >
              {sortedRoles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} (P{r.priority}){r.enabled ? '' : ' [Inativo]'}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={!canWrite || busyKey === 'assign:upsert'}
              className="btn-primary w-full text-[10px] py-2 px-3 whitespace-nowrap"
            >
              <UserPlus className="h-3.5 w-3.5" />
              {busyKey === 'assign:upsert' ? 'Salvando…' : 'Atribuir'}
            </button>
          </div>
        </form>

        {/* Search & Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="relative flex-1 max-w-md">
            <Search className="h-3.5 w-3.5 text-[#96877a] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={assignSearch}
              onChange={(e) => setAssignSearch(e.target.value)}
              placeholder="Buscar por ID, nick, rótulo ou cargo…"
              className="w-full bg-[#0A0808] border border-[#D89B35]/30 pl-8 pr-3 py-1.5 text-xs text-[#f3ede2] placeholder-[#96877a] focus:border-[#F5D276]"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="filter-assign-role" className="text-[11px] text-[#96877a] whitespace-nowrap">
              Filtrar cargo:
            </label>
            <select
              id="filter-assign-role"
              value={assignRoleFilter}
              onChange={(e) => setAssignRoleFilter(e.target.value)}
              className="bg-[#0A0808] border border-[#D89B35]/30 px-2.5 py-1.5 text-xs text-[#f3ede2] focus:border-[#F5D276]"
            >
              <option value="all">Todos ({config.assignments.length})</option>
              {sortedRoles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({assignmentCountsByRole.get(r.id) || 0})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Assignments List */}
        {filteredAssignments.length === 0 ? (
          <div className="border border-[#D89B35]/20 bg-[#0A0808] px-4 py-6 text-center text-xs text-[#96877a]">
            {config.assignments.length === 0
              ? 'Nenhum jogador atribuído ainda. Use o formulário acima para conceder prioridade.'
              : 'Nenhuma atribuição corresponde ao filtro atual.'}
          </div>
        ) : (
          <div className="space-y-2">
            {filteredAssignments.map((assignment) => {
              const role = roleMap.get(assignment.roleId);
              const hex = safeHexColor(role?.color || '#8C7F73');
              const isBusy =
                busyKey === `assign:role:${assignment.playerKey}` ||
                busyKey === `assign:del:${assignment.playerKey}`;

              return (
                <div
                  key={assignment.playerKey.toLowerCase()}
                  className="border border-[#D89B35]/22 bg-[#0f0b0b] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: hex }}
                        title={role?.name || assignment.roleId}
                      />
                      <span className="font-mono-num text-xs font-bold text-[#f3ede2] break-all">
                        {assignment.playerKey}
                      </span>
                      {assignment.label && (
                        <span className="text-xs text-[#c2b6aa] break-words">
                          — {assignment.label}
                        </span>
                      )}
                      <span
                        className="text-[10px] font-display uppercase tracking-[0.06em] px-2 py-0.5 border whitespace-nowrap"
                        style={{
                          borderColor: `${hex}88`,
                          backgroundColor: `${hex}1f`,
                          color: hex,
                        }}
                      >
                        {role ? `${role.name} · P${role.priority}` : assignment.roleId}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#96877a] flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span>Por: {assignment.assignedBy || '—'}</span>
                      <span className="font-mono-num">{formatDate(assignment.assignedAt)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label={`Trocar cargo de ${assignment.playerKey}`}
                      value={assignment.roleId}
                      disabled={!canWrite || isBusy}
                      onChange={(e) => void handleQuickChangeRole(assignment, e.target.value)}
                      className="bg-[#0A0808] border border-[#D89B35]/35 px-2.5 py-1.5 text-xs text-[#f3ede2] focus:border-[#F5D276] disabled:opacity-55"
                    >
                      {sortedRoles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} (P{r.priority})
                        </option>
                      ))}
                    </select>
                    {canWrite && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDeleteAssignment(assignment)}
                        className="inline-flex items-center gap-1 border border-red-500/40 bg-red-950/30 hover:bg-red-900/50 text-red-200 px-2.5 py-1.5 text-[10px] font-display uppercase tracking-[0.08em] transition-colors whitespace-nowrap disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remover
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </ArcaneFrame>

      {/* Panel 4: Recent History with Undo */}
      <ArcaneFrame className="p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D89B35]/25 pb-2.5">
          <h3 className="font-display text-sm font-bold tracking-[0.12em] uppercase text-[#F5D276] flex items-center gap-2">
            <History className="h-4 w-4 text-[#D89B35] shrink-0" />
            <span>Histórico Recente ({history.length})</span>
          </h3>
          <span className="text-[11px] text-[#96877a]">Últimas 50 alterações com restauração rápida</span>
        </div>

        {history.length === 0 ? (
          <div className="border border-[#D89B35]/20 bg-[#0A0808] px-4 py-5 text-center text-xs text-[#96877a]">
            Nenhuma alteração registrada ainda.
          </div>
        ) : (
          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1 custom-scrollbar">
            {history.map((entry) => {
              const badge = ACTION_BADGE_MAP[entry.action] || {
                label: entry.action,
                className: 'border-[#D89B35]/35 bg-[#1D1515] text-[#c2b6aa]',
              };
              const isUndoing = busyKey === `undo:${entry.id}`;
              return (
                <div
                  key={entry.id}
                  className="border border-[#D89B35]/18 bg-[#0f0b0b] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[10px] font-mono-num px-2 py-0.5 border whitespace-nowrap ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="text-xs text-[#f3ede2] break-words">
                        {entry.summary}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#96877a] flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span>Autor: {entry.actor?.username || entry.actor?.discordId || '—'}</span>
                      <span className="font-mono-num">{formatDate(entry.timestamp)}</span>
                    </div>
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      disabled={isUndoing}
                      onClick={() => void handleUndo(entry)}
                      className="btn-secondary text-[10px] py-1.5 px-3 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className={`h-3 w-3 ${isUndoing ? 'animate-spin' : ''}`} />
                      {isUndoing ? 'Desfazendo…' : 'Desfazer'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </ArcaneFrame>
    </main>
  );
}
