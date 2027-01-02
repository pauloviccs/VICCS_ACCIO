import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Calendar,
  CheckCircle2,
  Coins,
  Cpu,
  Download,
  Film,
  Filter,
  HeartPulse,
  History,
  Home,
  ListOrdered,
  LogOut,
  MapPin,
  Package,
  Power,
  RefreshCw,
  Search,
  Shield,
  Sliders,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { AccioEmblem, ArcaneFrame } from './components/ArcaneOrnaments';
import { CollectionEditor } from './components/CollectionEditor';
import { FieldControl } from './components/FieldControl';
import { HistoryDrawer } from './components/HistoryDrawer';
import { ItemsSection } from './components/ItemsSection';
import { LoginScreen } from './components/LoginScreen';
import { OrphansModal } from './components/OrphansModal';
import { RestartModal } from './components/RestartModal';
import { StationsSection } from './components/StationsSection';
import { HousingCoordsSection } from './components/HousingCoordsSection';
import { CalendarSection } from './components/CalendarSection';
import { LauncherSection } from './components/LauncherSection';
import { ArcaneMPSection } from './components/ArcaneMPSection';
import { LoadingScreenSection } from './components/LoadingScreenSection';
import { QueueSection } from './components/QueueSection';
import { ApiError, dashboardApi } from './lib/api';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import type {
  HistoryEntry,
  ResourceDetail,
  ResourceSummary,
  ServerStatus,
  StaffUser,
} from './types';

function ResourceIcon({ icon, className = 'h-4 w-4' }: { icon: string; className?: string }) {
  switch (icon) {
    case 'wand':
      return <Wand2 className={className} />;
    case 'coins':
      return <Coins className={className} />;
    case 'heart':
      return <HeartPulse className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'shield':
      return <Shield className={className} />;
    default:
      return <Sliders className={className} />;
  }
}

const ROLE_LABELS: Record<string, string> = {
  mod: 'Moderador · Leitura',
  admin: 'Admin',
  super_admin: 'Super Admin',
};

