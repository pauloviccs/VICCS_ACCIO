import test from 'node:test';
import assert from 'node:assert/strict';

import {
  NEWS_DOC_MAX_NODES,
  NEWS_MEDIA_URL_PREFIX,
} from './allowlist.ts';
import { countWordsInNewsDoc, legacyBodyToNewsDoc } from './legacy.ts';
import type { AccioNewsDoc } from './types.ts';
import {
  extractPlainTextFromNewsDoc,
  isValidAccioHttpsUrl,
  isValidAccioNewsMediaUrl,
  validateAccioNewsDoc,
} from './validator.ts';

const VALID_IMG = `${NEWS_MEDIA_URL_PREFIX}2026/12/11111111-1111-4111-8111-111111111111.webp`;

test('aceita documento rico completo com todos os nós, layouts e marcas permitidos', () => {
  const fullDoc: AccioNewsDoc = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        attrs: { align: 'justify' },
        content: [
          { type: 'text', text: 'Boas-vindas à ' },
          {
            type: 'text',
            text: 'Season 1',
            marks: [{ type: 'bold' }, { type: 'highlight' }],
          },
          { type: 'text', text: ' de ' },
          {
            type: 'text',
            text: 'ACCIO RP',
            marks: [
              { type: 'italic' },
              { type: 'underline' },
              {
                type: 'link',
                attrs: { href: 'https://acciorp.com/regras' },
              },
            ],
          },
          { type: 'text', text: ' — notas ' },
          { type: 'text', text: 'antigas', marks: [{ type: 'strike' }] },
          { type: 'text', text: ' em ' },
          { type: 'text', text: 'patch_1.82', marks: [{ type: 'code' }] },
          { type: 'text', text: '.' },
        ],
      },
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: 'Destaques do Decreto' }],
      },
      {
        type: 'imageFigure',
        attrs: {
          src: VALID_IMG,
          alt: 'Salão Principal decorado para o baile',
          caption: 'Cerimônia oficial de abertura.',
          layout: 'right',
          widthPct: 50,
        },
      },
      {
        type: 'heading',
        attrs: { level: 3 },
        content: [{ type: 'text', text: 'Lista de Mudanças' }],
      },
      {
        type: 'bulletList',
        content: [
          {
            type: 'listItem',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Novo Atlas 4K' }],
              },
            ],
          },
        ],
      },
      {
        type: 'orderedList',
        content: [
          {
            type: 'listItem',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Abra o Launcher' }],
              },
            ],
          },
          {
            type: 'listItem',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Entre em Hogwarts' }],
              },
            ],
          },
        ],
      },
      {
        type: 'blockquote',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'A magia exige disciplina.' }],
          },
        ],
      },
      {
        type: 'callout',
        attrs: { tone: 'loja' },
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Cristais não convertem em Galeões.' },
            ],
          },
        ],
      },
      {
        type: 'codeBlock',
        content: [{ type: 'text', text: 'server.version = 1.82.2.0.0.8d' }],
      },
      { type: 'horizontalRule' },
    ],
  };

  const result = validateAccioNewsDoc(fullDoc);
  assert.equal(result.ok, true);
  if (!result.ok) return;

  assert.equal(result.stats.imageCount, 1);
  assert.ok(result.plainText.includes('Boas-vindas à Season 1'));
  assert.ok(
    result.plainText.includes(
      '[Imagem: Salão Principal decorado para o baile — Cerimônia oficial de abertura.]',
    ),
  );
  assert.ok(result.plainText.includes('• Novo Atlas 4K'));
  assert.ok(result.plainText.includes('1. Abra o Launcher\n2. Entre em Hogwarts'));
  assert.ok(result.plainText.includes('---'));
  assert.equal(extractPlainTextFromNewsDoc(fullDoc), result.plainText);
  assert.ok(countWordsInNewsDoc(fullDoc) >= 20);
});

test('rejeita nós proibidos como iframe, table e html cru', () => {
  for (const forbidden of ['iframe', 'table', 'rawHtml', 'script']) {
    const res = validateAccioNewsDoc({
      type: 'doc',
      content: [{ type: forbidden, attrs: { src: 'https://evil.com' } }],
    });
    assert.equal(res.ok, false, `Deveria rejeitar nó "${forbidden}"`);
  }
});

test('rejeita links javascript:, data: e http:// não seguro', () => {
  for (const badHref of [
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'http://acciorp.com/inseguro',
    'file:///C:/Windows/win.ini',
  ]) {
    assert.equal(isValidAccioHttpsUrl(badHref), false);
    const res = validateAccioNewsDoc({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Clique',
              marks: [{ type: 'link', attrs: { href: badHref } }],
            },
          ],
        },
      ],
    });
    assert.equal(res.ok, false, `Deveria rejeitar href "${badHref}"`);
  }
});

