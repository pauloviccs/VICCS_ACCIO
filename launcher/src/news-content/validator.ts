import {
  ALLOWED_CALLOUT_TONES,
  ALLOWED_HEADING_LEVELS,
  ALLOWED_IMAGE_ATTR_KEYS,
  ALLOWED_IMAGE_LAYOUTS,
  ALLOWED_IMAGE_SIZED_LAYOUTS,
  ALLOWED_IMAGE_WIDTH_PCTS,
  ALLOWED_LIST_TYPES,
  ALLOWED_MARK_KEYS,
  ALLOWED_MARK_TYPES,
  ALLOWED_NODE_KEYS,
  ALLOWED_NON_EMPTY_CONTAINER_TYPES,
  ALLOWED_PARAGRAPH_ALIGNS,
  ALLOWED_ROOT_BLOCK_TYPES,
  NEWS_DOC_MAX_BYTES,
  NEWS_DOC_MAX_DEPTH,
  NEWS_DOC_MAX_IMAGES,
  NEWS_DOC_MAX_NODES,
  NEWS_DOC_MAX_TEXT_CHARS,
  NEWS_HTTPS_URL_REGEX,
  NEWS_IMAGE_MAX_ALT_CHARS,
  NEWS_IMAGE_MAX_CAPTION_CHARS,
  NEWS_MEDIA_URL_MAX_CHARS,
  NEWS_MEDIA_URL_MIN_CHARS,
  NEWS_MEDIA_URL_REGEX,
  NEWS_URL_MAX_CHARS,
  NEWS_URL_MIN_CHARS,
} from './allowlist.ts';
import type {
  AccioNewsDoc,
  AccioNewsMark,
  CalloutTone,
  HeadingLevel,
  ImageLayout,
  ImageWidthPct,
  NewsDocValidationResult,
  ParagraphAlign,
} from './types.ts';

interface WalkState {
  nodeCount: number;
  imageCount: number;
  textChars: number;
  maxDepth: number;
}

const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/;
const MEDIA_DISALLOWED_CHARS_REGEX = /[\u0000-\u001F\u007F\s?#]/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getUtf8ByteSize(value: unknown): number {
  const serialized = JSON.stringify(value) ?? '';
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(serialized).length;
  }
  return serialized.length;
}

function trimEdgeNewlines(value: string): string {
  return value.replace(/^\n+|\n+$/g, '');
}

export function isValidAccioHttpsUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  if (url.length < NEWS_URL_MIN_CHARS || url.length > NEWS_URL_MAX_CHARS) {
    return false;
  }
  if (CONTROL_CHARS_REGEX.test(url)) return false;
  return NEWS_HTTPS_URL_REGEX.test(url);
}

export function isValidAccioNewsMediaUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  if (
    url.length < NEWS_MEDIA_URL_MIN_CHARS ||
    url.length > NEWS_MEDIA_URL_MAX_CHARS
  ) {
    return false;
  }
  if (url.includes('..')) return false;
  if (MEDIA_DISALLOWED_CHARS_REGEX.test(url)) return false;
  return NEWS_MEDIA_URL_REGEX.test(url);
}

function assertAllowedKeys(
  obj: Record<string, unknown>,
  allowed: Set<string>,
  contextLabel: string,
): void {
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) {
      throw new Error(`Atributo ou propriedade "${key}" não permitido em ${contextLabel}.`);
    }
  }
}

function assertEmptyOrNullAttrs(attrs: unknown, nodeType: string): void {
  if (attrs === undefined || attrs === null) return;
  if (!isPlainObject(attrs)) {
    throw new Error(`Atributos inválidos no nó "${nodeType}".`);
  }
  if (Object.keys(attrs).length > 0) {
    throw new Error(`Nó "${nodeType}" não aceita atributos personalizados.`);
  }
}

