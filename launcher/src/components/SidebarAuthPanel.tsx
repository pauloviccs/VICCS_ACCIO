import React from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Gem,
  LogIn,
  LogOut,
  Play,
  RefreshCw,
  Server,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CharacterApplication,
  DiscordUser,
  EnvironmentDiagnostics,
  ServerEndpointSpec,
  ServerProbeResult,
  SyncInspectionReport,
  SyncProgressEvent,
  SystemReadiness,
  UserRole,
} from '../types/launcher';
import {
  formatStatusBadge,
  formatTicketCode,
  isStaffRole,
  resolveApplicationHouse,
} from '../lib/theme';
import { formatCrystalBalance, PORTAL_URL } from '../lib/supabase';
import { soundFx } from '../lib/sound';
import { ArcaneFrame } from './ArcaneOrnaments';

interface SidebarAuthPanelProps {
  user: DiscordUser | null;
  userRole: UserRole | null;
  authLoading: boolean;
  authError: string | null;
  applications: CharacterApplication[];
  deletedApplicationsCount?: number;
  pendingApplicationsCount?: number;
  selectedApplicationId: string | null;
  onSelectApplication: (id: string) => void;
  onLoginDiscord: () => void;
  onLogout: () => void;
  onOpenPortal: (url: string) => void;
  syncReport: SyncInspectionReport | null;
  syncProgress: SyncProgressEvent | null;
  isSyncing: boolean;
  isLaunching: boolean;
  diagnostics: EnvironmentDiagnostics | null;
  servers: ServerEndpointSpec[];
  selectedServerId: string;
  onSelectServer: (id: string) => void;
  serverProbe: ServerProbeResult | null;
  readiness: SystemReadiness;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onSyncNow: () => void;
  onPlayNow: () => void;
  crystalBalance?: number | null;
  onOpenCrystals?: () => void;
}

