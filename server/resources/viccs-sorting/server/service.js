// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Sorting Hat Fail-Proof Engine (Pure Logic)
// Arquivo: server/service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const crypto = require('crypto');

const HOUSE_KEYS = ['G', 'R', 'H', 'S'];
const SLUG_TO_KEY = Object.freeze({
    gryffindor: 'G',
    ravenclaw: 'R',
    hufflepuff: 'H',
    slytherin: 'S',
});

/**
 * Converte slug ('gryffindor'...) ou chave ('G'...) para a chave canônica 'G'|'R'|'H'|'S'.
 * @param {string|null|undefined} rawHouse
 * @param {Record<string, { slug?: string }>|null} [housesMeta]
 * @returns {'G'|'R'|'H'|'S'|null}
 */
function resolveHouseKey(rawHouse, housesMeta = null) {
    if (!rawHouse) return null;
    const clean = String(rawHouse).trim();
    const upper = clean.toUpperCase();
    if (HOUSE_KEYS.includes(upper)) return upper;

    const lower = clean.toLowerCase();
    if (housesMeta && typeof housesMeta === 'object') {
        for (const key of HOUSE_KEYS) {
            if (String(housesMeta[key]?.slug || '').trim().toLowerCase() === lower) {
                return key;
            }
        }
    }
    return SLUG_TO_KEY[lower] || null;
}

/**
 * Embaralhamento Fisher-Yates sem viés estatístico.
 * @template T
 * @param {T[]} items
 * @param {() => number} [rng=Math.random]
 * @returns {T[]}
 */
function shuffleArray(items, rng = Math.random) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function defaultTokenGenerator() {
    return crypto.randomBytes(10).toString('hex');
}

function emptyScores() {
    return { G: 0, R: 0, H: 0, S: 0 };
}

/**
 * Gera tokens opacos embaralhados para as alternativas de uma pergunta.
 */
function buildQuestionTokens(question, rng = Math.random, tokenGen = defaultTokenGenerator) {
    const indexed = question.options.map((opt, idx) => ({
        idx,
        text: opt.text,
    }));
    const shuffled = shuffleArray(indexed, rng);
    return shuffled.map((entry) => ({
        token: tokenGen(),
        optionIndex: entry.idx,
        text: entry.text,
    }));
}

/**
 * Cria uma nova sessão persistível do Chapéu Seletor.
 */
function startCeremonySession({
    characterId,
    questionBank,
    questionsPerSession = 8,
    preferredHouse = null,
    housesMeta = null,
    rng = Math.random,
    tokenGen = defaultTokenGenerator,
}) {
    if (!Array.isArray(questionBank) || questionBank.length < questionsPerSession) {
        throw new RangeError(`questionBank deve ter ao menos ${questionsPerSession} perguntas`);
    }

    const picked = shuffleArray(questionBank, rng).slice(0, questionsPerSession);
    const questionIds = picked.map((q) => q.id);
    const firstTokens = buildQuestionTokens(picked[0], rng, tokenGen);
    const normalizedPreferredKey = resolveHouseKey(preferredHouse, housesMeta);

    return {
        characterId: Number(characterId),
        status: 'IN_PROGRESS',
        questionIds,
        currentIndex: 0,
        currentOptions: firstTokens,
        scores: emptyScores(),
        answersSummary: [],
        isHatstallTriggered: false,
        preferredHouse: normalizedPreferredKey,
        suggestedHouse: null,
        playerChoice: null,
        primaryHouse: null,
        secondaryHouse: null,
        scoreDiff: null,
    };
}

/**
 * Ordena pontuação decrescente e calcula diferença entre 1ª e 2ª casa.
 * Desempate 100% determinístico via `tieBreakOrder` em dados, com prioridade
 * opcional para `preferredHouse` se empatada no topo (zero aleatório).
 */
function rankScores(scores, { tieBreakOrder = HOUSE_KEYS, preferredHouse = null, preferPreferredHouseOnTie = true } = {}) {
    const order = Array.isArray(tieBreakOrder) && tieBreakOrder.length
        ? tieBreakOrder.map((k) => resolveHouseKey(k)).filter(Boolean)
        : HOUSE_KEYS;
    const prefKey = preferPreferredHouseOnTie ? resolveHouseKey(preferredHouse) : null;

    const orderIndex = (key) => {
        const idx = order.indexOf(key);
        return idx >= 0 ? idx : HOUSE_KEYS.indexOf(key) + 10;
    };

    const ranked = HOUSE_KEYS
        .map((key) => ({ key, score: Number(scores?.[key]) || 0 }))
        .sort((a, b) => {
            if (b.score !== a.score) return b.score - a.score;
            if (prefKey) {
                if (a.key === prefKey && b.key !== prefKey) return -1;
                if (b.key === prefKey && a.key !== prefKey) return 1;
            }
            return orderIndex(a.key) - orderIndex(b.key);
        });

    const first = ranked[0];
    const second = ranked[1];
    const diff = Number((first.score - second.score).toFixed(4));

    return { ranked, first, second, diff };
}

