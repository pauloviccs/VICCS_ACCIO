import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  EditorContent,
  Node,
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  mergeAttributes,
  useEditor,
  type NodeViewProps,
} from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import Underline from '@tiptap/extension-underline';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AlertTriangle,
  Bold,
  Code,
  FileCode2,
  Heading2,
  Heading3,
  Highlighter,
  ImagePlus,
  Info,
  Italic,
  Link2,
  Link2Off,
  List,
  ListOrdered,
  Loader2,
  Maximize2,
  Minus,
  MoveHorizontal,
  Pilcrow,
  Quote,
  Redo2,
  Sparkles,
  Strikethrough,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react';
import {
  ALLOWED_CALLOUT_TONES,
  ALLOWED_IMAGE_LAYOUTS,
  ALLOWED_IMAGE_SIZED_LAYOUTS,
  ALLOWED_IMAGE_WIDTH_PCTS,
  CALLOUT_TONE_LABELS,
  NEWS_DOC_MAX_IMAGES,
  NEWS_DOC_MAX_NODES,
  NEWS_DOC_MAX_TEXT_CHARS,
  countWordsInNewsDoc,
  isValidAccioHttpsUrl,
  isValidAccioNewsMediaUrl,
  validateAccioNewsDoc,
  type AccioNewsDoc,
  type CalloutTone,
  type ImageLayout,
  type ImageWidthPct,
} from '../news-content';
import { uploadNewsImage } from '../lib/newsMediaUpload';
import { soundManager } from '../lib/audio';
import {
  deserializeAccioDocToTiptap,
  serializeTiptapToAccioDoc,
} from './newsEditorSchema';

const CalloutNodeView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
  selected,
}) => {
  const rawTone = String(node.attrs.tone || 'info');
  const tone: CalloutTone = ALLOWED_CALLOUT_TONES.has(rawTone as CalloutTone)
    ? (rawTone as CalloutTone)
    : 'info';

  return (
    <NodeViewWrapper
      as="aside"
      className={`accio-nc-callout ${selected ? 'ring-1 ring-[var(--house-border-strong)]' : ''}`}
      data-tone={tone}
    >
      <div
        contentEditable={false}
        className="mb-2 flex flex-wrap items-center justify-between gap-2 select-none"
      >
        <span className="accio-nc-callout-label !mb-0 inline-flex items-center gap-1.5">
          {tone === 'aviso' ? (
            <AlertTriangle className="h-3.5 w-3.5" />
          ) : tone === 'loja' ? (
            <Sparkles className="h-3.5 w-3.5" />
          ) : (
            <Info className="h-3.5 w-3.5" />
          )}
          <span>{CALLOUT_TONE_LABELS[tone]}</span>
        </span>
        <div className="flex items-center gap-1">
          {(['info', 'aviso', 'loja'] as CalloutTone[]).map((option) => (
            <button
              key={option}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                soundManager.playClick();
                updateAttributes({ tone: option });
              }}
              className={`px-2 py-0.5 border text-[10px] font-sans uppercase tracking-wider cursor-pointer transition ${
                tone === option
                  ? 'border-[var(--house-border-strong)] bg-[var(--house-pill-bg)] text-[var(--house-accent)]'
                  : 'border-[var(--hair-soft)] bg-[var(--color-base)] text-[var(--color-muted)] hover:text-[var(--color-ink)]'
              }`}
            >
              {option}
            </button>
          ))}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              soundManager.playClick();
              deleteNode();
            }}
            className="p-1 border border-[var(--hair-soft)] bg-[var(--color-base)] text-[var(--color-muted)] hover:text-[var(--house-accent)] cursor-pointer"
            title="Remover destaque"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>
      <NodeViewContent className="accio-nc-callout-body" />
    </NodeViewWrapper>
  );
};

