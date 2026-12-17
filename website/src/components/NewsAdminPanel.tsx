import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Eye,
  ImagePlus,
  Loader2,
  PenLine,
  Pin,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  NEWS_CATEGORY_LABELS,
  NewsContent,
  isValidAccioHttpsUrl,
  isValidAccioNewsMediaUrl,
  legacyBodyToNewsDoc,
  validateAccioNewsDoc,
  type AccioNewsDoc,
  type AccioNewsPost,
  type NewsCategory,
} from '../news-content';
import type { HouseId } from '../types';
import { deleteAccioNews, upsertAccioNews } from '../lib/supabase';
import { uploadNewsImage } from '../lib/newsMediaUpload';
import { soundManager } from '../lib/audio';
import NewsRichEditor from './NewsRichEditor';

interface NewsAdminPanelProps {
  newsPosts: AccioNewsPost[];
  onReloadNews: () => Promise<void>;
}

interface LocalNewsDraft {
  title: string;
  slug: string;
  category: NewsCategory;
  summary: string;
  imageUrl: string;
  coverAlt: string;
  ctaLabel: string;
  ctaUrl: string;
  isPinned: boolean;
  isPublished: boolean;
  bodyDoc: AccioNewsDoc;
  updatedAt: string;
}

type PreviewMode = 'edit' | 'website' | 'launcher';

const EMPTY_DOC: AccioNewsDoc = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
};

const DRAFT_KEY_PREFIX = 'accio_news_draft_v2:';

const HOUSE_PREVIEW_LABELS: Record<HouseId, string> = {
  gryffindor: 'Grifinória (Padrão)',
  slytherin: 'Sonserina',
  ravenclaw: 'Corvinal',
  hufflepuff: 'Lufa-Lufa',
};

function getDraftStorageKey(editingId: string | null): string {
  return `${DRAFT_KEY_PREFIX}${editingId || 'new'}`;
}

