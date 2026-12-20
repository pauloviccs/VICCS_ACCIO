import React, { useEffect, useState } from 'react';
import {
  X,
  Newspaper,
  Gem,
  Pin,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Lock,
  History,
} from 'lucide-react';
import {
  AccioNewsPost,
  CrystalWalletSummary,
  DiscordUser,
} from '../types/launcher';
import { formatCrystalBalance, PORTAL_URL } from '../lib/supabase';
import { soundFx } from '../lib/sound';
import {
  NewsContent,
  NEWS_CATEGORY_LABELS,
  isValidAccioHttpsUrl,
  isValidAccioNewsMediaUrl,
} from '../news-content';

export type NewsCrystalsModalTab = 'news' | 'crystals';

interface NewsCrystalsModalProps {
  isOpen: boolean;
  initialTab: NewsCrystalsModalTab;
  initialPostId?: string | null;
  onClose: () => void;
  user: DiscordUser | null;
  newsPosts: AccioNewsPost[];
  newsLoading: boolean;
  crystalWallet: CrystalWalletSummary | null;
  crystalsLoading: boolean;
  onRefresh: () => void;
  onOpenPortal: (url: string) => void;
  onLoginDiscord: () => void;
}

const ENTRY_TYPE_LABELS: Record<string, string> = {
  purchase: 'Recarga',
  bonus: 'Bônus',
  spend: 'Uso In-Game',
  refund: 'Estorno',
  admin_adjustment: 'Ajuste Staff',
};

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export const NewsCrystalsModal: React.FC<NewsCrystalsModalProps> = ({
  isOpen,
  initialTab,
  initialPostId = null,
  onClose,
  user,
  newsPosts,
  newsLoading,
  crystalWallet,
  crystalsLoading,
  onRefresh,
  onOpenPortal,
  onLoginDiscord,
}) => {
  const [tab, setTab] = useState<NewsCrystalsModalTab>(initialTab);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(initialPostId);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      if (initialPostId) {
        setSelectedPostId(initialPostId);
      }
    }
  }, [isOpen, initialTab, initialPostId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedPost =
    newsPosts.find((p) => p.id === selectedPostId) || newsPosts[0] || null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A0808]/88 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[920px] h-[min(560px,calc(100vh-44px))] flex flex-col overflow-hidden border border-[var(--house-border-strong)] bg-[#141010] shadow-[0_24px_80px_rgba(0,0,0,0.85)]"
      >
        {/* Header fixo + abas */}
        <div className="shrink-0 px-5 py-3 border-b border-[var(--hair-soft)] bg-[#0A0808] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setTab('news');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 border text-xs font-semibold uppercase tracking-[0.12em] transition cursor-pointer ${
                tab === 'news'
                  ? 'border-[var(--house-border-strong)] bg-[#1D1515] text-[var(--house-accent)] shadow-[0_0_12px_var(--house-glow)]'
                  : 'border-transparent text-[#C2B6AA] hover:border-[var(--hair-soft)] hover:text-[#F3EDE2]'
              }`}
            >
              <Newspaper className="h-3.5 w-3.5" />
              <span>Notícias</span>
              {newsPosts.length > 0 && (
                <span className="font-mono text-[10px] opacity-80">({newsPosts.length})</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setTab('crystals');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 border text-xs font-semibold uppercase tracking-[0.12em] transition cursor-pointer ${
                tab === 'crystals'
                  ? 'border-[var(--house-border-strong)] bg-[#2B080A]/75 text-[#F5D276] shadow-[0_0_12px_var(--house-glow)]'
                  : 'border-transparent text-[#C2B6AA] hover:border-[var(--hair-soft)] hover:text-[#F3EDE2]'
              }`}
            >
              <Gem className="h-3.5 w-3.5 text-[#D89B35]" />
              <span>Cristais</span>
              {user && (
                <span className="font-mono text-[10px] text-[#F5D276]">
                  · {formatCrystalBalance(crystalWallet?.balance)}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onRefresh();
              }}
              disabled={newsLoading || crystalsLoading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[var(--hair-soft)] bg-[#1D1515] text-[11px] text-[#C2B6AA] hover:border-[var(--house-border)] hover:text-[#F3EDE2] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${newsLoading || crystalsLoading ? 'animate-spin' : ''}`}
              />
              <span>Atualizar</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center border border-[var(--hair-soft)] bg-[#1D1515] text-[#C2B6AA] hover:text-[#F3EDE2] cursor-pointer"
              aria-label="Fechar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Conteúdo com contenção rigorosa */}
        {tab === 'news' ? (
          <div className="min-h-0 flex-1 grid grid-cols-1 md:grid-cols-[290px_1fr] overflow-hidden">
            {/* Lista esquerda */}
            <aside className="min-h-0 overflow-y-auto border-b md:border-b-0 md:border-r border-[var(--hair-soft)] bg-[#0A0808]/80 p-3 space-y-2 max-h-44 md:max-h-none">
              {newsLoading && newsPosts.length === 0 ? (
                <p className="p-3 text-xs text-[#96877A]">Carregando crônicas...</p>
              ) : newsPosts.length === 0 ? (
                <p className="p-3 text-xs text-[#96877A]">
                  Nenhuma publicação encontrada no momento.
                </p>
              ) : (
                newsPosts.map((post) => {
                  const active = selectedPost?.id === post.id;
                  return (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setSelectedPostId(post.id);
                      }}
                      className={`w-full text-left p-3 border transition cursor-pointer ${
                        active
                          ? 'border-[var(--house-border-strong)] bg-[#1D1515]'
                          : 'border-[var(--hair-soft)] bg-[#141010] hover:border-[var(--house-border)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="inline-flex items-center gap-1 text-[9px] font-mono uppercase tracking-wider text-[var(--house-accent)]">
                          {post.is_pinned && <Pin className="h-2.5 w-2.5 text-[var(--house-accent)]" />}
                          {NEWS_CATEGORY_LABELS[post.category] || NEWS_CATEGORY_LABELS.comunicado}
                        </span>
                        <span className="font-mono text-[10px] text-[#96877A]">
                          {formatDate(post.published_at)}
                        </span>
                      </div>
                      <p className="font-display text-xs text-[#F3EDE2] line-clamp-2 leading-snug">
                        {post.title}
                      </p>
                    </button>
                  );
                })
              )}
            </aside>

            {/* Leitor direito */}
            <div className="min-h-0 min-w-0 overflow-y-auto p-5 space-y-4">
              {selectedPost ? (
                <>
                  <div className="space-y-2 border-b border-[var(--hair-soft)] pb-3">
                    <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-[#96877A]">
                      <span className="px-2 py-0.5 border border-[var(--hair)] bg-[#1D1515] text-[var(--house-accent)] uppercase">
                        {NEWS_CATEGORY_LABELS[selectedPost.category] || NEWS_CATEGORY_LABELS.comunicado}
                      </span>
                      <span>{formatDate(selectedPost.published_at)}</span>
                      <span>·</span>
                      <span>{selectedPost.author_name}</span>
                    </div>
                    <h3 className="font-display text-xl text-[#F3EDE2] leading-snug">
                      {selectedPost.title}
                    </h3>
                  </div>

                  {isValidAccioNewsMediaUrl(selectedPost.image_url) && (
                    <img
                      src={selectedPost.image_url}
                      alt={selectedPost.cover_alt || selectedPost.title}
                      loading="lazy"
                      decoding="async"
                      className="w-full max-h-44 object-cover border border-[var(--hair-soft)]"
                    />
                  )}

                  <p className="font-serif text-sm text-[var(--house-accent)] border-l-2 border-[var(--house-accent-secondary)] pl-3 leading-relaxed">
                    {selectedPost.summary}
                  </p>

                  <NewsContent
                    doc={selectedPost.body_doc ?? null}
                    legacyBody={selectedPost.body}
                    onOpenLink={(url) => onOpenPortal(url)}
                  />

                  <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
                    {isValidAccioHttpsUrl(selectedPost.cta_url) && (
                      <button
                        type="button"
                        onClick={() => onOpenPortal(selectedPost.cta_url!)}
                        className="btn-bevel-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                      >
                        <span>{selectedPost.cta_label || 'Abrir Link'}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenPortal(`${PORTAL_URL}/#news-section`)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--hair-soft)] bg-[#0A0808] text-[11px] text-[#C2B6AA] hover:text-[#F3EDE2] cursor-pointer"
                    >
                      <span>Ver no Portal</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center space-y-2 text-[#96877A]">
                  <Newspaper className="h-8 w-8 text-[var(--house-accent)] opacity-60" />
                  <p className="text-xs">Selecione ou aguarde uma notícia do servidor.</p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-4">
            <div className="grid grid-cols-12 gap-4">
              {/* Carteira */}
              <div className="col-span-7 border border-[var(--house-border)] bg-gradient-to-br from-[#2B080A]/75 via-[#1D1515] to-[#0A0808] p-4 space-y-3">
                {user ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="block text-[10px] uppercase tracking-[0.16em] text-[#C2B6AA]">
                          Conta Discord ({user.global_name || user.username})
                        </span>
                        <div className="mt-1 flex items-baseline gap-2">
                          <span className="font-display text-3xl text-[#F5D276]">
                            {formatCrystalBalance(crystalWallet?.balance)}
                          </span>
                          <span className="text-xs font-semibold uppercase tracking-widest text-[#D89B35]">
                            Cristais
                          </span>
                        </div>
                      </div>
                      <Gem className="h-8 w-8 text-[#D89B35]/75 shrink-0" />
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-[var(--hair-soft)] text-center">
                      <div className="border border-[var(--hair-soft)] bg-[#0A0808]/70 p-2">
                        <span className="block text-[9px] uppercase text-[#96877A]">Recargas</span>
                        <strong className="font-mono text-xs text-[#F3EDE2]">
                          {formatCrystalBalance(crystalWallet?.lifetime_purchased)}
                        </strong>
                      </div>
                      <div className="border border-[var(--hair-soft)] bg-[#0A0808]/70 p-2">
                        <span className="block text-[9px] uppercase text-[#96877A]">Bônus</span>
                        <strong className="font-mono text-xs text-[#7fd29a]">
                          {formatCrystalBalance(crystalWallet?.lifetime_bonus)}
                        </strong>
                      </div>
                      <div className="border border-[var(--hair-soft)] bg-[#0A0808]/70 p-2">
                        <span className="block text-[9px] uppercase text-[#96877A]">Gastos</span>
                        <strong className="font-mono text-xs text-[#C2B6AA]">
                          {formatCrystalBalance(crystalWallet?.lifetime_spent)}
                        </strong>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-2.5 py-2">
                    <p className="font-display text-base text-[#F3EDE2]">
                      Conecte seu Discord para visualizar seu cofre
                    </p>
                    <p className="text-xs text-[#C2B6AA]">
                      Seus Cristais ficam sincronizados na conta global ACCIO no Supabase.
                    </p>
                    <button
                      type="button"
                      onClick={onLoginDiscord}
                      className="btn-bevel-secondary px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Entrar com Discord
                    </button>
                  </div>
                )}
              </div>

              {/* Política / Decisão em aberto */}
              <div className="col-span-5 border border-[var(--hair-soft)] bg-[#0A0808] p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[#F5D276]">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span className="font-display text-xs uppercase tracking-wider">
                      Regras & Recarga
                    </span>
                  </div>
                  <p className="text-[11px] text-[#C2B6AA] leading-relaxed">
                    Saldo válido em todos os personagens da conta. <strong className="text-[#F5D276]">Nunca</strong> convertido em Galeões do roleplay.
                  </p>
                </div>

                <div className="border border-[#D89B35]/40 bg-[#2B080A]/45 p-2.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#F5D276]">
                    <Lock className="h-3 w-3" />
                    <span>Pacotes & Gateway em Definição</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenPortal(PORTAL_URL)}
                    className="w-full inline-flex items-center justify-center gap-1.5 border border-[var(--hair)] bg-[#141010] py-1.5 text-[11px] text-[#F3EDE2] hover:border-[#D89B35] cursor-pointer"
                  >
                    <span>Acompanhar no Portal Web</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>

            {/* Extrato */}
            {user && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#C2B6AA]">
                  <History className="h-3.5 w-3.5 text-[#D89B35]" />
                  <span>Últimas Movimentações</span>
                </div>
                {crystalWallet && crystalWallet.recent_ledger.length > 0 ? (
                  <div className="border border-[var(--hair-soft)] bg-[#0A0808] divide-y divide-[var(--hair-soft)]">
                    {crystalWallet.recent_ledger.map((entry) => (
                      <div
                        key={entry.id}
                        className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="text-[#F3EDE2] font-medium block truncate">
                            {entry.reason || ENTRY_TYPE_LABELS[entry.entry_type] || entry.entry_type}
                          </span>
                          <span className="font-mono text-[10px] text-[#96877A]">
                            {new Date(entry.created_at).toLocaleString('pt-BR')}
                          </span>
                        </div>
                        <span
                          className={`font-mono font-semibold shrink-0 ${
                            entry.amount > 0 ? 'text-[#7fd29a]' : 'text-[#f08f86]'
                          }`}
                        >
                          {entry.amount > 0 ? `+${entry.amount}` : entry.amount}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="border border-[var(--hair-soft)] bg-[#0A0808] px-3.5 py-3 text-xs text-[#96877A]">
                    Nenhuma movimentação registrada nesta conta até o momento.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