const CalloutExtension = Node.create({
  name: 'callout',
  group: 'block',
  content: 'paragraph+',
  defining: true,

  addAttributes() {
    return {
      tone: {
        default: 'info',
        parseHTML: (el) => {
          const t = el.getAttribute('data-tone') || 'info';
          return ALLOWED_CALLOUT_TONES.has(t as CalloutTone) ? t : 'info';
        },
        renderHTML: (attrs) => ({
          'data-tone': ALLOWED_CALLOUT_TONES.has(attrs.tone)
            ? attrs.tone
            : 'info',
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'aside.accio-nc-callout' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['aside', mergeAttributes(HTMLAttributes, { class: 'accio-nc-callout' }), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutNodeView);
  },
});

const ImageFigureNodeView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
  selected,
}) => {
  const src = String(node.attrs.src || '').trim();
  const alt = String(node.attrs.alt || '');
  const caption = node.attrs.caption ? String(node.attrs.caption) : '';
  const rawLayout = String(node.attrs.layout || 'full');
  const layout: ImageLayout = ALLOWED_IMAGE_LAYOUTS.has(rawLayout as ImageLayout)
    ? (rawLayout as ImageLayout)
    : 'full';
  const rawWidth = node.attrs.widthPct !== null && node.attrs.widthPct !== undefined
    ? Number(node.attrs.widthPct)
    : 50;
  const widthPct: ImageWidthPct | undefined = ALLOWED_IMAGE_SIZED_LAYOUTS.has(layout)
    ? ALLOWED_IMAGE_WIDTH_PCTS.has(rawWidth as ImageWidthPct)
      ? (rawWidth as ImageWidthPct)
      : 50
    : undefined;

  const missingAlt = alt.trim().length === 0;
  const validMedia = isValidAccioNewsMediaUrl(src);

  const setLayout = (nextLayout: ImageLayout) => {
    soundManager.playClick();
    if (ALLOWED_IMAGE_SIZED_LAYOUTS.has(nextLayout)) {
      updateAttributes({
        layout: nextLayout,
        widthPct: widthPct ?? 50,
      });
    } else {
      updateAttributes({
        layout: nextLayout,
        widthPct: null,
      });
    }
  };

  return (
    <NodeViewWrapper
      as="figure"
      className={`accio-nc-figure relative ${selected || missingAlt ? 'ring-1 ring-[var(--house-border-strong)] p-1.5 bg-[var(--color-surface)]' : ''}`}
      data-layout={layout}
      data-width={widthPct}
    >
      <div className="accio-nc-figure-frame">
        {validMedia ? (
          <img
            src={src}
            alt={alt || 'Imagem sem texto alternativo'}
            loading="lazy"
            decoding="async"
            className="accio-nc-img"
            draggable={false}
          />
        ) : (
          <div className="p-4 text-xs font-sans text-[var(--color-muted)] bg-[var(--color-base)]">
            URL de imagem inválida (permitido apenas bucket accio-news-media).
          </div>
        )}
      </div>

      {caption.trim().length > 0 && (
        <figcaption className="accio-nc-caption">{caption}</figcaption>
      )}

      {(selected || missingAlt) && (
        <div
          contentEditable={false}
          onMouseDown={(e) => e.stopPropagation()}
          className="mt-2 p-2.5 border border-[var(--hair)] bg-[var(--color-base)] font-sans text-xs space-y-2 select-none"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'full', label: 'Coluna', Icon: Maximize2 },
                  { id: 'wide', label: 'Ampla', Icon: MoveHorizontal },
                  { id: 'center', label: 'Centro', Icon: AlignCenter },
                  { id: 'left', label: 'Esquerda', Icon: AlignLeft },
                  { id: 'right', label: 'Direita', Icon: AlignRight },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLayout(id)}
                  className={`inline-flex items-center gap-1 px-2 py-1 border text-[10px] uppercase tracking-wider cursor-pointer ${
                    layout === id
                      ? 'border-[var(--house-border-strong)] bg-[var(--house-secondary)] text-[var(--house-accent)]'
                      : 'border-[var(--hair-soft)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              {ALLOWED_IMAGE_SIZED_LAYOUTS.has(layout) &&
                ([40, 50, 60] as ImageWidthPct[]).map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => {
                      soundManager.playClick();
                      updateAttributes({ widthPct: pct });
                    }}
                    className={`px-2 py-1 border text-[10px] font-mono cursor-pointer ${
                      widthPct === pct
                        ? 'border-[var(--house-border-strong)] bg-[var(--house-pill-bg)] text-[var(--house-accent)]'
                        : 'border-[var(--hair-soft)] bg-[var(--color-surface)] text-[var(--color-muted)]'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              <button
                type="button"
                onClick={() => {
                  soundManager.playClick();
                  deleteNode();
                }}
                className="p-1 border border-[var(--hair-soft)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--house-accent)] cursor-pointer"
                title="Remover imagem"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-[var(--color-muted)] mb-1">
                Texto alternativo (alt obrigatório){missingAlt ? ' *' : ''}
              </label>
              <input
                type="text"
                maxLength={300}
                value={alt}
                onChange={(e) => updateAttributes({ alt: e.target.value })}
                placeholder="Descreva a imagem para acessibilidade..."
                className={`w-full px-2.5 py-1.5 bg-[var(--color-surface)] border text-xs text-[var(--color-ink)] outline-none ${
                  missingAlt
                    ? 'border-[var(--color-gold-deep)] focus:border-[var(--color-gold-bright)]'
                    : 'border-[var(--hair)] focus:border-[var(--house-accent)]'
                }`}
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider text-[var(--color-muted)] mb-1">
                Legenda editorial (opcional)
              </label>
              <input
                type="text"
                maxLength={400}
                value={caption}
                onChange={(e) =>
                  updateAttributes({ caption: e.target.value || null })
                }
                placeholder="Legenda exibida abaixo da figura..."
                className="w-full px-2.5 py-1.5 bg-[var(--color-surface)] border border-[var(--hair)] text-xs text-[var(--color-ink)] outline-none focus:border-[var(--house-accent)]"
              />
            </div>
          </div>
        </div>
      )}
    </NodeViewWrapper>
  );
};

const ImageFigureExtension = Node.create({
  name: 'imageFigure',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      src: { default: '' },
      alt: { default: '' },
      caption: { default: null },
      layout: { default: 'full' },
      widthPct: { default: null },
    };
  },

  parseHTML() {
    return [{ tag: 'figure.accio-nc-figure' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['figure', mergeAttributes(HTMLAttributes, { class: 'accio-nc-figure' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageFigureNodeView);
  },
});

export interface NewsRichEditorProps {
  doc: AccioNewsDoc;
  contentKey: string;
  onChange: (nextDoc: AccioNewsDoc) => void;
}

export const NewsRichEditor: React.FC<NewsRichEditorProps> = ({
  doc,
  contentKey,
  onChange,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [uploadingLabel, setUploadingLabel] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const initialTiptapContent = useMemo(
    () => deserializeAccioDocToTiptap(doc),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [contentKey],
  );

  const handleImageFilesRef = useRef<(files: FileList | File[]) => Promise<void>>(
    async () => {},
  );

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        hardBreak: false,
        link: false,
        underline: false,
      }),
      Underline,
      Highlight.configure({ multicolor: false }),
      TextAlign.configure({
        types: ['paragraph'],
        alignments: ['left', 'center', 'right', 'justify'],
      }),
      Link.configure({
        openOnClick: false,
        autolink: false,
        validate: (href) => isValidAccioHttpsUrl(href.trim()),
        HTMLAttributes: {
          rel: 'noopener noreferrer',
          target: '_blank',
        },
      }),
      CalloutExtension,
      ImageFigureExtension,
    ],
    content: initialTiptapContent,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class:
          'accio-news-content min-h-[280px] p-4 sm:p-5 bg-[var(--color-surface)] border border-[var(--hair)] focus:outline-none',
      },
      handleDrop: (_view, event) => {
        const files = event.dataTransfer?.files;
        if (files && files.length > 0) {
          const imageFiles = Array.from(files).filter((f) =>
            f.type.startsWith('image/'),
          );
          if (imageFiles.length > 0) {
            event.preventDefault();
            void handleImageFilesRef.current(imageFiles);
            return true;
          }
        }
        return false;
      },
      handlePaste: (_view, event) => {
        const items = event.clipboardData?.items;
        if (items) {
          const imageFiles: File[] = [];
          for (const item of Array.from(items)) {
            if (item.kind === 'file' && item.type.startsWith('image/')) {
              const file = item.getAsFile();
              if (file) imageFiles.push(file);
            }
          }
          if (imageFiles.length > 0) {
            event.preventDefault();
            void handleImageFilesRef.current(imageFiles);
            return true;
          }
        }
        return false;
      },
    },
    onUpdate: ({ editor: activeEditor }) => {
      const normalized = serializeTiptapToAccioDoc(activeEditor.getJSON());
      onChange(normalized);
    },
  });

  const handleImageFiles = useCallback(
    async (files: FileList | File[]) => {
      if (!editor || editor.isDestroyed) return;
      const list = Array.from(files);
      if (list.length === 0) return;

      setUploadError(null);
      for (const file of list) {
        try {
          setUploadingLabel(`Preparando ${file.name}...`);
          const uploaded = await uploadNewsImage(file, (stage) => {
            setUploadingLabel(`${stage} (${file.name})`);
          });
          editor
            .chain()
            .focus()
            .insertContent({
              type: 'imageFigure',
              attrs: {
                src: uploaded.url,
                alt: '',
                caption: null,
                layout: 'full',
                widthPct: null,
              },
            })
            .run();
          soundManager.playSparkle();
        } catch (err) {
          setUploadError(
            err instanceof Error
              ? err.message
              : 'Falha ao enviar imagem para o arquivo ministerial.',
          );
        } finally {
          setUploadingLabel(null);
        }
      }
    },
    [editor],
  );

  useEffect(() => {
    handleImageFilesRef.current = handleImageFiles;
  }, [handleImageFiles]);

  const openLinkPrompt = () => {
    if (!editor) return;
    soundManager.playClick();
    const currentHref = String(editor.getAttributes('link').href || '');
    setLinkUrlInput(currentHref);
    setLinkError(null);
    setLinkPopoverOpen((prev) => !prev);
  };

  const applyLink = () => {
    if (!editor) return;
    const trimmed = linkUrlInput.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
      setLinkPopoverOpen(false);
      setLinkError(null);
      return;
    }
    if (!isValidAccioHttpsUrl(trimmed)) {
      setLinkError('Link inválido: informe uma URL completa iniciando com https://');
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: trimmed }).run();
    setLinkPopoverOpen(false);
    setLinkError(null);
    soundManager.playClick();
  };

  const stats = useMemo(() => {
    const validation = validateAccioNewsDoc(doc);
    const words = countWordsInNewsDoc(doc);
    if (validation.ok) {
      return {
        words,
        nodeCount: validation.stats.nodeCount,
        imageCount: validation.stats.imageCount,
        textChars: validation.stats.textChars,
      };
    }
    return { words, nodeCount: 0, imageCount: 0, textChars: 0 };
  }, [doc]);

  if (!editor || editor.isDestroyed) {
    return (
      <div className="border border-[var(--hair-soft)] bg-[var(--color-surface)] p-6 text-xs text-[var(--color-muted)] flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--house-accent)]" />
        <span>Preparando escrivaninha editorial...</span>
      </div>
    );
  }

  const toolBtn = (
    active: boolean,
    onClick: () => void,
    title: string,
    icon: React.ReactNode,
    disabled = false,
  ) => (
    <button
      type="button"
      disabled={disabled}
      onMouseDown={(e) => {
        e.preventDefault();
        soundManager.playClick();
        onClick();
      }}
      title={title}
      className={`p-1.5 border text-xs transition cursor-pointer disabled:opacity-40 ${
        active
          ? 'border-[var(--house-border-strong)] bg-[var(--house-secondary)] text-[var(--house-accent)]'
          : 'border-[var(--hair-soft)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:border-[var(--hair)] hover:text-[var(--color-ink)]'
      }`}
    >
      {icon}
    </button>
  );

  return (
    <div className="space-y-2 min-w-0">
      {/* Toolbar na Nova IDV */}
      <div className="p-2 bg-[var(--color-base)] border border-[var(--hair)] flex flex-wrap items-center gap-1">
        {toolBtn(
          editor.isActive('paragraph'),
          () => editor.chain().focus().setParagraph().run(),
          'Parágrafo',
          <Pilcrow className="h-3.5 w-3.5" />,
        )}
        {toolBtn(
          editor.isActive('heading', { level: 2 }),
          () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
          'Título de Seção (H2)',
          <Heading2 className="h-3.5 w-3.5" />,
        )}
        {toolBtn(
          editor.isActive('heading', { level: 3 }),
          () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
          'Subtítulo (H3)',
          <Heading3 className="h-3.5 w-3.5" />,
        )}

        <span className="h-5 w-px bg-[var(--hair-soft)] mx-0.5" />

        {toolBtn(
          editor.isActive('bold'),
          () => editor.chain().focus().toggleBold().run(),
          'Negrito',
          <Bold className="h-3.5 w-3.5" />,
        )}
        {toolBtn(
          editor.isActive('italic'),
          () => editor.chain().focus().toggleItalic().run(),
          'Itálico',
          <Italic className="h-3.5 w-3.5" />,
        )}
        {toolBtn(
          editor.isActive('underline'),
          () => editor.chain().focus().toggleUnderline().run(),
          'Sublinhado',
          <UnderlineIcon className="h-3.5 w-3.5" />,
        )}
        {toolBtn(
          editor.isActive('strike'),
          () => editor.chain().focus().toggleStrike().run(),
          'Tachado',
          <Strikethrough className="h-3.5 w-3.5" />,
        )}
        {toolBtn(
          editor.isActive('code'),
          () => editor.chain().focus().toggleCode().run(),
          'Código inline',
          <Code className="h-3.5 w-3.5" />,
        )}
        {toolBtn(
          editor.isActive('highlight'),
          () => editor.chain().focus().toggleHighlight().run(),
          'Destaque Dourado',
          <Highlighter className="h-3.5 w-3.5" />,
        )}

        <span className="h-5 w-px bg-[var(--hair-soft)] mx-0.5" />

        {toolBtn(
          editor.isActive({ textAlign: 'left' }),
          () => editor.chain().focus().setTextAlign('left').run(),
          'Alinhar à esquerda',
          <AlignLeft className="h-3.5 w-3.5" />,
        )}
        {toolBtn(
          editor.isActive({ textAlign: 'center' }),
          () => editor.chain().focus().setTextAlign('center').run(),
          'Centralizar',
          <AlignCenter className="h-3.5 w-3.5" />,
        )}
        {toolBtn(
          editor.isActive({ textAlign: 'right' }),
          () => editor.chain().focus().setTextAlign('right').run(),
          'Alinhar à direita',
          <AlignRight className="h-3.5 w-3.5" />,
        )}
        {toolBtn(
          editor.isActive({ textAlign: 'justify' }),
          () => editor.chain().focus().setTextAlign('justify').run(),
          'Justificar',
          <AlignJustify className="h-3.5 w-3.5" />,
        )}

        <span className="h-5 w-px bg-[var(--hair-soft)] mx-0.5" />

        {toolBtn(
          editor.isActive('bulletList'),
          () => editor.chain().focus().toggleBulletList().run(),
          'Lista com marcadores',
          <List className="h-3.5 w-3.5" />,
        )}
        {toolBtn(
          editor.isActive('orderedList'),
          () => editor.chain().focus().toggleOrderedList().run(),
          'Lista numerada',
          <ListOrdered className="h-3.5 w-3.5" />,
        )}
        {toolBtn(
          editor.isActive('blockquote'),
          () => editor.chain().focus().toggleBlockquote().run(),
          'Citação',
          <Quote className="h-3.5 w-3.5" />,
        )}
        {toolBtn(
          editor.isActive('codeBlock'),
          () => editor.chain().focus().toggleCodeBlock().run(),
          'Bloco de código / Patch notes',
          <FileCode2 className="h-3.5 w-3.5" />,
        )}
        {toolBtn(
          false,
          () => editor.chain().focus().setHorizontalRule().run(),
          'Divisor ornamental dourado',
          <Minus className="h-3.5 w-3.5" />,
        )}

        <span className="h-5 w-px bg-[var(--hair-soft)] mx-0.5" />

        {(['info', 'aviso', 'loja'] as CalloutTone[]).map((tone) => (
          <button
            key={tone}
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              soundManager.playClick();
              editor
                .chain()
                .focus()
                .insertContent({
                  type: 'callout',
                  attrs: { tone },
                  content: [{ type: 'paragraph' }],
                })
                .run();
            }}
            title={`Inserir Callout (${CALLOUT_TONE_LABELS[tone]})`}
            className="px-2 py-1 border border-[var(--hair-soft)] bg-[var(--color-surface)] text-[10px] uppercase tracking-wider text-[var(--color-muted)] hover:border-[var(--hair)] hover:text-[var(--house-accent)] cursor-pointer"
          >
            +{tone}
          </button>
        ))}

        <span className="h-5 w-px bg-[var(--hair-soft)] mx-0.5" />

        {toolBtn(
          editor.isActive('link') || linkPopoverOpen,
          openLinkPrompt,
          'Inserir/editar link HTTPS',
          <Link2 className="h-3.5 w-3.5" />,
        )}
        {editor.isActive('link') &&
          toolBtn(
            false,
            () => editor.chain().focus().unsetLink().run(),
            'Remover link',
            <Link2Off className="h-3.5 w-3.5" />,
          )}

        {toolBtn(
          false,
          () => fileInputRef.current?.click(),
          'Enviar imagem (PNG/JPEG/WebP até 5 MB)',
          <ImagePlus className="h-3.5 w-3.5" />,
          Boolean(uploadingLabel),
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/webp,image/png,image/jpeg"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void handleImageFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />

        <div className="ml-auto flex items-center gap-1">
          {toolBtn(
            false,
            () => editor.chain().focus().undo().run(),
            'Desfazer',
            <Undo2 className="h-3.5 w-3.5" />,
            !editor.can().undo(),
          )}
          {toolBtn(
            false,
            () => editor.chain().focus().redo().run(),
            'Refazer',
            <Redo2 className="h-3.5 w-3.5" />,
            !editor.can().redo(),
          )}
        </div>
      </div>

      {/* Popover inline de Link */}
      {linkPopoverOpen && (
        <div className="p-2.5 bg-[var(--color-base)] border border-[var(--house-border)] flex flex-col sm:flex-row sm:items-center gap-2">
          <input
            type="url"
            value={linkUrlInput}
            onChange={(e) => {
              setLinkUrlInput(e.target.value);
              setLinkError(null);
            }}
            placeholder="https://exemplo.com/pagina"
            className="flex-1 px-2.5 py-1.5 bg-[var(--color-surface)] border border-[var(--hair)] text-xs text-[var(--color-ink)] outline-none focus:border-[var(--house-accent)]"
          />
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={applyLink}
              className="px-3 py-1.5 border border-[var(--house-border-strong)] bg-[var(--house-secondary)] text-[11px] font-semibold text-[var(--house-accent)] cursor-pointer"
            >
              Aplicar Link
            </button>
            <button
              type="button"
              onClick={() => setLinkPopoverOpen(false)}
              className="px-2.5 py-1.5 border border-[var(--hair-soft)] bg-[var(--color-surface)] text-[11px] text-[var(--color-muted)] cursor-pointer"
            >
              Fechar
            </button>
          </div>
          {linkError && (
            <span className="text-[11px] text-[var(--house-accent)] w-full">
              {linkError}
            </span>
          )}
        </div>
      )}

      {/* Barra de progresso / erro de upload sem perder texto */}
      {uploadingLabel && (
        <div className="px-3 py-2 bg-[var(--color-base)] border border-[var(--house-border)] text-xs text-[var(--house-accent)] flex items-center gap-2">
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
          <span className="truncate">{uploadingLabel}</span>
        </div>
      )}
      {uploadError && (
        <div className="px-3 py-2 bg-[var(--house-secondary)] border border-[var(--color-gold-deep)] text-xs text-[var(--color-ink)] flex items-center justify-between gap-2">
          <span>{uploadError}</span>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="text-[11px] underline text-[var(--house-accent)] shrink-0 cursor-pointer"
          >
            Dispensar
          </button>
        </div>
      )}

      {/* Área editável Tiptap com classe canônica .accio-news-content */}
      <EditorContent editor={editor} />

      {/* Rodapé com contadores e dica de uso */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 bg-[var(--color-base)] border border-[var(--hair-soft)] text-[10px] font-mono text-[var(--color-subtle)]">
        <span>
          Arraste ou cole imagens diretamente no texto · Clique na imagem para layout e alt
        </span>
        <span className="flex flex-wrap items-center gap-3">
          <span>{stats.words} palavras</span>
          <span>
            {stats.nodeCount}/{NEWS_DOC_MAX_NODES} nós
          </span>
          <span>
            {stats.imageCount}/{NEWS_DOC_MAX_IMAGES} imgs
          </span>
          <span>
            {stats.textChars.toLocaleString('pt-BR')}/{NEWS_DOC_MAX_TEXT_CHARS.toLocaleString('pt-BR')} chars
          </span>
        </span>
      </div>
    </div>
  );
};

export default NewsRichEditor;

