import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ExternalLink, Newspaper, ScrollText, ShieldCheck, Wand2 } from 'lucide-react';
import {
  AccioNewsPost,
  CharacterApplication,
  LauncherManifest,
  NewsCategory,
  SyncInspectionReport,
} from '../types/launcher';
import { DISCORD_INVITE_URL, PORTAL_URL } from '../lib/supabase';
import { formatTicketCode, resolveApplicationHouse } from '../lib/theme';
import { soundFx } from '../lib/sound';
import { isValidAccioNewsMediaUrl } from '../news-content';
import { HomeSkeleton } from './HomeSkeleton';

interface HomeStageProps {
  manifest: LauncherManifest | null;
  manifestWarning: string | null;
  activeApp: CharacterApplication | null;
  syncReport: SyncInspectionReport | null;
  onOpenPortal: (url: string) => void;
  onOpenModsTab: () => void;
  newsPosts: AccioNewsPost[];
  newsLoading: boolean;
  reducedMotion: boolean;
  newsModalOpen: boolean;
  onOpenNews?: (postId?: string) => void;
  playActionSlot?: React.ReactNode;
  loadingSkeleton?: boolean;
  overviewMode?: 'overview' | 'notes';
  notesSlot?: React.ReactNode;
}

const FALLBACK_ART = '/assets/logo/accio-roleplay-icon-solid-4.svg';

const CATEGORY_CHIP_LABELS: Record<NewsCategory, string> = {
  atualizacao: 'ATUALIZAÇÃO',
  evento: 'EVENTO',
  loja: 'LOJA',
  comunicado: 'COMUNICADO',
  manutencao: 'MANUTENÇÃO',
};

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

interface SupportCardItem {
  id: string;
  chip: string;
  title: string;
  imageUrl: string;
  imageAlt: string;
  onClick: () => void;
}

