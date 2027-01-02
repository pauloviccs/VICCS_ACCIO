import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccioNewsPost,
  CharacterApplication,
  ClientLogInspection,
  ClientLogRateLimitStatus,
  CrystalWalletSummary,
  DiscordUser,
  EnvironmentDiagnostics,
  LauncherManifest,
  LauncherSettings,
  LauncherUpdateCheck,
  LauncherUpdateProgress,
  LogExportResult,
  LogOverview,
  SendClientLogResult,
  ServerEndpointSpec,
  ServerProbeResult,
  SyncInspectionReport,
  SyncProgressEvent,
  SystemReadiness,
  UpdateToastPhase,
  UserRole,
} from './types/launcher';
import {
  buildDiscordOAuthUrl,
  completeOAuthCallback,
  extractDiscordUser,
  fetchUserRole,
  getMyCrystalWallet,
  getPublishedNews,
  getUserApplications,
  issueServerJoinTicket,
  subscribeToCrystalWallet,
  subscribeToNews,
  subscribeToUserApplications,
  supabase,
} from './lib/supabase';
import { tauriBridge } from './lib/tauriBridge';
import { checkUnifiedLauncherUpdate, installUnifiedLauncherUpdate } from './lib/updaterClient';
import { resolveApplicationHouse } from './lib/theme';
import { soundFx } from './lib/sound';
import { OpeningSplash } from './components/OpeningSplash';
import { TitleBar } from './components/TitleBar';
import { IconRail, RailSectionId } from './components/IconRail';
import { SegmentedTabs, LauncherPrimaryTab } from './components/SegmentedTabs';
import { PlayActionPill, PlayActionTone } from './components/PlayActionPill';
import { PatchNotesView } from './components/PatchNotesView';
import { AccountPill } from './components/AccountPill';
import { AccountDrawer } from './components/AccountDrawer';
import { HomeStage } from './components/HomeStage';
import { ModsSyncStage } from './components/ModsSyncStage';
import { SettingsStage } from './components/SettingsStage';
import { NewsCrystalsModal, NewsCrystalsModalTab } from './components/NewsCrystalsModal';
import { SendClientLogModal, SendClientLogModalPhase } from './components/SendClientLogModal';
import { FloatingUpdateToast } from './components/FloatingUpdateToast';

type ActiveTab = 'home' | 'mods' | 'settings';

function formatAppError(err: unknown, fallback: string): string {
  if (typeof err === 'string' && err.trim()) return err.trim();
  if (err instanceof Error && err.message.trim()) return err.message.trim();
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = String((err as { message?: unknown }).message || '').trim();
    if (msg) return msg;
  }
  return fallback;
}