test('rejeita highlight com cor livre e marcas em codeBlock', () => {
  const coloredHighlight = validateAccioNewsDoc({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'Texto',
            marks: [{ type: 'highlight', attrs: { color: '#ff00ff' } }],
          },
        ],
      },
    ],
  });
  assert.equal(coloredHighlight.ok, false);

  const markedCode = validateAccioNewsDoc({
    type: 'doc',
    content: [
      {
        type: 'codeBlock',
        content: [{ type: 'text', text: 'const x = 1', marks: [{ type: 'bold' }] }],
      },
    ],
  });
  assert.equal(markedCode.ok, false);
});

test('rejeita imagem externa, svg, sem alt e widthPct inválido', () => {
  const badUrls = [
    'https://evil.com/banner.png',
    `${NEWS_MEDIA_URL_PREFIX}2026/12/bad.svg`,
    `${NEWS_MEDIA_URL_PREFIX}2026/12/bad.gif`,
    `${NEWS_MEDIA_URL_PREFIX}../secret/a.png`,
  ];

  for (const src of badUrls) {
    assert.equal(isValidAccioNewsMediaUrl(src), false);
    const res = validateAccioNewsDoc({
      type: 'doc',
      content: [
        {
          type: 'imageFigure',
          attrs: { src, alt: 'Teste', layout: 'full' },
        },
      ],
    });
    assert.equal(res.ok, false, `Deveria rejeitar src "${src}"`);
  }

  const missingAlt = validateAccioNewsDoc({
    type: 'doc',
    content: [
      {
        type: 'imageFigure',
        attrs: { src: VALID_IMG, alt: '   ', layout: 'full' },
      },
    ],
  });
  assert.equal(missingAlt.ok, false);

  const widthOnFull = validateAccioNewsDoc({
    type: 'doc',
    content: [
      {
        type: 'imageFigure',
        attrs: { src: VALID_IMG, alt: 'Capa', layout: 'full', widthPct: 50 },
      },
    ],
  });
  assert.equal(widthOnFull.ok, false);

  const badWidth = validateAccioNewsDoc({
    type: 'doc',
    content: [
      {
        type: 'imageFigure',
        attrs: { src: VALID_IMG, alt: 'Capa', layout: 'center', widthPct: 75 },
      },
    ],
  });
  assert.equal(badWidth.ok, false);
});

test('rejeita documento acima dos limites (500 nós, profundidade 8, 30 imagens, 50k chars)', () => {
  const tooManyNodes = Array.from({ length: NEWS_DOC_MAX_NODES + 5 }, () => ({
    type: 'horizontalRule',
  }));
  assert.equal(
    validateAccioNewsDoc({ type: 'doc', content: tooManyNodes }).ok,
    false,
  );

  const tooManyImages = Array.from({ length: 31 }, (_, i) => ({
    type: 'imageFigure',
    attrs: { src: VALID_IMG, alt: `Imagem ${i + 1}`, layout: 'full' },
  }));
  assert.equal(
    validateAccioNewsDoc({ type: 'doc', content: tooManyImages }).ok,
    false,
  );

  const tooLongText = validateAccioNewsDoc({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'a'.repeat(50_001) }],
      },
    ],
  });
  assert.equal(tooLongText.ok, false);

  // Profundidade > 8 via listas aninhadas:
  // doc(1) > bulletList(2) > listItem(3) > bulletList(4) > listItem(5) > bulletList(6) > listItem(7) > bulletList(8) > listItem(9)
  const deepDoc = {
    type: 'doc',
    content: [
      {
        type: 'bulletList',
        content: [
          {
            type: 'listItem',
            content: [
              {
                type: 'bulletList',
                content: [
                  {
                    type: 'listItem',
                    content: [
                      {
                        type: 'bulletList',
                        content: [
                          {
                            type: 'listItem',
                            content: [
                              {
                                type: 'bulletList',
                                content: [
                                  {
                                    type: 'listItem',
                                    content: [
                                      {
                                        type: 'paragraph',
                                        content: [{ type: 'text', text: 'Fundo' }],
                                      },
                                    ],
                                  },
                                ],
                              },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
  assert.equal(validateAccioNewsDoc(deepDoc).ok, false);
});

test('converte notícia legada em texto puro para doc válido sem perda de conteúdo', () => {
  const legacyText =
    'O ecossistema ACCIO Roleplay passa a operar sincronizado.\n\n• Identidade Visual Unificada.\n• Central de Notícias em tempo real.\n• Cristais da Conta sem conversão para Galeões.';

  const converted = legacyBodyToNewsDoc(legacyText);
  assert.ok(converted !== null);
  if (!converted) return;

  const validated = validateAccioNewsDoc(converted);
  assert.equal(validated.ok, true);
  if (!validated.ok) return;

  assert.equal(validated.plainText, legacyText);
  assert.equal(legacyBodyToNewsDoc('   \n\n  '), null);
  assert.equal(legacyBodyToNewsDoc(null), null);
});

