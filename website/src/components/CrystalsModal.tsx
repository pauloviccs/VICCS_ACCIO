import React from 'react';
import {
  Gem,
  X,
  ShieldCheck,
  Lock,
  History,
  LogIn,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { CrystalWalletSummary, DiscordUser } from '../types';
import {
  CRYSTAL_PACKAGE_SLOTS,
  CRYSTAL_RULES,
  formatCrystalBalance,
} from '../lib/crystalsCatalog';
import { soundManager } from '../lib/audio';

interface CrystalsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: DiscordUser | null;
  wallet: CrystalWalletSummary | null;
  isLoading: boolean;
  onRefresh: () => void;
  onLogin: () => void;
}

const ENTRY_TYPE_LABELS: Record<string, string> = {
  purchase: 'Recarga',
  bonus: 'Bônus',
  spend: 'Uso In-Game',
  refund: 'Estorno',
  admin_adjustment: 'Ajuste Staff',
};

export const CrystalsModal: React.FC<CrystalsModalProps> = ({
  isOpen,
  onClose,
  user,
  wallet,
  isLoading,
  onRefresh,
  onLogin,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0A0808]/88 backdrop-blur-md animate-apple-modal"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[90dvh] flex flex-col border border-[var(--house-border-strong)] bg-[#141010] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[var(--hair-soft)] bg-[#0A0808] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 shrink-0 border border-[#D89B35]/60 bg-[#2B080A] flex items-center justify-center">
              <Gem className="w-5 h-5 text-[#F5D276]" />
            </div>
            <div className="min-w-0">
              <span className="eyebrow text-[10px] block">Moeda Premium Account-Wide</span>
              <h2 className="font-display text-lg sm:text-2xl text-[#F3EDE2] truncate">
                Cofre de Cristais ACCIO
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user && (
              <button
                type="button"
                onClick={() => {
                  soundManager.playClick();
                  onRefresh();
                }}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--hair)] bg-[#1D1515] text-xs text-[#F3EDE2] hover:border-[var(--house-border-strong)] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Sincronizar</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 border border-[var(--hair-soft)] bg-[#1D1515] text-[#C2B6AA] hover:text-[#F3EDE2] cursor-pointer"
              aria-label="Fechar Cofre de Cristais"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto custom-scrollbar space-y-6">
          {/* Saldo & Regra Inegociável */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-7 border border-[var(--house-border)] bg-gradient-to-br from-[#2B080A]/75 via-[#1D1515] to-[#0A0808] p-5 flex flex-col justify-between gap-4">
              {user ? (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.16em] text-[#C2B6AA]">
                        Saldo Disponível na Conta ({user.global_name || user.username})
                      </p>
                      <div className="mt-1 flex items-baseline gap-2.5">
                        <span className="font-display text-4xl text-[#F5D276]">
                          {formatCrystalBalance(wallet?.balance)}
                        </span>
                        <span className="text-xs font-semibold uppercase tracking-widest text-[#D89B35]">
                          {CRYSTAL_RULES.currencyName}
                        </span>
                      </div>
                    </div>
                    <Gem className="w-10 h-10 text-[#D89B35]/70 shrink-0" />
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[var(--hair-soft)] text-center">
                    <div className="bg-[#0A0808]/60 p-2 border border-[var(--hair-soft)]">
                      <span className="block text-[10px] uppercase tracking-wider text-[#96877A]">Recargas</span>
                      <strong className="font-mono text-sm text-[#F3EDE2]">
                        {formatCrystalBalance(wallet?.lifetime_purchased)}
                      </strong>
                    </div>
                    <div className="bg-[#0A0808]/60 p-2 border border-[var(--hair-soft)]">
                      <span className="block text-[10px] uppercase tracking-wider text-[#96877A]">Bônus</span>
                      <strong className="font-mono text-sm text-[#7fd29a]">
                        {formatCrystalBalance(wallet?.lifetime_bonus)}
                      </strong>
                    </div>
                    <div className="bg-[#0A0808]/60 p-2 border border-[var(--hair-soft)]">
                      <span className="block text-[10px] uppercase tracking-wider text-[#96877A]">Utilizados</span>
                      <strong className="font-mono text-sm text-[#C2B6AA]">
                        {formatCrystalBalance(wallet?.lifetime_spent)}
                      </strong>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-3 py-2">
                  <p className="font-display text-lg text-[#F3EDE2]">
                    Entre com seu Discord para consultar seus Cristais
                  </p>
                  <p className="text-xs text-[#C2B6AA] leading-relaxed">
                    Os Cristais pertencem à sua conta global ACCIO no Supabase e ficam sincronizados entre Portal Web, Launcher e servidor ArcaneMP.
                  </p>
                  <button
                    type="button"
                    onClick={onLogin}
                    className="btn-primary btn-sm inline-flex items-center gap-2"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Conectar Discord</span>
                  </button>
                </div>
              )}
            </div>

            <div className="md:col-span-5 border border-[var(--hair-soft)] bg-[#0A0808] p-5 space-y-3">
              <div className="flex items-center gap-2 text-[#F5D276]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span className="font-display text-sm uppercase tracking-wider">
                  Garantia Anti Pay-to-Win
                </span>
              </div>
              <ul className="space-y-2 text-xs text-[#C2B6AA] leading-relaxed">
                <li>
                  • <strong className="text-[#F3EDE2]">Global por Conta:</strong> válido para todos os seus personagens vinculados ao mesmo Discord ID.
                </li>
                <li>
                  • <strong className="text-[#F3EDE2]">Separação Econômica:</strong> Cristais <strong className="text-[#F5D276]">nunca</strong> são convertidos em Galeões do roleplay.
                </li>
                <li>
                  • <strong className="text-[#F3EDE2]">Auditoria Autoritativa:</strong> todo crédito usa chave idempotente e todo débito é validado pelo servidor.
                </li>
              </ul>
            </div>
          </div>

          {/* Decisão em Aberto: Pacotes / Provedor */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base text-[#F3EDE2]">
                  Catálogo de Pacotes
                </h3>
                <p className="text-xs text-[#96877A]">
                  Estrutura isolada aguardando definição oficial de valores e gateway ({CRYSTAL_RULES.paymentProviderName}).
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#D89B35]/50 bg-[#2B080A]/60 text-[10px] font-semibold uppercase tracking-widest text-[#F5D276]">
                <Lock className="w-3 h-3" />
                <span>Checkout em Preparação</span>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {CRYSTAL_PACKAGE_SLOTS.map((pkg) => (
                <div
                  key={pkg.id}
                  className="border border-[var(--hair-soft)] bg-[#0A0808] p-4 flex flex-col justify-between gap-3 opacity-90"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm text-[#F3EDE2]">{pkg.tierLabel}</span>
                      {pkg.bonusLabel && (
                        <span className="px-1.5 py-0.5 text-[9px] font-mono uppercase bg-[#1D1515] border border-[var(--hair)] text-[#F5D276]">
                          {pkg.bonusLabel}
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-xs text-[#D89B35]">{pkg.crystalsLabel}</p>
                    <p className="text-[11px] text-[#96877A] leading-relaxed">{pkg.description}</p>
                  </div>

                  <div className="pt-2 border-t border-[var(--hair-soft)] flex items-center justify-between">
                    <span className="font-mono text-xs text-[#C2B6AA]">{pkg.priceLabel}</span>
                    <button
                      type="button"
                      disabled
                      className="px-2.5 py-1 border border-[var(--hair-soft)] bg-[#1D1515] text-[10px] uppercase tracking-wider text-[#96877A] cursor-not-allowed"
                    >
                      Em breve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Extrato Recente */}
          {user && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C2B6AA]">
                <History className="w-3.5 h-3.5 text-[#D89B35]" />
                <span>Livro-Razão Recente da Conta</span>
              </div>

              {wallet && !wallet.schemaReady && (
                <div className="flex items-center gap-2 border border-[#D89B35]/40 bg-[#2B080A]/40 px-3 py-2 text-xs text-[#F5D276]">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Aguardando aplicação da migration de Cristais no Supabase ativo para exibir movimentações.</span>
                </div>
              )}

              {wallet && wallet.recent_ledger.length > 0 ? (
                <div className="border border-[var(--hair-soft)] bg-[#0A0808] divide-y divide-[var(--hair-soft)]">
                  {wallet.recent_ledger.map((entry) => {
                    const isPositive = entry.amount > 0;
                    return (
                      <div key={entry.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <span className="font-semibold text-[#F3EDE2] block truncate">
                            {entry.reason || ENTRY_TYPE_LABELS[entry.entry_type] || entry.entry_type}
                          </span>
                          <span className="font-mono text-[10px] text-[#96877A]">
                            {new Date(entry.created_at).toLocaleString('pt-BR')} · {ENTRY_TYPE_LABELS[entry.entry_type] || entry.entry_type}
                          </span>
                        </div>
                        <div className="text-right shrink-0">
                          <span className={`font-mono font-semibold ${isPositive ? 'text-[#7fd29a]' : 'text-[#f08f86]'}`}>
                            {isPositive ? `+${entry.amount}` : entry.amount} Cristais
                          </span>
                          <span className="block font-mono text-[10px] text-[#96877A]">
                            Saldo: {entry.balance_after}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="border border-[var(--hair-soft)] bg-[#0A0808] px-4 py-4 text-xs text-[#96877A]">
                  Nenhuma movimentação registrada ainda nesta conta.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
