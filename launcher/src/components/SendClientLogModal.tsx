import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileArchive,
  Loader2,
  Lock,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  ClientLogInspection,
  ClientLogRateLimitStatus,
  DiscordUser,
  SendClientLogResult,
} from '../types/launcher';
import {
  CLIENT_LOG_MAX_DESCRIPTION_LENGTH,
  CLIENT_LOG_MAX_TITLE_LENGTH,
  formatBytesCompact,
  formatCooldownMmSs,
  validateClientLogForm,
} from '../lib/clientLogValidation';
import { soundFx } from '../lib/sound';

export type SendClientLogModalPhase = 'idle' | 'sending' | 'success' | 'error';

interface SendClientLogModalProps {
  isOpen: boolean;
  user: DiscordUser | null;
  inspection: ClientLogInspection | null;
  rateLimit: ClientLogRateLimitStatus | null;
  cooldownRemaining: number;
  phase: SendClientLogModalPhase;
  errorMessage: string | null;
  result: SendClientLogResult | null;
  onClose: () => void;
  onSubmit: (values: { title: string; description: string }) => Promise<void>;
  onResetFeedback: () => void;
}

export const SendClientLogModal: React.FC<SendClientLogModalProps> = ({
  isOpen,
  user,
  inspection,
  rateLimit,
  cooldownRemaining,
  phase,
  errorMessage,
  result,
  onClose,
  onSubmit,
  onResetFeedback,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [touched, setTouched] = useState<{ title: boolean; description: boolean }>({
    title: false,
    description: false,
  });

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && phase !== 'sending') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, phase, onClose]);

  const validation = useMemo(() => validateClientLogForm({ title, description }), [title, description]);

  if (!isOpen) return null;

  const accountLabel = user ? user.global_name || user.username : 'Conta não conectada';
  const isRateLimited = cooldownRemaining > 0 || (rateLimit !== null && !rateLimit.allowed && cooldownRemaining > 0);
  const missingLog = !inspection?.found;
  const sending = phase === 'sending';
  const isSuccess = phase === 'success' && result !== null;
  const isError = phase === 'error' && Boolean(errorMessage);
  const disableSend = sending || !user || missingLog || isRateLimited || !validation.valid;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ title: true, description: true });
    if (disableSend) return;
    soundFx.playClick();
    await onSubmit({
      title: validation.cleanTitle,
      description: validation.cleanDescription,
    });
  };

  const handleRetry = async () => {
    setTouched({ title: true, description: true });
    if (sending || !user || missingLog || isRateLimited || !validation.valid) return;
    soundFx.playClick();
    onResetFeedback();
    await onSubmit({
      title: validation.cleanTitle,
      description: validation.cleanDescription,
    });
  };

  const handleDoneClose = () => {
    soundFx.playClick();
    if (isSuccess) {
      setTitle('');
      setDescription('');
      setTouched({ title: false, description: false });
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0808]/88 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="send-client-log-title"
      onClick={() => {
        if (!sending) handleDoneClose();
      }}
    >
      <div
        className="flex h-[min(640px,calc(100vh-20px))] w-full max-w-[700px] flex-col overflow-hidden border border-[var(--house-border-strong)] bg-[#141010] shadow-[0_24px_80px_rgba(0,0,0,0.88)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecalho */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--hair-soft)] bg-[#0A0808] px-5 py-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="/assets/UI_T_FG_OwlMail.png"
              alt="Suporte Coruja"
              className="h-10 w-10 shrink-0 rounded-sm border border-[var(--house-border)] bg-[#1D1515] object-contain p-1"
            />
            <div className="min-w-0 space-y-0.5">
              <span className="eyebrow block text-[10px] leading-normal">Suporte Oficial · Accio RP</span>
              <h2
                id="send-client-log-title"
                className="font-display truncate text-lg font-semibold leading-tight text-[#F3EDE2]"
              >
                Enviar log do cliente
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={sending}
            onClick={handleDoneClose}
            aria-label="Fechar janela"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center border border-[var(--hair-soft)] bg-[#1D1515] text-[#C2B6AA] transition hover:border-[var(--house-border)] hover:text-[#F3EDE2] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Conteudo */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-5 py-3">
            {isSuccess ? (
              <div className="space-y-4 py-2">
                <div className="flex items-start gap-3 border border-[#9fd3b4]/45 bg-[#112219]/80 p-4">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#9fd3b4]" />
                  <div className="min-w-0 space-y-1">
                    <p className="font-display text-base text-[#F3EDE2]">Log enviado com sucesso</p>
                    <p className="text-xs leading-relaxed text-[#C2B6AA]">{result.message}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 border border-[var(--hair-soft)] bg-[#0A0808]/90 p-4 font-mono text-[11px] text-[#C2B6AA] sm:grid-cols-2">
                  <div className="min-w-0 truncate">
                    <span className="text-[#96877A]">Arquivo:</span>{' '}
                    <span className="text-[#F3EDE2]">{result.fileName}</span>
                  </div>
                  <div className="min-w-0 truncate">
                    <span className="text-[#96877A]">Tamanho enviado:</span>{' '}
                    <span className="text-[#F3EDE2]">{formatBytesCompact(result.uploadedSizeBytes)}</span>
                  </div>
                  <div className="min-w-0 truncate">
                    <span className="text-[#96877A]">Tamanho original:</span>{' '}
                    <span className="text-[#F3EDE2]">{formatBytesCompact(result.originalSizeBytes)}</span>
                  </div>
                  <div className="min-w-0 truncate">
                    <span className="text-[#96877A]">Compactação:</span>{' '}
                    <span className="text-[#F3EDE2]">
                      {result.compressed ? 'Compactado (.zip)' : 'Envio direto (.log)'}
                    </span>
                  </div>
                  {result.truncated && (
                    <div className="text-[#F5D276] sm:col-span-2">
                      Aviso: o log excedeu o limite mesmo compactado e foi truncado para as últimas linhas.
                    </div>
                  )}
                  {result.redactedCount > 0 && (
                    <div className="text-[#9fd3b4] sm:col-span-2">
                      {result.redactedCount} ocorrência(s) sensível(is) substituída(s) por [REDACTED] antes do envio.
                    </div>
                  )}
                  {result.submissionId && (
                    <div className="text-[#96877A] sm:col-span-2">
                      Protocolo: <span className="text-[#F5D276]">{result.submissionId.slice(0, 8)}</span>
                    </div>
                  )}
                </div>

                {cooldownRemaining > 0 && (
                  <div className="flex items-center gap-2 border border-[var(--hair-soft)] bg-[#1D1515]/70 px-3.5 py-2.5 text-xs text-[#C2B6AA]">
                    <Clock className="h-4 w-4 shrink-0 text-[#D89B35]" />
                    <span>
                      Próximo envio liberado em{' '}
                      <strong className="font-mono text-[#F5D276]">{formatCooldownMmSs(cooldownRemaining)}</strong>.
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Banner de Rate Limit */}
                {isRateLimited && (
                  <div className="flex items-start gap-2.5 border border-[#D89B35]/50 bg-[#2B080A]/55 px-3.5 py-2 text-xs text-[#F3EDE2]">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#F5D276]" />
                    <div className="min-w-0">
                      <p className="font-semibold text-[#F5D276]">Aguarde antes de enviar outro log</p>
                      <p className="mt-0.5 text-[#C2B6AA]">
                        Limite de 1 envio a cada 5 minutos por conta. Tempo restante:{' '}
                        <strong className="font-mono text-[#F3EDE2]">{formatCooldownMmSs(cooldownRemaining)}</strong>.
                      </p>
                    </div>
                  </div>
                )}

                {/* Banner de erro preservando texto */}
                {isError && (
                  <div className="flex items-start gap-2.5 border border-[#D0625C]/60 bg-[#2B080A]/80 px-3.5 py-2 text-xs text-[#F3EDE2]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#E58A84]" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[#F3EDE2]">Não foi possível enviar o log</p>
                      <p className="mt-0.5 break-words text-[#E5C5C3]">{errorMessage}</p>
                      <p className="mt-0.5 text-[11px] text-[#C2B6AA]">
                        Seu título e descrição foram preservados e o limite de 5 minutos não foi consumido.
                      </p>
                    </div>
                  </div>
                )}

                {/* Usuario automatico (somente leitura) */}
                <div className="flex items-center justify-between gap-3 border border-[var(--hair-soft)] bg-[#0A0808]/85 px-3.5 py-2">
                  <div className="flex min-w-0 items-center gap-2 text-xs">
                    <Lock className="h-3.5 w-3.5 shrink-0 text-[#D89B35]" />
                    <span className="shrink-0 text-[#96877A]">Conta vinculada:</span>
                    <span className="truncate font-semibold text-[#F3EDE2]">{accountLabel}</span>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-[#96877A]">
                    Automático
                  </span>
                </div>

                {/* Titulo */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="client-log-title" className="text-xs font-semibold text-[#F3EDE2]">
                      Título do problema
                    </label>
                    <span
                      className={`font-mono text-[11px] ${
                        validation.titleCount > CLIENT_LOG_MAX_TITLE_LENGTH ? 'text-[#E58A84]' : 'text-[#96877A]'
                      }`}
                    >
                      {validation.titleCount}/{CLIENT_LOG_MAX_TITLE_LENGTH}
                    </span>
                  </div>
                  <input
                    id="client-log-title"
                    type="text"
                    value={title}
                    maxLength={CLIENT_LOG_MAX_TITLE_LENGTH}
                    disabled={sending}
                    onBlur={() => setTouched((prev) => ({ ...prev, title: true }))}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (phase === 'error') onResetFeedback();
                    }}
                    placeholder="Ex: Crash ao abrir o mapa de Hogwarts"
                    className="min-h-[44px] w-full border border-[var(--hair)] bg-[#0A0808] px-3.5 py-2.5 text-sm text-[#F3EDE2] outline-none transition placeholder:text-[#7A6C60] focus:border-[var(--house-border-strong)] disabled:opacity-60"
                  />
                  {touched.title && validation.titleError && (
                    <p className="text-[11px] text-[#E58A84]">{validation.titleError}</p>
                  )}
                </div>

                {/* Descricao */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="client-log-description" className="text-xs font-semibold text-[#F3EDE2]">
                      Descrição
                    </label>
                    <span
                      className={`font-mono text-[11px] ${
                        validation.descriptionCount > CLIENT_LOG_MAX_DESCRIPTION_LENGTH
                          ? 'text-[#E58A84]'
                          : 'text-[#96877A]'
                      }`}
                    >
                      {validation.descriptionCount}/{CLIENT_LOG_MAX_DESCRIPTION_LENGTH}
                    </span>
                  </div>
                  <textarea
                    id="client-log-description"
                    rows={3}
                    value={description}
                    maxLength={CLIENT_LOG_MAX_DESCRIPTION_LENGTH}
                    disabled={sending}
                    onBlur={() => setTouched((prev) => ({ ...prev, description: true }))}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      if (phase === 'error') onResetFeedback();
                    }}
                    placeholder="Conte o que você estava fazendo antes do problema acontecer e se ele se repete."
                    className="min-h-[78px] w-full resize-none border border-[var(--hair)] bg-[#0A0808] px-3.5 py-2 text-sm leading-relaxed text-[#F3EDE2] outline-none transition placeholder:text-[#7A6C60] focus:border-[var(--house-border-strong)] disabled:opacity-60"
                  />
                  {touched.description && validation.descriptionError && (
                    <p className="text-[11px] text-[#E58A84]">{validation.descriptionError}</p>
                  )}
                </div>

                {/* Resumo do envio */}
                <div className="space-y-1.5 border border-[var(--hair-soft)] bg-[#0A0808]/90 px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="eyebrow text-[10px]">Resumo do anexo</span>
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#9fd3b4]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Credenciais serão mascaradas como [REDACTED]
                    </span>
                  </div>

                  {inspection?.found ? (
                    <div className="grid grid-cols-1 gap-x-4 gap-y-1 font-mono text-[11px] text-[#C2B6AA] sm:grid-cols-2">
                      <div className="min-w-0 truncate">
                        <span className="text-[#96877A]">Arquivo:</span>{' '}
                        <span className="text-[#F3EDE2]">{inspection.fileName}</span>
                      </div>
                      <div className="min-w-0 truncate">
                        <span className="text-[#96877A]">Tamanho:</span>{' '}
                        <span className="text-[#F3EDE2]">{formatBytesCompact(inspection.sizeBytes)}</span>
                      </div>
                      <div className="min-w-0 truncate">
                        <span className="text-[#96877A]">Modificado:</span>{' '}
                        <span className="text-[#F3EDE2]">{inspection.modifiedDisplay || '-'}</span>
                      </div>
                      <div className="min-w-0 truncate">
                        <span className="text-[#96877A]">Launcher:</span>{' '}
                        <span className="text-[#F3EDE2]">{inspection.launcherVersion}</span>
                      </div>
                      <div className="min-w-0 truncate sm:col-span-2">
                        <span className="text-[#96877A]">Cliente / Pacote:</span>{' '}
                        <span className="text-[#F3EDE2]">{inspection.clientVersion}</span>
                      </div>
                      {inspection.willCompress && (
                        <div className="mt-0.5 flex items-center gap-1.5 text-[#F5D276] sm:col-span-2">
                          <FileArchive className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Acima de 8 MiB: será compactado em .zip (e truncado nas últimas linhas se ainda exceder).
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-start gap-2 text-xs text-[#E58A84]">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        {inspection?.message ||
                          'Nenhum log do cliente encontrado na instalação selecionada.'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Progresso */}
                {sending && (
                  <div className="space-y-1.5 border border-[var(--house-border)] bg-[#2B080A]/35 px-3.5 py-2">
                    <div className="flex items-center gap-2 text-xs text-[#F5D276]">
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                      <span>Preparando, sanitizando e enviando log para o suporte...</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden border border-[var(--hair-soft)] bg-[#0A0808]">
                      <div className="h-full w-2/3 animate-pulse bg-[var(--house-accent)]" />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Rodape fixo */}
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-[var(--hair-soft)] bg-[#0A0808] px-5 py-2.5">
            {isSuccess ? (
              <button
                type="button"
                onClick={handleDoneClose}
                onMouseEnter={() => soundFx.playHover()}
                className="btn-bevel-primary inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Concluir</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={sending}
                  onClick={handleDoneClose}
                  onMouseEnter={() => soundFx.playHover()}
                  className="btn-bevel-secondary inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span>Cancelar</span>
                </button>

                {isError ? (
                  <button
                    type="button"
                    disabled={sending || !user || missingLog || isRateLimited || !validation.valid}
                    onClick={() => void handleRetry()}
                    onMouseEnter={() => soundFx.playHover()}
                    className="btn-bevel-primary inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Tentar novamente</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={disableSend}
                    onMouseEnter={() => soundFx.playHover()}
                    className="btn-bevel-primary inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {sending ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Enviando...</span>
                      </>
                    ) : isRateLimited ? (
                      <>
                        <Clock className="h-4 w-4" />
                        <span>Aguarde {formatCooldownMmSs(cooldownRemaining)}</span>
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        <span>Enviar log</span>
                      </>
                    )}
                  </button>
                )}
              </>
            )}
          </footer>
        </form>
      </div>
    </div>
  );
};

