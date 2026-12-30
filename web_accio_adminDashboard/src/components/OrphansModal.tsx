import React, { useEffect, useState } from 'react';
import { Archive, X } from 'lucide-react';
import type { OrphanEntry } from '../types';
import { ArcaneFrame } from './ArcaneOrnaments';

interface OrphansModalProps {
  open: boolean;
  resourceLabel: string;
  orphans: OrphanEntry[];
  canWrite: boolean;
  archivingKey: string | null;
  onClose: () => void;
  onArchive: (key: string, reason: string) => Promise<void>;
}

export const OrphansModal: React.FC<OrphansModalProps> = ({
  open,
  resourceLabel,
  orphans,
  canWrite,
  archivingKey,
  onClose,
  onArchive,
}) => {
  const [reasons, setReasons] = useState<Record<string, string>>({});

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col panel-enter">
        <ArcaneFrame className="flex flex-col max-h-[85vh] overflow-hidden">
          <header className="px-5 py-4 border-b border-[#D89B35]/25 flex items-center justify-between gap-3 bg-[#1D1515]">
            <div className="min-w-0">
              <p className="eyebrow">Resolução 3 Vias</p>
              <h2 className="font-display text-lg font-bold text-[#F5D276] truncate">
                Chaves Órfãs — {resourceLabel}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary p-2"
              aria-label="Fechar órfãs"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="p-5 overflow-y-auto custom-scrollbar space-y-3">
            <p className="text-xs text-[#c2b6aa] leading-relaxed">
              Estes overrides existem em disco, mas as chaves correspondentes foram removidas do
              manifesto atual. Eles <strong>não são apagados automaticamente</strong> — arquive
              explicitamente para mover para <code className="font-mono-num text-[#F5D276]">archived/</code>.
            </p>

            {orphans.length === 0 ? (
              <div className="border border-[#D89B35]/20 bg-[#0A0808] p-6 text-center text-sm text-[#96877a]">
                Nenhuma chave órfã neste recurso.
              </div>
            ) : (
              orphans.map((orphan) => (
                <div
                  key={orphan.key}
                  className="border border-purple-400/35 bg-[#1b121e]/70 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[10px] font-display uppercase tracking-[0.12em] px-2 py-0.5 border border-purple-400/50 bg-purple-950/60 text-purple-200">
                        Órfã
                      </span>
                      <span className="font-mono-num text-sm text-[#f3ede2] truncate">
                        {orphan.key}
                      </span>
                    </div>
                    <span className="font-mono-num text-xs text-[#c2b6aa]">
                      valor: <strong className="text-[#F5D276]">{JSON.stringify(orphan.value)}</strong>
                    </span>
                  </div>

                  {orphan.defaultSnapshot !== null && orphan.defaultSnapshot !== undefined && (
                    <p className="font-mono-num text-[11px] text-[#96877a]">
                      defaultSnapshot anterior: {JSON.stringify(orphan.defaultSnapshot)}
                    </p>
                  )}

                  {canWrite && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="Motivo do arquivamento (opcional)"
                        value={reasons[orphan.key] || ''}
                        onChange={(e) =>
                          setReasons((prev) => ({ ...prev, [orphan.key]: e.target.value }))
                        }
                        className="flex-1 min-w-[180px] bg-[#0A0808] border border-[#D89B35]/30 px-2.5 py-1.5 text-xs text-[#f3ede2] placeholder-[#96877a]"
                      />
                      <button
                        type="button"
                        disabled={archivingKey === orphan.key}
                        onClick={() => onArchive(orphan.key, reasons[orphan.key] || '')}
                        className="btn-secondary text-[10px] py-1.5 px-3 border-purple-400/50 text-purple-100"
                      >
                        <Archive className="h-3.5 w-3.5" />
                        {archivingKey === orphan.key ? 'Arquivando…' : 'Arquivar'}
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </ArcaneFrame>
      </div>
    </div>
  );
};
