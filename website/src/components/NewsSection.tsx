import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Newspaper,
  Pin,
  Calendar,
  ExternalLink,
  Gem,
  X,
  ArrowUpRight,
  Sparkles,
} from 'lucide-react';
import { AccioNewsPost, NewsCategory } from '../types';
import { soundManager } from '../lib/audio';
import {
  NewsContent,
  NEWS_CATEGORY_FILTER_LABELS,
  NEWS_CATEGORY_LABELS,
  isValidAccioHttpsUrl,
  isValidAccioNewsMediaUrl,
} from '../news-content';

interface NewsSectionProps {
  posts: AccioNewsPost[];
  isLoading: boolean;
  onOpenCrystals: () => void;
}

function formatNewsDate(iso: string): string {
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

export const NewsSection: React.FC<NewsSectionProps> = ({
  posts,
  isLoading,
  onOpenCrystals,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'all' | NewsCategory>('all');
  const [activePost, setActivePost] = useState<AccioNewsPost | null>(null);

  useEffect(() => {
    if (!activePost) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActivePost(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePost]);

  const filteredPosts = useMemo(() => {
    if (selectedCategory === 'all') return posts;
    return posts.filter((post) => post.category === selectedCategory);
  }, [posts, selectedCategory]);

  const pinnedPost = filteredPosts[0] || null;
  const secondaryPosts = filteredPosts.slice(1);

  return (
    <section
      id="news-section"
      className="relative py-16 sm:py-24 px-4 sm:px-6 border-t border-[var(--hair-soft)] bg-[#0A0808]"
    >
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Cabeçalho editorial */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[var(--house-accent)]">
              <Newspaper className="w-4 h-4" />
              <span className="eyebrow">O Profeta Diário · Feed Sincronizado</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl text-[#F3EDE2] tracking-wide">
              Notícias & Notas do Ecossistema
            </h2>
            <p className="text-sm text-[#C2B6AA] leading-relaxed">
              Comunicados oficiais, atualizações do servidor ArcaneMP e novidades do Portal — sincronizados automaticamente com o Launcher ACCIO RP.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                soundManager.playClick();
                onOpenCrystals();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#1D1515] border border-[var(--house-border-strong)] text-xs font-semibold uppercase tracking-[0.12em] text-[#F5D276] hover:bg-[#2B080A] transition cursor-pointer"
            >
              <Gem className="w-4 h-4 text-[var(--house-accent)]" />
              <span>Cristais da Conta</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Filtros */}
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(NEWS_CATEGORY_FILTER_LABELS) as Array<'all' | NewsCategory>).map((cat) => {
            const isActive = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  soundManager.playClick();
                  setSelectedCategory(cat);
                }}
                className={`px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] border transition cursor-pointer ${
                  isActive
                    ? 'bg-[#2B080A] border-[var(--house-border-strong)] text-[#F5D276]'
                    : 'bg-[#141010] border-[var(--hair-soft)] text-[#C2B6AA] hover:border-[var(--house-border)] hover:text-[#F3EDE2]'
                }`}
              >
                {NEWS_CATEGORY_FILTER_LABELS[cat]}
              </button>
            );
          })}
        </div>

        {/* Estado de carregamento ou vazio */}
        {isLoading && posts.length === 0 ? (
          <div className="border border-[var(--hair-soft)] bg-[#141010] p-10 text-center text-sm text-[#C2B6AA]">
            Consultando pergaminhos no arquivo ministerial...
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="border border-[var(--hair-soft)] bg-[#141010] p-10 text-center space-y-2">
            <Sparkles className="w-6 h-6 mx-auto text-[var(--house-accent)] opacity-75" />
            <p className="font-display text-lg text-[#F3EDE2]">Nenhuma publicação nesta categoria</p>
            <p className="text-xs text-[#C2B6AA]">
              Novas edições publicadas pela Direção aparecem aqui e no Launcher em tempo real.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Destaque Principal */}
            {pinnedPost && (
              <article
                onClick={() => {
                  soundManager.playClick();
                  setActivePost(pinnedPost);
                }}
                className="group relative border border-[var(--house-border)] bg-gradient-to-br from-[#1D1515] via-[#141010] to-[#0A0808] p-6 sm:p-8 cursor-pointer transition-all hover:border-[var(--house-border-strong)]"
              >
                <div className="flex flex-wrap items-center gap-2.5 mb-3">
                  {pinnedPost.is_pinned && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest bg-[#2B080A] border border-[#D89B35]/60 text-[#F5D276]">
                      <Pin className="w-3 h-3" />
                      <span>Fixado</span>
                    </span>
                  )}
                  <span className="px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest border border-[var(--hair)] bg-[#0A0808] text-[var(--house-accent)]">
                    {NEWS_CATEGORY_LABELS[pinnedPost.category] || NEWS_CATEGORY_LABELS.comunicado}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#96877A]">
                    <Calendar className="w-3 h-3" />
                    {formatNewsDate(pinnedPost.published_at)}
                  </span>
                </div>

                <h3 className="font-display text-2xl sm:text-3xl text-[#F3EDE2] group-hover:text-[#F5D276] transition-colors mb-2.5">
                  {pinnedPost.title}
                </h3>
                <p className="font-serif text-base text-[#C2B6AA] leading-relaxed max-w-4xl">
                  {pinnedPost.summary}
                </p>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--hair-soft)]">
                  <span className="text-[11px] text-[#96877A]">
                    Por <strong className="text-[#F3EDE2]">{pinnedPost.author_name}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5D276]">
                    <span>Ler edição completa</span>
                    <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </div>
              </article>
            )}

            {/* Demais cards */}
            {secondaryPosts.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {secondaryPosts.map((post) => (
                  <article
                    key={post.id}
                    onClick={() => {
                      soundManager.playClick();
                      setActivePost(post);
                    }}
                    className="group border border-[var(--hair-soft)] bg-[#141010] p-5 flex flex-col justify-between cursor-pointer transition-all hover:border-[var(--house-border)] hover:bg-[#1D1515]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest border border-[var(--hair-soft)] bg-[#0A0808] text-[var(--house-accent)]">
                          {NEWS_CATEGORY_LABELS[post.category] || NEWS_CATEGORY_LABELS.comunicado}
                        </span>
                        <span className="text-[10px] font-mono text-[#96877A]">
                          {formatNewsDate(post.published_at)}
                        </span>
                      </div>
                      <h4 className="font-display text-lg text-[#F3EDE2] group-hover:text-[#F5D276] transition-colors mb-2 line-clamp-2">
                        {post.title}
                      </h4>
                      <p className="text-xs text-[#C2B6AA] leading-relaxed line-clamp-3">
                        {post.summary}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[var(--hair-soft)] flex items-center justify-between text-[11px]">
                      <span className="text-[#96877A] truncate">{post.author_name}</span>
                      <span className="text-[#F5D276] font-semibold shrink-0 inline-flex items-center gap-1">
                        Ler <ArrowUpRight className="w-3 h-3" />
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal de Leitura Completa (renderizado em portal fora do stacking context de <main>) */}
      {activePost &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#0A0808]/88 backdrop-blur-md animate-apple-modal"
            onClick={() => setActivePost(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[86dvh] flex flex-col border border-[var(--house-border-strong)] bg-[#141010] shadow-2xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-[var(--hair-soft)] bg-[#0A0808] flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest border border-[var(--hair)] bg-[#1D1515] text-[var(--house-accent)]">
                      {NEWS_CATEGORY_LABELS[activePost.category] || NEWS_CATEGORY_LABELS.comunicado}
                    </span>
                    <span className="text-[11px] font-mono text-[#96877A]">
                      {formatNewsDate(activePost.published_at)} · {activePost.author_name}
                    </span>
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl text-[#F3EDE2]">
                    {activePost.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePost(null)}
                  className="p-1.5 border border-[var(--hair-soft)] bg-[#1D1515] text-[#C2B6AA] hover:text-[#F3EDE2] cursor-pointer"
                  aria-label="Fechar notícia"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto custom-scrollbar space-y-4 min-w-0">
                {isValidAccioNewsMediaUrl(activePost.image_url) && (
                  <img
                    src={activePost.image_url}
                    alt={activePost.cover_alt || activePost.title}
                    loading="lazy"
                    decoding="async"
                    className="w-full max-h-60 object-cover border border-[var(--hair-soft)]"
                  />
                )}
                <p className="font-serif text-base text-[var(--house-accent)] leading-relaxed border-l-2 border-[var(--house-accent-secondary)] pl-3.5">
                  {activePost.summary}
                </p>
                <NewsContent
                  doc={activePost.body_doc ?? null}
                  legacyBody={activePost.body}
                />
              </div>

              {isValidAccioHttpsUrl(activePost.cta_url) && (
                <div className="px-6 py-3.5 border-t border-[var(--hair-soft)] bg-[#0A0808] flex justify-end">
                  <a
                    href={activePost.cta_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary btn-sm inline-flex items-center gap-1.5"
                  >
                    <span>{activePost.cta_label || 'Saiba mais'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </section>
  );
};
