import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Newspaper,
  ScrollText,
  Server,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { AccioNewsPost, LauncherManifest } from '../types/launcher';
import { soundFx } from '../lib/sound';
import { NEWS_CATEGORY_LABELS, isValidAccioNewsMediaUrl } from '../news-content';
import { ArcaneDivider } from './ArcaneOrnaments';

export interface PatchNotesViewProps {
  manifest: LauncherManifest | null;
  fallbackVersion?: string;
  newsPosts: AccioNewsPost[];
  newsLoading?: boolean;
  onOpenNews?: (postId: string) => void;
  reducedMotion?: boolean;
}

type ReleaseGroupKey = 'features' | 'improvements' | 'fixes' | 'other';

interface ReleaseGroup {
  key: ReleaseGroupKey;
  title: string;
  items: string[];
}

const GROUP_ORDER: ReadonlyArray<{ key: ReleaseGroupKey; title: string }> = [
  { key: 'features', title: 'Novidades' },
  { key: 'improvements', title: 'Melhorias e ajustes' },
  { key: 'fixes', title: 'Correções' },
  { key: 'other', title: 'Outras alterações' },
];

const FEATURE_PATTERN =
  /^(novo|nova|novos|novas|adiciona|adicionado|adicionada|adicionou|feat|rework|redesign|inclui|implementa|implementado|lan[cç]a|cria|criado|criada|apresenta|estreia)\b/i;

const FIX_PATTERN =
  /^(corrig|fix|bug|resolve|resolvido|resolvida|repara|elimina|impede|evita|sana|reverte)\b/i;

const IMPROVEMENT_PATTERN =
  /^(melhor|otimiz|ajust|atualiz|refator|perf|seguran[cç]|ux|ui|visual|alinh|simplific|padroniz|refor[cç]|reorganiz|reduz|aumenta|exibe|mostra|passa a)\b/i;

const PATCH_TITLE_PATTERN = /\b(patch|notas da vers[aã]o|atualiza[cç][aã]o|changelog|hotfix|vers[aã]o\s+v?\d)/i;

function classifyReleaseNote(note: string): ReleaseGroupKey {
  const cleaned = note.trim();
  if (FIX_PATTERN.test(cleaned)) return 'fixes';
  if (FEATURE_PATTERN.test(cleaned)) return 'features';
  if (IMPROVEMENT_PATTERN.test(cleaned)) return 'improvements';
  return 'other';
}

function groupReleaseNotes(notes: string[]): ReleaseGroup[] {
  const buckets: Record<ReleaseGroupKey, string[]> = {
    features: [],
    improvements: [],
    fixes: [],
    other: [],
  };

  for (const raw of notes) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    buckets[classifyReleaseNote(trimmed)].push(trimmed);
  }

  return GROUP_ORDER.map(({ key, title }) => ({
    key,
    title,
    items: buckets[key],
  })).filter((group) => group.items.length > 0);
}

function formatDatePtBr(iso?: string | null): string | null {
  if (!iso) return null;
  try {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return null;
  }
}

