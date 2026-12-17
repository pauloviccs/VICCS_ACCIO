import React from 'react';
import {
  ALLOWED_CALLOUT_TONES,
  ALLOWED_HEADING_LEVELS,
  ALLOWED_IMAGE_LAYOUTS,
  ALLOWED_IMAGE_SIZED_LAYOUTS,
  ALLOWED_IMAGE_WIDTH_PCTS,
  ALLOWED_PARAGRAPH_ALIGNS,
  CALLOUT_TONE_LABELS,
} from './allowlist.ts';
import { legacyBodyToNewsDoc } from './legacy.ts';
import type {
  AccioNewsBlockNode,
  AccioNewsDoc,
  AccioNewsListItemNode,
  AccioNewsMark,
  AccioNewsParagraphNode,
  AccioNewsTextNode,
  CalloutTone,
  HeadingLevel,
  ImageLayout,
  ImageWidthPct,
  ParagraphAlign,
} from './types.ts';
import {
  isValidAccioHttpsUrl,
  isValidAccioNewsMediaUrl,
  validateAccioNewsDoc,
} from './validator.ts';

export interface NewsContentProps {
  doc?: AccioNewsDoc | Record<string, unknown> | null;
  legacyBody?: string | null;
  onOpenLink?: (url: string) => void;
  className?: string;
}

function renderInlineMarks(
  node: AccioNewsTextNode,
  keyPrefix: string,
  onOpenLink?: (url: string) => void,
): React.ReactNode {
  let current: React.ReactNode = node.text;
  const marks: AccioNewsMark[] = Array.isArray(node.marks) ? node.marks : [];

  for (let i = 0; i < marks.length; i += 1) {
    const mark = marks[i];
    const key = `${keyPrefix}-m${i}`;

    switch (mark.type) {
      case 'bold':
        current = <strong key={key}>{current}</strong>;
        break;
      case 'italic':
        current = <em key={key}>{current}</em>;
        break;
      case 'underline':
        current = <u key={key}>{current}</u>;
        break;
      case 'strike':
        current = <s key={key}>{current}</s>;
        break;
      case 'code':
        current = (
          <code key={key} className="accio-nc-code">
            {current}
          </code>
        );
        break;
      case 'highlight':
        current = (
          <mark key={key} className="accio-nc-mark">
            {current}
          </mark>
        );
        break;
      case 'link': {
        const href = mark.attrs?.href?.trim() ?? '';
        if (!isValidAccioHttpsUrl(href)) {
          break;
        }
        current = (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="accio-nc-link"
            onClick={(event) => {
              if (onOpenLink) {
                event.preventDefault();
                onOpenLink(href);
              }
            }}
          >
            {current}
          </a>
        );
        break;
      }
      default:
        break;
    }
  }

  return <React.Fragment key={keyPrefix}>{current}</React.Fragment>;
}

function renderInlineNodes(
  content: AccioNewsTextNode[] | undefined,
  keyPrefix: string,
  onOpenLink?: (url: string) => void,
): React.ReactNode {
  if (!Array.isArray(content) || content.length === 0) {
    return '\u00A0';
  }
  return content.map((child, idx) =>
    renderInlineMarks(child, `${keyPrefix}-t${idx}`, onOpenLink),
  );
}

function renderParagraph(
  node: AccioNewsParagraphNode,
  key: string,
  onOpenLink?: (url: string) => void,
): React.ReactElement {
  const rawAlign = node.attrs?.align;
  const align: ParagraphAlign =
    rawAlign && ALLOWED_PARAGRAPH_ALIGNS.has(rawAlign) ? rawAlign : 'left';
  return (
    <p key={key} className="accio-nc-p" data-align={align}>
      {renderInlineNodes(node.content, key, onOpenLink)}
    </p>
  );
}

function renderListItem(
  item: AccioNewsListItemNode,
  key: string,
  onOpenLink?: (url: string) => void,
): React.ReactElement {
  return (
    <li key={key} className="accio-nc-li">
      {item.content.map((child, idx) =>
        renderBlock(child, `${key}-c${idx}`, onOpenLink),
      )}
    </li>
  );
}

