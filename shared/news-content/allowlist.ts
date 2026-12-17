import type {
  CalloutTone,
  HeadingLevel,
  ImageLayout,
  ImageWidthPct,
  NewsCategory,
  ParagraphAlign,
} from './types.ts';

/**
 * Constantes espelhadas 1:1 com public.validate_accio_news_doc no Supabase
 * (supabase/migrations/20261217103000_accio_news_rich_body.sql).
 */
export const NEWS_DOC_MAX_NODES = 500;
export const NEWS_DOC_MAX_DEPTH = 8;
export const NEWS_DOC_MAX_TEXT_CHARS = 50_000;
export const NEWS_DOC_MAX_IMAGES = 30;
export const NEWS_DOC_MAX_BYTES = 262_144;

export const NEWS_IMAGE_MAX_ALT_CHARS = 300;
export const NEWS_IMAGE_MAX_CAPTION_CHARS = 400;
export const NEWS_URL_MIN_CHARS = 10;
export const NEWS_URL_MAX_CHARS = 2048;
export const NEWS_MEDIA_URL_MIN_CHARS = 70;
export const NEWS_MEDIA_URL_MAX_CHARS = 512;

export const NEWS_MEDIA_HOST = 'siwjyavftankitbdagzo.supabase.co';
export const NEWS_MEDIA_BUCKET = 'accio-news-media';
export const NEWS_MEDIA_URL_PREFIX =
  'https://siwjyavftankitbdagzo.supabase.co/storage/v1/object/public/accio-news-media/';

export const NEWS_HTTPS_URL_REGEX = /^https:\/\/[^\s<>"'`]+$/;
export const NEWS_MEDIA_URL_REGEX =
  /^https:\/\/siwjyavftankitbdagzo\.supabase\.co\/storage\/v1\/object\/public\/accio-news-media\/[A-Za-z0-9/_-]+\.(webp|png|jpg|jpeg)$/;

export const ALLOWED_NODE_KEYS = new Set<string>([
  'type',
  'attrs',
  'content',
  'text',
  'marks',
]);

export const ALLOWED_ROOT_BLOCK_TYPES = new Set<string>([
  'paragraph',
  'heading',
  'bulletList',
  'orderedList',
  'blockquote',
  'horizontalRule',
  'codeBlock',
  'callout',
  'imageFigure',
]);

export const ALLOWED_LIST_TYPES = new Set<string>(['bulletList', 'orderedList']);

export const ALLOWED_NON_EMPTY_CONTAINER_TYPES = new Set<string>([
  'doc',
  'bulletList',
  'orderedList',
  'listItem',
  'blockquote',
  'callout',
]);

export const ALLOWED_PARAGRAPH_ALIGNS = new Set<ParagraphAlign>([
  'left',
  'center',
  'right',
  'justify',
]);

export const ALLOWED_HEADING_LEVELS = new Set<HeadingLevel>([2, 3]);

export const ALLOWED_CALLOUT_TONES = new Set<CalloutTone>([
  'info',
  'aviso',
  'loja',
]);

export const ALLOWED_IMAGE_LAYOUTS = new Set<ImageLayout>([
  'full',
  'wide',
  'center',
  'left',
  'right',
]);

export const ALLOWED_IMAGE_SIZED_LAYOUTS = new Set<ImageLayout>([
  'center',
  'left',
  'right',
]);

export const ALLOWED_IMAGE_WIDTH_PCTS = new Set<ImageWidthPct>([40, 50, 60]);

export const ALLOWED_IMAGE_ATTR_KEYS = new Set<string>([
  'src',
  'alt',
  'caption',
  'layout',
  'widthPct',
]);

export const ALLOWED_MARK_KEYS = new Set<string>(['type', 'attrs']);

export const ALLOWED_MARK_TYPES = new Set<string>([
  'bold',
  'italic',
  'strike',
  'code',
  'underline',
  'highlight',
  'link',
]);

export const NEWS_CATEGORY_LABELS: Record<NewsCategory, string> = {
  atualizacao: 'Atualização',
  evento: 'Evento',
  loja: 'Loja & Cristais',
  comunicado: 'Comunicado',
  manutencao: 'Manutenção',
};

export const NEWS_CATEGORY_FILTER_LABELS: Record<'all' | NewsCategory, string> = {
  all: 'Todas',
  atualizacao: 'Atualizações',
  evento: 'Eventos',
  loja: 'Loja & Cristais',
  comunicado: 'Comunicados',
  manutencao: 'Manutenção',
};

export const CALLOUT_TONE_LABELS: Record<CalloutTone, string> = {
  info: 'Nota Oficial',
  aviso: 'Atenção Ministerial',
  loja: 'Loja & Cristais',
};