function validateTextMarks(
  marks: unknown,
  parentType: string,
): AccioNewsMark[] | undefined {
  if (marks === undefined || marks === null) return undefined;
  if (!Array.isArray(marks)) {
    throw new Error('Campo "marks" inválido em nó text.');
  }
  if (parentType === 'codeBlock' && marks.length > 0) {
    throw new Error('Blocos de código não aceitam marcas inline.');
  }

  for (const rawMark of marks) {
    if (!isPlainObject(rawMark)) {
      throw new Error('Marca inválida no nó text.');
    }
    assertAllowedKeys(rawMark, ALLOWED_MARK_KEYS, 'marca');

    const markType = rawMark.type;
    if (typeof markType !== 'string' || !ALLOWED_MARK_TYPES.has(markType)) {
      throw new Error(
        `Marca "${String(markType ?? 'null')}" não permitida pela allowlist.`,
      );
    }

    const markAttrs = rawMark.attrs;
    if (markType === 'link') {
      if (!isPlainObject(markAttrs)) {
        throw new Error('Marca "link" exige atributo "href".');
      }
      for (const key of Object.keys(markAttrs)) {
        if (key !== 'href') {
          throw new Error(`Atributo "${key}" não permitido em link.`);
        }
      }
      if (typeof markAttrs.href !== 'string') {
        throw new Error('URL do link deve ser string.');
      }
      const href = markAttrs.href.trim();
      if (!isValidAccioHttpsUrl(href)) {
        throw new Error('Link inválido: apenas URLs https:// seguras são permitidas.');
      }
    } else {
      if (markAttrs !== undefined && markAttrs !== null) {
        if (!isPlainObject(markAttrs) || Object.keys(markAttrs).length > 0) {
          throw new Error(`Marca "${markType}" não aceita atributos personalizados.`);
        }
      }
    }
  }

  return marks as unknown as AccioNewsMark[];
}