function renderBlock(
  node: AccioNewsBlockNode,
  key: string,
  onOpenLink?: (url: string) => void,
): React.ReactNode {
  switch (node.type) {
    case 'paragraph':
      return renderParagraph(node, key, onOpenLink);

    case 'heading': {
      const rawLevel = node.attrs?.level;
      const level: HeadingLevel = ALLOWED_HEADING_LEVELS.has(rawLevel)
        ? rawLevel
        : 2;
      if (level === 3) {
        return (
          <h3 key={key} className="accio-nc-h3">
            {renderInlineNodes(node.content, key, onOpenLink)}
          </h3>
        );
      }
      return (
        <h2 key={key} className="accio-nc-h2">
          {renderInlineNodes(node.content, key, onOpenLink)}
        </h2>
      );
    }

    case 'bulletList':
      return (
        <ul key={key} className="accio-nc-ul">
          {node.content.map((item, idx) =>
            renderListItem(item, `${key}-li${idx}`, onOpenLink),
          )}
        </ul>
      );

    case 'orderedList':
      return (
        <ol key={key} className="accio-nc-ol">
          {node.content.map((item, idx) =>
            renderListItem(item, `${key}-li${idx}`, onOpenLink),
          )}
        </ol>
      );

    case 'blockquote':
      return (
        <blockquote key={key} className="accio-nc-quote">
          {node.content.map((child, idx) =>
            renderBlock(child, `${key}-q${idx}`, onOpenLink),
          )}
        </blockquote>
      );

    case 'horizontalRule':
      return <hr key={key} className="accio-nc-hr" />;

    case 'codeBlock': {
      const rawCode = (node.content ?? []).map((t) => t.text).join('');
      return (
        <pre key={key} className="accio-nc-pre">
          <code>{rawCode}</code>
        </pre>
      );
    }

    case 'callout': {
      const rawTone = node.attrs?.tone;
      const tone: CalloutTone = ALLOWED_CALLOUT_TONES.has(rawTone)
        ? rawTone
        : 'info';
      return (
        <aside key={key} className="accio-nc-callout" data-tone={tone}>
          <div className="accio-nc-callout-label">
            {CALLOUT_TONE_LABELS[tone]}
          </div>
          <div className="accio-nc-callout-body">
            {node.content.map((p, idx) =>
              renderParagraph(p, `${key}-cp${idx}`, onOpenLink),
            )}
          </div>
        </aside>
      );
    }

    case 'imageFigure': {
      const src = node.attrs?.src?.trim() ?? '';
      const alt = node.attrs?.alt?.trim() ?? '';
      if (!isValidAccioNewsMediaUrl(src) || alt.length === 0) {
        return null;
      }
      const layout: ImageLayout = ALLOWED_IMAGE_LAYOUTS.has(node.attrs.layout)
        ? node.attrs.layout
        : 'full';
      const rawWidth = node.attrs.widthPct;
      const widthPct: ImageWidthPct | undefined =
        ALLOWED_IMAGE_SIZED_LAYOUTS.has(layout) &&
        rawWidth != null &&
        ALLOWED_IMAGE_WIDTH_PCTS.has(rawWidth)
          ? rawWidth
          : undefined;
      const caption =
        typeof node.attrs.caption === 'string' && node.attrs.caption.trim()
          ? node.attrs.caption.trim()
          : null;

      return (
        <figure
          key={key}
          className="accio-nc-figure"
          data-layout={layout}
          data-width={widthPct}
        >
          <div className="accio-nc-figure-frame">
            <img
              src={src}
              alt={alt}
              loading="lazy"
              decoding="async"
              className="accio-nc-img"
            />
          </div>
          {caption && (
            <figcaption className="accio-nc-caption">{caption}</figcaption>
          )}
        </figure>
      );
    }

    default:
      return null;
  }
}

export function NewsContent({
  doc,
  legacyBody,
  onOpenLink,
  className = '',
}: NewsContentProps): React.ReactElement {
  const validatedPrimary = doc ? validateAccioNewsDoc(doc) : null;
  const resolvedDoc: AccioNewsDoc | null = validatedPrimary?.ok
    ? validatedPrimary.doc
    : legacyBodyToNewsDoc(legacyBody);

  const rootClassName = className
    ? `accio-news-content ${className}`
    : 'accio-news-content';

  if (!resolvedDoc) {
    return (
      <div className={rootClassName}>
        <p className="accio-nc-p accio-nc-empty">
          Conteúdo editorial indisponível no momento.
        </p>
      </div>
    );
  }

  return (
    <div className={rootClassName}>
      {resolvedDoc.content.map((block, index) =>
        renderBlock(block, `b-${index}`, onOpenLink),
      )}
      <div className="accio-nc-clear" aria-hidden="true" />
    </div>
  );
}

