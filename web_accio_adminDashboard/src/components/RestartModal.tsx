import React, { useEffect, useState } from 'react';
import { AlertTriangle, Power, RefreshCw, ShieldAlert, X, XCircle } from 'lucide-react';
import type { ServerStatus } from '../types';
import { ArcaneFrame } from './ArcaneOrnaments';

interface RestartModalProps {
  open: boolean;
  status: ServerStatus | null;
  canWrite: boolean;
  restartPendingTotal: number;
  submitting: boolean;
  onClose: () => void;
  onStart: (countdownSeconds: number, reason: string) => Promise<void>;
  onCancel: (reason: string) => Promise<void>;
}

const PRESETS = [30, 60, 120, 300];

export const RestartModal: React.FC<RestartModalProps> = ({
  open,
  status,
  canWrite,
  restartPendingTotal,
  submitting,
  onClose,
  onStart,
  onCancel,
}) => {
  const [countdownSeconds, setCountdownSeconds] = useState(60);
  const [reason, setReason] = useState('Manutenção e aplicação de ajustes');
  const [cancelReason, setCancelReason] = useState('Cancelado pela administração');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const active = status?.activeRestart || null;
  const isCountdown = status?.state === 'countdown' && Boolean(active);
  const isStopping = status?.state === 'saving' || status?.state === 'stopping';

  const handleStart = async () => {
    setError(null);
    const secs = Math.trunc(Number(countdownSeconds));
    if (!Number.isInteger(secs) || secs < 15 || secs > 600) {
      setError('O countdown deve ser um número inteiro entre 15 e 600 segundos.');
      return;
    }
    try {
      await onStart(secs, reason.trim() || 'Manutenção programada');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao solicitar reinício.');
    }
  };

  const handleCancel = async () => {
    setError(null);
    try {
      await onCancel(cancelReason.trim() || 'Cancelado pela administração');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao cancelar reinício.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
      <div className="w-full max-w-xl panel-enter">
        <ArcaneFrame className="overflow-hidden border-[#D89B35]/55">
          <header className="px-5 py-4 border-b border-[#D89B35]/30 flex items-center justify-between gap-3 bg-[#2B080A]">
            <div className="min-w-0">
              <p className="eyebrow text-[10px] text-[#F5D276]">Controle do Servidor</p>
              <h2 className="font-display text-lg font-bold text-[#F5D276] truncate">
                Reinício com Contagem Regressiva
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary p-2"
              aria-label="Fechar controle de reinício"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="p-5 space-y-4 bg-[#141010]">
            {/* Live server status strip */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="border border-[#D89B35]/20 bg-[#0A0808] px-3 py-2">
                <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">Estado</div>
                <div className="font-mono-num text-xs font-bold uppercase text-[#F5D276] mt-0.5">
                  {status?.state || 'offline'}
                </div>
              </div>
              <div className="border border-[#D89B35]/20 bg-[#0A0808] px-3 py-2">
                <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">Online</div>
                <div className="font-mono-num text-xs font-bold text-[#f3ede2] mt-0.5">
                  {status?.onlinePlayers ?? 0} bruxos
                </div>
              </div>
              <div className="border border-orange-400/25 bg-[#1d130e] px-3 py-2">
                <div className="text-[10px] uppercase tracking-[0.1em] text-orange-300">Pendentes</div>
                <div className="font-mono-num text-xs font-bold text-orange-200 mt-0.5">
                  {restartPendingTotal} campos
                </div>
              </div>
            </div>

            {/* AutoRestart warning */}
            {!status?.autoRestart && (
              <div className="border border-amber-400/50 bg-amber-950/40 p-3 flex items-start gap-2.5 text-xs text-amber-100 leading-relaxed">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300 mt-0.5" />
                <div>
                  <strong className="text-amber-200">Modo -AutoRestart não detectado.</strong>{' '}
                  Sem <code className="font-mono-num">start-server.ps1 -AutoRestart</code> (ou{' '}
                  <code className="font-mono-num">Server.shutdown</code>), o servidor poderá salvar os
                  dados e permanecer aguardando reinício manual.
                </div>
              </div>
            )}

            {/* Active countdown view */}
            {isCountdown && active ? (
              <div className="border border-[#D89B35]/55 bg-[#2B080A]/65 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="eyebrow text-[10px]">Contagem Ativa</p>
                    <p className="font-display text-2xl font-bold text-[#F5D276] font-mono-num">
                      {active.remainingSeconds}s restantes
                    </p>
                  </div>
                  <RefreshCw className="h-6 w-6 text-[#D89B35] animate-spin" />
                </div>
                <p className="text-xs text-[#f3ede2]">
                  Motivo: <span className="text-[#F5D276]">{active.reason || 'Manutenção programada'}</span>
                </p>
                <p className="text-[11px] text-[#c2b6aa]">
                  Nenhum jogador é desconectado durante a contagem. Ao zerar, inventário e necessidades são salvos automaticamente.
                </p>

                {canWrite && (
                  <div className="pt-2 space-y-2">
                    <input
                      type="text"
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="Motivo do cancelamento"
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 text-xs text-[#f3ede2] placeholder-[#96877a]"
                    />
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleCancel}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-emerald-400/60 bg-emerald-950/60 text-emerald-100 font-display text-xs uppercase tracking-[0.14em] hover:bg-emerald-900/70 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" />
                      {submitting ? 'Cancelando…' : 'Cancelar Reinício'}
                    </button>
                  </div>
                )}
              </div>
            ) : isStopping ? (
              <div className="border border-orange-400/50 bg-orange-950/40 p-4 text-center space-y-2">
                <RefreshCw className="h-6 w-6 text-orange-300 animate-spin mx-auto" />
                <p className="font-display text-sm font-bold text-orange-200 uppercase tracking-[0.1em]">
                  {status?.state === 'saving' ? 'Salvando dados persistentes…' : 'Encerrando servidor…'}
                </p>
                <p className="text-xs text-orange-100/80">
                  Aguarde o ciclo automático de reinício concluir.
                </p>
              </div>
            ) : !canWrite ? (
              <div className="border border-[#D89B35]/20 bg-[#0A0808] p-4 flex items-center gap-2.5 text-xs text-[#c2b6aa]">
                <ShieldAlert className="h-4 w-4 text-[#D89B35] shrink-0" />
                Seu cargo (<strong className="font-mono-num">mod</strong>) permite apenas visualizar o status do servidor.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="restart-countdown" className="text-xs font-semibold text-[#f3ede2]">
                      Contagem regressiva (15s – 600s)
                    </label>
                    <span className="font-mono-num text-sm font-bold text-[#F5D276]">
                      {countdownSeconds}s
                    </span>
                  </div>
                  <input
                    id="restart-countdown"
                    type="range"
                    className="accio-range w-full"
                    min={15}
                    max={600}
                    step={5}
                    value={countdownSeconds}
                    disabled={submitting}
                    onChange={(e) => setCountdownSeconds(Number(e.target.value))}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    {PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCountdownSeconds(preset)}
                        className={`px-2.5 py-1 text-[11px] font-mono-num border cursor-pointer transition-colors ${
                          countdownSeconds === preset
                            ? 'border-[#F5D276] bg-[#2B080A] text-[#F5D276]'
                            : 'border-[#D89B35]/25 bg-[#0A0808] text-[#c2b6aa] hover:border-[#D89B35]/50'
                        }`}
                      >
                        {preset}s
                      </button>
                    ))}
                    <input
                      type="number"
                      min={15}
                      max={600}
                      step={1}
                      value={countdownSeconds}
                      onChange={(e) => setCountdownSeconds(Number(e.target.value))}
                      className="ml-auto w-24 bg-[#0A0808] border border-[#D89B35]/35 px-2.5 py-1 font-mono-num text-xs text-[#F5D276] text-right"
                      aria-label="Segundos do countdown"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="restart-reason" className="text-xs font-semibold text-[#f3ede2]">
                    Motivo exibido aos jogadores
                  </label>
                  <input
                    id="restart-reason"
                    type="text"
                    maxLength={200}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Ex.: Aplicação de ajustes de balanceamento"
                    className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 text-sm text-[#f3ede2] placeholder-[#96877a] focus:border-[#F5D276]"
                  />
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleStart}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-[#D89B35] bg-[#2B080A] text-[#F5D276] font-display text-xs font-bold uppercase tracking-[0.14em] hover:bg-[#3d0c0f] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Power className="h-4 w-4" />
                  {submitting ? 'Enviando solicitação…' : `Iniciar Reinício (${countdownSeconds}s)`}
                </button>
              </div>
            )}

            {error && <p className="text-xs text-red-300">{error}</p>}
          </div>
        </ArcaneFrame>
      </div>
    </div>
  );
};