/**
 * Processa a resposta de um token opaco, atualiza pesos no servidor e decide próximo estado.
 */
function submitAnswer({
    session,
    token,
    questionBank,
    hatstallQuestion,
    hatstallThreshold = 1.6,
    tieBreakOrder = HOUSE_KEYS,
    preferPreferredHouseOnTie = true,
    rng = Math.random,
    tokenGen = defaultTokenGenerator,
}) {
    if (!session || (session.status !== 'IN_PROGRESS' && session.status !== 'HATSTALL')) {
        throw new Error('Sessão do Chapéu Seletor não está aceitando respostas');
    }

    const matchedOption = (session.currentOptions || []).find((opt) => opt.token === token);
    if (!matchedOption) {
        throw new TypeError('Token de alternativa inválido ou expirado');
    }

    const currentQuestionId = session.questionIds[session.currentIndex];
    const questionObj =
        currentQuestionId === hatstallQuestion.id
            ? hatstallQuestion
            : questionBank.find((q) => q.id === currentQuestionId);

    if (!questionObj) {
        throw new Error(`Pergunta não encontrada no catálogo: ${currentQuestionId}`);
    }

    const chosenOption = questionObj.options[matchedOption.optionIndex];
    if (!chosenOption) {
        throw new Error('Índice de opção fora dos limites');
    }

    const nextScores = { ...session.scores };
    for (const key of HOUSE_KEYS) {
        nextScores[key] = Number(((Number(nextScores[key]) || 0) + (Number(chosenOption.weights?.[key]) || 0)).toFixed(4));
    }

    const nextAnswersSummary = [
        ...(Array.isArray(session.answersSummary) ? session.answersSummary : []),
        { q: currentQuestionId, idx: matchedOption.optionIndex },
    ];

    const nextIndex = session.currentIndex + 1;

    if (nextIndex < session.questionIds.length) {
        const nextQuestionId = session.questionIds[nextIndex];
        const nextQuestion = questionBank.find((q) => q.id === nextQuestionId);
        return {
            ...session,
            scores: nextScores,
            answersSummary: nextAnswersSummary,
            currentIndex: nextIndex,
            currentOptions: buildQuestionTokens(nextQuestion, rng, tokenGen),
        };
    }

    const preferredKey = resolveHouseKey(session.preferredHouse);
    const { first, second, diff } = rankScores(nextScores, {
        tieBreakOrder,
        preferredHouse: preferredKey,
        preferPreferredHouseOnTie,
    });

    if (!session.isHatstallTriggered && diff < Number(hatstallThreshold)) {
        const extendedIds = [...session.questionIds, hatstallQuestion.id];
        return {
            ...session,
            status: 'HATSTALL',
            questionIds: extendedIds,
            currentIndex: nextIndex,
            currentOptions: buildQuestionTokens(hatstallQuestion, rng, tokenGen),
            scores: nextScores,
            answersSummary: nextAnswersSummary,
            isHatstallTriggered: true,
        };
    }

    if (preferredKey && preferredKey !== first.key) {
        return {
            ...session,
            status: 'AWAITING_CHOICE',
            currentIndex: nextIndex,
            currentOptions: [],
            scores: nextScores,
            answersSummary: nextAnswersSummary,
            preferredHouse: preferredKey,
            suggestedHouse: first.key,
            playerChoice: null,
            primaryHouse: null,
            secondaryHouse: second.key,
            scoreDiff: diff,
        };
    }

    return {
        ...session,
        status: 'DELIBERATING',
        currentIndex: nextIndex,
        currentOptions: [],
        scores: nextScores,
        answersSummary: nextAnswersSummary,
        preferredHouse: preferredKey || null,
        suggestedHouse: first.key,
        playerChoice: preferredKey && preferredKey === first.key ? 'MATCHED' : 'QUIZ',
        primaryHouse: first.key,
        secondaryHouse: second.key,
        scoreDiff: diff,
    };
}

/**
 * Registra a decisão canônica do aluno quando há divergência entre o resultado do teste e a escolha do portal.
 */