export const HomeStage: React.FC<HomeStageProps> = ({
  manifest,
  manifestWarning,
  activeApp,
  syncReport,
  onOpenPortal,
  onOpenModsTab,
  newsPosts,
  newsLoading,
  reducedMotion,
  newsModalOpen,
  onOpenNews,
  playActionSlot,
  loadingSkeleton = false,
  overviewMode = 'overview',
  notesSlot,
}) => {
  const motionOff = usePrefersReducedMotion(reducedMotion);
  const { meta: houseMeta } = resolveApplicationHouse(activeApp);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [heroLoadedSrc, setHeroLoadedSrc] = useState<string | null>(null);
  const heroImgRef = useRef<HTMLImageElement | null>(null);

  const heroPost = newsPosts[0] || null;
  const heroRawUrl =
    heroPost && isValidAccioNewsMediaUrl(heroPost.image_url) && !failedImages[heroPost.id]
      ? heroPost.image_url!
      : FALLBACK_ART;

  const heroImageReady = motionOff || heroLoadedSrc === heroRawUrl;

  useEffect(() => {
    const img = heroImgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setHeroLoadedSrc(heroRawUrl);
    }
  }, [heroRawUrl]);

  const supportCards = useMemo<SupportCardItem[]>(() => {
    const items: SupportCardItem[] = [];
    const postCandidates = newsPosts.slice(1, 3);

    for (const post of postCandidates) {
      const validUrl =
        isValidAccioNewsMediaUrl(post.image_url) && !failedImages[post.id]
          ? post.image_url!
          : FALLBACK_ART;
      items.push({
        id: `news-${post.id}`,
        chip: CATEGORY_CHIP_LABELS[post.category] || 'COMUNICADO',
        title: post.title,
        imageUrl: validUrl,
        imageAlt: post.cover_alt || post.title,
        onClick: () => {
          soundFx.playClick();
          if (onOpenNews) {
            onOpenNews(post.id);
          } else {
            onOpenPortal(post.cta_url || PORTAL_URL);
          }
        },
      });
    }

    if (items.length < 2) {
      items.push({
        id: 'fallback-pack',
        chip: 'PACOTE',
        title: syncReport?.readyToPlay
          ? 'Pacote do Servidor Sincronizado'
          : 'Pacote do Servidor com Atualização Pendente',
        imageUrl: FALLBACK_ART,
        imageAlt: 'Pacote do Servidor Accio Roleplay',
        onClick: () => {
          soundFx.playClick();
          onOpenModsTab();
        },
      });
    }

    if (items.length < 2) {
      const versionLabel = manifest?.launcher.displayVersion || '0.0.11';
      items.push({
        id: 'fallback-notes',
        chip: 'ATUALIZAÇÃO',
        title: `Notas da Versão v${versionLabel}`,
        imageUrl: FALLBACK_ART,
        imageAlt: `Notas da Versão ${versionLabel}`,
        onClick: () => {
          soundFx.playClick();
          if (onOpenNews) {
            onOpenNews();
          } else {
            onOpenPortal(PORTAL_URL);
          }
        },
      });
    }

    return items.slice(0, 2);
  }, [
    failedImages,
    manifest?.launcher.displayVersion,
    newsPosts,
    onOpenModsTab,
    onOpenNews,
    onOpenPortal,
    syncReport?.readyToPlay,
  ]);

  if (loadingSkeleton) {
    return <HomeSkeleton reducedMotion={motionOff} />;
  }

  if (overviewMode === 'notes') {
    return (
      <div
        data-modal-open={newsModalOpen ? 'true' : 'false'}
        className="mx-auto w-full max-w-4xl px-6 py-2 pb-10"
      >
        {notesSlot ?? (
          <section className="rounded-2xl border border-[#D89B35]/28 bg-[#1A0507]/80 p-6 lg:p-8 space-y-5">
            <div className="space-y-1.5">
              <span className="eyebrow text-[11px]">Notas da Versão</span>
              <h2 className="font-display text-2xl font-bold text-[#F3EDE2] tracking-[0.04em]">
                Launcher v{manifest?.launcher.displayVersion || '0.0.11'}
              </h2>
            </div>
            {(manifest?.launcher.releaseNotes || []).length > 0 ? (
              <ul className="space-y-2.5 text-sm leading-relaxed text-[#C2B6AA]">
                {manifest!.launcher.releaseNotes.map((note, idx) => (
                  <li key={idx} className="flex items-start gap-3">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rotate-45 bg-[#D89B35]" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#C2B6AA]">
                Nenhuma nota de atualização publicada para esta versão no momento.
              </p>
            )}
          </section>
        )}
      </div>
    );
  }

  const heroEyebrow = heroPost
    ? heroPost.is_pinned
      ? 'DESTAQUE DA TEMPORADA'
      : CATEGORY_CHIP_LABELS[heroPost.category] || 'DESTAQUE DA TEMPORADA'
    : 'DESTAQUE DA TEMPORADA';

  const heroTitle = heroPost
    ? heroPost.title
    : activeApp
      ? `Bem-vindo de volta, ${activeApp.first_name}`
      : 'O Expresso Aguarda na Plataforma 9¾';

  const heroSummary = heroPost
    ? heroPost.summary
    : activeApp
      ? `Sua matrícula em ${houseMeta.name} está pronta. Mods, pacotes e autenticação ministerial são verificados antes de cada embarque.`
      : 'Conecte sua conta Discord para sincronizar sua matrícula, baixar automaticamente o pacote do servidor e entrar em Hogwarts com um clique.';

  const handleHeroPrimaryAction = () => {
    soundFx.playClick();
    if (heroPost && onOpenNews) {
      onOpenNews(heroPost.id);
      return;
    }
    onOpenPortal(heroPost?.cta_url || PORTAL_URL);
  };

  const feedPosts = newsPosts.slice(0, 6);

  return (
    <div
      data-modal-open={newsModalOpen ? 'true' : 'false'}
      className="min-w-0 space-y-6 px-6 pt-4 pb-8"
    >
      {/* Primeira dobra: Hero full-bleed */}
      <section className="relative flex min-h-[430px] flex-col justify-between overflow-hidden rounded-2xl border border-[#D89B35]/28 bg-[#110607] p-6 shadow-[0_24px_70px_rgba(0,0,0,0.55)] lg:min-h-[480px] lg:p-8 xl:min-h-[540px] xl:p-10">
        {/* Arte do destaque full-bleed com máscara suave à esquerda (sem costura vertical) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden bg-[#110607]"
        >
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 74% 38%, rgba(216,155,53,0.16) 0%, #2B080A 44%, #110607 100%)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              WebkitMaskImage:
                'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.08) 18%, rgba(0,0,0,0.55) 38%, rgba(0,0,0,0.92) 56%, #000 72%)',
              maskImage:
                'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.08) 18%, rgba(0,0,0,0.55) 38%, rgba(0,0,0,0.92) 56%, #000 72%)',
            }}
          >
            <img
              ref={heroImgRef}
              key={heroRawUrl}
              src={heroRawUrl}
              alt={heroPost?.cover_alt || heroTitle}
              decoding="async"
              onLoad={() => setHeroLoadedSrc(heroRawUrl)}
              onError={() => {
                if (heroPost && !failedImages[heroPost.id]) {
                  setFailedImages((prev) => ({ ...prev, [heroPost.id]: true }));
                }
                setHeroLoadedSrc(FALLBACK_ART);
              }}
              className={`absolute inset-0 h-full w-full ${
                heroRawUrl === FALLBACK_ART
                  ? 'object-contain object-[76%_center] p-10 opacity-45'
                  : 'object-cover object-[70%_center]'
              } ${motionOff ? '' : 'transition-opacity duration-[280ms] ease-out'} ${
                heroImageReady ? (heroRawUrl === FALLBACK_ART ? 'opacity-45' : 'opacity-95') : 'opacity-0'
              }`}
              draggable={false}
            />
          </div>
        </div>

        {/* Degradê bordô escuro contínuo da esquerda para a direita + âncora de rodapé */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, #110607 0%, #110607 18%, rgba(26,5,7,0.92) 34%, rgba(26,5,7,0.54) 54%, rgba(17,6,7,0.14) 76%, transparent 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0F0607]/95 via-[#0F0607]/22 to-[#110607]/30"
        />

        {/* Coluna editorial esquerda */}
        <div className="relative z-10 max-w-[560px] space-y-3.5 pt-1 lg:pt-3">
          <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.22em] text-[#F5D276]">
            <span className="h-1.5 w-1.5 rotate-45 bg-[#D89B35]" aria-hidden="true" />
            <span>{heroEyebrow}</span>
          </div>

          <h1 className="font-display text-3xl font-bold leading-[1.15] tracking-[0.03em] text-[#F3EDE2] drop-shadow-[0_2px_14px_rgba(0,0,0,0.75)] xl:text-4xl">
            {heroTitle}
          </h1>

          <p className="max-w-[520px] font-serif text-[16px] leading-relaxed text-[#F3EDE2]/90 xl:text-[17px]">
            {heroSummary}
          </p>

          <div className="pt-1.5">
            <button
              type="button"
              onMouseEnter={() => soundFx.playHover()}
              onClick={handleHeroPrimaryAction}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#D89B35]/60 bg-[#1A0507]/80 px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#F5D276] transition-colors hover:border-[#F5D276] hover:bg-[#2B080A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5D276]"
            >
              <span>Saiba mais</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Rodapé do hero: JOGAR à esquerda + exatamente 2 cards de apoio à direita */}
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4 pt-8">
          <div className="min-w-0 max-w-full shrink-0">{playActionSlot}</div>

          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:w-auto lg:min-w-[440px] lg:max-w-[520px] xl:min-w-[480px] xl:max-w-[560px]">
            {supportCards.map((card) => (
              <button
                key={card.id}
                type="button"
                onMouseEnter={() => soundFx.playHover()}
                onClick={card.onClick}
                className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border border-[#D89B35]/30 bg-[#0F0607]/90 text-left transition-colors hover:border-[#F5D276]/75 hover:bg-[#1A0507] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5D276]"
              >
                <div className="relative h-[84px] w-full shrink-0 overflow-hidden bg-[#2B080A] lg:h-[90px]">
                  <img
                    src={card.imageUrl}
                    alt={card.imageAlt}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.src = FALLBACK_ART;
                    }}
                    className={`h-full w-full ${
                      card.imageUrl === FALLBACK_ART
                        ? 'object-contain p-2 opacity-65'
                        : 'object-cover object-center opacity-85'
                    } ${
                      motionOff
                        ? ''
                        : 'transition-transform duration-300 ease-out group-hover:scale-[1.03]'
                    }`}
                    draggable={false}
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0F0607]/85 via-transparent to-transparent"
                  />
                  <span className="absolute bottom-2 left-2.5 inline-flex items-center rounded-full border border-[#D89B35]/55 bg-[#110607]/90 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#F5D276]">
                    {card.chip}
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-start p-3">
                  <span className="break-words text-[13px] font-semibold leading-snug text-[#F3EDE2] group-hover:text-[#F5D276]">
                    {card.title}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Aviso de manifesto (se houver) */}
      {manifestWarning && (
        <div
          role="status"
          className="rounded-xl border border-[#D89B35]/45 bg-[#2B080A]/45 px-4 py-3 text-xs leading-relaxed text-[#F5D276]"
        >
          {manifestWarning}
        </div>
      )}

      {/* Abaixo da primeira dobra: Novidades & Comunicados */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#D89B35]">
              O Profeta Diário
            </span>
            <h2 className="font-display text-xl font-bold tracking-[0.04em] text-[#F3EDE2]">
              Novidades & Comunicados
            </h2>
          </div>

          {onOpenNews && (
            <button
              type="button"
              onMouseEnter={() => soundFx.playHover()}
              onClick={() => {
                soundFx.playClick();
                onOpenNews();
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#D89B35]/40 bg-[#1A0507]/70 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#F5D276] transition-colors hover:border-[#F5D276] hover:bg-[#2B080A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5D276]"
            >
              <span>Ver todas</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {feedPosts.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {feedPosts.map((post) => {
              const cardImg =
                isValidAccioNewsMediaUrl(post.image_url) && !failedImages[post.id]
                  ? post.image_url!
                  : FALLBACK_ART;
              return (
                <button
                  key={post.id}
                  type="button"
                  onMouseEnter={() => soundFx.playHover()}
                  onClick={() => {
                    soundFx.playClick();
                    if (onOpenNews) {
                      onOpenNews(post.id);
                    } else {
                      onOpenPortal(post.cta_url || PORTAL_URL);
                    }
                  }}
                  className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border border-[#D89B35]/24 bg-[#14090A] text-left transition-colors hover:border-[#D89B35]/65 hover:bg-[#1A0507] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5D276]"
                >
                  <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-[#2B080A]">
                    <img
                      src={cardImg}
                      alt={post.cover_alt || post.title}
                      loading="lazy"
                      decoding="async"
                      onError={() => {
                        if (!failedImages[post.id]) {
                          setFailedImages((prev) => ({ ...prev, [post.id]: true }));
                        }
                      }}
                      className={`h-full w-full object-cover object-center opacity-88 ${
                        motionOff
                          ? ''
                          : 'transition-transform duration-300 ease-out group-hover:scale-[1.03]'
                      }`}
                      draggable={false}
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#14090A]/85 via-transparent to-transparent"
                    />
                    <span className="absolute bottom-2.5 left-3 inline-flex items-center rounded-full border border-[#D89B35]/50 bg-[#0F0607]/90 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#F5D276]">
                      {CATEGORY_CHIP_LABELS[post.category] || 'COMUNICADO'}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col gap-2.5 p-4">
                    <span className="font-mono text-[11px] text-[#C2B6AA]">
                      {formatShortDate(post.published_at)}
                    </span>

                    <h3 className="font-display text-base font-bold leading-snug text-[#F3EDE2] group-hover:text-[#F5D276]">
                      {post.title}
                    </h3>

                    <p className="text-sm leading-relaxed text-[#C2B6AA]">{post.summary}</p>

                    <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-xs font-semibold text-[#F5D276]">
                      <Newspaper className="h-3.5 w-3.5" />
                      <span>Ler comunicado</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : newsLoading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-xl border border-[#D89B35]/18 bg-[#14090A]"
              >
                <div
                  className={`aspect-[16/9] w-full bg-[#2B080A]/55 ${
                    motionOff ? '' : 'animate-pulse'
                  }`}
                />
                <div className="space-y-2.5 p-4">
                  <div
                    className={`h-3 w-24 rounded-full bg-[#D89B35]/20 ${
                      motionOff ? '' : 'animate-pulse'
                    }`}
                  />
                  <div
                    className={`h-4 w-[86%] rounded-full bg-[#F3EDE2]/14 ${
                      motionOff ? '' : 'animate-pulse'
                    }`}
                  />
                  <div
                    className={`h-3.5 w-full rounded-full bg-[#C2B6AA]/12 ${
                      motionOff ? '' : 'animate-pulse'
                    }`}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D89B35]/24 bg-[#14090A] p-5">
            <div className="max-w-xl space-y-1">
              <div className="flex items-center gap-2 text-[#F5D276]">
                <ScrollText className="h-4 w-4 shrink-0" />
                <span className="font-display text-sm font-bold tracking-[0.04em]">
                  Nenhum comunicado recente publicado
                </span>
              </div>
              <p className="text-sm leading-relaxed text-[#C2B6AA]">
                Acompanhe atualizações oficiais no Portal Accio Roleplay ou na comunidade do Discord.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onMouseEnter={() => soundFx.playHover()}
                onClick={() => {
                  soundFx.playClick();
                  onOpenPortal(PORTAL_URL);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#D89B35]/45 bg-[#1A0507] px-4 py-2 text-xs font-semibold text-[#F5D276] hover:border-[#F5D276] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5D276]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Abrir Portal</span>
              </button>
              <button
                type="button"
                onMouseEnter={() => soundFx.playHover()}
                onClick={() => {
                  soundFx.playClick();
                  onOpenPortal(DISCORD_INVITE_URL);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#D89B35]/30 bg-[#0F0607] px-4 py-2 text-xs font-semibold text-[#F3EDE2] hover:border-[#D89B35]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5D276]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Discord</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Card compacto do Registro Bruxo (Casa / Varinha quando logado) */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D89B35]/28 bg-[#14090A] px-5 py-4">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          {activeApp ? (
            <img
              src={houseMeta.emblem}
              alt={houseMeta.name}
              className="h-12 w-12 shrink-0 object-contain"
              draggable={false}
            />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#D89B35]/35 bg-[#1A0507] text-[#D89B35]">
              <Wand2 className="h-5 w-5" />
            </div>
          )}

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#D89B35]">
                Registro Bruxo
              </span>
              {activeApp && (
                <span className="font-mono text-[11px] text-[#C2B6AA]">
                  {formatTicketCode(activeApp)}
                </span>
              )}
            </div>

            {activeApp ? (
              <div className="space-y-0.5">
                <p className="font-display text-base font-bold text-[#F3EDE2]">
                  {activeApp.first_name} {activeApp.last_name} · {houseMeta.name}
                </p>
                <p className="text-xs leading-relaxed text-[#C2B6AA]">
                  Varinha de <span className="text-[#F3EDE2]">{activeApp.wand_wood}</span> com núcleo de{' '}
                  <span className="text-[#F3EDE2]">{activeApp.wand_core}</span> ({activeApp.wand_length},{' '}
                  {activeApp.wand_flexibility}).
                </p>
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-[#C2B6AA]">
                Conecte sua conta Discord para exibir sua Casa, varinha de Ollivanders e bilhete do Expresso.
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onMouseEnter={() => soundFx.playHover()}
          onClick={() => {
            soundFx.playClick();
            onOpenModsTab();
          }}
          className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border border-[#D89B35]/40 bg-[#1A0507] px-4 py-2 text-xs font-semibold text-[#F5D276] transition-colors hover:border-[#F5D276] hover:bg-[#2B080A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5D276]"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>
            {syncReport?.readyToPlay ? 'Pacote Sincronizado' : 'Inspecionar Mods'}
          </span>
        </button>
      </section>
    </div>
  );
};