interface Toast {
  type: 'ok' | 'error';
  message: string;
}

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [sessionChecked, setSessionChecked] = useState(!isSupabaseConfigured);
  const [authError, setAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<StaffUser | null>(null);

  const [activeTab, setActiveTab] = useState<'balance' | 'items' | 'stations' | 'housing' | 'calendar' | 'launcher' | 'arcanemp' | 'loading' | 'queue'>('balance');
  const [resources, setResources] = useState<ResourceSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ResourceDetail | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyChanged, setOnlyChanged] = useState(false);

  const [savingPath, setSavingPath] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);

  const [orphansOpen, setOrphansOpen] = useState(false);
  const [archivingKey, setArchivingKey] = useState<string | null>(null);

  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null);
  const [restartOpen, setRestartOpen] = useState(false);
  const [restartSubmitting, setRestartSubmitting] = useState(false);

  const [toast, setToast] = useState<Toast | null>(null);

  const showToast = useCallback((type: 'ok' | 'error', message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  }, []);

  // Track Supabase Auth session
  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      setToken(data.session?.access_token ?? null);
      setSessionChecked(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setToken(session?.access_token ?? null);
      if (!session) {
        setUser(null);
        setResources([]);
        setDetail(null);
      }
      setSessionChecked(true);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  const loadWorkspace = useCallback(
    async (jwt: string, preferredResource?: string | null) => {
      setLoadingList(true);
      setAuthError(null);
      try {
        const [{ user: me }, { resources: list }] = await Promise.all([
          dashboardApi.getMe(jwt),
          dashboardApi.listResources(jwt),
        ]);
        setUser(me);
        setResources(list);
        const nextId =
          (preferredResource && list.some((r) => r.resource === preferredResource)
            ? preferredResource
            : null) ||
          list[0]?.resource ||
          null;
        setSelectedId(nextId);
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setAuthError(err.message);
          setUser(null);
          setResources([]);
          setDetail(null);
        } else {
          showToast('error', err instanceof Error ? err.message : 'Falha ao carregar recursos.');
        }
      } finally {
        setLoadingList(false);
      }
    },
    [showToast],
  );

  const loadResourceDetail = useCallback(
    async (jwt: string, resourceId: string) => {
      setLoadingDetail(true);
      try {
        const { resource } = await dashboardApi.getResource(jwt, resourceId);
        setDetail(resource);
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Falha ao carregar recurso.');
      } finally {
        setLoadingDetail(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    if (!token) return;
    void loadWorkspace(token, selectedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (!token || !selectedId || !user) return;
    setSelectedCategory('Todas');
    setSearchQuery('');
    void loadResourceDetail(token, selectedId);
  }, [token, selectedId, user, loadResourceDetail]);

  const syncSummaryFromDetail = useCallback((updated: ResourceDetail) => {
    setDetail(updated);
    setResources((prev) =>
      prev.map((item) =>
        item.resource === updated.resource
          ? {
              ...item,
              updatedAt: updated.updatedAt,
              stats: updated.stats,
              categories: updated.categories,
            }
          : item,
      ),
    );
  }, []);

  const loadHistory = useCallback(
    async (resourceId?: string) => {
      if (!token) return;
      setLoadingHistory(true);
      try {
        const { history } = await dashboardApi.listHistory(token, resourceId, 80);
        setHistoryEntries(history);
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao carregar histórico.');
      } finally {
        setLoadingHistory(false);
      }
    },
    [token, showToast],
  );

  const handleOpenHistory = () => {
    setHistoryOpen(true);
    if (selectedId) void loadHistory(selectedId);
  };

  const handleSaveField = async (path: string, value: unknown, reason: string) => {
    if (!token || !selectedId) return;
    setSavingPath(path);
    try {
      const res = await dashboardApi.saveOverride(token, selectedId, { path, value, reason });
      syncSummaryFromDetail(res.resource);
      showToast('ok', res.unchanged ? 'Nenhuma mudança detectada.' : `Parâmetro salvo: ${path}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao salvar parâmetro.';
      showToast('error', msg);
      throw err;
    } finally {
      setSavingPath(null);
    }
  };

  const handleResetField = async (path: string, reason: string) => {
    if (!token || !selectedId) return;
    setSavingPath(path);
    try {
      const res = await dashboardApi.saveOverride(token, selectedId, { path, reset: true, reason });
      syncSummaryFromDetail(res.resource);
      showToast('ok', `Restaurado ao padrão: ${path}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao restaurar parâmetro.';
      showToast('error', msg);
      throw err;
    } finally {
      setSavingPath(null);
    }
  };

  const handleResolveConflict = async (
    path: string,
    action: 'keep_override' | 'adopt_default',
    reason: string,
  ) => {
    if (!token || !selectedId) return;
    setSavingPath(path);
    try {
      const res = await dashboardApi.resolveConflict(token, selectedId, { path, action, reason });
      syncSummaryFromDetail(res.resource);
      showToast(
        'ok',
        action === 'keep_override'
          ? 'Conflito resolvido: ajuste da equipe mantido.'
          : 'Conflito resolvido: novo padrão adotado.',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao resolver conflito.';
      showToast('error', msg);
      throw err;
    } finally {
      setSavingPath(null);
    }
  };

  const handleArchiveOrphan = async (key: string, reason: string) => {
    if (!token || !selectedId) return;
    setArchivingKey(key);
    try {
      const res = await dashboardApi.archiveOrphan(token, selectedId, { key, reason });
      syncSummaryFromDetail(res.resource);
      showToast('ok', `Órfã arquivada em ${res.archiveFile}`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Falha ao arquivar órfã.');
    } finally {
      setArchivingKey(null);
    }
  };

  const handleUndo = async (entry: HistoryEntry) => {
    if (!token || !selectedId) return;
    setUndoingId(entry.id);
    try {
      const res = await dashboardApi.undoHistory(token, selectedId, entry.id);
      syncSummaryFromDetail(res.resource);
      await loadHistory(selectedId);
      showToast('ok', `Alteração desfeita: ${entry.path}`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Falha ao desfazer alteração.');
    } finally {
      setUndoingId(null);
    }
  };

  const loadServerStatus = useCallback(async (jwt: string) => {
    try {
      const { status } = await dashboardApi.getServerStatus(jwt);
      setServerStatus(status);
    } catch {
      // silent polling fallback
    }
  }, []);

  useEffect(() => {
    if (!token || !user) return;
    void loadServerStatus(token);
    const pollMs =
      restartOpen ||
      serverStatus?.state === 'countdown' ||
      serverStatus?.state === 'saving' ||
      serverStatus?.state === 'stopping'
        ? 2000
        : 10000;
    const timer = window.setInterval(() => {
      void loadServerStatus(token);
    }, pollMs);
    return () => window.clearInterval(timer);
  }, [token, user, restartOpen, serverStatus?.state, loadServerStatus]);

  const handleStartRestart = async (countdownSeconds: number, reason: string) => {
    if (!token) return;
    setRestartSubmitting(true);
    try {
      const res = await dashboardApi.startServerRestart(token, { countdownSeconds, reason });
      setServerStatus(res.status);
      showToast('ok', `Reinício solicitado com contagem de ${countdownSeconds}s.`);
    } finally {
      setRestartSubmitting(false);
    }
  };

  const handleCancelRestart = async (reason: string) => {
    if (!token) return;
    setRestartSubmitting(true);
    try {
      const res = await dashboardApi.cancelServerRestart(token, reason);
      setServerStatus(res.status);
      showToast('ok', 'Cancelamento de reinício enviado ao servidor.');
    } finally {
      setRestartSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (supabase) await supabase.auth.signOut();
    setToken(null);
    setUser(null);
    setResources([]);
    setDetail(null);
  };

  const filteredFields = useMemo(() => {
    if (!detail) return [];
    const q = searchQuery.trim().toLowerCase();
    return detail.fields.filter((f) => {
      if (selectedCategory !== 'Todas' && f.category !== selectedCategory) return false;
      if (onlyChanged && f.status === 'default') return false;
      if (!q) return true;
      return (
        f.label.toLowerCase().includes(q) ||
        f.path.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q)
      );
    });
  }, [detail, selectedCategory, onlyChanged, searchQuery]);

  const filteredCollections = useMemo(() => {
    if (!detail) return [];
    return detail.collections.filter(
      (col) => selectedCategory === 'Todas' || col.category === selectedCategory,
    );
  }, [detail, selectedCategory]);

  if (!sessionChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-[#c2b6aa]">
        Verificando sessão…
      </div>
    );
  }

  if (!isSupabaseConfigured || !token || !user) {
    return <LoginScreen authError={authError} />;
  }

  const allCategories = ['Todas', ...(detail?.categories || [])];
  const restartPendingTotal = resources.reduce(
    (acc, r) => acc + (r.stats?.restartPendingCount || 0),
    0,
  );
  const statusDotClass =
    serverStatus?.state === 'countdown'
      ? 'bg-amber-400 animate-pulse'
      : serverStatus?.state === 'saving' || serverStatus?.state === 'stopping'
        ? 'bg-orange-400 animate-pulse'
        : serverStatus?.online
          ? 'bg-emerald-400'
          : 'bg-red-400/80';
  const restartBtnLabel =
    serverStatus?.state === 'countdown' && serverStatus.activeRestart
      ? `Reinício em ${serverStatus.activeRestart.remainingSeconds}s`
      : serverStatus?.state === 'saving'
        ? 'Salvando…'
        : serverStatus?.state === 'stopping'
          ? 'Reiniciando…'
          : 'Reiniciar';

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      {/* Topbar */}
      <header className="sticky top-0 z-30 border-b border-[#D89B35]/30 bg-[#141010]/95 px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <AccioEmblem className="h-8 w-8 shrink-0" />
          <div className="min-w-0 hidden xl:block">
            <p className="eyebrow text-[9px] leading-none mb-0.5 whitespace-nowrap">ACCIO Roleplay</p>
            <h1 className="font-display text-sm sm:text-base font-bold tracking-[0.08em] text-[#F5D276] uppercase whitespace-nowrap">
              Painel Administrativo
            </h1>
          </div>
          <nav className="flex items-center gap-1 ml-1 sm:ml-2 border border-[#D89B35]/25 bg-[#0A0808] p-0.5 min-w-0 overflow-x-auto custom-scrollbar" aria-label="Navegação principal">
            <button
              type="button"
              onClick={() => setActiveTab('balance')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[10px] font-display font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                activeTab === 'balance'
                  ? 'bg-[#2B080A] text-[#F5D276] border border-[#D89B35]/60'
                  : 'text-[#c2b6aa] hover:text-[#F5D276] border border-transparent'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Balanceamento</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('items')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[10px] font-display font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                activeTab === 'items'
                  ? 'bg-[#2B080A] text-[#F5D276] border border-[#D89B35]/60'
                  : 'text-[#c2b6aa] hover:text-[#F5D276] border border-transparent'
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              <span>Itens</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('stations')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[10px] font-display font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'stations'
                  ? 'bg-[#2B080A] text-[#F5D276] border border-[#D89B35]/60'
                  : 'text-[#c2b6aa] hover:text-[#F5D276] border border-transparent'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              <span>Estações</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('housing')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[10px] font-display font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'housing'
                  ? 'bg-[#2B080A] text-[#F5D276] border border-[#D89B35]/60'
                  : 'text-[#c2b6aa] hover:text-[#F5D276] border border-transparent'
              }`}
            >
              <Home className="h-3.5 w-3.5" />
              <span>Moradias</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('calendar')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[10px] font-display font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                activeTab === 'calendar'
                  ? 'bg-[#2B080A] text-[#F5D276] border border-[#D89B35]/60'
                  : 'text-[#c2b6aa] hover:text-[#F5D276] border border-transparent'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Calendário</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('launcher')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[10px] font-display font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'launcher'
                  ? 'bg-[#2B080A] text-[#F5D276] border border-[#D89B35]/60'
                  : 'text-[#c2b6aa] hover:text-[#F5D276] border border-transparent'
              }`}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Launcher</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('arcanemp')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[10px] font-display font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'arcanemp'
                  ? 'bg-[#2B080A] text-[#F5D276] border border-[#D89B35]/60'
                  : 'text-[#c2b6aa] hover:text-[#F5D276] border border-transparent'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>ArcaneMP</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('loading')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[10px] font-display font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'loading'
                  ? 'bg-[#2B080A] text-[#F5D276] border border-[#D89B35]/60'
                  : 'text-[#c2b6aa] hover:text-[#F5D276] border border-transparent'
              }`}
            >
              <Film className="h-3.5 w-3.5" />
              <span>Carregamento</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('queue')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[10px] font-display font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'queue'
                  ? 'bg-[#2B080A] text-[#F5D276] border border-[#D89B35]/60'
                  : 'text-[#c2b6aa] hover:text-[#F5D276] border border-transparent'
              }`}
            >
              <ListOrdered className="h-3.5 w-3.5" />
              <span>Fila &amp; Cargos</span>
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setRestartOpen(true)}
            className="inline-flex items-center gap-2 border border-[#D89B35]/60 bg-[#2B080A] hover:bg-[#3d0c0f] text-[#F5D276] px-3 py-1.5 text-[10px] font-display font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer"
            title="Controle de reinício do servidor"
          >
            <span className={`h-2 w-2 rounded-full ${statusDotClass}`} />
            <Power className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{restartBtnLabel}</span>
          </button>

          <div className="hidden sm:flex items-center gap-2.5 border border-[#D89B35]/30 bg-[#1D1515] px-3 py-1.5">
            {user.avatarUrl && (
              <img
                src={user.avatarUrl}
                alt={user.username}
                className="h-6 w-6 rounded-full border border-[#D89B35]/50 object-cover"
              />
            )}
            <div className="leading-tight">
              <div className="text-xs font-semibold text-[#f3ede2] max-w-[140px] truncate">
                {user.username}
              </div>
              <div className="font-mono-num text-[10px] text-[#D89B35]">
                {ROLE_LABELS[user.role] || user.role}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="btn-secondary py-1.5 px-3 text-[10px]"
            title="Sair"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sair</span>
          </button>
        </div>
      </header>

      {/* Main Layout */}
      {activeTab === 'items' ? (
        <div className="flex-1 flex flex-col min-w-0">
          <ItemsSection token={token} user={user} onNotify={showToast} />
        </div>
      ) : activeTab === 'stations' ? (
        <div className="flex-1 flex flex-col min-w-0">
          <StationsSection token={token} user={user} onNotify={showToast} />
        </div>
      ) : activeTab === 'housing' ? (
        <div className="flex-1 flex flex-col min-w-0">
          <HousingCoordsSection token={token} user={user} onNotify={showToast} />
        </div>
      ) : activeTab === 'calendar' ? (
        <div className="flex-1 flex flex-col min-w-0">
          <CalendarSection token={token} user={user} onNotify={(kind, text) => showToast(kind === 'error' ? 'error' : 'ok', text)} />
        </div>
      ) : activeTab === 'launcher' ? (
        <div className="flex-1 flex flex-col min-w-0">
          <LauncherSection token={token} user={user} onNotify={showToast} />
        </div>
      ) : activeTab === 'arcanemp' ? (
        <div className="flex-1 flex flex-col min-w-0">
          <ArcaneMPSection token={token} user={user} onNotify={showToast} />
        </div>
      ) : activeTab === 'loading' ? (
        <div className="flex-1 flex flex-col min-w-0">
          <LoadingScreenSection token={token} user={user} onNotify={showToast} />
        </div>
      ) : activeTab === 'queue' ? (
        <div className="flex-1 flex flex-col min-w-0">
          <QueueSection token={token} user={user} onNotify={showToast} />
        </div>
      ) : (
      <div className="flex-1 flex flex-col lg:flex-row min-w-0">
        {/* Sidebar of discovered resources */}
        <aside className="lg:w-72 xl:w-80 shrink-0 border-b lg:border-b-0 lg:border-r border-[#D89B35]/25 bg-[#110d0d] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="eyebrow text-[10px]">Recursos Descobertos</span>
            <button
              type="button"
              onClick={() => token && loadWorkspace(token, selectedId)}
              disabled={loadingList}
              className="text-[#D89B35] hover:text-[#F5D276] p-1 cursor-pointer"
              title="Redescobrir manifestos"
              aria-label="Redescobrir manifestos"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {resources.length === 0 ? (
            <div className="border border-[#D89B35]/20 bg-[#141010] p-3 text-xs text-[#96877a] leading-relaxed">
              Nenhum <code className="font-mono-num text-[#c2b6aa]">balance.manifest.json</code> encontrado em{' '}
              <code className="font-mono-num text-[#c2b6aa]">server/resources/viccs-*/config/</code>.
            </div>
          ) : (
            <nav className="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-x-visible pb-1 lg:pb-0 custom-scrollbar">
              {resources.map((res) => {
                const active = res.resource === selectedId;
                return (
                  <button
                    key={res.resource}
                    type="button"
                    onClick={() => setSelectedId(res.resource)}
                    className={`min-w-[210px] lg:min-w-0 w-full text-left p-3 border transition-colors cursor-pointer shrink-0 ${
                      active
                        ? 'border-[#D89B35] bg-[#2B080A]/65'
                        : 'border-[#D89B35]/18 bg-[#141010] hover:border-[#D89B35]/45 hover:bg-[#1D1515]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <ResourceIcon
                          icon={res.icon}
                          className={`h-4 w-4 shrink-0 ${active ? 'text-[#F5D276]' : 'text-[#D89B35]'}`}
                        />
                        <span className="font-display text-xs font-bold tracking-[0.08em] uppercase text-[#f3ede2] truncate">
                          {res.label}
                        </span>
                      </div>
                      <span className="font-mono-num text-[10px] text-[#96877a] shrink-0">
                        v{res.version}
                      </span>
                    </div>
                    <p className="font-mono-num text-[10px] text-[#96877a] mt-1 truncate">
                      {res.resource} · {res.stats.totalFields} campos
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      {res.stats.overrideCount > 0 && (
                        <span className="font-mono-num text-[10px] px-1.5 py-0.5 border border-[#D89B35]/45 bg-[#2B080A] text-[#F5D276]">
                          {res.stats.overrideCount} override
                        </span>
                      )}
                      {res.stats.conflictCount > 0 && (
                        <span className="font-mono-num text-[10px] px-1.5 py-0.5 border border-amber-400/55 bg-amber-950/60 text-amber-200">
                          {res.stats.conflictCount} conflito
                        </span>
                      )}
                      {res.stats.orphanCount > 0 && (
                        <span className="font-mono-num text-[10px] px-1.5 py-0.5 border border-purple-400/50 bg-purple-950/60 text-purple-200">
                          {res.stats.orphanCount} órfã
                        </span>
                      )}
                      {res.stats.restartPendingCount > 0 && (
                        <span className="font-mono-num text-[10px] px-1.5 py-0.5 border border-orange-400/45 bg-orange-950/50 text-orange-200">
                          {res.stats.restartPendingCount} restart
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </nav>
          )}
        </aside>

        {/* Main workspace */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 space-y-5 max-w-[1520px] w-full">
          {restartPendingTotal > 0 && (
            <div className="border border-orange-400/50 bg-[#2B080A]/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-orange-100">
                <RefreshCw className="h-4 w-4 text-[#F5D276] shrink-0" />
                <span>
                  <strong className="text-[#F5D276] font-mono-num">{restartPendingTotal}</strong>{' '}
                  parâmetro(s) modificado(s) desde o último boot exigem reinício do servidor para entrar em vigor.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRestartOpen(true)}
                className="btn-secondary py-1.5 px-3 text-[10px] border-[#D89B35]/60 text-[#F5D276]"
              >
                <Power className="h-3.5 w-3.5" />
                Reiniciar agora
              </button>
            </div>
          )}

          {!detail ? (
            <ArcaneFrame className="p-8 text-center">
              <p className="eyebrow mb-2">Aguardando manifestos</p>
              <h2 className="font-display text-xl font-bold text-[#F5D276] mb-2">
                {loadingDetail || loadingList
                  ? 'Carregando declarações…'
                  : 'Nenhum recurso com manifesto disponível'}
              </h2>
              <p className="text-sm text-[#c2b6aa] max-w-xl mx-auto leading-relaxed">
                O painel é gerado automaticamente a partir de arquivos{' '}
                <code className="font-mono-num text-[#F5D276]">
                  server/resources/viccs-*/config/balance.manifest.json
                </code>{' '}
                com <code className="font-mono-num text-[#F5D276]">$schema: &quot;viccs-balance-manifest&quot;</code>.
              </p>
            </ArcaneFrame>
          ) : (
            <>
              {/* Resource header & stats */}
              <ArcaneFrame className="p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="eyebrow text-[10px]">{detail.category}</span>
                      <span className="text-[#96877a]">·</span>
                      <span className="font-mono-num text-[11px] text-[#c2b6aa]">
                        {detail.resource}
                      </span>
                      {detail.requiresRestart && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-display uppercase tracking-[0.1em] border border-orange-400/40 bg-orange-950/40 text-orange-200">
                          <RefreshCw className="h-3 w-3" />
                          Restart necessário ao alterar
                        </span>
                      )}
                    </div>
                    <h2 className="font-display text-2xl font-bold text-[#F5D276] tracking-[0.06em]">
                      {detail.label}
                    </h2>
                    {detail.description && (
                      <p className="font-serif-editorial text-base text-[#c2b6aa] mt-1">
                        {detail.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setOrphansOpen(true)}
                      className={`btn-secondary text-[10px] py-2 px-3 ${
                        detail.stats.orphanCount > 0 ? 'border-purple-400/60 text-purple-200' : ''
                      }`}
                    >
                      <Archive className="h-3.5 w-3.5" />
                      Órfãs ({detail.stats.orphanCount})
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
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
                  <div className="border border-[#D89B35]/20 bg-[#0f0b0b] px-3 py-2">
                    <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">Parâmetros</div>
                    <div className="font-mono-num text-lg font-bold text-[#f3ede2]">
                      {detail.stats.totalFields}
                    </div>
                  </div>
                  <div className="border border-[#D89B35]/30 bg-[#1a1212] px-3 py-2">
                    <div className="text-[10px] uppercase tracking-[0.1em] text-[#D89B35]">Overrides</div>
                    <div className="font-mono-num text-lg font-bold text-[#F5D276]">
                      {detail.stats.overrideCount}
                    </div>
                  </div>
                  <div className="border border-amber-400/30 bg-[#1d140c] px-3 py-2">
                    <div className="text-[10px] uppercase tracking-[0.1em] text-amber-300">Conflitos</div>
                    <div className="font-mono-num text-lg font-bold text-amber-200">
                      {detail.stats.conflictCount}
                    </div>
                  </div>
                  <div className="border border-purple-400/30 bg-[#19111d] px-3 py-2">
                    <div className="text-[10px] uppercase tracking-[0.1em] text-purple-300">Órfãs</div>
                    <div className="font-mono-num text-lg font-bold text-purple-200">
                      {detail.stats.orphanCount}
                    </div>
                  </div>
                  <div className="border border-orange-400/30 bg-[#1d130e] px-3 py-2 col-span-2 sm:col-span-1">
                    <div className="text-[10px] uppercase tracking-[0.1em] text-orange-300">Restart pend.</div>
                    <div className="font-mono-num text-lg font-bold text-orange-200">
                      {detail.stats.restartPendingCount}
                    </div>
                  </div>
                </div>
              </ArcaneFrame>

              {/* Filter & Search Bar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#141010] border border-[#D89B35]/22 p-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Filter className="h-3.5 w-3.5 text-[#D89B35] mr-1 shrink-0" />
                  {allCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-2.5 py-1 text-[11px] font-display tracking-[0.08em] uppercase border transition-colors cursor-pointer ${
                        selectedCategory === cat
                          ? 'border-[#F5D276] bg-[#2B080A] text-[#F5D276]'
                          : 'border-[#D89B35]/20 bg-[#0A0808] text-[#c2b6aa] hover:border-[#D89B35]/50'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:flex-none">
                    <Search className="h-3.5 w-3.5 text-[#96877a] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar parâmetro ou chave…"
                      className="w-full sm:w-60 bg-[#0A0808] border border-[#D89B35]/30 pl-8 pr-3 py-1.5 text-xs text-[#f3ede2] placeholder-[#96877a] focus:border-[#F5D276]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setOnlyChanged((v) => !v)}
                    className={`px-2.5 py-1.5 text-[10px] font-display uppercase tracking-[0.1em] border transition-colors cursor-pointer ${
                      onlyChanged
                        ? 'border-[#F5D276] bg-[#2B080A] text-[#F5D276]'
                        : 'border-[#D89B35]/25 bg-[#0A0808] text-[#c2b6aa]'
                    }`}
                  >
                    Apenas alterados
                  </button>
                </div>
              </div>

              {/* Flat / nested fields */}
              {filteredFields.length > 0 && (
                <section className="space-y-3">
                  <h3 className="font-display text-sm font-bold tracking-[0.12em] uppercase text-[#F5D276] border-b border-[#D89B35]/25 pb-2">
                    Parâmetros Gerais ({filteredFields.length})
                  </h3>
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                    {filteredFields.map((field) => (
                      <FieldControl
                        key={field.path}
                        field={field}
                        canWrite={user.canWrite}
                        canEditCritical={user.canEditCritical}
                        saving={savingPath === field.path}
                        onSave={handleSaveField}
                        onReset={handleResetField}
                        onResolveConflict={handleResolveConflict}
                        token={token}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Collections (accordion tables) */}
              {filteredCollections.map((collection) => (
                <CollectionEditor
                  key={collection.path}
                  collection={collection}
                  searchQuery={searchQuery}
                  onlyChanged={onlyChanged}
                  canWrite={user.canWrite}
                  canEditCritical={user.canEditCritical}
                  savingPath={savingPath}
                  onSave={handleSaveField}
                  onReset={handleResetField}
                  onResolveConflict={handleResolveConflict}
                />
              ))}
            </>
          )}
        </main>
      </div>
      )}

      {/* Drawers & Modals */}
      <HistoryDrawer
        open={historyOpen}
        resourceLabel={detail?.label || ''}
        entries={historyEntries}
        loading={loadingHistory}
        canWrite={user.canWrite}
        undoingId={undoingId}
        onClose={() => setHistoryOpen(false)}
        onUndo={handleUndo}
      />

      <OrphansModal
        open={orphansOpen}
        resourceLabel={detail?.label || ''}
        orphans={detail?.orphans || []}
        canWrite={user.canWrite}
        archivingKey={archivingKey}
        onClose={() => setOrphansOpen(false)}
        onArchive={handleArchiveOrphan}
      />

      <RestartModal
        open={restartOpen}
        status={serverStatus}
        canWrite={user.canWrite}
        restartPendingTotal={restartPendingTotal}
        submitting={restartSubmitting}
        onClose={() => setRestartOpen(false)}
        onStart={handleStartRestart}
        onCancel={handleCancelRestart}
      />

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 border text-xs shadow-2xl panel-enter ${
            toast.type === 'ok'
              ? 'border-[#D89B35]/60 bg-[#1D1515] text-[#F5D276]'
              : 'border-red-500/60 bg-red-950/90 text-red-100'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-300" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