function submitFinalChoice({ session, choice, preferredHouseOverride = null, housesMeta = null }) {
    if (!session || session.status !== 'AWAITING_CHOICE') {
        throw new Error('Sessão do Chapéu Seletor não está aguardando decisão final');
    }

    const normalizedChoice = String(choice || '').trim().toUpperCase();
    const suggestedKey = resolveHouseKey(session.suggestedHouse, housesMeta);
    const preferredKey = resolveHouseKey(preferredHouseOverride || session.preferredHouse, housesMeta);

    if (normalizedChoice === 'WEBSITE') {
        if (!preferredKey) {
            throw new TypeError('Nenhuma casa pré-selecionada do portal disponível nesta sessão');
        }
        const secondaryKey = suggestedKey && suggestedKey !== preferredKey
            ? suggestedKey
            : resolveHouseKey(session.secondaryHouse, housesMeta);

        return {
            ...session,
            status: 'DELIBERATING',
            preferredHouse: preferredKey,
            suggestedHouse: suggestedKey,
            playerChoice: 'WEBSITE',
            primaryHouse: preferredKey,
            secondaryHouse: secondaryKey,
        };
    }

    if (normalizedChoice === 'QUIZ') {
        if (!suggestedKey) {
            throw new TypeError('Resultado do questionário indisponível nesta sessão');
        }
        return {
            ...session,
            status: 'DELIBERATING',
            preferredHouse: preferredKey,
            suggestedHouse: suggestedKey,
            playerChoice: 'QUIZ',
            primaryHouse: suggestedKey,
            secondaryHouse: resolveHouseKey(session.secondaryHouse, housesMeta),
        };
    }

    throw new TypeError('Escolha final inválida (use QUIZ ou WEBSITE)');
}

function buildSafeHouseSummary(key, housesMeta, extra = {}) {
    const meta = key ? housesMeta?.[key] : null;
    if (!meta) return null;
    return {
        slug: meta.slug,
        name: meta.name,
        motto: meta.motto,
        ...extra,
    };
}

/**
 * Monta payload seguro para o cliente CEF — NUNCA inclui pesos, scores ou IDs de casa durante o quiz.
 */
function buildClientPrompt({ session, questionBank, hatstallQuestion, housesMeta, whispers = [] }) {
    if (!session) return null;

    const preferredKey = resolveHouseKey(session.preferredHouse, housesMeta);
    const suggestedKey = resolveHouseKey(session.suggestedHouse || session.primaryHouse, housesMeta);
    const preferredSummary = buildSafeHouseSummary(preferredKey, housesMeta);

    if (session.status === 'AWAITING_CHOICE') {
        const suggestedSummary = buildSafeHouseSummary(suggestedKey, housesMeta, { choice: 'QUIZ' });
        const websiteChoiceSummary = buildSafeHouseSummary(preferredKey, housesMeta, { choice: 'WEBSITE' });
        return {
            status: 'AWAITING_CHOICE',
            isHatstall: Boolean(session.isHatstallTriggered),
            preferredHouse: preferredSummary,
            choicePrompt: {
                suggestedHouse: suggestedSummary,
                preferredHouse: websiteChoiceSummary,
            },
        };
    }

    if (session.status === 'COMPLETED' || session.status === 'DELIBERATING') {
        const primaryMeta = housesMeta?.[session.primaryHouse] || null;
        const secondaryMeta = housesMeta?.[session.secondaryHouse] || null;
        const suggestedMeta = suggestedKey ? housesMeta?.[suggestedKey] || null : null;
        const overrodeQuiz = Boolean(
            session.playerChoice === 'WEBSITE'
            && preferredKey
            && suggestedKey
            && preferredKey !== suggestedKey
        );
        const matchedPreference = Boolean(
            preferredKey
            && session.primaryHouse
            && preferredKey === session.primaryHouse
            && (session.playerChoice === 'MATCHED' || suggestedKey === preferredKey)
        );

        return {
            status: session.status,
            isHatstall: Boolean(session.isHatstallTriggered),
            preferredHouse: preferredSummary,
            suggestedHouseName: suggestedMeta?.name || null,
            matchedPreference,
            overrodeQuiz,
            playerChoice: session.playerChoice || null,
            secondaryHouseName: secondaryMeta?.name || null,
            result: session.status === 'COMPLETED' && primaryMeta
                ? {
                    house: primaryMeta.slug,
                    houseName: primaryMeta.name,
                    motto: primaryMeta.motto,
                    welcomeTitle: primaryMeta.welcomeTitle,
                    letterParagraphs: primaryMeta.letterParagraphs,
                }
                : null,
        };
    }

    const qId = session.questionIds[session.currentIndex];
    const q = qId === hatstallQuestion.id ? hatstallQuestion : questionBank.find((item) => item.id === qId);

    return {
        status: session.status,
        step: session.currentIndex + 1,
        totalSteps: session.questionIds.length,
        isHatstall: Boolean(session.isHatstallTriggered),
        preferredHouse: preferredSummary,
        whisper: whispers.length ? whispers[session.currentIndex % whispers.length] : 'Hmm... interessante...',
        question: {
            category: q?.category || '',
            text: q?.text || '',
            options: (session.currentOptions || []).map((opt) => ({
                token: opt.token,
                text: opt.text,
            })),
        },
    };
}

module.exports = {
    HOUSE_KEYS,
    resolveHouseKey,
    shuffleArray,
    startCeremonySession,
    rankScores,
    submitAnswer,
    submitFinalChoice,
    buildClientPrompt,
};

