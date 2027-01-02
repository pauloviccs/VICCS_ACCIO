import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Newspaper,
  Pin,
  Sparkles,
} from 'lucide-react';
import { AccioNewsPost, CharacterApplication } from '../types/launcher';
import { DISCORD_INVITE_URL, PORTAL_URL } from '../lib/supabase';
import { resolveApplicationHouse } from '../lib/theme';
import { soundFx } from '../lib/sound';
import { NEWS_CATEGORY_LABELS, isValidAccioNewsMediaUrl } from '../news-content';
import { ArcaneFrame } from './ArcaneOrnaments';

interface NewsHeroCarouselProps {
  posts: AccioNewsPost[];
  loading: boolean;
  activeApp: CharacterApplication | null;
  reducedMotion: boolean;
  modalOpen: boolean;
  onOpenPost: (postId: string) => void;
  onOpenPortal: (url: string) => void;
}

const MAX_HERO_SLIDES = 5;
const AUTOPLAY_INTERVAL_MS = 6500;

function formatShortDate(iso: string): string {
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

function usePrefersReducedMotion(override: boolean): boolean {
  const [systemReduced, setSystemReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setSystemReduced(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return override || systemReduced;
}

export const NewsHeroCarousel: React.FC<NewsHeroCarouselProps> = ({
  posts,
  loading,
  activeApp,
  reducedMotion,
  modalOpen,
  onOpenPost,
  onOpenPortal,
}) => {
  const slides = useMemo(() => posts.slice(0, MAX_HERO_SLIDES), [posts]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [loadedImages, setLoadedImages] = useState<Record<string, boolean>>({});
  const [isHovered, setIsHovered] = useState(false);
  const [isFocusWithin, setIsFocusWithin] = useState(false);
  const [isPageHidden, setIsPageHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const touchStartX = useRef<number | null>(null);

  const motionOff = usePrefersReducedMotion(reducedMotion);
  const { meta: houseMeta } = resolveApplicationHouse(activeApp);
  const slideCount = slides.length;
  const safeIndex = slideCount > 0 ? activeIndex % slideCount : 0;
  const currentPost = slideCount > 0 ? slides[safeIndex] : null;
  const autoplayActive =
    slideCount > 1 && !motionOff && !isHovered && !isFocusWithin && !modalOpen && !isPageHidden;

  useEffect(() => {
    setActiveIndex((prev) => (slideCount > 0 ? Math.min(prev, slideCount - 1) : 0));
  }, [slideCount]);

  useEffect(() => {
    const onVis = () => setIsPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    if (!autoplayActive) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slideCount);
    }, AUTOPLAY_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [autoplayActive, slideCount]);

  const goToSlide = useCallback(
    (index: number) => {
      if (slideCount <= 1) return;
      soundFx.playClick();
      setActiveIndex(((index % slideCount) + slideCount) % slideCount);
    },
    [slideCount]
  );

  const goPrev = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      goToSlide(safeIndex - 1);
    },
    [goToSlide, safeIndex]
  );

  const goNext = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      goToSlide(safeIndex + 1);
    },
    [goToSlide, safeIndex]
  );

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (motionOff) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setParallax({ x: nx * -10, y: ny * -7 });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (slideCount > 1 && e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if (slideCount > 1 && e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    touchStartX.current = e.clientX;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (touchStartX.current === null || slideCount <= 1) return;
    const delta = e.clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) >= 56) {
      if (delta < 0) goToSlide(safeIndex + 1);
      else goToSlide(safeIndex - 1);
    }
  };

  // Fallback institucional quando não há notícias publicadas no Supabase (ou carregando)
  if (!currentPost) {
    return (
      <ArcaneFrame className="relative overflow-hidden h-[292px] lg:h-[312px] flex flex-col justify-end p-6 lg:p-7 animate-stagger-in">
        <div
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setParallax({ x: 0, y: 0 })}
          className="absolute inset-0 overflow-hidden bg-gradient-to-br from-[#2B080A] via-[#141010] to-[#0A0808]"
        >
          <img
            src="/assets/logo/accio-roleplay-icon-solid-4.svg"
            alt="ACCIO Roleplay"
            decoding="async"
            style={{
              transform: motionOff
                ? 'scale(1.0)'
                : `scale(1.04) translate3d(${parallax.x}px, ${parallax.y}px, 0)`,
            }}
            className="h-full w-full object-contain p-8 opacity-35 transition-transform duration-500 ease-[var(--ease-arcane)]"
            draggable={false}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0A0808] via-[#0A0808]/80 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0808] via-transparent to-[#0A0808]/40" />
        </div>

        <div className="relative z-10 max-w-2xl space-y-2.5">
          <div className="flex items-center gap-3">
            <span className="eyebrow">
              {loading ? 'Sincronizando O Profeta Diário' : 'Anos 2000 · Diretor Aurelian Vale Diggory'}
            </span>
          </div>

          <div className="relative inline-block overflow-hidden">
            <h2 className="font-display title-metallic text-2xl lg:text-3xl tracking-[0.06em] line-clamp-2">
              {activeApp
                ? `BEM-VINDO, ${activeApp.first_name.toUpperCase()}`
                : 'O EXPRESSO AGUARDA NA PLATAFORMA 9¾'}
            </h2>
            {!motionOff && (
              <div className="animate-title-glint pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#fff4d4]/40 to-transparent" />
            )}
          </div>

          <p className="font-serif text-sm lg:text-base leading-relaxed text-[#F3EDE2]/90 line-clamp-2">
            {activeApp
              ? `Sua jornada em ${houseMeta.name} está pronta. Mods, pacotes e autenticação ministerial são sincronizados automaticamente antes de cada embarque.`
              : 'Conecte sua conta Discord do portal ACCIO RP para sincronizar sua matrícula, baixar automaticamente o Beco Diagonal (#1520949) e entrar com 1 clique.'}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onMouseEnter={() => soundFx.playHover()}
              onClick={() => {
                soundFx.playClick();
                onOpenPortal(PORTAL_URL);
              }}
              className="btn-bevel-secondary inline-flex items-center gap-2 px-4 py-2 text-[11px] font-semibold cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[var(--house-accent)]" />
              <span>Abrir Portal Oficial</span>
            </button>
            <button
              type="button"
              onMouseEnter={() => soundFx.playHover()}
              onClick={() => {
                soundFx.playClick();
                onOpenPortal(DISCORD_INVITE_URL);
              }}
              className="btn-bevel-secondary inline-flex items-center gap-2 px-4 py-2 text-[11px] font-semibold cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--house-accent)]" />
              <span>Discord da Comunidade</span>
            </button>
          </div>
        </div>
      </ArcaneFrame>
    );
  }

  const validImageUrl =
    isValidAccioNewsMediaUrl(currentPost.image_url) && !failedImages[currentPost.id]
      ? currentPost.image_url!
      : null;
  const imageLoaded = validImageUrl ? Boolean(loadedImages[currentPost.id]) : false;

  return (
    <ArcaneFrame className="group relative overflow-hidden h-[292px] lg:h-[312px] flex flex-col justify-between animate-stagger-in">
      <div
        role="region"
        aria-roledescription="carrossel"
        aria-label="Destaques de notícias do Accio RP"
        tabIndex={0}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => {
          setIsHovered(false);
          setParallax({ x: 0, y: 0 });
        }}
        onMouseMove={handleMouseMove}
        onFocus={() => setIsFocusWithin(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setIsFocusWithin(false);
          }
        }}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onClick={() => {
          soundFx.playClick();
          onOpenPost(currentPost.id);
        }}
        className="relative flex h-full w-full flex-col justify-between p-5 lg:p-6 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--house-accent)]"
      >
        {/* Fundo em camadas: placeholder bordô/obsidian + arte real lazy */}
        <div
          className="absolute inset-0 overflow-hidden"
          style={{
            background:
              'radial-gradient(circle at 76% 28%, var(--house-bg-radial) 0%, #2B080A 32%, #141010 64%, #0A0808 100%)',
          }}
        >
          {/* Textura atmosférica de fallback (sempre por baixo, sem area quebrada) */}
          <img
            src="/assets/logo/accio-roleplay-icon-solid-4.svg"
            alt=""
            aria-hidden="true"
            decoding="async"
            className={`absolute inset-0 h-full w-full object-contain p-8 transition-opacity duration-500 ${
              validImageUrl && imageLoaded ? 'opacity-0' : 'opacity-20'
            }`}
            draggable={false}
          />

          {/* Arte oficial da notícia */}
          {validImageUrl && (
            <img
              key={currentPost.id}
              src={validImageUrl}
              alt={currentPost.cover_alt || currentPost.title}
              loading="lazy"
              decoding="async"
              onLoad={() =>
                setLoadedImages((prev) => ({ ...prev, [currentPost.id]: true }))
              }
              onError={() =>
                setFailedImages((prev) => ({ ...prev, [currentPost.id]: true }))
              }
              style={{
                transform: motionOff
                  ? 'scale(1.02)'
                  : `scale(1.06) translate3d(${parallax.x}px, ${parallax.y}px, 0)`,
              }}
              className={`absolute inset-0 h-full w-full object-cover object-center transition-all duration-700 ease-[var(--ease-arcane)] ${
                imageLoaded ? 'opacity-72' : 'opacity-0'
              } ${!motionOff ? 'animate-hero-fade' : ''}`}
              draggable={false}
            />
          )}

          {/* Gradientes editoriais inspirados no Riot Client */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#0A0808] via-[#0A0808]/84 to-[#0A0808]/25" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0808] via-[#0A0808]/35 to-[#0A0808]/45" />
          <div
            className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full opacity-25 blur-3xl"
            style={{ background: 'var(--house-glow)' }}
          />
        </div>

        {/* Topo: Selo editorial + categoria + data + controles */}
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 border border-[var(--house-border-strong)] bg-[#0A0808]/75 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--house-accent)]">
              {currentPost.is_pinned ? (
                <Pin className="h-3 w-3 shrink-0" />
              ) : (
                <Newspaper className="h-3 w-3 shrink-0" />
              )}
              <span>
                {NEWS_CATEGORY_LABELS[currentPost.category] || NEWS_CATEGORY_LABELS.comunicado}
              </span>
            </span>
            <span className="font-mono text-[10px] text-[#C2B6AA] bg-[#0A0808]/60 px-2 py-1 border border-[var(--hair-soft)]">
              {formatShortDate(currentPost.published_at)}
            </span>
            {slideCount > 1 && (
              <span className="font-mono text-[10px] text-[var(--house-accent)]/90 bg-[#0A0808]/60 px-2 py-1 border border-[var(--hair-soft)]">
                {String(safeIndex + 1).padStart(2, '0')} / {String(slideCount).padStart(2, '0')}
              </span>
            )}
          </div>

          {slideCount > 1 && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                aria-label="Notícia anterior"
                onClick={goPrev}
                onMouseEnter={() => soundFx.playHover()}
                className="flex h-8 w-8 items-center justify-center border border-[var(--hair)] bg-[#0A0808]/80 text-[#F3EDE2] transition hover:border-[var(--house-border-strong)] hover:text-[var(--house-accent)] active:scale-95 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Próxima notícia"
                onClick={goNext}
                onMouseEnter={() => soundFx.playHover()}
                className="flex h-8 w-8 items-center justify-center border border-[var(--hair)] bg-[#0A0808]/80 text-[#F3EDE2] transition hover:border-[var(--house-border-strong)] hover:text-[var(--house-accent)] active:scale-95 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Conteúdo Principal do Slide */}
        <div
          key={currentPost.id}
          className={`relative z-10 flex flex-col justify-end gap-2.5 max-w-[680px] min-w-0 ${
            !motionOff ? 'animate-hero-fade' : ''
          }`}
        >
          <span className="eyebrow text-[10px]">
            O Profeta Diário{activeApp ? ` · ${houseMeta.name}` : ''}
          </span>

          <h2 className="font-display title-metallic text-2xl lg:text-[28px] leading-[1.16] tracking-[0.04em] line-clamp-2 drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
            {currentPost.title}
          </h2>

          <p className="font-serif text-[14px] lg:text-[15px] leading-snug text-[#F3EDE2]/90 line-clamp-2 max-w-[580px]">
            {currentPost.summary}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onMouseEnter={() => soundFx.playHover()}
              onClick={(e) => {
                e.stopPropagation();
                soundFx.playClick();
                onOpenPost(currentPost.id);
              }}
              className="btn-bevel-primary inline-flex items-center gap-2 px-5 py-2 text-[11px] font-bold cursor-pointer"
            >
              <Newspaper className="h-3.5 w-3.5" />
              <span>Ler Crônica</span>
            </button>

            <button
              type="button"
              onMouseEnter={() => soundFx.playHover()}
              onClick={(e) => {
                e.stopPropagation();
                soundFx.playClick();
                onOpenPortal(PORTAL_URL);
              }}
              className="btn-bevel-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-[11px] font-semibold cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[var(--house-accent)]" />
              <span>Portal</span>
            </button>

            <button
              type="button"
              onMouseEnter={() => soundFx.playHover()}
              onClick={(e) => {
                e.stopPropagation();
                soundFx.playClick();
                onOpenPortal(DISCORD_INVITE_URL);
              }}
              className="btn-bevel-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-[11px] font-semibold cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--house-accent)]" />
              <span>Discord</span>
            </button>
          </div>
        </div>

        {/* Barra inferior de indicadores (somente quando há 2+ notícias) */}
        {slideCount > 1 && (
          <div
            className="relative z-10 flex items-center gap-2 pt-2"
            onClick={(e) => e.stopPropagation()}
            aria-label="Selecionar destaque de notícia"
          >
            {slides.map((slide, idx) => {
              const active = idx === safeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  aria-label={`Ir para notícia ${idx + 1}: ${slide.title}`}
                  aria-current={active ? 'true' : undefined}
                  onClick={() => goToSlide(idx)}
                  className={`group/ind relative flex-1 min-w-0 text-left transition cursor-pointer ${
                    active ? 'opacity-100' : 'opacity-65 hover:opacity-95'
                  }`}
                >
                  <div className="h-[3px] w-full overflow-hidden bg-[#F3EDE2]/20">
                    {active && (
                      <div
                        key={`${slide.id}-${safeIndex}-${autoplayActive ? 'play' : 'pause'}`}
                        className="h-full bg-[var(--house-accent)]"
                        style={
                          autoplayActive
                            ? {
                                animation: `heroSlideProgress ${AUTOPLAY_INTERVAL_MS}ms linear forwards`,
                              }
                            : { width: '100%' }
                        }
                      />
                    )}
                  </div>
                  <span className="mt-1 hidden sm:block truncate font-mono text-[9px] uppercase tracking-[0.12em] text-[#F3EDE2]/80 group-hover/ind:text-[var(--house-accent)]">
                    {slide.title}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </ArcaneFrame>
  );
};