function walkNode(
  node: unknown,
  depth: number,
  parentType: string | null,
  state: WalkState,
): string {
  if (depth > NEWS_DOC_MAX_DEPTH) {
    throw new Error(
      `Documento excede a profundidade máxima permitida (${NEWS_DOC_MAX_DEPTH} níveis).`,
    );
  }
  if (depth > state.maxDepth) {
    state.maxDepth = depth;
  }

  if (!isPlainObject(node)) {
    throw new Error('Nó inválido no documento: objeto JSON esperado.');
  }

  state.nodeCount += 1;
  if (state.nodeCount > NEWS_DOC_MAX_NODES) {
    throw new Error(
      `Documento excede o limite máximo de ${NEWS_DOC_MAX_NODES} nós.`,
    );
  }

  assertAllowedKeys(node, ALLOWED_NODE_KEYS, 'nó');

  const type = node.type;
  if (typeof type !== 'string' || !type) {
    throw new Error('Nó sem atributo "type".');
  }

  // Validação hierárquica (pai -> filho) espelhada 1:1 com o SQL
  if (parentType === null) {
    if (type !== 'doc') {
      throw new Error(`Raiz do documento deve ser "doc" (recebido: "${type}").`);
    }
  } else if (parentType === 'doc') {
    if (!ALLOWED_ROOT_BLOCK_TYPES.has(type)) {
      throw new Error(`Bloco "${type}" não permitido na raiz do documento.`);
    }
  } else if (ALLOWED_LIST_TYPES.has(parentType)) {
    if (type !== 'listItem') {
      throw new Error(`Listas aceitam apenas "listItem" (recebido: "${type}").`);
    }
  } else if (parentType === 'listItem' || parentType === 'blockquote') {
    if (type !== 'paragraph' && !ALLOWED_LIST_TYPES.has(type)) {
      throw new Error(`Bloco "${type}" não permitido dentro de "${parentType}".`);
    }
  } else if (parentType === 'callout') {
    if (type !== 'paragraph') {
      throw new Error(`Callout aceita apenas "paragraph" (recebido: "${type}").`);
    }
  } else if (
    parentType === 'paragraph' ||
    parentType === 'heading' ||
    parentType === 'codeBlock'
  ) {
    if (type !== 'text') {
      throw new Error(
        `Nó "${parentType}" aceita apenas nós inline "text" (recebido: "${type}").`,
      );
    }
  } else {
    throw new Error(`Nó "${parentType}" não pode conter filhos.`);
  }

  const attrs = node.attrs;
  if (attrs !== undefined && attrs !== null && !isPlainObject(attrs)) {
    throw new Error(`Atributos inválidos no nó "${type}".`);
  }

  if (
    type === 'doc' ||
    type === 'bulletList' ||
    type === 'orderedList' ||
    type === 'listItem' ||
    type === 'blockquote' ||
    type === 'horizontalRule' ||
    type === 'codeBlock' ||
    type === 'text'
  ) {
    assertEmptyOrNullAttrs(attrs, type);
  } else if (type === 'paragraph') {
    if (isPlainObject(attrs)) {
      for (const key of Object.keys(attrs)) {
        if (key !== 'align') {
          throw new Error(`Atributo "${key}" não permitido em paragraph.`);
        }
      }
      if (attrs.align !== undefined && attrs.align !== null) {
        if (
          typeof attrs.align !== 'string' ||
          !ALLOWED_PARAGRAPH_ALIGNS.has(attrs.align as ParagraphAlign)
        ) {
          throw new Error(
            `Alinhamento inválido em paragraph ("${String(attrs.align)}").`,
          );
        }
      }
    }
  } else if (type === 'heading') {
    if (!isPlainObject(attrs)) {
      throw new Error('Heading exige atributo "level" (2 ou 3).');
    }
    for (const key of Object.keys(attrs)) {
      if (key !== 'level') {
        throw new Error(`Atributo "${key}" não permitido em heading.`);
      }
    }
    if (
      typeof attrs.level !== 'number' ||
      !Number.isInteger(attrs.level) ||
      !ALLOWED_HEADING_LEVELS.has(attrs.level as HeadingLevel)
    ) {
      throw new Error('Nível de heading inválido (permitido apenas 2 ou 3).');
    }
  } else if (type === 'callout') {
    if (!isPlainObject(attrs)) {
      throw new Error('Callout exige atributo "tone".');
    }
    for (const key of Object.keys(attrs)) {
      if (key !== 'tone') {
        throw new Error(`Atributo "${key}" não permitido em callout.`);
      }
    }
    if (
      typeof attrs.tone !== 'string' ||
      !ALLOWED_CALLOUT_TONES.has(attrs.tone as CalloutTone)
    ) {
      throw new Error(
        `Tom de callout inválido ("${String(attrs.tone ?? 'null')}"; permitido: info, aviso, loja).`,
      );
    }
  } else if (type === 'imageFigure') {
    if (!isPlainObject(attrs)) {
      throw new Error('imageFigure exige atributos src, alt e layout.');
    }
    assertAllowedKeys(attrs, ALLOWED_IMAGE_ATTR_KEYS, 'imageFigure');

    if (typeof attrs.src !== 'string') {
      throw new Error('imageFigure exige "src" em texto.');
    }
    const src = attrs.src.trim();
    if (!isValidAccioNewsMediaUrl(src)) {
      throw new Error('URL de imagem fora do bucket oficial accio-news-media.');
    }

    if (typeof attrs.alt !== 'string') {
      throw new Error('Toda imagem exige texto alternativo ("alt") obrigatório.');
    }
    const alt = attrs.alt.trim();
    if (alt.length < 1 || alt.length > NEWS_IMAGE_MAX_ALT_CHARS) {
      throw new Error(
        `Texto alternativo ("alt") deve ter entre 1 e ${NEWS_IMAGE_MAX_ALT_CHARS} caracteres.`,
      );
    }

    let caption: string | null = null;
    if (attrs.caption !== undefined && attrs.caption !== null) {
      if (typeof attrs.caption !== 'string') {
        throw new Error('Legenda ("caption") inválida.');
      }
      caption = attrs.caption.trim();
      if (caption.length > NEWS_IMAGE_MAX_CAPTION_CHARS) {
        throw new Error(
          `Legenda da imagem excede ${NEWS_IMAGE_MAX_CAPTION_CHARS} caracteres.`,
        );
      }
    }

    if (typeof attrs.layout !== 'string') {
      throw new Error('Layout da imagem é obrigatório.');
    }
    const layout = attrs.layout as ImageLayout;
    if (!ALLOWED_IMAGE_LAYOUTS.has(layout)) {
      throw new Error(`Layout de imagem inválido ("${String(attrs.layout)}").`);
    }

    if (ALLOWED_IMAGE_SIZED_LAYOUTS.has(layout)) {
      if (
        typeof attrs.widthPct !== 'number' ||
        !Number.isInteger(attrs.widthPct) ||
        !ALLOWED_IMAGE_WIDTH_PCTS.has(attrs.widthPct as ImageWidthPct)
      ) {
        throw new Error(
          'Layouts center/left/right exigem widthPct em (40, 50, 60).',
        );
      }
    } else if (attrs.widthPct !== undefined && attrs.widthPct !== null) {
      throw new Error(
        'widthPct é permitido apenas nos layouts center, left e right.',
      );
    }

    state.imageCount += 1;
    if (state.imageCount > NEWS_DOC_MAX_IMAGES) {
      throw new Error(
        `Documento excede o limite máximo de ${NEWS_DOC_MAX_IMAGES} imagens.`,
      );
    }

    if (node.content !== undefined && node.content !== null) {
      throw new Error('imageFigure não pode conter filhos.');
    }

    return caption && caption.length > 0
      ? `[Imagem: ${alt} — ${caption}]`
      : `[Imagem: ${alt}]`;
  }

  // Nó inline text
  if (type === 'text') {
    if (node.content !== undefined && node.content !== null) {
      throw new Error('Nó "text" não pode possuir content.');
    }
    if (typeof node.text !== 'string') {
      throw new Error('Nó "text" deve possuir campo textual.');
    }
    state.textChars += node.text.length;
    if (state.textChars > NEWS_DOC_MAX_TEXT_CHARS) {
      throw new Error(
        `Documento excede o limite máximo de ${NEWS_DOC_MAX_TEXT_CHARS} caracteres.`,
      );
    }
    validateTextMarks(node.marks, parentType ?? '');
    return node.text;
  }

  if (type === 'horizontalRule') {
    if (node.content !== undefined && node.content !== null) {
      throw new Error('horizontalRule não pode conter filhos.');
    }
    return '---';
  }

  // Nós com content
  const content = node.content;
  if (ALLOWED_NON_EMPTY_CONTAINER_TYPES.has(type)) {
    if (!Array.isArray(content) || content.length === 0) {
      throw new Error(`Bloco "${type}" não pode ser vazio.`);
    }
  } else if (
    content !== undefined &&
    content !== null &&
    !Array.isArray(content)
  ) {
    throw new Error(`Campo "content" inválido no bloco "${type}".`);
  }

  let plainText = '';
  if (Array.isArray(content)) {
    content.forEach((child, index) => {
      const rawChildText = walkNode(child, depth + 1, type, state);
      const blockText = trimEdgeNewlines(rawChildText);
      if (blockText.length === 0) return;

      if (type === 'doc') {
        plainText =
          plainText.length === 0 ? blockText : `${plainText}\n\n${blockText}`;
      } else if (type === 'bulletList') {
        plainText =
          plainText.length === 0
            ? `• ${blockText}`
            : `${plainText}\n• ${blockText}`;
      } else if (type === 'orderedList') {
        plainText =
          plainText.length === 0
            ? `${index + 1}. ${blockText}`
            : `${plainText}\n${index + 1}. ${blockText}`;
      } else if (
        type === 'listItem' ||
        type === 'blockquote' ||
        type === 'callout'
      ) {
        plainText =
          plainText.length === 0 ? blockText : `${plainText}\n${blockText}`;
      } else {
        plainText += blockText;
      }
    });
  }

  return plainText;
}