export const PatchNotesView: React.FC<PatchNotesViewProps> = ({
  manifest,
  fallbackVersion,
  newsPosts,
  newsLoading = false,
  onOpenNews,
  reducedMotion = false,
}) => {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const launcherVersion = manifest?.launcher.displayVersion || fallbackVersion || '—';
  const serverVersion = manifest?.resources.serverVersion || '—';
  const channelLabel = manifest?.launcher.channel ? manifest.launcher.channel.toUpperCase() : null;
  const generatedDate = formatDatePtBr(manifest?.generatedAt);

  const rawNotes = manifest?.launcher.releaseNotes ?? [];
  const groupedNotes = useMemo(() => groupReleaseNotes(rawNotes), [rawNotes]);

  const patchPosts = useMemo(
    () =>
      newsPosts.filter(
        (post) =>
          post.category === 'atualizacao' ||
          post.category === 'manutencao' ||
          PATCH_TITLE_PATTERN.test(post.title)
      ),
    [newsPosts]
  );

  const motionClass = reducedMotion ? '' : 'animate-hero-fade';

  return (
    <article
      className={`mx-auto w-full max-w-[760px] px-6 py-8 space-y-10 ${motionClass}`}
      aria-labelledby="patch-notes-heading"
    >
      {/* Cabeçalho da versão */}
      <header className="space-y-4 border-b border-[var(--hair-soft)] pb-7">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D89B35]/40 bg-[#2B080A]/85 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#F5D276]">
            <ScrollText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Notas da Versão
          </span>

          {channelLabel && (
            <span className="inline-flex items-center rounded-full border border-[var(--hair-soft)] bg-[#140A0B]/90 px-2.5 py-1 font-mono text-[11px] font-semibold tracking-[0.08em] text-[#C2B6AA]">
              {channelLabel}
            </span>
          )}
        </div>

        <h1
          id="patch-notes-heading"
          className="font-display text-2xl font-bold leading-tight tracking-[0.03em] text-[#F3EDE2] sm:text-3xl break-words"
        >
          Notas da Versão · v{launcherVersion}
        </h1>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#C2B6AA]">
          <span className="inline-flex items-center gap-1.5 font-mono text-[#F5D276]">
            <Server className="h-3.5 w-3.5 shrink-0 text-[#D89B35]" aria-hidden="true" />
            Server v{serverVersion}
          </span>

          {generatedDate && (
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[#96877A]" aria-hidden="true" />
              Publicado em {generatedDate}
            </span>
          )}

          {manifest?.resources.count ? (
            <span className="inline-flex items-center gap-1.5 text-[#96877A]">
              <Wrench className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="font-mono text-[#C2B6AA]">{manifest.resources.count}</span> resources no servidor
            </span>
          ) : null}
        </div>
      </header>

      {/* Lista completa de notas de lançamento agrupadas */}
      <section aria-labelledby="release-notes-section-title" className="space-y-6">
        <div className="flex items-baseline justify-between gap-4">
          <h2
            id="release-notes-section-title"
            className="font-display text-lg font-bold tracking-[0.06em] text-[#F5D276]"
          >
            Resumo desta atualização
          </h2>
          {rawNotes.length > 0 && (
            <span className="font-mono text-xs text-[#96877A] whitespace-nowrap">
              {rawNotes.length} {rawNotes.length === 1 ? 'item' : 'itens'}
            </span>
          )}
        </div>

        {groupedNotes.length > 0 ? (
          <div className="space-y-6">
            {groupedNotes.map((group) => (
              <div
                key={group.key}
                className="rounded-xl border border-[var(--hair-soft)] bg-gradient-to-b from-[#1A0507]/90 to-[#12090A]/90 px-6 py-5 space-y-3.5"
              >
                <div className="flex items-center gap-2.5 border-b border-[var(--hair-soft)]/70 pb-2.5">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rotate-45 bg-[#D89B35]"
                  />
                  <h3 className="font-display text-sm font-bold uppercase tracking-[0.14em] text-[#F5D276]">
                    {group.title}
                  </h3>
                </div>

                <ul className="space-y-3">
                  {group.items.map((note, idx) => (
                    <li
                      key={`${group.key}-${idx}`}
                      className="flex items-start gap-3 text-sm leading-relaxed text-[#F3EDE2]/95"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D89B35]/85"
                      />
                      <span className="break-words">{note}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--hair-soft)] bg-[#140A0B]/80 px-6 py-6 text-sm leading-relaxed text-[#C2B6AA]">
            {manifest
              ? 'Nenhuma nota detalhada foi anexada a esta versão do manifesto.'
              : 'Carregando informações da versão atual do launcher e do servidor.'}
          </div>
        )}
      </section>

      {/* Publicações de patch / atualização vindas de O Profeta Diário */}
      {(patchPosts.length > 0 || newsLoading) && (
        <section aria-labelledby="patch-news-section-title" className="space-y-5">
          <div className="flex items-center gap-2.5">
            <Newspaper className="h-4 w-4 shrink-0 text-[#D89B35]" aria-hidden="true" />
            <h2
              id="patch-news-section-title"
              className="font-display text-lg font-bold tracking-[0.06em] text-[#F3EDE2]"
            >
              Comunicados de atualização
            </h2>
          </div>

          {newsLoading && patchPosts.length === 0 ? (
            <div className="rounded-xl border border-[var(--hair-soft)] bg-[#140A0B]/70 px-6 py-5 text-sm text-[#C2B6AA]">
              Buscando comunicados de atualização publicados...
            </div>
          ) : (
            <div className="space-y-4">
              {patchPosts.map((post) => {
                const postDate = formatDatePtBr(post.published_at);
                const categoryLabel = NEWS_CATEGORY_LABELS[post.category] || 'Atualização';
                const hasValidImage =
                  Boolean(post.image_url) &&
                  isValidAccioNewsMediaUrl(post.image_url) &&
                  !failedImages[post.id];

                return (
                  <div
                    key={post.id}
                    className={[
                      'rounded-xl border border-[var(--hair-soft)] bg-[#160A0B]/92 p-5 sm:p-6 space-y-4',
                      reducedMotion
                        ? ''
                        : 'transition-colors duration-200 hover:border-[#D89B35]/55',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                      {hasValidImage && post.image_url && (
                        <img
                          src={post.image_url}
                          alt={post.cover_alt || post.title}
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [post.id]: true }))
                          }
                          className="h-28 w-full shrink-0 rounded-lg border border-[var(--hair-soft)] object-cover sm:w-40"
                        />
                      )}

                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px]">
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#D89B35]/35 bg-[#2B080A] px-2.5 py-0.5 font-semibold uppercase tracking-[0.12em] text-[#F5D276]">
                            <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                            {categoryLabel}
                          </span>
                          {postDate && <span className="text-[#96877A]">{postDate}</span>}
                          {post.author_name && (
                            <span className="text-[#96877A]">Por {post.author_name}</span>
                          )}
                        </div>

                        <h3 className="font-display text-lg font-bold leading-snug text-[#F3EDE2] break-words">
                          {post.title}
                        </h3>

                        {post.summary && (
                          <p className="text-sm leading-relaxed text-[#C2B6AA] break-words">
                            {post.summary}
                          </p>
                        )}
                      </div>
                    </div>

                    {onOpenNews && (
                      <div className="flex justify-end border-t border-[var(--hair-soft)]/60 pt-3.5">
                        <button
                          type="button"
                          onMouseEnter={() => soundFx.playHover()}
                          onClick={() => {
                            soundFx.playClick();
                            onOpenNews(post.id);
                          }}
                          className={[
                            'inline-flex items-center gap-2 rounded-full border border-[#D89B35]/60 bg-[#2B080A] px-4 py-2 text-xs font-semibold tracking-[0.06em] text-[#F5D276] cursor-pointer',
                            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5D276] focus-visible:ring-offset-2 focus-visible:ring-offset-[#160A0B]',
                            reducedMotion
                              ? 'transition-colors duration-150 hover:border-[#F5D276] hover:bg-[#4B0E14]'
                              : 'transition-all duration-200 hover:border-[#F5D276] hover:bg-[#4B0E14] group',
                          ].join(' ')}
                        >
                          <span>Ler artigo completo</span>
                          <ArrowRight
                            aria-hidden="true"
                            className={`h-3.5 w-3.5 shrink-0 ${
                              reducedMotion
                                ? ''
                                : 'transition-transform duration-200 group-hover:translate-x-0.5'
                            }`}
                          />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <div className="flex justify-center pt-2 opacity-60">
        <ArcaneDivider />
      </div>
    </article>
  );
};
