import test from 'node:test';
import assert from 'node:assert/strict';

import { NEWS_MEDIA_URL_PREFIX } from '../../shared/news-content/allowlist.ts';
import { legacyBodyToNewsDoc } from '../../shared/news-content/legacy.ts';
import { validateAccioNewsDoc } from '../../shared/news-content/validator.ts';
import {
  deserializeAccioDocToTiptap,
  serializeTiptapToAccioDoc,
} from '../src/components/newsEditorSchema.ts';

const VALID_IMG = `${NEWS_MEDIA_URL_PREFIX}2026/12/11111111-1111-4111-8111-111111111111.webp`;

test('serializa saída do Tiptap removendo attrs extras e passando em validateAccioNewsDoc', () => {
  const tiptapRaw = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        attrs: { textAlign: 'center' },
        content: [
          { type: 'text', text: 'Texto ' },
          {
            type: 'text',
            text: 'destacado',
            marks: [
              { type: 'highlight', attrs: { color: '#ff0000' } },
              {
                type: 'link',
                attrs: {
                  href: 'https://acciorp.com/notas',
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  class: 'custom',
                },
              },
            ],
          },
        ],
      },
      {
        type: 'orderedList',
        attrs: { start: 1, type: null },
        content: [
          {
            type: 'listItem',
            content: [
              {
                type: 'paragraph',
                attrs: { textAlign: 'left' },
                content: [{ type: 'text', text: 'Item 1' }],
              },
            ],
          },
        ],
      },
      {
        type: 'codeBlock',
        attrs: { language: 'ts' },
        content: [
          { type: 'text', text: 'const ok = true;', marks: [{ type: 'bold' }] },
        ],
      },
      {
        type: 'iframe',
        attrs: { src: 'https://evil.com' },
      },
      {
        type: 'callout',
        attrs: { tone: 'aviso' },
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Aviso importante' }],
          },
        ],
      },
      {
        type: 'imageFigure',
        attrs: {
          src: VALID_IMG,
          alt: 'Salão Principal',
          caption: 'Evento de inverno',
          layout: 'left',
          widthPct: 40,
        },
      },
    ],
  };

  const doc = serializeTiptapToAccioDoc(tiptapRaw);
  const validation = validateAccioNewsDoc(doc);
  assert.equal(validation.ok, true);
  if (!validation.ok) return;

  assert.equal(
    doc.content.some((b) => (b as { type: string }).type === 'iframe'),
    false,
  );
  assert.ok(validation.plainText.includes('Texto destacado'));
  assert.ok(validation.plainText.includes('1. Item 1'));
  assert.ok(validation.plainText.includes('[Imagem: Salão Principal — Evento de inverno]'));
});

test('rejeita imagem sem alt mesmo após serialização do editor', () => {
  const doc = serializeTiptapToAccioDoc({
    type: 'doc',
    content: [
      {
        type: 'imageFigure',
        attrs: {
          src: VALID_IMG,
          alt: '   ',
          layout: 'full',
        },
      },
    ],
  });
  const validation = validateAccioNewsDoc(doc);
  assert.equal(validation.ok, false);
});

test('round-trip de notícia legada v1 -> editor Tiptap -> serialização v2 preserva texto', () => {
  const legacyText =
    'Comunicado oficial de Hogwarts.\n\n• Item A\n• Item B';
  const legacyDoc = legacyBodyToNewsDoc(legacyText);
  assert.ok(legacyDoc !== null);
  if (!legacyDoc) return;

  const tiptapDoc = deserializeAccioDocToTiptap(legacyDoc);
  const reserialized = serializeTiptapToAccioDoc(tiptapDoc);
  const validation = validateAccioNewsDoc(reserialized);
  assert.equal(validation.ok, true);
  if (!validation.ok) return;
  assert.equal(validation.plainText, legacyText);
});
