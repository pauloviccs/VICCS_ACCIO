import React, { useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  LauncherUpdateCheck,
  LauncherUpdateProgress,
  UpdateToastPhase,
} from '../types/launcher';
import { soundFx } from '../lib/sound';

interface FloatingUpdateToastProps {
  visible: boolean;
  phase: UpdateToastPhase;
  updateInfo: LauncherUpdateCheck | null;
  progress: LauncherUpdateProgress | null;
  errorMessage: string | null;
  errorContext: 'check' | 'install' | null;
  canInstall: boolean;
  reducedMotion: boolean;
  modalOpen: boolean;
  onInstall: () => void;
  onRetryCheck: () => void;
  onDismiss: () => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const FloatingUpdateToast: React.FC<FloatingUpdateToastProps> = ({
  visible,
  phase,
  updateInfo,
  progress,
  errorMessage,
  errorContext,
  canInstall,
  reducedMotion,
  modalOpen,
  onInstall,
  onRetryCheck,
  onDismiss,
}) => {
  const isMandatory = Boolean(updateInfo?.mandatory);
  const canDismiss = phase !== 'downloading' && phase !== 'installing' && phase !== 'restarting';

  useEffect(() => {
    if (!visible || !canDismiss || modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canDismiss, modalOpen, onDismiss, visible]);

  if (!visible || phase === 'idle') return null;

  const isChecking = phase === 'checking';
  const isBusy = phase === 'downloading' || phase === 'installing' || phase === 'restarting';
  const isError = phase === 'error';
  const versionLabel = updateInfo?.latestVersion
    ? `v${updateInfo.latestVersion.replace(/^v/i, '')}`
    : null;
  const percent = progress?.percent ?? null;

  const accentBarStyle: React.CSSProperties = isError
    ? { background: 'linear-gradient(90deg, #7e2820 0%, #b5675e 50%, #7e2820 100%)' }
    : isMandatory
      ? { background: 'linear-gradient(90deg, #9E4F1C 0%, #F5D276 50%, #9E4F1C 100%)' }
      : {
          background:
            'linear-gradient(90deg, var(--house-btn-end) 0%, var(--house-btn-start) 50%, var(--house-btn-end) 100%)',
        };

  return (
    <aside
      role={isError || isMandatory ? 'alert' : 'status'}
      aria-live={isError || isMandatory ? 'assertive' : 'polite'}
      aria-label="Aviso de atualização do Accio RP Launcher"
      className={`fixed bottom-4 right-4 z-40 w-[min(360px,calc(100vw-32px))] overflow-hidden border bg-[#141010]/96 shadow-[0_18px_50px_rgba(0,0,0,0.82),0_0_26px_var(--house-glow)] ${
        isError
          ? 'border-[#b5675e]/75'
          : isMandatory
            ? 'border-[#F5D276]/85'
            : 'border-[var(--house-border-strong)]'
      } ${!reducedMotion ? 'animate-toast-in' : ''}`}
    >
      {/* Filete superior de destaque (sem piscar agressivo) */}
      <div className="h-[3px] w-full" style={accentBarStyle} />

      {/* Cantoneiras decorativas discretas */}
      <span className="pointer-events-none absolute top-[3px] left-0 h-2.5 w-2.5 border-t border-l border-[var(--house-accent)]/75" />
      <span className="pointer-events-none absolute top-[3px] right-0 h-2.5 w-2.5 border-t border-r border-[var(--house-accent)]/75" />
      <span className="pointer-events-none absolute bottom-0 left-0 h-2.5 w-2.5 border-b border-l border-[var(--house-accent)]/75" />
      <span className="pointer-events-none absolute bottom-0 right-0 h-2.5 w-2.5 border-b border-r border-[var(--house-accent)]/75" />

      <div className="relative p-3.5 bg-gradient-to-br from-[#2B080A]/55 via-[#141010] to-[#0A0808]">
        {isChecking ? (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <RefreshCw
                className={`h-4 w-4 shrink-0 text-[var(--house-accent)] ${
                  !reducedMotion ? 'animate-spin' : ''
                }`}
              />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F3EDE2]">
                  Verificando atualização
                </p>
                <p className="text-[11px] text-[#C2B6AA] truncate">
                  Você pode continuar navegando normalmente.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onDismiss();
              }}
              aria-label="Dispensar aviso de verificação"
              className="flex h-7 w-7 shrink-0 items-center justify-center border border-transparent text-[#C2B6AA] transition hover:border-[var(--hair)] hover:text-[#F3EDE2] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--house-accent)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Cabeçalho */}
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center border ${
                    isError
                      ? 'border-[#b5675e]/60 bg-[#5b1009]/45 text-[#f2b8b1]'
                      : isMandatory
                        ? 'border-[#F5D276]/70 bg-[#2B080A]/90 text-[#F5D276]'
                        : 'border-[var(--house-border)] bg-[#1D1515] text-[var(--house-accent)]'
                  }`}
                >
                  {isError ? (
                    <AlertTriangle className="h-4 w-4" />
                  ) : phase === 'restarting' ? (
                    <CheckCircle2 className="h-4 w-4 text-[#9fd3b4]" />
                  ) : isBusy ? (
                    <RefreshCw className={`h-4 w-4 ${!reducedMotion ? 'animate-spin' : ''}`} />
                  ) : isMandatory ? (
                    <ShieldAlert className="h-4 w-4" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-display text-[12px] font-bold tracking-[0.08em] text-[#F3EDE2] uppercase">
                      {isError
                        ? errorContext === 'install'
                          ? 'Falha ao atualizar'
                          : 'Erro ao verificar'
                        : phase === 'downloading'
                          ? 'Baixando atualização'
                          : phase === 'installing'
                            ? 'Instalando atualização'
                            : phase === 'restarting'
                              ? 'Atualização concluída'
                              : isMandatory
                                ? 'Atualização obrigatória'
                                : 'Nova versão disponível'}
                    </span>
                    {versionLabel && !isError && (
                      <span className="border border-[var(--hair)] bg-[#0A0808] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--house-accent)]">
                        {versionLabel}
                      </span>
                    )}
                  </div>

                  {isMandatory && !isBusy && (
                    <p className="mt-1 text-[11px] font-semibold text-[#F5D276] leading-snug">
                      Necessária para jogar por compatibilidade com o servidor.
                    </p>
                  )}

                  <p className="mt-1 text-[11px] leading-relaxed text-[#C2B6AA] line-clamp-3">
                    {isError
                      ? errorMessage ||
                        (errorContext === 'install'
                          ? 'Não foi possível concluir a instalação agora. O botão de atualizar continua disponível na barra superior.'
                          : 'Não foi possível consultar o servidor de atualizações. Você ainda pode jogar se estiver compatível.')
                      : phase === 'downloading'
                        ? progress?.totalBytes
                          ? `${formatBytes(progress.downloadedBytes)} de ${formatBytes(progress.totalBytes)}`
                          : 'Recebendo pacote assinado do Launcher...'
                        : phase === 'installing'
                          ? 'Verificando assinatura digital e aplicando em modo passivo...'
                          : phase === 'restarting'
                            ? 'Reiniciando o Accio RP Launcher para concluir.'
                            : updateInfo?.mandatoryReason
                              || updateInfo?.releaseNotes?.[0]
                              || 'Instale com 1 clique para receber as últimas melhorias e correções.'}
                  </p>
                </div>
              </div>

              {canDismiss && (
                <button
                  type="button"
                  onMouseEnter={() => soundFx.playHover()}
                  onClick={() => {
                    soundFx.playClick();
                    onDismiss();
                  }}
                  aria-label="Fechar aviso de atualização"
                  title="Dispensar nesta sessão (Esc)"
                  className="flex h-7 w-7 shrink-0 items-center justify-center border border-transparent text-[#C2B6AA] transition hover:border-[var(--hair)] hover:bg-[#1D1515] hover:text-[#F3EDE2] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--house-accent)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Progresso real ou indeterminado */}
            {(phase === 'downloading' || phase === 'installing' || phase === 'restarting') && (
              <div className="space-y-1">
                <div className="h-1.5 w-full overflow-hidden border border-[var(--hair-soft)] bg-[#0A0808]">
                  {phase === 'downloading' && percent === null ? (
                    <div
                      className={`h-full w-2/5 bg-[var(--house-accent)] ${
                        !reducedMotion ? 'animate-toast-progress' : 'w-1/2'
                      }`}
                    />
                  ) : (
                    <div
                      className="h-full bg-[var(--house-accent)] transition-all duration-200"
                      style={{
                        width: `${phase === 'downloading' ? percent ?? 12 : 100}%`,
                      }}
                    />
                  )}
                </div>
                <div className="flex items-center justify-between font-mono text-[10px] text-[#96877A]">
                  <span>
                    {phase === 'downloading'
                      ? 'Download em andamento'
                      : phase === 'installing'
                        ? 'Instalação passiva'
                        : 'Reiniciando'}
                  </span>
                  {phase === 'downloading' && percent !== null && (
                    <span className="text-[var(--house-accent)]">{percent}%</span>
                  )}
                </div>
              </div>
            )}

            {/* Ações */}
            {(phase === 'available' || isError) && (
              <div className="flex items-center gap-2 pt-0.5">
                {phase === 'available' || errorContext === 'install' ? (
                  <button
                    type="button"
                    disabled={!canInstall}
                    onMouseEnter={() => soundFx.playHover()}
                    onClick={() => {
                      soundFx.playSparkle();
                      onInstall();
                    }}
                    title={
                      !canInstall
                        ? 'Aguardando todos os sistemas ficarem online para atualizar.'
                        : 'Baixar, instalar e reiniciar pelo fluxo oficial do updater.'
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full border border-[#D89B35]/65 bg-gradient-to-b from-[#6B1319] via-[#4A0D12] to-[#2B080A] px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[#F5D276] shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-colors hover:border-[#F5D276] hover:from-[#7A181F] hover:to-[#3A0B0E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5D276] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isError ? 'Tentar novamente' : 'Atualizar agora'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onMouseEnter={() => soundFx.playHover()}
                    onClick={() => {
                      soundFx.playClick();
                      onRetryCheck();
                    }}
                    className="btn-bevel-secondary flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--house-accent)] cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-[var(--house-accent)]" />
                    <span>Verificar de novo</span>
                  </button>
                )}

                <button
                  type="button"
                  onMouseEnter={() => soundFx.playHover()}
                  onClick={() => {
                    soundFx.playClick();
                    onDismiss();
                  }}
                  className="inline-flex items-center justify-center border border-[var(--hair-soft)] bg-[#0A0808]/80 px-3 py-2 text-[11px] font-medium text-[#C2B6AA] transition hover:border-[var(--hair)] hover:text-[#F3EDE2] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--house-accent)] cursor-pointer"
                >
                  {isError ? 'Fechar' : 'Depois'}
                </button>
              </div>
            )}

            {/* Nota de continuidade após dispensa */}
            {phase === 'available' && !isMandatory && (
              <p className="text-[10px] text-[#96877A]">
                Se fechar agora, o botão continua disponível na barra superior.
              </p>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

