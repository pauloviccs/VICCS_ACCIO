import {
  ALLOWED_CALLOUT_TONES,
  ALLOWED_HEADING_LEVELS,
  ALLOWED_IMAGE_LAYOUTS,
  ALLOWED_IMAGE_SIZED_LAYOUTS,
  ALLOWED_IMAGE_WIDTH_PCTS,
  ALLOWED_MARK_TYPES,
  ALLOWED_PARAGRAPH_ALIGNS,
  ALLOWED_ROOT_BLOCK_TYPES,
} from '../news-content/allowlist.ts';
import type {
  AccioNewsBlockNode,
  AccioNewsBulletListNode,
  AccioNewsDoc,
  AccioNewsListItemNode,
  AccioNewsMark,
  AccioNewsOrderedListNode,
  AccioNewsParagraphNode,
  AccioNewsTextNode,
  CalloutTone,
  HeadingLevel,
  ImageLayout,
  ImageWidthPct,
  ParagraphAlign,
} from '../news-content/types.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeMarks(
  rawMarks: unknown,
  insideCodeBlock: boolean,
): AccioNewsMark[] | undefined {
  if (insideCodeBlock || !Array.isArray(rawMarks) || rawMarks.length === 0) {
    return undefined;
  }

  const marks: AccioNewsMark[] = [];
  for (const raw of rawMarks) {
    if (!isRecord(raw) || typeof raw.type !== 'string') continue;
    if (!ALLOWED_MARK_TYPES.has(raw.type)) continue;

    if (raw.type === 'link') {
      const attrs = isRecord(raw.attrs) ? raw.attrs : null;
      const href = typeof attrs?.href === 'string' ? attrs.href.trim() : '';
      if (!href) continue;
      marks.push({ type: 'link', attrs: { href } });
    } else {
      marks.push({ type: raw.type } as AccioNewsMark);
    }
  }

  return marks.length > 0 ? marks : undefined;
}

function serializeTextChildren(
  rawContent: unknown,
  insideCodeBlock = false,
): AccioNewsTextNode[] | undefined {
  if (!Array.isArray(rawContent)) return undefined;

  const nodes: AccioNewsTextNode[] = [];
  for (const child of rawContent) {
    if (!isRecord(child)) continue;
    if (child.type === 'hardBreak') {
      nodes.push({ type: 'text', text: ' ' });
      continue;
    }
    if (child.type !== 'text' || typeof child.text !== 'string') continue;
    if (child.text.length === 0) continue;

    const marks = sanitizeMarks(child.marks, insideCodeBlock);
    nodes.push(marks ? { type: 'text', text: child.text, marks } : { type: 'text', text: child.text });
  }

  return nodes.length > 0 ? nodes : undefined;
}

function serializeParagraph(rawNode: Record<string, unknown>): AccioNewsParagraphNode {
  const attrs = isRecord(rawNode.attrs) ? rawNode.attrs : null;
  const rawAlign = attrs?.align ?? attrs?.textAlign;
  const align: ParagraphAlign | undefined =
    typeof rawAlign === 'string' && ALLOWED_PARAGRAPH_ALIGNS.has(rawAlign as ParagraphAlign)
      ? (rawAlign as ParagraphAlign)
      : undefined;

  const content = serializeTextChildren(rawNode.content);
  const node: AccioNewsParagraphNode = { type: 'paragraph' };
  if (align && align !== 'left') {
    node.attrs = { align };
  }
  if (content) {
    node.content = content;
  }
  return node;
}

function serializeListItem(rawNode: Record<string, unknown>): AccioNewsListItemNode | null {
  if (!Array.isArray(rawNode.content)) return null;
  const items: AccioNewsListItemNode['content'] = [];

  for (const child of rawNode.content) {
    if (!isRecord(child) || typeof child.type !== 'string') continue;
    if (child.type === 'paragraph') {
      items.push(serializeParagraph(child));
    } else if (child.type === 'bulletList' || child.type === 'orderedList') {
      const list = serializeList(child, child.type);
      if (list) items.push(list);
    }
  }

  if (items.length === 0) {
    items.push({ type: 'paragraph' });
  }
  return { type: 'listItem', content: items };
}

function serializeList(
  rawNode: Record<string, unknown>,
  listType: 'bulletList' | 'orderedList',
): AccioNewsBulletListNode | AccioNewsOrderedListNode | null {
  if (!Array.isArray(rawNode.content)) return null;
  const listItems: AccioNewsListItemNode[] = [];
  for (const child of rawNode.content) {
    if (!isRecord(child) || child.type !== 'listItem') continue;
    const item = serializeListItem(child);
    if (item) listItems.push(item);
  }
  if (listItems.length === 0) return null;
  return { type: listType, content: listItems };
}