export const App: React.FC = () => {
  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [overviewMode, setOverviewMode] = useState<LauncherPrimaryTab>('overview');
  const [accountDrawerOpen, setAccountDrawerOpen] = useState(false);

  const [settings, setSettings] = useState<LauncherSettings | null>(null);
  const [diagnostics, setDiagnostics] = useState<EnvironmentDiagnostics | null>(null);
  const [manifest, setManifest] = useState<LauncherManifest | null>(null);
  const [manifestSource, setManifestSource] = useState<string>('embedded');
  const [manifestWarning, setManifestWarning] = useState<string | null>(null);
  const [supabaseOnline, setSupabaseOnline] = useState<boolean>(false);
  const [syncReport, setSyncReport] = useState<SyncInspectionReport | null>(null);
  const [syncProgress, setSyncProgress] = useState<SyncProgressEvent | null>(null);
  const [updateInfo, setUpdateInfo] = useState<LauncherUpdateCheck | null>(null);
  const [logsOverview, setLogsOverview] = useState<LogOverview | null>(null);
  const [isBooting, setIsBooting] = useState(true);
  const [isRefreshingEnv, setIsRefreshingEnv] = useState(false);
  const [authInitialized, setAuthInitialized] = useState(false);

  const [user, setUser] = useState<DiscordUser | null>(null);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [applications, setApplications] = useState<CharacterApplication[]>([]);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [serverProbe, setServerProbe] = useState<ServerProbeResult | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const [updatingApp, setUpdatingApp] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<LauncherUpdateProgress | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [updateError, setUpdateError] = useState<{ context: 'check' | 'install'; message: string } | null>(null);
  const [dismissedUpdateKeys, setDismissedUpdateKeys] = useState<Record<string, boolean>>({});
  const [bannerNotice, setBannerNotice] = useState<{ tone: 'error' | 'info' | 'success'; text: string } | null>(null);
  const [newsPosts, setNewsPosts] = useState<AccioNewsPost[]>([]);
  const [newsLoading, setNewsLoading] = useState(false);
  const [crystalWallet, setCrystalWallet] = useState<CrystalWalletSummary | null>(null);
  const [crystalsLoading, setCrystalsLoading] = useState(false);
  const [newsCrystalsOpen, setNewsCrystalsOpen] = useState(false);
  const [newsCrystalsTab, setNewsCrystalsTab] = useState<NewsCrystalsModalTab>('news');
  const [selectedNewsPostId, setSelectedNewsPostId] = useState<string | null>(null);

  const [sendLogModalOpen, setSendLogModalOpen] = useState(false);
  const [clientLogInspection, setClientLogInspection] = useState<ClientLogInspection | null>(null);
  const [clientLogRateLimit, setClientLogRateLimit] = useState<ClientLogRateLimitStatus | null>(null);
  const [clientLogCooldown, setClientLogCooldown] = useState(0);
  const [sendLogPhase, setSendLogPhase] = useState<SendClientLogModalPhase>('idle');
  const [sendLogError, setSendLogError] = useState<string | null>(null);
  const [sendLogResult, setSendLogResult] = useState<SendClientLogResult | null>(null);

  const approvedApplications = useMemo(
    () => applications.filter((a) => a.status === 'approved' && !a.deleted_at),
    [applications]
  );

  const deletedApplications = useMemo(
    () => applications.filter((a) => a.status === 'deleted' || Boolean(a.deleted_at)),
    [applications]
  );

  const nonApprovedApplications = useMemo(
    () => applications.filter((a) => a.status !== 'approved' && a.status !== 'deleted' && !a.deleted_at),
    [applications]
  );

  const activeApp = useMemo(
    () => approvedApplications.find((a) => a.id === selectedAppId) || approvedApplications[0] || null,
    [approvedApplications, selectedAppId]
  );

  const serverList = useMemo<ServerEndpointSpec[]>(() => {
    if (!manifest?.servers) return [];
    return Object.values(manifest.servers);
  }, [manifest]);

  const activeServer = useMemo<ServerEndpointSpec | null>(() => {
    if (!serverList.length) return null;
    const chosen = serverList.find((s) => s.id === (settings?.selectedServer || 'production'));
    return chosen || serverList.find((s) => s.id === 'production') || serverList[0];
  }, [serverList, settings?.selectedServer]);

  // Tema dinamico das Quatro Casas sincronizado com o website/
  useEffect(() => {
    const { houseKey } = resolveApplicationHouse(activeApp);
    document.documentElement.setAttribute('data-house-theme', houseKey);
  }, [activeApp]);

  useEffect(() => {
    soundFx.setEnabled(settings?.soundEnabled !== false);
  }, [settings?.soundEnabled]);

  const refreshUserApplications = useCallback(async (discordId: string) => {
    const apps = await getUserApplications(discordId);
    const playableApps = apps.filter((a) => a.status === 'approved' && !a.deleted_at);
    setApplications((prev) => {
      const prevPlayableIds = new Set(
        prev.filter((a) => a.status === 'approved' && !a.deleted_at).map((a) => a.id).filter(Boolean)
      );
      const newlyDeleted = apps.find(
        (a) => a.id && prevPlayableIds.has(a.id) && (a.status === 'deleted' || Boolean(a.deleted_at))
      );
      if (newlyDeleted) {
        setBannerNotice({
          tone: 'info',
          text: `${newlyDeleted.first_name} ${newlyDeleted.last_name} foi deletado e removido da lista de seleção.`,
        });
      }
      return apps;
    });
    setSelectedAppId((prev) => {
      if (prev && playableApps.some((a) => a.id === prev)) return prev;
      return playableApps[0]?.id || null;
    });
    return apps;
  }, []);

  const hydrateAccountData = useCallback(async (sessionUser: Parameters<typeof extractDiscordUser>[0]) => {
    const discordUser = extractDiscordUser(sessionUser);
    setUser(discordUser);
    const [role, apps] = await Promise.all([
      fetchUserRole(discordUser.id, discordUser.username, discordUser.avatar),
      getUserApplications(discordUser.id),
    ]);
    const playableApps = apps.filter((a) => a.status === 'approved' && !a.deleted_at);
    setUserRole(role);
    setApplications(apps);
    setSelectedAppId((prev) => {
      if (prev && playableApps.some((a) => a.id === prev)) return prev;
      return playableApps[0]?.id || null;
    });
  }, []);

  const prevGameRunningRef = useRef<boolean>(false);

  // Ao encerrar o jogo in-game, ressincroniza fichas imediatamente (captura exclusao feita dentro do jogo)
  useEffect(() => {
    const running = Boolean(diagnostics?.gameRunning);
    if (prevGameRunningRef.current && !running && user?.id) {
      void refreshUserApplications(user.id);
    }
    prevGameRunningRef.current = running;
  }, [diagnostics?.gameRunning, refreshUserApplications, user?.id]);

  // Sincronização de Notícias oficiais + Cofre Global de Cristais
  const refreshNewsFeed = useCallback(async () => {
    setNewsLoading(true);
    try {
      const posts = await getPublishedNews(15);
      setNewsPosts(posts);
    } finally {
      setNewsLoading(false);
    }
  }, []);

  const refreshCrystals = useCallback(async (discordId?: string | null) => {
    if (!discordId) {
      setCrystalWallet(null);
      return;
    }
    setCrystalsLoading(true);
    try {
      const wallet = await getMyCrystalWallet(discordId);
      setCrystalWallet(wallet);
    } finally {
      setCrystalsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshNewsFeed();
    const unsubNews = subscribeToNews(() => {
      void refreshNewsFeed();
    });
    return () => {
      unsubNews();
    };
  }, [refreshNewsFeed]);

  // Sincronizacao Realtime + polling de seguranca + foco da janela
  useEffect(() => {
    if (!user?.id) {
      setCrystalWallet(null);
      return;
    }
    void refreshCrystals(user.id);
    const unsub = subscribeToUserApplications(user.id, () => {
      void refreshUserApplications(user.id);
    });
    const unsubWallet = subscribeToCrystalWallet(user.id, () => {
      void refreshCrystals(user.id);
    });
    const handleFocusRefresh = () => {
      void refreshUserApplications(user.id);
      void refreshCrystals(user.id);
    };
    const pollTimer = window.setInterval(() => {
      void refreshUserApplications(user.id);
    }, 20000);
    window.addEventListener('focus', handleFocusRefresh);
    return () => {
      unsub();
      unsubWallet();
      window.clearInterval(pollTimer);
      window.removeEventListener('focus', handleFocusRefresh);
    };
  }, [refreshCrystals, refreshUserApplications, user?.id]);

  const refreshLauncherEnvironment = useCallback(async (manifestUrlOverride?: string, manualCheck = false) => {
    const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
    if (!isTauri) {
      setIsRefreshingEnv(false);
      setIsBooting(false);
      return;
    }
    if (manualCheck) {
      setDismissedUpdateKeys({});
      setUpdateError(null);
    }
    setIsRefreshingEnv(true);
    setIsCheckingUpdate(true);
    try {
      const [loadedSettings, diag, manifestOutcome] = await Promise.all([
        tauriBridge.getSettings(),
        tauriBridge.getDiagnostics(),
        tauriBridge.getManifest(manifestUrlOverride),
      ]);
      setSettings(loadedSettings);
      setDiagnostics(diag);
      setManifest(manifestOutcome.manifest);
      setManifestSource(manifestOutcome.source);
      setManifestWarning(manifestOutcome.warning);
      setSupabaseOnline(manifestOutcome.supabaseOnline);

      const resolvedServers = Object.values(manifestOutcome.manifest?.servers || {});
      const targetServer =
        resolvedServers.find((s) => s.id === (loadedSettings.selectedServer || 'production')) ||
        resolvedServers.find((s) => s.id === 'production') ||
        resolvedServers[0] ||
        null;

      const targetManifestUrl = manifestUrlOverride ?? loadedSettings.manifestUrl;
      const updatePromise = checkUnifiedLauncherUpdate(targetManifestUrl)
        .then((res) => {
          if (res.checkError && !res.updateAvailable) {
            setUpdateError({ context: 'check', message: res.checkError });
          } else {
            setUpdateError(null);
          }
          return res;
        })
        .catch((err) => {
          const msg = formatAppError(err, 'Não foi possível verificar atualizações.');
          setUpdateError({ context: 'check', message: msg });
          return null;
        });

      const [report, upd, probe, logsInfo] = await Promise.all([
        tauriBridge.inspectModsAndRuntime(targetManifestUrl),
        updatePromise,
        targetServer ? tauriBridge.checkServerStatus(targetServer) : Promise.resolve(null),
        tauriBridge.getLogsOverview().catch(() => null),
      ]);
      setSyncReport(report);
      if (upd) {
        setUpdateInfo(upd);
      }
      if (probe) {
        setServerProbe(probe);
      }
      if (logsInfo) {
        setLogsOverview(logsInfo);
      }
    } finally {
      setIsCheckingUpdate(false);
      setIsRefreshingEnv(false);
      setIsBooting(false);
    }
  }, []);

  // Apenas em desenvolvimento (`import.meta.env.DEV`, removido no build de produção):
  // permite simular estados do aviso flutuante via `?accio_sim_update=available|mandatory|downloading|installing|checking|error|check-error`
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const sim = new URLSearchParams(window.location.search).get('accio_sim_update');
    if (!sim) return;
    setShowSplash(false);
    if (sim === 'checking') {
      setIsCheckingUpdate(true);
      setUpdateError(null);
      return;
    }
    if (sim === 'check-error') {
      setIsCheckingUpdate(false);
      setUpdateError({
        context: 'check',
        message: 'Falha simulada ao consultar latest.json. Você ainda pode abrir o jogo.',
      });
      return;
    }
    const baseSim: LauncherUpdateCheck = {
      currentVersion: '0.0.12.a',
      latestVersion: '0.0.12.a',
      updateAvailable: true,
      downloadUrl: 'tauri-updater://signed',
      sha256: '',
      releaseNotes: [
        sim === 'mandatory'
          ? '[OBRIGATÓRIA] Compatibilidade exigida com ArcaneMP 1.20.3 (Framework 46.1.0). Clientes antigos não conectam.'
          : 'Nova versão com suporte ao ArcaneMP 1.20.3 (Framework 46.1.0).',
      ],
      source: 'tauri-updater',
      officialUpdate: true,
      mandatory: sim === 'mandatory',
      mandatoryReason:
        sim === 'mandatory'
          ? 'Compatibilidade exigida com ArcaneMP 1.20.3 (Framework 46.1.0). Clientes antigos não conectam.'
          : null,
    };
    setUpdateInfo(baseSim);
    if (sim === 'error') {
      setUpdateError({
        context: 'install',
        message: 'Falha simulada no download do pacote assinado. Tente novamente ou use o botão superior.',
      });
    } else if (sim === 'downloading') {
      setUpdatingApp(true);
      setUpdateProgress({
        phase: 'downloading',
        downloadedBytes: 4_800_000,
        totalBytes: 8_900_000,
        percent: 54,
      });
    } else if (sim === 'installing') {
      setUpdatingApp(true);
      setUpdateProgress({
        phase: 'installing',
        downloadedBytes: 8_900_000,
        totalBytes: 8_900_000,
        percent: 100,
      });
    }
  }, []);

  // Boot inicial + listeners de eventos Rust
  useEffect(() => {
    void refreshLauncherEnvironment();

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (session?.user) {
          void hydrateAccountData(session.user);
        }
      })
      .finally(() => {
        setAuthInitialized(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        void hydrateAccountData(session.user);
      } else {
        setUser(null);
        setUserRole(null);
        setApplications([]);
        setSelectedAppId(null);
      }
    });

    let unlistenSync: (() => void) | undefined;
    let unlistenOAuth: (() => void) | undefined;
    const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

    if (isTauri) {
      tauriBridge.onSyncProgress((ev) => {
        setSyncProgress(ev);
      }).then((fn) => {
        unlistenSync = fn;
      });

      tauriBridge.onOAuthCallback(async (payload) => {
        try {
          await completeOAuthCallback(payload);
          setAuthError(null);
          soundFx.playSparkle();
        } catch (err) {
          const msg = formatAppError(err, 'Falha na autenticacao Discord.');
          void tauriBridge.logFrontendEvent('ERROR', 'AUTH', msg);
          setAuthError(msg);
        } finally {
          setAuthLoading(false);
        }
      }).then((fn) => {
        unlistenOAuth = fn;
      });
    }

    return () => {
      subscription.unsubscribe();
      unlistenSync?.();
      unlistenOAuth?.();
    };
  }, [hydrateAccountData, refreshLauncherEnvironment]);

  // Monitoramento continuo de HogwartsLegacy.exe / ArcaneMPLauncher.exe e foco da janela
  useEffect(() => {
    let cancelled = false;
    const pollDiagnostics = async () => {
      try {
        const diag = await tauriBridge.getDiagnostics();
        if (!cancelled) {
          setDiagnostics(diag);
        }
      } catch {
        // ignora erro pontual de diagnostico
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState !== 'hidden') {
        void pollDiagnostics();
      }
    };

    const timer = window.setInterval(() => {
      void pollDiagnostics();
    }, 2000);

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, []);

  // Ping periodico do servidor selecionado + saude do back-end (VPS / Supabase)
  useEffect(() => {
    if (!activeServer) return;
    let cancelled = false;
    const probe = async () => {
      try {
        const [res, backendHealth] = await Promise.all([
          tauriBridge.checkServerStatus(activeServer),
          tauriBridge.checkBackendHealth(settings?.manifestUrl),
        ]);
        if (!cancelled) {
          setServerProbe(res);
          setSupabaseOnline(backendHealth.supabaseOnline);
          if (backendHealth.manifestSource !== 'embedded' && manifestSource === 'embedded') {
            void refreshLauncherEnvironment(settings?.manifestUrl);
          }
        }
      } catch {
        // ignora falha momentanea de probe
      }
    };
    void probe();
    const intervalMs = supabaseOnline && manifestSource !== 'embedded' ? 15000 : 6000;
    const timer = window.setInterval(() => {
      void probe();
    }, intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeServer, manifestSource, refreshLauncherEnvironment, settings?.manifestUrl, supabaseOnline]);

  const systemReadiness = useMemo<SystemReadiness>(() => {
    const booting = isBooting || !authInitialized;
    const diagnosticsReady = Boolean(diagnostics && settings);
    const manifestReady = Boolean(manifest) && manifestSource !== 'embedded';
    const syncReady = Boolean(syncReport);
    const updateCheckReady = Boolean(updateInfo);
    const serverChecked = Boolean(serverProbe);
    const serverOnline = Boolean(serverProbe?.online);

    const pendingReasons: string[] = [];
    if (booting || isRefreshingEnv) {
      pendingReasons.push('Inicializando subsistemas do Launcher...');
    } else {
      if (!diagnosticsReady) pendingReasons.push('Diagnóstico local indisponível');
      if (!supabaseOnline) pendingReasons.push('Back-end Supabase offline');
      if (!manifestReady) pendingReasons.push('Manifesto remoto offline');
      if (!syncReady) pendingReasons.push('Inspeção de mods pendente');
      if (!updateCheckReady) pendingReasons.push('Checagem de versão pendente');
      if (!serverChecked) pendingReasons.push('Verificando servidor do jogo...');
      else if (!serverOnline) pendingReasons.push(`${activeServer?.label || 'Servidor'} offline`);
    }

    const allSystemsOnline =
      !booting &&
      !isRefreshingEnv &&
      diagnosticsReady &&
      manifestReady &&
      supabaseOnline &&
      syncReady &&
      updateCheckReady &&
      serverChecked &&
      serverOnline;

    return {
      booting,
      diagnosticsReady,
      manifestReady,
      supabaseOnline,
      syncReady,
      updateCheckReady,
      serverChecked,
      serverOnline,
      allSystemsOnline,
      pendingReasons,
    };
  }, [
    activeServer?.label,
    authInitialized,
    diagnostics,
    isBooting,
    isRefreshingEnv,
    manifest,
    manifestSource,
    serverProbe,
    settings,
    supabaseOnline,
    syncReport,
    updateInfo,
  ]);

  const handleLoginDiscord = async () => {
    if (!systemReadiness.allSystemsOnline) return;
    setAuthLoading(true);
    setAuthError(null);
    try {
      const redirectUrl = await tauriBridge.startDiscordOAuthListener();
      const oauthUrl = await buildDiscordOAuthUrl(redirectUrl);
      await tauriBridge.openExternalUrl(oauthUrl);
    } catch (err) {
      const msg = formatAppError(err, 'Nao foi possivel iniciar o login via Discord.');
      void tauriBridge.logFrontendEvent('ERROR', 'AUTH', msg);
      setAuthError(msg);
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  const handleSaveSettings = async (next: LauncherSettings) => {
    const saved = await tauriBridge.updateSettings(next);
    setSettings(saved);
    await refreshLauncherEnvironment(saved.manifestUrl);
    setBannerNotice({ tone: 'success', text: 'Ajustes salvos e ambiente reverificado.' });
  };

  const handleSelectServer = async (id: string) => {
    if (!settings) return;
    setServerProbe(null);
    const updated = await tauriBridge.updateSettings({ ...settings, selectedServer: id });
    setSettings(updated);
  };

  const handleSyncNow = async (): Promise<SyncInspectionReport | null> => {
    if (!systemReadiness.allSystemsOnline || diagnostics?.gameRunning) return null;
    setIsSyncing(true);
    setBannerNotice(null);
    try {
      const updated = await tauriBridge.runFullSync(settings?.manifestUrl);
      setSyncReport(updated);
      const diag = await tauriBridge.getDiagnostics();
      setDiagnostics(diag);
      soundFx.playSparkle();
      setBannerNotice({ tone: 'success', text: 'Mods e cliente sincronizados com sucesso.' });
      return updated;
    } catch (err) {
      const msg = formatAppError(err, 'Falha durante a sincronizacao.');
      void tauriBridge.logFrontendEvent('ERROR', 'SYNC', msg);
      void tauriBridge.getLogsOverview().then(setLogsOverview).catch(() => undefined);
      setBannerNotice({
        tone: 'error',
        text: msg,
      });
      return null;
    } finally {
      setIsSyncing(false);
      window.setTimeout(() => setSyncProgress(null), 1800);
    }
  };

  const handlePlayNow = async () => {
    if (!user || !activeServer || !systemReadiness.allSystemsOnline || diagnostics?.gameRunning) return;
    if (!activeApp || activeApp.status !== 'approved' || activeApp.deleted_at) {
      setBannerNotice({
        tone: 'error',
        text: 'Nenhum personagem aprovado e ativo disponível para seleção. Crie ou aguarde aprovação no Portal Web.',
      });
      return;
    }
    setIsLaunching(true);
    setBannerNotice(null);
    try {
      let report = await tauriBridge.inspectModsAndRuntime(settings?.manifestUrl);
      if (!report.readyToPlay) {
        const synced = await handleSyncNow();
        if (!synced?.readyToPlay) {
          return;
        }
        report = synced;
      }

      const ticketData = await issueServerJoinTicket(activeApp?.id || null);
      await tauriBridge.launchAccioClient({
        host: activeServer.host,
        port: activeServer.port,
        ticket: ticketData.ticket,
        nickname: ticketData.nickname || user.global_name || user.username,
      });

      setBannerNotice({
        tone: 'success',
        text: `Iniciando Hogwarts Legacy conectado em ${activeServer.label}...`,
      });
      const diag = await tauriBridge.getDiagnostics();
      setDiagnostics(diag);
    } catch (err) {
      const msg = formatAppError(err, 'Falha ao iniciar o jogo.');
      void tauriBridge.logFrontendEvent('ERROR', 'LAUNCH', msg);
      void tauriBridge.getLogsOverview().then(setLogsOverview).catch(() => undefined);
      setBannerNotice({
        tone: 'error',
        text: msg,
      });
    } finally {
      setIsLaunching(false);
    }
  };

  const handleApplyUpdate = async () => {
    if (!updateInfo) return;
    if (!updateInfo.officialUpdate && (!updateInfo.downloadUrl || !systemReadiness.allSystemsOnline)) return;
    setUpdateError(null);
    setUpdatingApp(true);
    setUpdateProgress({ phase: 'downloading', downloadedBytes: 0, totalBytes: null, percent: 0 });
    try {
      await installUnifiedLauncherUpdate(updateInfo, (p) => {
        setUpdateProgress(p);
      });
    } catch (err) {
      const msg = formatAppError(err, 'Nao foi possivel baixar ou verificar a atualizacao.');
      void tauriBridge.logFrontendEvent('ERROR', 'UPDATE', msg);
      setUpdateError({ context: 'install', message: msg });
      setBannerNotice({
        tone: 'error',
        text: msg,
      });
      setUpdatingApp(false);
      setUpdateProgress(null);
    }
  };

  const updateToastPhase = useMemo<UpdateToastPhase>(() => {
    if (updatingApp) {
      if (updateProgress?.phase === 'restarting') return 'restarting';
      if (updateProgress?.phase === 'installing') return 'installing';
      return 'downloading';
    }
    if (updateError) return 'error';
    if (updateInfo?.updateAvailable) return 'available';
    if (isCheckingUpdate) return 'checking';
    return 'idle';
  }, [isCheckingUpdate, updateError, updateInfo?.updateAvailable, updateProgress?.phase, updatingApp]);

  const updateToastKey = useMemo(() => {
    if (updateToastPhase === 'error') {
      return `error:${updateError?.context || 'unknown'}:${updateInfo?.latestVersion || 'none'}`;
    }
    if (updateToastPhase === 'available') {
      return `available:${updateInfo?.latestVersion || 'unknown'}`;
    }
    if (updateToastPhase === 'checking') {
      return 'checking';
    }
    return '';
  }, [updateError?.context, updateInfo?.latestVersion, updateToastPhase]);

  const updateToastVisible =
    !showSplash &&
    updateToastPhase !== 'idle' &&
    !(updateToastKey && dismissedUpdateKeys[updateToastKey]);

  const handleDismissUpdateToast = useCallback(() => {
    if (!updateToastKey) return;
    setDismissedUpdateKeys((prev) => ({ ...prev, [updateToastKey]: true }));
  }, [updateToastKey]);

  const handleClearCache = async () => {
    if (!systemReadiness.allSystemsOnline || diagnostics?.gameRunning || isSyncing) return;
    try {
      const removed = await tauriBridge.clearResourceCache();
      void tauriBridge.logFrontendEvent('INFO', 'CACHE', `Limpeza .fwpak concluida (${removed} pasta(s)).`);
      setBannerNotice({
        tone: 'info',
        text:
          removed > 0
            ? `Cache de resources limpo (${removed} pasta(s)). O jogo baixará os pacotes limpos na próxima conexão.`
            : 'Nenhum cache local pendente para remoção.',
      });
    } catch (err) {
      const msg = formatAppError(err, 'Erro ao limpar cache.');
      void tauriBridge.logFrontendEvent('ERROR', 'CACHE', msg);
      setBannerNotice({
        tone: 'error',
        text: msg,
      });
    }
  };

  const handleExportLog = async (): Promise<LogExportResult> => {
    const summaryLines = [
      `allSystemsOnline=${systemReadiness.allSystemsOnline}`,
      `booting=${systemReadiness.booting} | supabaseOnline=${systemReadiness.supabaseOnline} | manifestReady=${systemReadiness.manifestReady} | serverOnline=${systemReadiness.serverOnline}`,
      `pendingReasons=${systemReadiness.pendingReasons.join(', ') || 'nenhuma'}`,
      `authUser=${user ? `${user.global_name || user.username} (${userRole || 'user'})` : 'desconectado'}`,
      `ultimoAvisoUI=${bannerNotice?.text || 'nenhum'}`,
    ];
    const result = await tauriBridge.exportDiagnosticLog(settings?.manifestUrl, summaryLines.join('\n'));
    const nextOverview = await tauriBridge.getLogsOverview().catch(() => null);
    if (nextOverview) {
      setLogsOverview(nextOverview);
    }
    setBannerNotice({
      tone: 'success',
      text: `Log salvo: ${result.fileName}`,
    });
    return result;
  };

  const refreshClientLogState = useCallback(async () => {
    try {
      const inspected = await tauriBridge.inspectClientLog(manifest?.clientRuntime?.arcanempVersion ?? null);
      setClientLogInspection(inspected);
    } catch {
      setClientLogInspection(null);
    }
    if (user?.id) {
      try {
        const rl = await tauriBridge.getClientLogRateLimit(user.id);
        setClientLogRateLimit(rl);
        setClientLogCooldown(rl.allowed ? 0 : Math.max(0, rl.retryAfterSeconds));
      } catch {
        setClientLogRateLimit(null);
      }
    } else {
      setClientLogRateLimit(null);
      setClientLogCooldown(0);
    }
  }, [manifest?.clientRuntime?.arcanempVersion, user?.id]);

  useEffect(() => {
    if (activeTab === 'settings' || sendLogModalOpen) {
      void refreshClientLogState();
    }
  }, [activeTab, sendLogModalOpen, settings?.arcanempClientDir, refreshClientLogState]);

  useEffect(() => {
    if (clientLogCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setClientLogCooldown((prev) => {
        if (prev <= 1) {
          setClientLogRateLimit((old) =>
            old ? { ...old, allowed: true, retryAfterSeconds: 0, nextAllowedUnixSecs: null } : old
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [clientLogCooldown > 0]);

  const handleOpenSendClientLog = async () => {
    setSendLogPhase('idle');
    setSendLogError(null);
    setSendLogResult(null);
    setSendLogModalOpen(true);
    await refreshClientLogState();
  };

  const handleOpenClientLogsFolder = async () => {
    try {
      await tauriBridge.openClientLogsFolder();
    } catch (err) {
      setBannerNotice({
        tone: 'error',
        text: formatAppError(err, 'Não foi possível abrir a pasta de logs do cliente.'),
      });
    }
  };

  const handleSendClientLog = async (values: { title: string; description: string }) => {
    if (!user?.id) {
      setSendLogPhase('error');
      setSendLogError('Entre com sua conta Discord para enviar o log do cliente.');
      return;
    }
    setSendLogPhase('sending');
    setSendLogError(null);
    try {
      const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (sessionErr || !accessToken) {
        setSendLogPhase('error');
        setSendLogError('Sua sessão expirou. Entre novamente com sua conta Discord e tente de novo.');
        return;
      }

      const res = await tauriBridge.sendClientLog({
        accessToken,
        userId: user.id,
        title: values.title,
        description: values.description,
        manifestClientVersion: manifest?.clientRuntime?.arcanempVersion ?? null,
      });
      setSendLogResult(res);
      setSendLogPhase('success');
      soundFx.playSparkle();
      const cooldown = Math.max(1, res.cooldownSeconds || 300);
      setClientLogCooldown(cooldown);
      setClientLogRateLimit({
        allowed: false,
        retryAfterSeconds: cooldown,
        nextAllowedUnixSecs: Math.floor(Date.now() / 1000) + cooldown,
        windowSeconds: cooldown,
      });
      setBannerNotice({
        tone: 'success',
        text: `Log do cliente enviado para o suporte: ${res.fileName}`,
      });
    } catch (err) {
      const msg = formatAppError(err, 'Erro ao enviar o log do cliente. Tente novamente.');
      setSendLogPhase('error');
      setSendLogError(msg);
      // Sincroniza rate limit caso o servidor tenha retornado 429
      try {
        const rl = await tauriBridge.getClientLogRateLimit(user.id);
        setClientLogRateLimit(rl);
        setClientLogCooldown(rl.allowed ? 0 : Math.max(0, rl.retryAfterSeconds));
      } catch {
        // mantem estado atual sem mascarar o erro
      }
    }
  };

  const modsPendingCount = useMemo(
    () =>
      (syncReport?.mods?.filter((m) => m.status !== 'synced').length || 0) +
      (syncReport?.missingRuntimeCount || 0),
    [syncReport]
  );

  const primaryAction = useMemo<{
    tone: PlayActionTone;
    label: string;
    sublabel: string;
    disabled: boolean;
    busy: boolean;
    progressPercent: number | null;
    onClick: () => void;
  }>(() => {
    const arcanempVer = manifest?.clientRuntime?.arcanempVersion || '1.21.1';
    const modsTotal = syncReport?.mods?.length || 0;
    const modsReady = syncReport?.mods?.filter((m) => m.status === 'synced').length || 0;

    if (isLaunching) {
      return {
        tone: 'launching',
        label: 'ENTRANDO...',
        sublabel: 'Abrindo Hogwarts Legacy · ArcaneMP',
        disabled: true,
        busy: true,
        progressPercent: null,
        onClick: () => {},
      };
    }
    if (isSyncing) {
      const pct = typeof syncProgress?.percent === 'number' ? Math.max(0, Math.min(100, syncProgress.percent)) : null;
      return {
        tone: 'sync',
        label: pct !== null ? `SINCRONIZANDO ${Math.round(pct)}%` : 'SINCRONIZANDO...',
        sublabel: syncProgress?.message || 'Preparando mods e arquivos do jogo',
        disabled: true,
        busy: true,
        progressPercent: pct,
        onClick: () => {},
      };
    }
    if (systemReadiness.booting || isRefreshingEnv) {
      return {
        tone: 'sync',
        label: 'VERIFICANDO...',
        sublabel: 'Conferindo servidor, mods e versão',
        disabled: true,
        busy: true,
        progressPercent: null,
        onClick: () => {},
      };
    }
    if (serverProbe && !serverProbe.online) {
      return {
        tone: 'offline',
        label: 'SERVIDOR OFFLINE',
        sublabel: `${activeServer?.label || 'Accio RP'} indisponível no momento`,
        disabled: false,
        busy: false,
        progressPercent: null,
        onClick: () => void refreshLauncherEnvironment(settings?.manifestUrl),
      };
    }
    if (!systemReadiness.allSystemsOnline) {
      return {
        tone: 'error',
        label: 'VERIFICAR',
        sublabel: systemReadiness.pendingReasons[0] || 'Sistema pendente de verificação',
        disabled: false,
        busy: false,
        progressPercent: null,
        onClick: () => void refreshLauncherEnvironment(settings?.manifestUrl),
      };
    }
    if (!user) {
      return {
        tone: 'login',
        label: 'ENTRAR',
        sublabel: 'Conecte sua conta Discord para jogar',
        disabled: authLoading,
        busy: authLoading,
        progressPercent: null,
        onClick: () => void handleLoginDiscord(),
      };
    }
    if (!activeApp) {
      return {
        tone: 'login',
        label: 'CADASTRAR',
        sublabel: 'Aprovação do Ministério necessária no site',
        disabled: false,
        busy: false,
        progressPercent: null,
        onClick: () => setAccountDrawerOpen(true),
      };
    }
    if (!syncReport?.readyToPlay) {
      return {
        tone: 'update',
        label: 'SINCRONIZAR',
        sublabel: `${modsPendingCount} pendência(s) · v${arcanempVer}`,
        disabled: false,
        busy: false,
        progressPercent: null,
        onClick: () => void handleSyncNow(),
      };
    }
    return {
      tone: 'play',
      label: 'JOGAR',
      sublabel: `Pronto para jogar · ${modsReady}/${modsTotal} mods · v${arcanempVer}`,
      disabled: false,
      busy: false,
      progressPercent: null,
      onClick: () => void handlePlayNow(),
    };
  }, [
    activeApp,
    activeServer?.label,
    authLoading,
    handleLoginDiscord,
    handlePlayNow,
    handleSyncNow,
    isLaunching,
    isRefreshingEnv,
    isSyncing,
    manifest?.clientRuntime?.arcanempVersion,
    modsPendingCount,
    refreshLauncherEnvironment,
    serverProbe,
    settings?.manifestUrl,
    syncProgress,
    syncReport,
    systemReadiness.allSystemsOnline,
    systemReadiness.booting,
    systemReadiness.pendingReasons,
    user,
  ]);

  const activeRailId: RailSectionId = newsCrystalsOpen
    ? (newsCrystalsTab === 'crystals' ? 'crystals' : 'news')
    : sendLogModalOpen
      ? 'logs'
      : activeTab;

  const pageTitle = activeTab === 'mods'
    ? 'Mods & Sincronia'
    : activeTab === 'settings'
      ? 'Configurações'
      : 'Início';

  const handleRailSelect = (id: RailSectionId) => {
    if (id === 'home') {
      setNewsCrystalsOpen(false);
      setSendLogModalOpen(false);
      setActiveTab('home');
      return;
    }
    if (id === 'news') {
      setSendLogModalOpen(false);
      setSelectedNewsPostId(null);
      setNewsCrystalsTab('news');
      setNewsCrystalsOpen(true);
      return;
    }
    if (id === 'crystals') {
      setSendLogModalOpen(false);
      setNewsCrystalsTab('crystals');
      setNewsCrystalsOpen(true);
      return;
    }
    if (id === 'logs') {
      setNewsCrystalsOpen(false);
      void handleOpenSendClientLog();
      return;
    }
    setNewsCrystalsOpen(false);
    setSendLogModalOpen(false);
    setActiveTab(id);
  };

  const hasAccountNotification = Boolean(updateInfo?.updateAvailable || modsPendingCount > 0);
  const displayVersion = updateInfo?.currentVersion || '0.0.12.a';

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#0A0808] text-[#F3EDE2]">
      {showSplash && (
        <OpeningSplash
          displayVersion={displayVersion}
          reducedMotion={Boolean(settings?.reducedMotion)}
          onComplete={() => setShowSplash(false)}
        />
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <IconRail
          activeId={activeRailId}
          onSelect={handleRailSelect}
          onGoHome={() => {
            setNewsCrystalsOpen(false);
            setSendLogModalOpen(false);
            setActiveTab('home');
            setOverviewMode('overview');
          }}
          modsPendingCount={modsPendingCount}
          hasUnreadNews={newsPosts.length > 0}
          hasUpdate={Boolean(updateInfo?.updateAvailable)}
        />

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#110607]">
          <TitleBar
            pageTitle={pageTitle}
            displayVersion={displayVersion}
            serverProbe={serverProbe}
            serverLabel={activeServer?.label || 'Accio RP'}
            updateInfo={updateInfo}
            onApplyUpdate={handleApplyUpdate}
            updatingApp={updatingApp}
            updateProgress={updateProgress}
            allSystemsOnline={systemReadiness.allSystemsOnline}
            headerCenter={
              activeTab === 'home' ? (
                <SegmentedTabs active={overviewMode} onChange={setOverviewMode} />
              ) : null
            }
            headerRight={
              <div className="flex items-center gap-2">
                {(activeTab !== 'home' || overviewMode === 'notes') && (
                  <PlayActionPill
                    compact
                    tone={primaryAction.tone}
                    label={primaryAction.label}
                    disabled={primaryAction.disabled}
                    busy={primaryAction.busy}
                    progressPercent={primaryAction.progressPercent}
                    onClick={primaryAction.onClick}
                    reducedMotion={Boolean(settings?.reducedMotion)}
                  />
                )}
                <AccountPill
                  user={user}
                  serverOnline={Boolean(serverProbe?.online)}
                  hasNotification={hasAccountNotification}
                  isOpen={accountDrawerOpen}
                  onClick={() => setAccountDrawerOpen((prev) => !prev)}
                />
              </div>
            }
          />

          <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
            {bannerNotice && (
              <div className="shrink-0 px-6 pt-3">
                <div
                  className={`rounded-lg border px-3.5 py-2 text-xs ${bannerNotice.tone === 'error'
                      ? 'border-[#b5675e]/70 bg-[#5b1009]/50 text-[#f2b8b1]'
                      : bannerNotice.tone === 'success'
                        ? 'border-[#6e9e81]/70 bg-[#123524]/50 text-[#d7efe0]'
                        : 'border-[var(--hair)] bg-[#1D1515] text-[#F5D276]'
                    }`}
                >
                  {bannerNotice.text}
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto overflow-x-hidden">
              {activeTab === 'home' && (
                <HomeStage
                  manifest={manifest}
                  manifestWarning={manifestWarning}
                  activeApp={activeApp}
                  syncReport={syncReport}
                  loadingSkeleton={isBooting}
                  overviewMode={overviewMode}
                  playActionSlot={
                    <PlayActionPill
                      tone={primaryAction.tone}
                      label={primaryAction.label}
                      sublabel={primaryAction.sublabel}
                      disabled={primaryAction.disabled}
                      busy={primaryAction.busy}
                      progressPercent={primaryAction.progressPercent}
                      onClick={primaryAction.onClick}
                      reducedMotion={Boolean(settings?.reducedMotion)}
                    />
                  }
                  notesSlot={
                    <PatchNotesView
                      manifest={manifest}
                      fallbackVersion={displayVersion}
                      newsPosts={newsPosts}
                      newsLoading={newsLoading}
                      reducedMotion={Boolean(settings?.reducedMotion)}
                      onOpenNews={(postId) => {
                        setSelectedNewsPostId(postId ?? null);
                        setNewsCrystalsTab('news');
                        setNewsCrystalsOpen(true);
                      }}
                    />
                  }
                  onOpenPortal={(url) => void tauriBridge.openExternalUrl(url)}
                  onOpenModsTab={() => setActiveTab('mods')}
                  newsPosts={newsPosts}
                  newsLoading={newsLoading}
                  reducedMotion={Boolean(settings?.reducedMotion)}
                  newsModalOpen={newsCrystalsOpen}
                  onOpenNews={(postId) => {
                    setSelectedNewsPostId(postId ?? null);
                    setNewsCrystalsTab('news');
                    setNewsCrystalsOpen(true);
                  }}
                />
              )}

              {activeTab === 'mods' && (
                <div className="px-6 pt-5">
                  <ModsSyncStage
                    manifest={manifest}
                    syncReport={syncReport}
                    diagnostics={diagnostics}
                    isSyncing={isSyncing}
                    isRefreshing={isRefreshingEnv}
                    allSystemsOnline={systemReadiness.allSystemsOnline}
                    onSyncNow={() => void handleSyncNow()}
                    onRefreshCheck={() => void refreshLauncherEnvironment(settings?.manifestUrl)}
                    onClearCache={() => void handleClearCache()}
                    onOpenFolder={(p) => void tauriBridge.openFolder(p)}
                  />
                </div>
              )}

              {activeTab === 'settings' && (
                <div className="px-6 pt-5">
                  <SettingsStage
                    settings={settings}
                    diagnostics={diagnostics}
                    updateInfo={updateInfo}
                    logsOverview={logsOverview}
                    clientLogInspection={clientLogInspection}
                    clientLogCooldown={clientLogCooldown}
                    user={user}
                    allSystemsOnline={systemReadiness.allSystemsOnline}
                    isRefreshing={isRefreshingEnv}
                    updatingApp={updatingApp}
                    updateProgress={updateProgress}
                    onSaveSettings={handleSaveSettings}
                    onCheckUpdate={() => void refreshLauncherEnvironment(settings?.manifestUrl, true)}
                    onInstallUpdate={() => void handleApplyUpdate()}
                    onExportLog={handleExportLog}
                    onOpenSendClientLog={() => void handleOpenSendClientLog()}
                    onOpenClientLogsFolder={() => void handleOpenClientLogsFolder()}
                    onOpenFolder={(p) => void tauriBridge.openFolder(p)}
                  />
                </div>
              )}
            </div>
          </main>
        </div>
      </div>

      <AccountDrawer
        isOpen={accountDrawerOpen}
        onClose={() => setAccountDrawerOpen(false)}
        reducedMotion={Boolean(settings?.reducedMotion)}
        user={user}
        userRole={userRole}
        authLoading={authLoading}
        authError={authError}
        onLoginDiscord={() => void handleLoginDiscord()}
        onLogout={() => void handleLogout()}
        readinessOnline={systemReadiness.allSystemsOnline}
        approvedApplications={approvedApplications}
        selectedApplicationId={selectedAppId}
        onSelectApplication={setSelectedAppId}
        pendingApplicationsCount={nonApprovedApplications.length}
        deletedApplicationsCount={deletedApplications.length}
        crystalBalance={crystalWallet?.balance ?? null}
        onOpenCrystals={() => {
          setAccountDrawerOpen(false);
          setNewsCrystalsTab('crystals');
          setNewsCrystalsOpen(true);
        }}
        syncReport={syncReport}
        arcanempVersion={manifest?.clientRuntime?.arcanempVersion ?? null}
        serverProbe={serverProbe}
        servers={serverList}
        selectedServerId={settings?.selectedServer || activeServer?.id}
        onSelectServer={(id) => void handleSelectServer(id)}
        onOpenPortal={(url) => void tauriBridge.openExternalUrl(url)}
        onOpenSettings={() => {
          setAccountDrawerOpen(false);
          setActiveTab('settings');
        }}
        onOpenSendLog={() => {
          setAccountDrawerOpen(false);
          void handleOpenSendClientLog();
        }}
      />

      <SendClientLogModal
        isOpen={sendLogModalOpen}
        user={user}
        inspection={clientLogInspection}
        rateLimit={clientLogRateLimit}
        cooldownRemaining={clientLogCooldown}
        phase={sendLogPhase}
        errorMessage={sendLogError}
        result={sendLogResult}
        onClose={() => {
          setSendLogModalOpen(false);
          if (sendLogPhase === 'success') {
            setSendLogPhase('idle');
            setSendLogResult(null);
          }
        }}
        onSubmit={handleSendClientLog}
        onResetFeedback={() => {
          setSendLogPhase('idle');
          setSendLogError(null);
        }}
      />

      <NewsCrystalsModal
        isOpen={newsCrystalsOpen}
        initialTab={newsCrystalsTab}
        initialPostId={selectedNewsPostId}
        onClose={() => setNewsCrystalsOpen(false)}
        user={user}
        newsPosts={newsPosts}
        newsLoading={newsLoading}
        crystalWallet={crystalWallet}
        crystalsLoading={crystalsLoading}
        onRefresh={() => {
          void refreshNewsFeed();
          if (user?.id) void refreshCrystals(user.id);
        }}
        onOpenPortal={(url) => void tauriBridge.openExternalUrl(url)}
        onLoginDiscord={() => {
          setNewsCrystalsOpen(false);
          void handleLoginDiscord();
        }}
      />

      {/* Aviso flutuante de atualização (z-40: abaixo do modal z-50, fora da sidebar Jogar) */}
      <FloatingUpdateToast
        visible={updateToastVisible}
        phase={updateToastPhase}
        updateInfo={updateInfo}
        progress={updateProgress}
        errorMessage={updateError?.message ?? null}
        errorContext={updateError?.context ?? null}
        canInstall={Boolean(updateInfo?.officialUpdate || systemReadiness.allSystemsOnline)}
        reducedMotion={Boolean(settings?.reducedMotion)}
        modalOpen={newsCrystalsOpen || accountDrawerOpen || sendLogModalOpen}
        onInstall={() => void handleApplyUpdate()}
        onRetryCheck={() => void refreshLauncherEnvironment(settings?.manifestUrl, true)}
        onDismiss={handleDismissUpdateToast}
      />
    </div>
  );
};

