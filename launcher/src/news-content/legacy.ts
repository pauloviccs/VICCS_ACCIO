import {
  NEWS_DOC_MAX_NODES,
  NEWS_DOC_MAX_TEXT_CHARS,
} from './allowlist.ts';
import type {
  AccioNewsBlockNode,
  AccioNewsDoc,
  AccioNewsListItemNode,
  AccioNewsParagraphNode,
} from './types.ts';
import { validateAccioNewsDoc } from './validator.ts';

const BULLET_LINE_REGEX = /^[•\-*]\s+(.+)$/;

function makeParagraph(text: string): AccioNewsParagraphNode {
  return {
    type: 'paragraph',
    content: [{ type: 'text', text }],
  };
}

/**
 * Converte texto puro legado (body_version = 1) em documento estruturado v2,
 * separando blocos por linhas em branco e preservando listas iniciadas por "• ", "- " ou "* ".
 */
export function legacyBodyToNewsDoc(
  legacyBody: string | null | undefined,
): AccioNewsDoc | null {
  if (typeof legacyBody !== 'string') return null;

  const normalized = legacyBody.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return null;

  const rawBlocks = normalized
    .split(/\n\s*\n+/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);

  if (rawBlocks.length === 0) return null;

  const content: AccioNewsBlockNode[] = [];
  let nodeBudget = 1; // doc root
  let charBudget = 0;

  for (const block of rawBlocks) {
    if (
      nodeBudget >= NEWS_DOC_MAX_NODES - 4 ||
      charBudget >= NEWS_DOC_MAX_TEXT_CHARS
    ) {
      break;
    }

    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    if (lines.length === 0) continue;

    const allBullets =
      lines.length >= 1 && lines.every((line) => BULLET_LINE_REGEX.test(line));

    if (allBullets) {
      const listItems: AccioNewsListItemNode[] = [];
      for (const line of lines) {
        if (nodeBudget + 3 > NEWS_DOC_MAX_NODES) break;
        const match = line.match(BULLET_LINE_REGEX);
        const itemText = (match?.[1] ?? line).trim();
        if (!itemText) continue;
        const remaining = NEWS_DOC_MAX_TEXT_CHARS - charBudget;
        if (remaining <= 0) break;
        const clipped =
          itemText.length > remaining ? itemText.slice(0, remaining) : itemText;
        charBudget += clipped.length;
        nodeBudget += 3; // listItem + paragraph + text
        listItems.push({
          type: 'listItem',
          content: [makeParagraph(clipped)],
        });
      }
      if (listItems.length > 0 && nodeBudget + 1 <= NEWS_DOC_MAX_NODES) {
        nodeBudget += 1; // bulletList
        content.push({
          type: 'bulletList',
          content: listItems,
        });
      }
      continue;
    }

    for (const line of lines) {
      if (nodeBudget + 2 > NEWS_DOC_MAX_NODES) break;
      const remaining = NEWS_DOC_MAX_TEXT_CHARS - charBudget;
      if (remaining <= 0) break;
      const clipped =
        line.length > remaining ? line.slice(0, remaining) : line;
      charBudget += clipped.length;
      nodeBudget += 2; // paragraph + text
      content.push(makeParagraph(clipped));
    }
  }

  if (content.length === 0) return null;

  const doc: AccioNewsDoc = { type: 'doc', content };
  const validation = validateAccioNewsDoc(doc);
  return validation.ok ? validation.doc : null;
}

export function countWordsInNewsDoc(doc: AccioNewsDoc | null): number {
  if (!doc) return 0;
  const validation = validateAccioNewsDoc(doc);
  if (!validation.ok) return 0;
  const words = validation.plainText
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0);
  return words.length;
}

