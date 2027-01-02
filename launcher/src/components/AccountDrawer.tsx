import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Gem,
  LogIn,
  LogOut,
  RefreshCw,
  ScrollText,
  Settings,
  ShieldCheck,
  Server,
  Wand2,
  X,
} from 'lucide-react';
import {
  CharacterApplication,
  DiscordUser,
  ServerEndpointSpec,
  ServerProbeResult,
  SyncInspectionReport,
  UserRole,
} from '../types/launcher';
import {
  formatStatusBadge,
  isStaffRole,
  resolveApplicationHouse,
} from '../lib/theme';
import { formatCrystalBalance, PORTAL_URL } from '../lib/supabase';
import { soundFx } from '../lib/sound';

export interface AccountDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  reducedMotion?: boolean;
  user: DiscordUser | null;
  userRole: UserRole | null;
  authLoading: boolean;
  authError: string | null;
  onLoginDiscord: () => void;
  onLogout: () => void;
  readinessOnline?: boolean;
  approvedApplications: CharacterApplication[];
  selectedApplicationId: string | null;
  onSelectApplication: (id: string) => void;
  pendingApplicationsCount?: number;
  deletedApplicationsCount?: number;
  crystalBalance?: number | null;
  onOpenCrystals: () => void;
  syncReport: SyncInspectionReport | null;
  arcanempVersion?: string | null;
  serverProbe: ServerProbeResult | null;
  servers?: ServerEndpointSpec[];
  selectedServerId?: string;
  onSelectServer?: (id: string) => void;
  onOpenPortal: (url: string) => void;
  onOpenSettings: () => void;
  onOpenSendLog: () => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  user: 'Usuário',
  student: 'Estudante',
  mod: 'Moderação',
  admin: 'Admin',
  super_admin: 'Super Admin',
};

function getDisplayInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'A';
  return trimmed.charAt(0).toUpperCase();
}

function formatArcaneVersion(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^v/i, '');
  return cleaned ? `v${cleaned}` : null;
}