function serializeBlock(rawNode: Record<string, unknown>): AccioNewsBlockNode | null {
  const type = rawNode.type;
  if (typeof type !== 'string' || !ALLOWED_ROOT_BLOCK_TYPES.has(type)) {
    return null;
  }

  switch (type) {
    case 'paragraph':
      return serializeParagraph(rawNode);

    case 'heading': {
      const attrs = isRecord(rawNode.attrs) ? rawNode.attrs : null;
      const rawLevel = Number(attrs?.level);
      const level: HeadingLevel = ALLOWED_HEADING_LEVELS.has(rawLevel as HeadingLevel)
        ? (rawLevel as HeadingLevel)
        : 2;
      const content = serializeTextChildren(rawNode.content);
      return content
        ? { type: 'heading', attrs: { level }, content }
        : { type: 'heading', attrs: { level } };
    }

    case 'bulletList':
      return serializeList(rawNode, 'bulletList');

    case 'orderedList':
      return serializeList(rawNode, 'orderedList');

    case 'blockquote': {
      if (!Array.isArray(rawNode.content)) return null;
      const children: Array<
        AccioNewsParagraphNode | ReturnType<typeof serializeList>
      > = [];
      for (const child of rawNode.content) {
        if (!isRecord(child)) continue;
        if (child.type === 'paragraph') {
          children.push(serializeParagraph(child));
        } else if (child.type === 'bulletList' || child.type === 'orderedList') {
          const list = serializeList(child, child.type);
          if (list) children.push(list);
        }
      }
      if (children.length === 0) return null;
      return {
        type: 'blockquote',
        content: children as Array<
          AccioNewsParagraphNode | Extract<AccioNewsBlockNode, { type: 'bulletList' | 'orderedList' }>
        >,
      };
    }

    case 'horizontalRule':
      return { type: 'horizontalRule' };

    case 'codeBlock': {
      const content = serializeTextChildren(rawNode.content, true);
      return content ? { type: 'codeBlock', content } : { type: 'codeBlock' };
    }

    case 'callout': {
      const attrs = isRecord(rawNode.attrs) ? rawNode.attrs : null;
      const rawTone = attrs?.tone;
      const tone: CalloutTone =
        typeof rawTone === 'string' && ALLOWED_CALLOUT_TONES.has(rawTone as CalloutTone)
          ? (rawTone as CalloutTone)
          : 'info';
      const paragraphs: AccioNewsParagraphNode[] = [];
      if (Array.isArray(rawNode.content)) {
        for (const child of rawNode.content) {
          if (isRecord(child) && child.type === 'paragraph') {
            paragraphs.push(serializeParagraph(child));
          }
        }
      }
      if (paragraphs.length === 0) {
        paragraphs.push({ type: 'paragraph' });
      }
      return { type: 'callout', attrs: { tone }, content: paragraphs };
    }

    case 'imageFigure': {
      const attrs = isRecord(rawNode.attrs) ? rawNode.attrs : {};
      const src = typeof attrs.src === 'string' ? attrs.src.trim() : '';
      const alt = typeof attrs.alt === 'string' ? attrs.alt.trim() : '';
      const rawCaption = typeof attrs.caption === 'string' ? attrs.caption.trim() : '';
      const rawLayout = attrs.layout;
      const layout: ImageLayout =
        typeof rawLayout === 'string' && ALLOWED_IMAGE_LAYOUTS.has(rawLayout as ImageLayout)
          ? (rawLayout as ImageLayout)
          : 'full';

      const rawWidth = attrs.widthPct !== undefined && attrs.widthPct !== null
        ? Number(attrs.widthPct)
        : null;
      const widthPct: ImageWidthPct | undefined =
        ALLOWED_IMAGE_SIZED_LAYOUTS.has(layout)
          ? ALLOWED_IMAGE_WIDTH_PCTS.has(rawWidth as ImageWidthPct)
            ? (rawWidth as ImageWidthPct)
            : 50
          : undefined;

      const outAttrs: Extract<AccioNewsBlockNode, { type: 'imageFigure' }>['attrs'] = {
        src,
        alt,
        layout,
      };
      if (rawCaption) {
        outAttrs.caption = rawCaption;
      }
      if (widthPct !== undefined) {
        outAttrs.widthPct = widthPct;
      }
      return { type: 'imageFigure', attrs: outAttrs };
    }

    default:
      return null;
  }
}

/**
 * Converte o JSON bruto do Tiptap para o formato exato da allowlist v2
 * (converte textAlign -> align, limpa attrs extras de codeBlock/orderedList/link/highlight).
 */
export function serializeTiptapToAccioDoc(rawDoc: unknown): AccioNewsDoc {
  const blocks: AccioNewsBlockNode[] = [];
  if (isRecord(rawDoc) && Array.isArray(rawDoc.content)) {
    for (const child of rawDoc.content) {
      if (!isRecord(child)) continue;
      const block = serializeBlock(child);
      if (block) blocks.push(block);
    }
  }

  if (blocks.length === 0) {
    blocks.push({ type: 'paragraph' });
  }

  return { type: 'doc', content: blocks };
}

/**
 * Prepara um AccioNewsDoc salvo para carregamento no Tiptap (converte align -> textAlign).
 */
export function deserializeAccioDocToTiptap(
  doc: AccioNewsDoc | null | undefined,
): Record<string, unknown> {
  if (!doc || doc.type !== 'doc' || !Array.isArray(doc.content)) {
    return { type: 'doc', content: [{ type: 'paragraph' }] };
  }

  const convertNode = (node: unknown): unknown => {
    if (!isRecord(node)) return node;
    const copy: Record<string, unknown> = { ...node };
    if (copy.type === 'paragraph' && isRecord(copy.attrs) && typeof copy.attrs.align === 'string') {
      copy.attrs = { textAlign: copy.attrs.align };
    }
    if (Array.isArray(copy.content)) {
      copy.content = copy.content.map(convertNode);
    }
    return copy;
  };

  return convertNode(doc) as Record<string, unknown>;
}
