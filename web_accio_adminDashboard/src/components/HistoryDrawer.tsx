import React, { useEffect } from 'react';
import { History, Undo2, X } from 'lucide-react';
import type { HistoryEntry } from '../types';

interface HistoryDrawerProps {
  open: boolean;
  resourceLabel: string;
  entries: HistoryEntry[];
  loading: boolean;
  canWrite: boolean;
  undoingId: string | null;
  onClose: () => void;
  onUndo: (entry: HistoryEntry) => Promise<void>;
}

const ACTION_LABELS: Record<string, string> = {
  update: 'Ajuste salvo',
  reset: 'Restaurado ao padrão',
  undo: 'Desfeito',
  resolve_keep_override: 'Conflito: manteve ajuste',
  resolve_adopt_default: 'Conflito: adotou padrão',
  archive_orphan: 'Órfã arquivada',
};

function formatJsonShort(val: unknown): string {
  if (val === null || val === undefined) return 'padrão';
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (typeof val === 'number' || typeof val === 'string') return String(val);
  return JSON.stringify(val);
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  open,
  resourceLabel,
  entries,
  loading,
  canWrite,
  undoingId,
  onClose,
  onUndo,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70">
      <div className="w-full max-w-xl bg-[#141010] border-l border-[#D89B35]/40 h-full flex flex-col panel-enter">
        <header className="px-5 py-4 border-b border-[#D89B35]/25 flex items-center justify-between gap-3 bg-[#1D1515]">
          <div className="min-w-0">
            <p className="eyebrow">Auditoria & Rollback</p>
            <h2 className="font-display text-lg font-bold text-[#F5D276] flex items-center gap-2 truncate">
              <History className="h-4 w-4 shrink-0" />
              Histórico — {resourceLabel}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary p-2"
            aria-label="Fechar histórico"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-3">
          {loading ? (
            <p className="text-sm text-[#96877a]">Carregando histórico…</p>
          ) : entries.length === 0 ? (
            <div className="border border-[#D89B35]/20 bg-[#0A0808] p-6 text-center text-sm text-[#96877a]">
              Nenhuma alteração registrada ainda para este recurso.
            </div>
          ) : (
            entries.map((entry) => (
              <article
                key={entry.id}
                className="border border-[#D89B35]/22 bg-[#0f0b0b] p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-block text-[10px] font-display uppercase tracking-[0.12em] px-2 py-0.5 border border-[#D89B35]/40 bg-[#2B080A] text-[#F5D276] mb-1">
                      {ACTION_LABELS[entry.action] || entry.action}
                    </span>
                    <h4 className="text-sm font-semibold text-[#f3ede2] truncate">{entry.label}</h4>
                    <p className="font-mono-num text-[11px] text-[#96877a] truncate">{entry.path}</p>
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      disabled={undoingId === entry.id}
                      onClick={() => onUndo(entry)}
                      className="btn-secondary py-1 px-2.5 text-[10px] shrink-0"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      {undoingId === entry.id ? 'Desfazendo…' : 'Desfazer'}
                    </button>
                  )}
                </div>

                {/* Diff */}
                <div className="flex flex-wrap items-center gap-2 font-mono-num text-xs bg-[#141010] border border-[#D89B35]/15 px-3 py-2">
                  <span className="text-[#96877a]">antes:</span>
                  <span className="text-red-300">{formatJsonShort(entry.diff?.from)}</span>
                  <span className="text-[#D89B35]">→</span>
                  <span className="text-[#96877a]">depois:</span>
                  <span className="text-emerald-300">{formatJsonShort(entry.diff?.to)}</span>
                </div>

                {entry.reason && (
                  <p className="text-xs text-[#c2b6aa] italic">“{entry.reason}”</p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#96877a]">
                  <span>
                    <strong className="text-[#c2b6aa]">{entry.actor?.username}</strong>{' '}
                    ({entry.actor?.role} · {entry.actor?.discordId})
                  </span>
                  <span className="font-mono-num">
                    {new Date(entry.timestamp).toLocaleString('pt-BR')}
                  </span>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