export const AccountDrawer: React.FC<AccountDrawerProps> = ({
  isOpen,
  onClose,
  reducedMotion = false,
  user,
  userRole,
  authLoading,
  authError,
  onLoginDiscord,
  onLogout,
  readinessOnline = true,
  approvedApplications,
  selectedApplicationId,
  onSelectApplication,
  pendingApplicationsCount = 0,
  deletedApplicationsCount = 0,
  crystalBalance = null,
  onOpenCrystals,
  syncReport,
  arcanempVersion = null,
  serverProbe,
  servers = [],
  selectedServerId,
  onSelectServer,
  onOpenPortal,
  onOpenSettings,
  onOpenSendLog,
}) => {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const drawerRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.avatar]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        soundFx.playClick();
        onClose();
        return;
      }
      if (event.key === 'Tab' && drawerRef.current) {
        const focusable = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const activeEl = document.activeElement;
      restoreFocusRef.current = activeEl instanceof HTMLElement ? activeEl : null;
      const frame = requestAnimationFrame(() => {
        closeButtonRef.current?.focus();
      });
      wasOpenRef.current = true;
      return () => cancelAnimationFrame(frame);
    }

    if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      const target = restoreFocusRef.current;
      restoreFocusRef.current = null;
      if (target && target.isConnected) {
        target.focus();
      }
    }
  }, [isOpen]);

  const displayName = user ? user.global_name || user.username : '';
  const showAvatar = Boolean(user?.avatar && !avatarFailed);
  const staff = isStaffRole(userRole);

  const activeApp =
    approvedApplications.find((app) => app.id === selectedApplicationId) ||
    approvedApplications[0] ||
    null;
  const { meta: houseMeta, isSorted } = resolveApplicationHouse(activeApp);

  const ministryBadge = activeApp
    ? formatStatusBadge(activeApp.status)
    : pendingApplicationsCount > 0
      ? formatStatusBadge('pending')
      : deletedApplicationsCount > 0
        ? formatStatusBadge('deleted')
        : null;

  const totalMods = syncReport ? syncReport.mods.length : 0;
  const readyMods = syncReport
    ? syncReport.mods.filter((mod) => mod.status === 'synced').length
    : 0;

  const formattedArcaneVersion = formatArcaneVersion(arcanempVersion);
  const arcaneOk = Boolean(syncReport && syncReport.missingRuntimeCount === 0);

  const serverOnline = Boolean(serverProbe?.online);
  const serverLabel = !serverProbe
    ? 'Verificando...'
    : serverOnline
      ? serverProbe.latencyMs !== null
        ? `Online · ${serverProbe.latencyMs}ms`
        : 'Online'
      : 'Offline';

  const backdropTransition = reducedMotion
    ? 'none'
    : 'opacity 220ms cubic-bezier(0.16, 1, 0.3, 1)';
  const drawerTransition = reducedMotion
    ? 'none'
    : isOpen
      ? 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1), visibility 0ms linear 0ms'
      : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1), visibility 0ms linear 220ms';

  const focusRingClass =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5D276] focus-visible:ring-offset-1 focus-visible:ring-offset-[#140809]';

  return (
    <>
      {/* Backdrop clicavel sutil */}
      <div
        aria-hidden="true"
        onClick={() => {
          soundFx.playClick();
          onClose();
        }}
        style={{ transition: backdropTransition }}
        className={[
          'fixed inset-0 z-40 bg-black/45',
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none',
        ].join(' ')}
      />

      {/* Gaveta lateral direita */}
      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label="Painel da conta"
        aria-hidden={!isOpen}
        style={{
          visibility: isOpen ? 'visible' : 'hidden',
          transition: drawerTransition,
        }}
        className={[
          'fixed inset-y-0 right-0 z-40 flex w-[340px] max-w-[92vw] flex-col rounded-l-2xl border-l border-[var(--hair)] bg-[#140809]/98 shadow-[-24px_0_60px_rgba(0,0,0,0.75)]',
          isOpen ? 'translate-x-0 pointer-events-auto' : 'translate-x-full pointer-events-none',
        ].join(' ')}
      >
        {/* Cabecalho do Perfil */}
        <header className="shrink-0 border-b border-[var(--hair-soft)] bg-[#1A0507]/70 px-4 py-3.5 rounded-tl-2xl">
          <div className="flex items-start justify-between gap-3">
            {user ? (
              <div className="flex min-w-0 items-center gap-3">
                {showAvatar ? (
                  <img
                    src={user.avatar || undefined}
                    alt={displayName}
                    onError={() => setAvatarFailed(true)}
                    className="h-11 w-11 shrink-0 rounded-full border border-[#D89B35]/65 object-cover"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="font-display flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#D89B35]/65 bg-[#2B080A] text-base font-bold text-[#F5D276]"
                  >
                    {getDisplayInitial(displayName)}
                  </div>
                )}

                <div className="min-w-0 space-y-1">
                  <p className="truncate font-display text-sm font-semibold tracking-wide text-[#F3EDE2]">
                    {displayName}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {staff && userRole && (
                      <span className="inline-flex items-center rounded-sm border border-[#D89B35]/60 bg-[#2B080A] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#F5D276]">
                        {ROLE_LABELS[userRole]}
                      </span>
                    )}
                    <span className="truncate font-mono text-[10px] text-[#96877A]">
                      @{user.username}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="min-w-0 space-y-0.5">
                <span className="eyebrow text-[10px]">Conta Accio RP</span>
                <h2 className="font-display text-base font-semibold text-[#F3EDE2]">
                  Conectar Conta Discord
                </h2>
              </div>
            )}

            <button
              ref={closeButtonRef}
              type="button"
              onClick={() => {
                soundFx.playClick();
                onClose();
              }}
              onMouseEnter={() => soundFx.playHover()}
              aria-label="Fechar painel da conta"
              className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[var(--hair-soft)] bg-[#140A0B] text-[#C2B6AA] transition-colors hover:border-[#D89B35]/60 hover:bg-[#2B080A] hover:text-[#F5D276] ${focusRingClass}`}
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>

          {!user && (
            <div className="mt-3 space-y-2.5">
              <p className="text-xs leading-relaxed text-[#C2B6AA]">
                Entre com a mesma conta Discord usada no site oficial para sincronizar seu cadastro e saldo de Cristais.
              </p>

              {authError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-[#b5675e]/60 bg-[#2B080A]/90 px-3 py-2 text-[11px] leading-relaxed text-[#f2b8b1]"
                >
                  <AlertTriangle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#f2b8b1]" />
                  <span className="break-words">{authError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={authLoading || !readinessOnline}
                onMouseEnter={() => soundFx.playHover()}
                onClick={() => {
                  soundFx.playClick();
                  onLoginDiscord();
                }}
                className={`btn-bevel-primary flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50 ${focusRingClass}`}
              >
                {authLoading ? (
                  <RefreshCw
                    aria-hidden="true"
                    className={`h-4 w-4 ${reducedMotion ? '' : 'animate-spin motion-reduce:animate-none'}`}
                  />
                ) : (
                  <LogIn aria-hidden="true" className="h-4 w-4" />
                )}
                <span>
                  {authLoading
                    ? 'Aguardando navegador...'
                    : !readinessOnline
                      ? 'Aguardando sistemas'
                      : 'Entrar com Discord'}
                </span>
              </button>
            </div>
          )}
        </header>

        {/* Conteudo agrupado */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3.5">
          {/* Card 1 — Cadastro no Ministerio */}
          <section
            aria-labelledby="account-drawer-ministry"
            className="space-y-2.5 rounded-lg border border-[var(--hair-soft)] bg-[#140A0B]/90 p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wand2 aria-hidden="true" className="h-3.5 w-3.5 text-[#D89B35]" />
                <h3
                  id="account-drawer-ministry"
                  className="font-display text-xs font-semibold uppercase tracking-[0.14em] text-[#F3EDE2]"
                >
                  Cadastro no Ministério
                </h3>
              </div>
              {ministryBadge && (
                <span
                  className={`shrink-0 rounded-sm border px-1.5 py-0.5 text-[10px] font-semibold leading-none ${ministryBadge.toneClass}`}
                >
                  {ministryBadge.label}
                </span>
              )}
            </div>

            {!user ? (
              <div className="space-y-2">
                <p className="text-xs leading-relaxed text-[#96877A]">
                  Conecte sua conta para visualizar seu personagem aprovado, casa e varinha registrada.
                </p>
                <button
                  type="button"
                  onMouseEnter={() => soundFx.playHover()}
                  onClick={() => {
                    soundFx.playClick();
                    onOpenPortal(PORTAL_URL);
                  }}
                  className={`inline-flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[var(--hair)] bg-[#1A0507]/80 px-3 py-1.5 text-xs font-medium text-[#F5D276] transition-colors hover:border-[#F5D276]/60 hover:bg-[#2B080A] ${focusRingClass}`}
                >
                  <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Solicitar cadastro no site</span>
                </button>
              </div>
            ) : approvedApplications.length > 0 && activeApp ? (
              <div className="space-y-2.5">
                <div>
                  <label
                    htmlFor="account-drawer-character-select"
                    className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#96877A]"
                  >
                    Personagem aprovado
                  </label>
                  <select
                    id="account-drawer-character-select"
                    value={activeApp.id || ''}
                    onChange={(event) => {
                      soundFx.playClick();
                      onSelectApplication(event.target.value);
                    }}
                    className={`min-h-[38px] w-full cursor-pointer rounded-md border border-[var(--hair)] bg-[#1A0507] px-2.5 py-1.5 text-xs font-medium text-[#F3EDE2] transition-colors hover:border-[#F5D276]/60 ${focusRingClass}`}
                  >
                    {approvedApplications.map((app) => (
                      <option key={app.id || `${app.first_name}-${app.last_name}`} value={app.id || ''}>
                        {app.first_name} {app.last_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-3 rounded-md border border-[var(--hair-soft)] bg-[#1A0507]/55 p-2.5">
                  <img
                    src={houseMeta.emblem}
                    alt={houseMeta.name}
                    className="h-10 w-10 shrink-0 object-contain"
                  />
                  <div className="min-w-0 space-y-0.5 text-xs">
                    <p className="truncate font-display font-semibold text-[#F3EDE2]">
                      {houseMeta.name}{' '}
                      <span className="font-sans text-[10px] font-normal text-[#96877A]">
                        {isSorted ? '· Oficial' : '· Preferência'}
                      </span>
                    </p>
                    <p className="truncate text-[11px] text-[#C2B6AA]">
                      {activeApp.wand_wood} · {activeApp.wand_core}
                    </p>
                    <p className="truncate text-[10px] text-[#96877A]">
                      {activeApp.wand_length} · {activeApp.wand_flexibility}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs leading-relaxed text-[#C2B6AA]">
                  {pendingApplicationsCount > 0
                    ? 'Sua ficha está em análise pelo Ministério. Assim que aprovada, ela aparecerá aqui.'
                    : deletedApplicationsCount > 0
                      ? 'Seu personagem anterior foi encerrado. Envie uma nova ficha aprovada pelo site.'
                      : 'Nenhum personagem aprovado nesta conta ainda.'}
                </p>
                <button
                  type="button"
                  onMouseEnter={() => soundFx.playHover()}
                  onClick={() => {
                    soundFx.playClick();
                    onOpenPortal(PORTAL_URL);
                  }}
                  className={`inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#D89B35]/55 bg-[#2B080A]/75 px-3 py-1.5 text-xs font-semibold text-[#F5D276] transition-colors hover:border-[#F5D276] hover:bg-[#2B080A] ${focusRingClass}`}
                >
                  <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Solicitar cadastro no site</span>
                </button>
              </div>
            )}
          </section>

          {/* Card 2 — Cofre de Cristais */}
          <section
            aria-labelledby="account-drawer-crystals"
            className="space-y-2.5 rounded-lg border border-[var(--hair-soft)] bg-[#140A0B]/90 p-3.5"
          >
            <div className="flex items-center gap-2">
              <Gem aria-hidden="true" className="h-3.5 w-3.5 text-[#D89B35]" />
              <h3
                id="account-drawer-crystals"
                className="font-display text-xs font-semibold uppercase tracking-[0.14em] text-[#F3EDE2]"
              >
                Cofre de Cristais
              </h3>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-xl font-bold leading-none text-[#F5D276]">
                  {user ? formatCrystalBalance(crystalBalance) : '—'}
                </p>
                <p className="mt-1 text-[11px] text-[#96877A]">
                  {user ? 'Saldo disponível na conta' : 'Conecte sua conta para consultar'}
                </p>
              </div>

              <button
                type="button"
                onMouseEnter={() => soundFx.playHover()}
                onClick={() => {
                  soundFx.playClick();
                  onOpenCrystals();
                }}
                className={`inline-flex min-h-[36px] shrink-0 cursor-pointer items-center justify-center rounded-md border border-[#D89B35]/55 bg-[#2B080A]/80 px-3 py-1.5 text-xs font-semibold text-[#F5D276] transition-colors hover:border-[#F5D276] hover:bg-[#2B080A] ${focusRingClass}`}
              >
                Ver Cristais
              </button>
            </div>
          </section>

          {/* Card 3 — Sincronia & Integridade */}
          <section
            aria-labelledby="account-drawer-integrity"
            className="space-y-2.5 rounded-lg border border-[var(--hair-soft)] bg-[#140A0B]/90 p-3.5"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-[#D89B35]" />
              <h3
                id="account-drawer-integrity"
                className="font-display text-xs font-semibold uppercase tracking-[0.14em] text-[#F3EDE2]"
              >
                Sincronia &amp; Integridade
              </h3>
            </div>

            <dl className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--hair-soft)] pb-1.5">
                <dt className="text-[#C2B6AA]">Mods obrigatórios</dt>
                <dd
                  className={`font-mono text-[11px] font-semibold ${
                    !syncReport
                      ? 'text-[#96877A]'
                      : readyMods === totalMods && totalMods > 0
                        ? 'text-[#9fd3b4]'
                        : 'text-[#F5D276]'
                  }`}
                >
                  {syncReport ? `${readyMods}/${totalMods}` : 'Verificando...'}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2 border-b border-[var(--hair-soft)] pb-1.5">
                <dt className="text-[#C2B6AA]">ArcaneMP</dt>
                <dd className="flex items-center gap-1.5 font-mono text-[11px]">
                  <span className="text-[#F3EDE2]">{formattedArcaneVersion || '—'}</span>
                  <span
                    className={`rounded-sm border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider leading-none ${
                      !syncReport
                        ? 'border-[var(--hair-soft)] bg-[#1A0507] text-[#96877A]'
                        : arcaneOk
                          ? 'border-[#6e9e81]/60 bg-[#123524]/50 text-[#9fd3b4]'
                          : 'border-[#D89B35]/60 bg-[#2B080A] text-[#F5D276]'
                    }`}
                  >
                    {!syncReport ? 'Checando' : arcaneOk ? 'OK' : 'Pendente'}
                  </span>
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#C2B6AA]">Servidor</dt>
                <dd
                  className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold ${
                    !serverProbe
                      ? 'text-[#96877A]'
                      : serverOnline
                        ? 'text-[#9fd3b4]'
                        : 'text-[#f2b8b1]'
                  }`}
                >
                  {serverProbe && (
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 rounded-full ${serverOnline ? 'bg-[#6e9e81]' : 'bg-[#b5675e]'}`}
                    />
                  )}
                  <span>{serverLabel}</span>
                </dd>
              </div>
            </dl>
          </section>

          {/* Destino Staff (visivel apenas para moderacao/admin com >1 servidor) */}
          {staff && servers.length > 1 && onSelectServer && (
            <section
              aria-labelledby="account-drawer-staff-server"
              className="space-y-2 rounded-lg border border-[#D89B35]/30 bg-[#1A0507]/75 p-3.5"
            >
              <div className="flex items-center gap-2">
                <Server aria-hidden="true" className="h-3.5 w-3.5 text-[#D89B35]" />
                <h3
                  id="account-drawer-staff-server"
                  className="font-display text-xs font-semibold uppercase tracking-[0.14em] text-[#F5D276]"
                >
                  Destino Staff
                </h3>
              </div>
              <select
                aria-label="Selecionar servidor de destino"
                value={selectedServerId || servers[0]?.id || ''}
                onChange={(event) => {
                  soundFx.playClick();
                  onSelectServer(event.target.value);
                }}
                className={`min-h-[36px] w-full cursor-pointer rounded-md border border-[var(--hair)] bg-[#140A0B] px-2.5 py-1.5 text-xs font-medium text-[#F3EDE2] transition-colors hover:border-[#F5D276]/60 ${focusRingClass}`}
              >
                {servers.map((srv) => (
                  <option key={srv.id} value={srv.id}>
                    {srv.label} ({srv.host}:{srv.port})
                  </option>
                ))}
              </select>
            </section>
          )}
        </div>

        {/* Acoes de rodape */}
        <footer className="shrink-0 space-y-2 border-t border-[var(--hair-soft)] bg-[#1A0507]/75 px-4 py-3 rounded-bl-2xl">
          <button
            type="button"
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => {
              soundFx.playClick();
              onOpenSettings();
            }}
            className={`flex min-h-[38px] w-full cursor-pointer items-center gap-2.5 rounded-md border border-[var(--hair-soft)] bg-[#140A0B] px-3 py-2 text-xs font-medium text-[#F3EDE2] transition-colors hover:border-[#D89B35]/60 hover:bg-[#2B080A]/80 hover:text-[#F5D276] ${focusRingClass}`}
          >
            <Settings aria-hidden="true" className="h-3.5 w-3.5 text-[#D89B35]" />
            <span>Configurações</span>
          </button>

          <button
            type="button"
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => {
              soundFx.playClick();
              onOpenSendLog();
            }}
            className={`flex min-h-[38px] w-full cursor-pointer items-center gap-2.5 rounded-md border border-[var(--hair-soft)] bg-[#140A0B] px-3 py-2 text-xs font-medium text-[#F3EDE2] transition-colors hover:border-[#D89B35]/60 hover:bg-[#2B080A]/80 hover:text-[#F5D276] ${focusRingClass}`}
          >
            <ScrollText aria-hidden="true" className="h-3.5 w-3.5 text-[#D89B35]" />
            <span>Enviar log de diagnóstico</span>
          </button>

          {user && (
            <button
              type="button"
              onMouseEnter={() => soundFx.playHover()}
              onClick={() => {
                soundFx.playClick();
                onLogout();
              }}
              className={`flex min-h-[38px] w-full cursor-pointer items-center gap-2.5 rounded-md border border-[#b5675e]/40 bg-[#140A0B] px-3 py-2 text-xs font-medium text-[#f2b8b1] transition-colors hover:border-[#b5675e]/75 hover:bg-[#2B080A] ${focusRingClass}`}
            >
              <LogOut aria-hidden="true" className="h-3.5 w-3.5 text-[#b5675e]" />
              <span>Sair da conta</span>
            </button>
          )}
        </footer>
      </aside>
    </>
  );
};
