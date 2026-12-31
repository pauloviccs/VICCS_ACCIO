// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Collectibles Book Payload Tests
// Arquivo: test/collectibles-book-payload.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { buildPlayerBookPayload } = require('../server/service');

function buildSampleCollectiblesView() {
    return {
        overall: { done: 15, total: 108, pct: 14 },
        categories: [
            { id: 'field_guide', label: 'Páginas do Guia', done: 5, total: 24, pct: 21 },
            { id: 'beasts', label: 'Criaturas', done: 3, total: 13, pct: 23 },
            { id: 'ingredients', label: 'Ingredientes', done: 4, total: 35, pct: 11 },
            { id: 'appearances', label: 'Aparências', done: 2, total: 20, pct: 10 },
            { id: 'chests', label: 'Baús', done: 1, total: 16, pct: 6 },
        ],
        entries: [
            {
                id: 'fg_great_hall_banner',
                category: 'field_guide',
                title: 'Estandarte do Salão Principal',
                collected: true,
                hint: 'Use Revelio próximo às mesas das casas.',
            },
        ],
        challenges: [
            { id: 'ch_field_guide_1', label: 'Coletar 10 páginas', progress: 5, target: 10, done: false },
        ],
        chestsOpened: 1,
        fieldGuide: {
            revelioFound: 4,
            accioFound: 1,
            totalFound: 5,
            totalAvailable: 24,
        },
    };
}

test('buildPlayerBookPayload preserves collectiblesView intact on custom collectibles page', () => {
    const collectiblesView = buildSampleCollectiblesView();
    const payload = buildPlayerBookPayload({
        snapshot: { nickname: 'Hermione' },
        customPages: [
            {
                id: 'collectibles',
                providerId: 'viccs-collectibles:collectibles',
                order: 34,
                title: 'Guia de Colecionáveis',
                eyebrow: 'GUIA DE CAMPO • ACCIO',
                status: '15/108 registros (14%)',
                collectiblesView,
            },
        ],
    });

    const page = payload.pages.find((p) => p.id === 'collectibles');
    assert.ok(page, 'página collectibles deve existir no payload do livro');
    assert.equal(page.providerId, 'viccs-collectibles:collectibles');
    assert.equal(page.statusText, '15/108 registros (14%)');
    assert.deepEqual(page.collectiblesView, collectiblesView);
    assert.deepEqual(page.collectiblesView.overall, { done: 15, total: 108, pct: 14 });
    assert.ok(page.collectiblesView.categories.some((c) => c.id === 'field_guide'));
    assert.equal(page.collectiblesView.entries.length, 1);
    assert.equal(page.collectiblesView.challenges.length, 1);
    assert.equal(page.collectiblesView.chestsOpened, 1);
    assert.deepEqual(page.collectiblesView.fieldGuide, {
        revelioFound: 4,
        accioFound: 1,
        totalFound: 5,
        totalAvailable: 24,
    });
});

test('buildPlayerBookPayload keeps preserving classesView and lifeskillsView alongside collectiblesView', () => {
    const classesView = { activeTerm: '1º Semestre', lessons: [{ id: 'charms_1', done: true }] };
    const lifeskillsView = { level: 3, disciplines: [{ id: 'herbology', xp: 120 }] };
    const collectiblesView = buildSampleCollectiblesView();

    const payload = buildPlayerBookPayload({
        snapshot: { nickname: 'Harry' },
        customPages: [
            {
                id: 'classes',
                order: 30,
                title: 'Aulas',
                classesView,
            },
            {
                id: 'lifeskills',
                order: 32,
                title: 'Ofícios de Vida',
                lifeskillsView,
            },
            {
                id: 'collectibles',
                order: 34,
                title: 'Guia de Colecionáveis',
                collectiblesView,
            },
        ],
    });

    const classesPage = payload.pages.find((p) => p.id === 'classes');
    const lifeskillsPage = payload.pages.find((p) => p.id === 'lifeskills');
    const collectiblesPage = payload.pages.find((p) => p.id === 'collectibles');

    assert.deepEqual(classesPage?.classesView, classesView);
    assert.deepEqual(lifeskillsPage?.lifeskillsView, lifeskillsView);
    assert.deepEqual(collectiblesPage?.collectiblesView, collectiblesView);
});

test('buildPlayerBookPayload omits invalid collectiblesView values cleanly without throwing', () => {
    const invalidValues = [null, undefined, 'invalid-string', 42, false, ''];
    for (const invalidValue of invalidValues) {
        const payload = buildPlayerBookPayload({
            snapshot: { nickname: 'Ron' },
            customPages: [
                {
                    id: 'collectibles',
                    order: 34,
                    title: 'Guia de Colecionáveis',
                    status: '0/108 registros (0%)',
                    collectiblesView: invalidValue,
                },
            ],
        });

        const page = payload.pages.find((p) => p.id === 'collectibles');
        assert.ok(page, `página collectibles deve existir para valor inválido ${String(invalidValue)}`);
        assert.equal(Object.prototype.hasOwnProperty.call(page, 'collectiblesView'), false);
    }
});