export const SidebarAuthPanel: React.FC<SidebarAuthPanelProps> = ({
  user,
  userRole,
  authLoading,
  authError,
  applications,
  deletedApplicationsCount = 0,
  pendingApplicationsCount = 0,
  selectedApplicationId,
  onSelectApplication,
  onLoginDiscord,
  onLogout,
  onOpenPortal,
  syncReport,
  syncProgress,
  isSyncing,
  isLaunching,
  diagnostics,
  servers,
  selectedServerId,
  onSelectServer,
  serverProbe,
  readiness,
  soundEnabled,
  onToggleSound,
  onSyncNow,
  onPlayNow,
  crystalBalance = null,
  onOpenCrystals,
}) => {
  const activeApp = applications.find((a) => a.id === selectedApplicationId) || applications[0] || null;
  const { meta: houseMeta, isSorted } = resolveApplicationHouse(activeApp);
  const statusBadge = formatStatusBadge(activeApp?.status);
  const staff = isStaffRole(userRole);
  const visibleServers = servers.filter((srv) => !srv.staffOnly || staff);

  const needsSync = Boolean(syncReport && !syncReport.readyToPlay);
  const gameRunning = Boolean(diagnostics?.gameRunning);
  const systemsReady = readiness.allSystemsOnline;

  const playableApp =
    activeApp && activeApp.status === 'approved' && !activeApp.deleted_at ? activeApp : null;
  const canSync = systemsReady && !isSyncing && !gameRunning;
  const canPlay = Boolean(user && playableApp) && systemsReady && !isSyncing && !isLaunching && !gameRunning;

  return (
    <aside className="relative z-20 flex h-full w-[348px] shrink-0 flex-col justify-between border-r border-[var(--hair)] bg-[#080d16]/96 p-4">
      <div className="space-y-3.5 overflow-y-auto pr-1">
        {/* Card da Conta Discord & Personagem (estilo Riot Sidebar) */}
        <ArcaneFrame interactive className="p-4 animate-stagger-in">
          {!user ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="eyebrow text-[10px]">Portal Accio RP</span>
                <Sparkles className="h-4 w-4 text-[var(--house-accent)]" />
              </div>
              <h2 className="font-display text-lg text-[#F3EDE2]">Entre com seu Discord</h2>
              <p className="text-xs leading-relaxed text-[#C2B6AA]">
                Use a mesma conta do site oficial para carregar sua ficha, casa, varinha e entrar direto no servidor sem digitar IP.
              </p>
              {authError && (
                <div className="border border-[#b5675e]/60 bg-[#5b1009]/40 p-2.5 text-[11px] text-[#f2b8b1]">
                  {authError}
                </div>
              )}
              <button
                type="button"
                disabled={authLoading || !readiness.allSystemsOnline}
                title={
                  !readiness.allSystemsOnline
                    ? 'Aguardando todos os sistemas ficarem online para autenticar.'
                    : undefined
                }
                onMouseEnter={() => soundFx.playHover()}
                onClick={() => {
                  soundFx.playClick();
                  onLoginDiscord();
                }}
                className="btn-bevel-primary flex w-full items-center justify-center gap-2 py-3 text-xs font-bold cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                {authLoading || readiness.booting ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <LogIn className="h-4 w-4" />
                )}
                <span>
                  {authLoading
                    ? 'Aguardando Navegador...'
                    : readiness.booting
                      ? 'Verificando Sistemas...'
                      : !readiness.allSystemsOnline
                        ? 'Aguardando Sistemas'
                        : 'Entrar com Discord'}
                </span>
              </button>
              <button
                type="button"
                onMouseEnter={() => soundFx.playHover()}
                onClick={() => {
                  soundFx.playClick();
                  onOpenPortal(PORTAL_URL);
                }}
                className="flex w-full items-center justify-center gap-1.5 border border-[var(--hair-soft)] bg-[#1D1515]/80 py-2 text-[11px] text-[#C2B6AA] transition-all duration-200 hover:border-[var(--house-border)] hover:text-[#F5D276] active:scale-[0.98] cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Criar ficha no Portal Web</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {user.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.username}
                      className="h-10 w-10 rounded-full border border-[var(--house-border-strong)] object-cover transition-transform duration-300 hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--house-border)] bg-[#1D1515] font-display text-sm text-[var(--house-accent)]">
                      {user.username.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#F3EDE2]">
                      {user.global_name || user.username}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--house-accent)]">
                        {userRole || 'user'}
                      </span>
                      {staff && (
                        <span className="border border-[var(--house-border)] bg-[#1D1515] px-1.5 py-0.2 text-[9px] uppercase tracking-widest text-[#F5D276]">
                          Staff
                        </span>
                      )}
                      {onOpenCrystals && (
                        <button
                          type="button"
                          onMouseEnter={() => soundFx.playHover()}
                          onClick={() => {
                            soundFx.playClick();
                            onOpenCrystals();
                          }}
                          title="Abrir Cofre de Cristais da Conta"
                          className="inline-flex items-center gap-1 border border-[#D89B35]/45 bg-[#2B080A]/60 px-1.5 py-0.2 font-mono text-[10px] text-[#F5D276] hover:border-[#F5D276] cursor-pointer"
                        >
                          <Gem className="h-2.5 w-2.5 text-[#D89B35]" />
                          <span>{formatCrystalBalance(crystalBalance)}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  title="Sair da conta"
                  onMouseEnter={() => soundFx.playHover()}
                  onClick={() => {
                    soundFx.playClick();
                    onLogout();
                  }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--hair-soft)] bg-[#1D1515] text-[#96877A] transition-all duration-200 hover:border-[#b5675e]/60 hover:text-[#f2b8b1] active:scale-90 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>

              {applications.length > 0 && activeApp ? (
                <div className="space-y-2 border-t border-[var(--hair-soft)] pt-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={houseMeta.emblem}
                        alt={houseMeta.name}
                        className="h-7 w-7 shrink-0 object-contain"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-display text-sm text-[#F3EDE2]">
                          {activeApp.first_name} {activeApp.last_name}
                        </p>
                        <p className="text-[11px] text-[#C2B6AA]">
                          {houseMeta.name} {isSorted ? '(Oficial)' : '(Portal)'} ·{' '}
                          <span className="font-mono text-[10px]">{formatTicketCode(activeApp)}</span>
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-block border px-2 py-0.5 text-[10px] font-semibold ${statusBadge.toneClass}`}>
                      {statusBadge.label}
                    </span>
                    {applications.length > 1 && (
                      <select
                        value={activeApp.id || ''}
                        onChange={(e) => {
                          soundFx.playClick();
                          onSelectApplication(e.target.value);
                        }}
                        className="border border-[var(--hair)] bg-[#1D1515] px-2 py-1 text-[11px] text-[#F3EDE2] outline-none transition hover:border-[var(--house-border-strong)] cursor-pointer"
                      >
                        {applications.map((app) => (
                          <option key={app.id} value={app.id}>
                            {app.first_name} {app.last_name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2 border-t border-[var(--hair-soft)] pt-2.5">
                  <p className="text-[11px] text-[#C2B6AA]">
                    {pendingApplicationsCount > 0
                      ? 'Sua ficha ainda aguarda aprovação ministerial. Apenas personagens aprovados e ativos aparecem aqui para jogar.'
                      : deletedApplicationsCount > 0
                        ? 'Seu personagem anterior foi deletado. Crie uma nova ficha aprovada no Portal Web para jogar.'
                        : 'Nenhum personagem aprovado encontrado. Crie sua ficha no portal e aguarde a aprovação.'}
                  </p>
                  <button
                    type="button"
                    onMouseEnter={() => soundFx.playHover()}
                    onClick={() => {
                      soundFx.playClick();
                      onOpenPortal(PORTAL_URL);
                    }}
                    className="flex w-full items-center justify-center gap-1.5 border border-[var(--hair)] bg-[#1D1515] py-1.5 text-[11px] text-[var(--house-accent)] transition hover:border-[var(--house-border-strong)] cursor-pointer"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Enviar Ficha no Site</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </ArcaneFrame>

        {/* Bloco de Sincronia Pré-Voo */}
        <ArcaneFrame interactive className="p-3.5 space-y-2.5 animate-stagger-in" style={{ animationDelay: '70ms' }}>
          <div className="flex items-center justify-between">
            <span className="eyebrow text-[10px]">Sincronia Servidor</span>
            <span className="font-mono text-[10px] text-[#96877A]">
              {syncReport ? `${syncReport.resourceCount} resources` : '...'}
            </span>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#C2B6AA]">Mods Obrigatórios</span>
              {syncReport ? (
                syncReport.needsSyncCount === 0 ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#9fd3b4]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {syncReport.mods.length}/{syncReport.mods.length}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#F5D276]">
                    <ShieldAlert className="h-3.5 w-3.5" /> {syncReport.needsSyncCount} pendente(s)
                  </span>
                )
              ) : (
                <span className="font-mono text-[11px] text-[#96877A]">Verificando...</span>
              )}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[#C2B6AA]">Cliente ArcaneMP</span>
              {syncReport ? (
                syncReport.missingRuntimeCount === 0 ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#9fd3b4]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Pronto
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#f2b8b1]">
                    <ShieldAlert className="h-3.5 w-3.5" /> {syncReport.missingRuntimeCount} faltando
                  </span>
                )
              ) : (
                <span className="font-mono text-[11px] text-[#96877A]">...</span>
              )}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[#C2B6AA]">Hogwarts Legacy</span>
              <span
                className={`font-mono text-[11px] ${
                  diagnostics?.hogwartsExeFound ? 'text-[#9fd3b4]' : 'text-[#f2b8b1]'
                }`}
              >
                {diagnostics?.hogwartsExeFound ? 'Detectado' : 'Ajustar Pasta'}
              </span>
            </div>
          </div>

          {(isSyncing || syncProgress) && (
            <div className="space-y-1.5 border-t border-[var(--hair-soft)] pt-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="truncate text-[#F5D276]">
                  {syncProgress?.message || 'Sincronizando arquivos...'}
                </span>
                <span className="font-mono text-[#F3EDE2]">
                  {Math.round(syncProgress?.percent ?? 0)}%
                </span>
              </div>
              <div className="relative h-2 w-full overflow-hidden bg-[#1D1515] border border-[var(--hair-soft)]">
                <div
                  className="h-full bg-gradient-to-r from-[var(--house-btn-end)] via-[var(--house-btn-mid)] to-[var(--house-btn-start)] transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(4, syncProgress?.percent ?? 15))}%` }}
                />
                <div className="animate-shimmer pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent" />
              </div>
            </div>
          )}
        </ArcaneFrame>

        {/* Seletor de Servidor (Dev Local apenas para Staff) */}
        {visibleServers.length > 1 && (
          <div className="border border-[var(--hair-soft)] bg-[#1D1515]/75 p-2.5">
            <label className="mb-1 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.18em] text-[#96877A]">
              <Server className="h-3 w-3 text-[var(--house-accent)]" />
              Destino Staff
            </label>
            <select
              value={selectedServerId}
              onChange={(e) => {
                soundFx.playClick();
                onSelectServer(e.target.value);
              }}
              className="w-full border border-[var(--hair)] bg-[#0A0808] px-2.5 py-1.5 text-xs text-[#F3EDE2] outline-none transition hover:border-[var(--house-border-strong)] cursor-pointer"
            >
              {visibleServers.map((srv) => (
                <option key={srv.id} value={srv.id}>
                  {srv.label} ({srv.host}:{srv.port})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Zona Inferior: CTA Principal Estilo Riot Client */}
      <div className="space-y-2.5 border-t border-[var(--hair-soft)] pt-3">
        {!systemsReady && readiness.pendingReasons.length > 0 && (
          <div className="flex items-center gap-2 border border-[#D89B35]/40 bg-[#2B080A]/70 px-2.5 py-1.5 text-[11px] text-[#F5D276]">
            {readiness.booting ? (
              <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--house-accent)]" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#f2b8b1]" />
            )}
            <span className="truncate">{readiness.pendingReasons[0]}</span>
          </div>
        )}

        {needsSync ? (
          <button
            type="button"
            disabled={!canSync}
            title={!systemsReady ? 'Aguardando todos os sistemas ficarem online.' : undefined}
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => {
              soundFx.playClick();
              onSyncNow();
            }}
            className="btn-bevel-primary flex w-full items-center justify-center gap-2.5 py-4 text-sm font-bold shadow-[0_10px_30px_var(--house-glow)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isSyncing || readiness.booting ? (
              <RefreshCw className="h-5 w-5 animate-spin" />
            ) : (
              <Download className="h-5 w-5" />
            )}
            <span>
              {readiness.booting
                ? 'Validando Sistemas...'
                : !systemsReady
                  ? 'Sistemas Offline'
                  : gameRunning
                    ? 'Hogwarts Aberto'
                    : isSyncing
                      ? 'Sincronizando...'
                      : 'Sincronizar & Preparar'}
            </span>
          </button>
        ) : (
          <button
            type="button"
            disabled={!canPlay}
            title={
              !systemsReady
                ? 'Aguardando todos os sistemas ficarem online.'
                : user && !playableApp
                  ? 'É necessário ter um personagem aprovado e ativo para embarcar.'
                  : undefined
            }
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => {
              soundFx.playSparkle();
              onPlayNow();
            }}
            className="btn-bevel-primary flex w-full items-center justify-center gap-2.5 py-4 text-base font-bold shadow-[0_10px_30px_var(--house-glow)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isLaunching || readiness.booting ? (
              <RefreshCw className="h-5 w-5 animate-spin" />
            ) : (
              <Play className="h-5 w-5 fill-current" />
            )}
            <span>
              {readiness.booting
                ? 'Validando Sistemas...'
                : !systemsReady
                  ? 'Sistemas Offline'
                  : gameRunning
                    ? 'Hogwarts Aberto'
                    : isLaunching
                      ? 'Conectando...'
                      : !user
                        ? 'Entre p/ Jogar'
                        : !playableApp
                          ? 'Sem Personagem Aprovado'
                          : 'Jogar'}
            </span>
          </button>
        )}

        <div className="flex items-center justify-between text-[11px] text-[#96877A]">
          <button
            type="button"
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => {
              soundFx.playClick();
              onToggleSound();
            }}
            className="inline-flex items-center gap-1.5 transition hover:text-[#F5D276] cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span>{soundEnabled ? 'SFX Ativo' : 'SFX Mudo'}</span>
          </button>

          <span
            className={`font-mono text-[10px] ${
              systemsReady
                ? 'text-[#9fd3b4]'
                : readiness.booting
                  ? 'text-[#F5D276]'
                  : 'text-[#f2b8b1]'
            }`}
          >
            {systemsReady
              ? 'Todos Sistemas Online'
              : readiness.booting
                ? 'Sincronizando Rede...'
                : serverProbe?.online
                  ? 'Aguardando Back-end'
                  : 'Servidor Offline'}
          </span>
        </div>
      </div>
    </aside>
  );
};

