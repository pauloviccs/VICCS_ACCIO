export type NewsCategory =
  | 'atualizacao'
  | 'evento'
  | 'loja'
  | 'comunicado'
  | 'manutencao';

export type ParagraphAlign = 'left' | 'center' | 'right' | 'justify';
export type HeadingLevel = 2 | 3;
export type CalloutTone = 'info' | 'aviso' | 'loja';
export type ImageLayout = 'full' | 'wide' | 'center' | 'left' | 'right';
export type ImageWidthPct = 40 | 50 | 60;

export interface BoldMark {
  type: 'bold';
}

export interface ItalicMark {
  type: 'italic';
}

export interface StrikeMark {
  type: 'strike';
}

export interface CodeMark {
  type: 'code';
}

export interface UnderlineMark {
  type: 'underline';
}

export interface HighlightMark {
  type: 'highlight';
}

export interface LinkMark {
  type: 'link';
  attrs: {
    href: string;
  };
}

export type AccioNewsMark =
  | BoldMark
  | ItalicMark
  | StrikeMark
  | CodeMark
  | UnderlineMark
  | HighlightMark
  | LinkMark;

export interface AccioNewsTextNode {
  type: 'text';
  text: string;
  marks?: AccioNewsMark[];
}

export interface AccioNewsParagraphNode {
  type: 'paragraph';
  attrs?: {
    align?: ParagraphAlign | null;
  };
  content?: AccioNewsTextNode[];
}

export interface AccioNewsHeadingNode {
  type: 'heading';
  attrs: {
    level: HeadingLevel;
  };
  content?: AccioNewsTextNode[];
}

export interface AccioNewsHorizontalRuleNode {
  type: 'horizontalRule';
}

export interface AccioNewsCodeBlockNode {
  type: 'codeBlock';
  content?: AccioNewsTextNode[];
}

export interface AccioNewsImageFigureNode {
  type: 'imageFigure';
  attrs: {
    src: string;
    alt: string;
    caption?: string | null;
    layout: ImageLayout;
    widthPct?: ImageWidthPct | null;
  };
}

export interface AccioNewsListItemNode {
  type: 'listItem';
  content: Array<
    AccioNewsParagraphNode | AccioNewsBulletListNode | AccioNewsOrderedListNode
  >;
}

export interface AccioNewsBulletListNode {
  type: 'bulletList';
  content: AccioNewsListItemNode[];
}

export interface AccioNewsOrderedListNode {
  type: 'orderedList';
  content: AccioNewsListItemNode[];
}

export interface AccioNewsBlockquoteNode {
  type: 'blockquote';
  content: Array<
    AccioNewsParagraphNode | AccioNewsBulletListNode | AccioNewsOrderedListNode
  >;
}

export interface AccioNewsCalloutNode {
  type: 'callout';
  attrs: {
    tone: CalloutTone;
  };
  content: AccioNewsParagraphNode[];
}

export type AccioNewsBlockNode =
  | AccioNewsParagraphNode
  | AccioNewsHeadingNode
  | AccioNewsBulletListNode
  | AccioNewsOrderedListNode
  | AccioNewsBlockquoteNode
  | AccioNewsHorizontalRuleNode
  | AccioNewsCodeBlockNode
  | AccioNewsCalloutNode
  | AccioNewsImageFigureNode;

export interface AccioNewsDoc {
  type: 'doc';
  content: AccioNewsBlockNode[];
}

export interface AccioNewsPost {
  id: string;
  created_at?: string;
  updated_at?: string;
  published_at: string;
  slug?: string | null;
  title: string;
  category: NewsCategory;
  summary: string;
  body: string;
  body_doc?: AccioNewsDoc | null;
  body_version?: number;
  image_url?: string | null;
  cover_alt?: string | null;
  cta_label?: string | null;
  cta_url?: string | null;
  is_pinned: boolean;
  is_published: boolean;
  author_discord_id?: string | null;
  author_name: string;
}

export interface NewsDocValidationStats {
  nodeCount: number;
  imageCount: number;
  textChars: number;
  maxDepth: number;
  byteSize: number;
}

export type NewsDocValidationResult =
  | {
      ok: true;
      doc: AccioNewsDoc;
      plainText: string;
      stats: NewsDocValidationStats;
    }
  | {
      ok: false;
      error: string;
      errors: string[];
    };