function readLocalDraft(editingId: string | null): LocalNewsDraft | null {
  try {
    const raw = localStorage.getItem(getDraftStorageKey(editingId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalNewsDraft>;
    if (!parsed || typeof parsed !== 'object' || !parsed.bodyDoc) return null;
    return parsed as LocalNewsDraft;
  } catch {
    return null;
  }
}

function clearLocalDraft(editingId: string | null): void {
  try {
    localStorage.removeItem(getDraftStorageKey(editingId));
  } catch {
    // ignore storage errors
  }
}

function draftHasMeaningfulContent(draft: LocalNewsDraft): boolean {
  if (
    draft.title.trim() ||
    draft.summary.trim() ||
    draft.imageUrl.trim() ||
    draft.ctaUrl.trim()
  ) {
    return true;
  }
  const check = validateAccioNewsDoc(draft.bodyDoc);
  return check.ok && check.plainText.trim().length > 0;
}

export const NewsAdminPanel: React.FC<NewsAdminPanelProps> = ({
  newsPosts,
  onReloadNews,
}) => {
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);

  const [editingNewsId, setEditingNewsId] = useState<string | null>(null);
  const [editorSessionKey, setEditorSessionKey] = useState<string>('new-0');
  const [isLegacyConverted, setIsLegacyConverted] = useState(false);

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState<NewsCategory>('comunicado');
  const [summary, setSummary] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [coverAlt, setCoverAlt] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [isPublished, setIsPublished] = useState(true);
  const [bodyDoc, setBodyDoc] = useState<AccioNewsDoc>(EMPTY_DOC);

  const [coverUploading, setCoverUploading] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [pendingDraft, setPendingDraft] = useState<LocalNewsDraft | null>(null);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('edit');
  const [previewHouse, setPreviewHouse] = useState<HouseId>('gryffindor');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const bumpEditorSession = (prefix: string) => {
    setEditorSessionKey(`${prefix}-${Date.now()}`);
  };

  // Checar se existe rascunho local para "nova notícia" na montagem inicial
  useEffect(() => {
    const draft = readLocalDraft(null);
    if (draft && draftHasMeaningfulContent(draft)) {
      setPendingDraft(draft);
    }
  }, []);

  // Auto-save em localStorage (debounced) enquanto edita
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const snapshot: LocalNewsDraft = {
        title,
        slug,
        category,
        summary,
        imageUrl,
        coverAlt,
        ctaLabel,
        ctaUrl,
        isPinned,
        isPublished,
        bodyDoc,
        updatedAt: new Date().toISOString(),
      };
      if (!draftHasMeaningfulContent(snapshot)) {
        return;
      }
      try {
        localStorage.setItem(
          getDraftStorageKey(editingNewsId),
          JSON.stringify(snapshot),
        );
      } catch {
        // ignore quota errors
      }
    }, 450);

    return () => window.clearTimeout(timer);
  }, [
    editingNewsId,
    title,
    slug,
    category,
    summary,
    imageUrl,
    coverAlt,
    ctaLabel,
    ctaUrl,
    isPinned,
    isPublished,
    bodyDoc,
  ]);

  const applyDraftToForm = (draft: LocalNewsDraft, targetId: string | null) => {
    setEditingNewsId(targetId);
    setTitle(draft.title || '');
    setSlug(draft.slug || '');
    setCategory(draft.category || 'comunicado');
    setSummary(draft.summary || '');
    setImageUrl(draft.imageUrl || '');
    setCoverAlt(draft.coverAlt || '');
    setCtaLabel(draft.ctaLabel || '');
    setCtaUrl(draft.ctaUrl || '');
    setIsPinned(Boolean(draft.isPinned));
    setIsPublished(draft.isPublished !== false);
    setBodyDoc(draft.bodyDoc || EMPTY_DOC);
    setPendingDraft(null);
    setValidationErrors([]);
    setFeedback(null);
    bumpEditorSession(targetId || 'new');
  };

  const resetToNewPost = () => {
    setEditingNewsId(null);
    setIsLegacyConverted(false);
    setTitle('');
    setSlug('');
    setCategory('comunicado');
    setSummary('');
    setImageUrl('');
    setCoverAlt('');
    setCtaLabel('');
    setCtaUrl('');
    setIsPinned(false);
    setIsPublished(true);
    setBodyDoc(EMPTY_DOC);
    setValidationErrors([]);
    setCoverError(null);
    setPreviewMode('edit');
    bumpEditorSession('new');

    const draft = readLocalDraft(null);
    setPendingDraft(draft && draftHasMeaningfulContent(draft) ? draft : null);
  };

  const handleLoadPostForEdit = (post: AccioNewsPost) => {
    soundManager.playClick();
    setFeedback(null);
    setValidationErrors([]);
    setCoverError(null);
    setPreviewMode('edit');

    const hasValidRichDoc =
      post.body_version === 2 &&
      Boolean(post.body_doc) &&
      validateAccioNewsDoc(post.body_doc).ok;

    const resolvedDoc = hasValidRichDoc
      ? (post.body_doc as AccioNewsDoc)
      : legacyBodyToNewsDoc(post.body) || EMPTY_DOC;

    setEditingNewsId(post.id);
    setIsLegacyConverted(!hasValidRichDoc);
    setTitle(post.title);
    setSlug(post.slug || '');
    setCategory(post.category);
    setSummary(post.summary);
    setImageUrl(post.image_url || '');
    setCoverAlt(post.cover_alt || '');
    setCtaLabel(post.cta_label || '');
    setCtaUrl(post.cta_url || '');
    setIsPinned(post.is_pinned);
    setIsPublished(post.is_published);
    setBodyDoc(resolvedDoc);
    bumpEditorSession(post.id);

    const savedDraft = readLocalDraft(post.id);
    if (savedDraft && draftHasMeaningfulContent(savedDraft)) {
      const serverTime = Date.parse(post.updated_at || post.published_at || '') || 0;
      const draftTime = Date.parse(savedDraft.updatedAt || '') || 0;
      if (draftTime > serverTime) {
        setPendingDraft(savedDraft);
      } else {
        setPendingDraft(null);
      }
    } else {
      setPendingDraft(null);
    }
  };

  const handleCoverUpload = async (file: File) => {
    setCoverError(null);
    try {
      setCoverUploading('Comprimindo capa...');
      const uploaded = await uploadNewsImage(file, (stage) => setCoverUploading(stage));
      setImageUrl(uploaded.url);
      soundManager.playSparkle();
    } catch (err) {
      setCoverError(
        err instanceof Error ? err.message : 'Falha ao enviar imagem de capa.',
      );
    } finally {
      setCoverUploading(null);
    }
  };

  const validateBeforeSave = (): { ok: true; plainText: string; doc: AccioNewsDoc } | { ok: false; errors: string[] } => {
    const errors: string[] = [];

    if (title.trim().length < 3) {
      errors.push('Título deve ter pelo menos 3 caracteres.');
    }
    if (summary.trim().length < 5) {
      errors.push('Resumo curto deve ter pelo menos 5 caracteres.');
    }

    const trimmedCover = imageUrl.trim();
    if (trimmedCover) {
      if (!isValidAccioNewsMediaUrl(trimmedCover)) {
        errors.push('Imagem de capa deve estar no bucket oficial accio-news-media.');
      }
      if (coverAlt.trim().length < 1) {
        errors.push('Texto alternativo da imagem de capa (cover_alt) é obrigatório.');
      }
    }

    const trimmedCta = ctaUrl.trim();
    if (trimmedCta && !isValidAccioHttpsUrl(trimmedCta)) {
      errors.push('URL do botão CTA deve iniciar com https:// válido.');
    }

    const docValidation = validateAccioNewsDoc(bodyDoc);
    if (!docValidation.ok) {
      errors.push(docValidation.error);
    }

    if (errors.length > 0 || !docValidation.ok) {
      return { ok: false, errors };
    }

    return { ok: true, plainText: docValidation.plainText, doc: docValidation.doc };
  };

  const handleSaveNews = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const check = validateBeforeSave();
    if (!check.ok) {
      setValidationErrors(check.errors);
      return;
    }

    setValidationErrors([]);
    setSaving(true);
    try {
      const targetId = editingNewsId;
      await upsertAccioNews({
        id: targetId,
        slug: slug.trim() || null,
        title: title.trim(),
        category,
        summary: summary.trim(),
        body: check.plainText,
        body_doc: check.doc,
        body_version: 2,
        image_url: imageUrl.trim() || null,
        cover_alt: imageUrl.trim() ? coverAlt.trim() : null,
        cta_label: ctaLabel.trim() || null,
        cta_url: ctaUrl.trim() || null,
        is_pinned: isPinned,
        is_published: isPublished,
      });

      clearLocalDraft(targetId);
      setPendingDraft(null);
      await onReloadNews();
      resetToNewPost();
      soundManager.playSparkle();
      setFeedback({
        type: 'success',
        message: 'Publicação v2 validada e sincronizada no Website e no Launcher.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Erro ao salvar publicação no Supabase. Seu texto foi preservado.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNewsPost = async (id: string) => {
    setSaving(true);
    setFeedback(null);
    try {
      await deleteAccioNews(id);
      clearLocalDraft(id);
      if (editingNewsId === id) {
        resetToNewPost();
      }
      setConfirmDeleteId(null);
      await onReloadNews();
      soundManager.playClick();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao remover notícia.',
      });
    } finally {
      setSaving(false);
    }
  };

  const previewPlainText = useMemo(() => {
    const check = validateAccioNewsDoc(bodyDoc);
    return check.ok ? check.plainText : '';
  }, [bodyDoc]);

  return (
    <div className="p-4 sm:p-6 overflow-y-auto flex-1 grid grid-cols-1 xl:grid-cols-12 gap-5 min-w-0">
      {/* Coluna principal: Formulário + Editor Rico + Prévia Espelhada */}
      <form
        onSubmit={handleSaveNews}
        className="xl:col-span-8 space-y-3.5 bg-[var(--color-base)] border border-[var(--hair-soft)] p-4 min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--hair-soft)]">
          <div className="flex items-center gap-2">
            <h3 className="font-display text-base text-[var(--color-ink)]">
              {editingNewsId ? 'Editar Publicação' : 'Nova Publicação no Profeta'}
            </h3>
            {editingNewsId && (
              <button
                type="button"
                onClick={() => {
                  soundManager.playClick();
                  resetToNewPost();
                }}
                className="text-[11px] text-[var(--house-accent)] hover:underline cursor-pointer"
              >
                Cancelar edição
              </button>
            )}
          </div>

          {/* Alternador Editar / Prévia Website / Prévia Launcher */}
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'edit', label: 'Editor', Icon: PenLine },
                { id: 'website', label: 'Prévia Website', Icon: Eye },
                { id: 'launcher', label: 'Prévia Launcher', Icon: Eye },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  soundManager.playClick();
                  setPreviewMode(id);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 border text-[10px] font-semibold uppercase tracking-wider cursor-pointer transition ${
                  previewMode === id
                    ? 'border-[var(--house-border-strong)] bg-[var(--house-secondary)] text-[var(--house-accent)]'
                    : 'border-[var(--hair-soft)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                <Icon className="h-3 w-3" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Aviso de rascunho local recuperável */}
        {pendingDraft && (
          <div className="p-3 border border-[var(--house-border-strong)] bg-[var(--color-surface-elevated)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="text-[var(--color-ink)]">
              <strong className="text-[var(--house-accent)]">
                Rascunho local encontrado
              </strong>{' '}
              ({new Date(pendingDraft.updatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}) — mais recente que a versão salva.
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => applyDraftToForm(pendingDraft, editingNewsId)}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-[var(--house-border-strong)] bg-[var(--house-secondary)] text-[11px] font-semibold text-[var(--house-accent)] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Restaurar</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  clearLocalDraft(editingNewsId);
                  setPendingDraft(null);
                }}
                className="px-2.5 py-1 border border-[var(--hair-soft)] bg-[var(--color-surface)] text-[11px] text-[var(--color-muted)] cursor-pointer"
              >
                Descartar
              </button>
            </div>
          </div>
        )}

        {/* Aviso de conversão de notícia legada v1 */}
        {isLegacyConverted && (
          <div className="px-3 py-2 border border-[var(--hair)] bg-[var(--color-surface)] text-[11px] text-[var(--color-muted)]">
            Notícia legada (v1) convertida em memória. Ao salvar, será gravada no formato rico v2 preservando o texto derivado para launchers antigos.
          </div>
        )}

        {/* Metadados principais */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6">
            <label className="block text-[11px] text-[var(--color-muted)] mb-1">
              Título
            </label>
            <input
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Atualização 1.82 — Novo Sistema..."
              className="w-full px-3 py-2 bg-[var(--color-surface)] border border-[var(--hair)] text-xs text-[var(--color-ink)] outline-none focus:border-[var(--house-accent)]"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-[11px] text-[var(--color-muted)] mb-1">
              Categoria
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as NewsCategory)}
              className="w-full px-2.5 py-2 bg-[var(--color-surface)] border border-[var(--hair)] text-xs text-[var(--color-ink)] outline-none focus:border-[var(--house-accent)]"
            >
              {(Object.keys(NEWS_CATEGORY_LABELS) as NewsCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {NEWS_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <label className="block text-[11px] text-[var(--color-muted)] mb-1">
              Slug (opcional)
            </label>
            <input
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="auto-gerado-se-vazio"
              className="w-full px-3 py-2 bg-[var(--color-surface)] border border-[var(--hair)] text-xs font-mono text-[var(--color-ink)] outline-none focus:border-[var(--house-accent)]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] text-[var(--color-muted)] mb-1">
            Resumo / Lead Editorial
          </label>
          <input
            required
            minLength={5}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Chamada exibida nos cards do Site e Launcher..."
            className="w-full px-3 py-2 bg-[var(--color-surface)] border border-[var(--hair)] text-xs text-[var(--color-ink)] outline-none focus:border-[var(--house-accent)]"
          />
        </div>

        {/* Capa (upload accio-news-media + cover_alt) & CTA */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3 border border-[var(--hair-soft)] bg-[var(--color-surface)]">
          <div className="sm:col-span-6 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--color-muted)]">
                Capa da Notícia (opcional)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={Boolean(coverUploading)}
                  onClick={() => coverFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 border border-[var(--hair)] bg-[var(--color-base)] text-[11px] text-[var(--house-accent)] hover:border-[var(--house-border-strong)] cursor-pointer disabled:opacity-50"
                >
                  {coverUploading ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3 w-3" />
                  )}
                  <span>{imageUrl ? 'Trocar Capa' : 'Enviar Capa'}</span>
                </button>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageUrl('');
                      setCoverAlt('');
                    }}
                    className="p-1 border border-[var(--hair-soft)] bg-[var(--color-base)] text-[var(--color-muted)] hover:text-[var(--house-accent)] cursor-pointer"
                    title="Remover capa"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
              <input
                ref={coverFileInputRef}
                type="file"
                accept="image/webp,image/png,image/jpeg"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void handleCoverUpload(file);
                    e.target.value = '';
                  }
                }}
              />
            </div>

            {coverUploading && (
              <p className="text-[11px] text-[var(--house-accent)]">{coverUploading}</p>
            )}
            {coverError && (
              <p className="text-[11px] text-[var(--house-accent)]">{coverError}</p>
            )}

            {imageUrl && (
              <div className="space-y-1.5">
                {isValidAccioNewsMediaUrl(imageUrl) && (
                  <img
                    src={imageUrl}
                    alt={coverAlt || 'Prévia da capa'}
                    className="w-full h-24 object-cover border border-[var(--hair-soft)]"
                  />
                )}
                <input
                  type="text"
                  maxLength={300}
                  value={coverAlt}
                  onChange={(e) => setCoverAlt(e.target.value)}
                  placeholder="Alt da capa (obrigatório quando houver capa)"
                  className="w-full px-2.5 py-1.5 bg-[var(--color-base)] border border-[var(--hair)] text-xs text-[var(--color-ink)] outline-none focus:border-[var(--house-accent)]"
                />
              </div>
            )}
          </div>

          <div className="sm:col-span-6 space-y-2">
            <div>
              <label className="block text-[11px] text-[var(--color-muted)] mb-1">
                Botão CTA — Texto (opcional)
              </label>
              <input
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                placeholder="Ex.: Ler Decreto Completo"
                className="w-full px-2.5 py-1.5 bg-[var(--color-base)] border border-[var(--hair)] text-xs text-[var(--color-ink)] outline-none focus:border-[var(--house-accent)]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[var(--color-muted)] mb-1">
                Botão CTA — URL (https://)
              </label>
              <input
                type="url"
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                placeholder="https://acciorp.vercel.app/..."
                className="w-full px-2.5 py-1.5 bg-[var(--color-base)] border border-[var(--hair)] text-xs text-[var(--color-ink)] outline-none focus:border-[var(--house-accent)]"
              />
            </div>
          </div>
        </div>

        {/* Editor Rico OU Prévia Espelhada Real (<NewsContent>) */}
        {previewMode === 'edit' ? (
          <NewsRichEditor
            key={editorSessionKey}
            doc={bodyDoc}
            contentKey={editorSessionKey}
            onChange={setBodyDoc}
          />
        ) : (
          <div className="border border-[var(--hair)] bg-[var(--color-surface-elevated)] p-3 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--hair-soft)]">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--house-accent)]">
                {previewMode === 'website'
                  ? 'Prévia Real · Website (672px)'
                  : 'Prévia Real · Modal Launcher (~590px)'}
              </span>
              {previewMode === 'launcher' && (
                <div className="flex flex-wrap items-center gap-1">
                  {(Object.keys(HOUSE_PREVIEW_LABELS) as HouseId[]).map((house) => (
                    <button
                      key={house}
                      type="button"
                      onClick={() => setPreviewHouse(house)}
                      className={`px-2 py-0.5 border text-[10px] uppercase tracking-wider cursor-pointer ${
                        previewHouse === house
                          ? 'border-[var(--house-border-strong)] bg-[var(--house-secondary)] text-[var(--house-accent)]'
                          : 'border-[var(--hair-soft)] bg-[var(--color-base)] text-[var(--color-muted)]'
                      }`}
                    >
                      {HOUSE_PREVIEW_LABELS[house]}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div
              data-house-theme={
                previewMode === 'launcher' ? previewHouse : undefined
              }
              className={`mx-auto border border-[var(--house-border-strong)] bg-[var(--color-surface)] p-5 space-y-4 ${
                previewMode === 'website' ? 'max-w-[672px]' : 'max-w-[590px]'
              }`}
            >
              <div className="space-y-1.5 border-b border-[var(--hair-soft)] pb-3">
                <span className="inline-block px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest border border-[var(--hair)] bg-[var(--color-surface-elevated)] text-[var(--house-accent)]">
                  {NEWS_CATEGORY_LABELS[category]}
                </span>
                <h4 className="font-display text-xl text-[var(--color-ink)]">
                  {title.trim() || 'Título da publicação'}
                </h4>
              </div>

              {isValidAccioNewsMediaUrl(imageUrl.trim()) && (
                <img
                  src={imageUrl.trim()}
                  alt={coverAlt || title || 'Capa'}
                  className={`w-full object-cover border border-[var(--hair-soft)] ${
                    previewMode === 'website' ? 'max-h-60' : 'max-h-44'
                  }`}
                />
              )}

              <p className="font-serif text-sm sm:text-base text-[var(--house-accent)] border-l-2 border-[var(--house-accent-secondary)] pl-3 leading-relaxed">
                {summary.trim() || 'Resumo editorial exibido em destaque acima do corpo.'}
              </p>

              <NewsContent doc={bodyDoc} legacyBody={previewPlainText} />
            </div>
          </div>
        )}

        {/* Erros claros de validação antes do envio */}
        {validationErrors.length > 0 && (
          <div className="p-3 border border-[var(--color-gold-deep)] bg-[var(--house-secondary)] space-y-1 text-xs text-[var(--color-ink)]">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--house-accent)]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>Corrija os itens abaixo antes de salvar:</span>
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {validationErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Rodapé de publicação */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-4 text-xs text-[var(--color-muted)]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
              />
              <span>Fixar no topo</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
              />
              <span>Publicado</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="btn-primary btn-sm cursor-pointer disabled:opacity-50"
          >
            {saving
              ? 'Salvando...'
              : editingNewsId
                ? 'Atualizar Publicação'
                : 'Publicar Agora'}
          </button>
        </div>

        {feedback && (
          <p
            className={`text-xs pt-1 ${
              feedback.type === 'error'
                ? 'text-[var(--house-accent)] font-semibold'
                : 'text-[var(--house-accent)]'
            }`}
          >
            {feedback.message}
          </p>
        )}
      </form>

      {/* Lista lateral de publicações */}
      <div className="xl:col-span-4 space-y-2.5 min-w-0">
        <h3 className="font-display text-base text-[var(--color-ink)]">
          Publicações Recentes ({newsPosts.length})
        </h3>
        <div className="space-y-2 max-h-[68dvh] overflow-y-auto custom-scrollbar pr-1">
          {newsPosts.map((post) => (
            <div
              key={post.id}
              className="bg-[var(--color-base)] border border-[var(--hair-soft)] p-3.5 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {post.is_pinned && (
                      <Pin className="w-3 h-3 text-[var(--house-accent)] shrink-0" />
                    )}
                    <span className="text-[10px] font-mono uppercase text-[var(--color-gold)]">
                      {NEWS_CATEGORY_LABELS[post.category] ||
                        NEWS_CATEGORY_LABELS.comunicado}
                    </span>
                    <span className="text-[10px] font-mono text-[var(--color-subtle)]">
                      {post.body_version === 2 ? 'v2' : 'v1'}
                    </span>
                    {!post.is_published && (
                      <span className="text-[10px] text-[var(--house-accent)]">
                        [Rascunho]
                      </span>
                    )}
                  </div>
                  <p className="font-display text-sm text-[var(--color-ink)] truncate">
                    {post.title}
                  </p>
                  <p className="text-[11px] text-[var(--color-subtle)] line-clamp-2">
                    {post.summary}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleLoadPostForEdit(post)}
                    className="px-2 py-1 border border-[var(--hair)] bg-[var(--color-surface)] text-[10px] text-[var(--color-ink)] hover:border-[var(--house-border-strong)] cursor-pointer"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      setConfirmDeleteId((prev) =>
                        prev === post.id ? null : post.id,
                      )
                    }
                    className="p-1.5 border border-[var(--hair)] bg-[var(--house-secondary)] text-[var(--color-ink)] hover:border-[var(--house-border-strong)] cursor-pointer"
                    title="Excluir notícia"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {confirmDeleteId === post.id && (
                <div className="pt-2 border-t border-[var(--hair-soft)] flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[var(--color-muted)]">
                    Confirmar exclusão definitiva?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-0.5 border border-[var(--hair-soft)] text-[var(--color-muted)] cursor-pointer"
                    >
                      Não
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleDeleteNewsPost(post.id)}
                      className="px-2 py-0.5 border border-[var(--house-border-strong)] bg-[var(--house-secondary)] text-[var(--house-accent)] font-semibold cursor-pointer"
                    >
                      Sim, excluir
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {newsPosts.length === 0 && (
            <div className="border border-[var(--hair-soft)] bg-[var(--color-base)] p-4 text-xs text-[var(--color-subtle)]">
              Nenhuma notícia encontrada ainda no banco.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default NewsAdminPanel;