export function validateAccioNewsDoc(doc: unknown): NewsDocValidationResult {
  if (!isPlainObject(doc)) {
    return {
      ok: false,
      error: 'body_doc inválido: documento JSON esperado.',
      errors: ['body_doc inválido: documento JSON esperado.'],
    };
  }

  const byteSize = getUtf8ByteSize(doc);
  if (byteSize > NEWS_DOC_MAX_BYTES) {
    const msg = 'body_doc excede o tamanho máximo de 256 KB.';
    return { ok: false, error: msg, errors: [msg] };
  }

  const state: WalkState = {
    nodeCount: 0,
    imageCount: 0,
    textChars: 0,
    maxDepth: 0,
  };

  try {
    const plainText = walkNode(doc, 1, null, state).trim();
    if (plainText.length < 1) {
      const msg = 'O documento precisa conter texto ou imagem com descrição.';
      return { ok: false, error: msg, errors: [msg] };
    }

    return {
      ok: true,
      doc: doc as unknown as AccioNewsDoc,
      plainText,
      stats: {
        nodeCount: state.nodeCount,
        imageCount: state.imageCount,
        textChars: state.textChars,
        maxDepth: state.maxDepth,
        byteSize,
      },
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Documento inválido pela allowlist.';
    return {
      ok: false,
      error: message,
      errors: [message],
    };
  }
}

export function extractPlainTextFromNewsDoc(doc: AccioNewsDoc): string {
  const result = validateAccioNewsDoc(doc);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.plainText;
}

