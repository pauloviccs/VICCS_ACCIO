// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Jornada Profunda do Aluno (Read-Only Aggregator)
// Arquivo: server/resources/viccs-ui/server/student-journey-service.js
// Zero tabelas novas: agrega via Promise.allSettled + getOptApi.
// ═══════════════════════════════════════════════════════════════

'use strict';

const HOUSE_LABELS_PT = Object.freeze({
    gryffindor: 'Grifinória',
    hufflepuff: 'Lufa-Lufa',
    ravenclaw: 'Corvinal',
    slytherin: 'Sonserina',
    unaffiliated: 'Sem Casa',
});

function pct(done, total) {
    const d = Math.max(0, Number(done) || 0);
    const t = Math.max(0, Number(total) || 0);
    if (t <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round((d / t) * 100)));
}

function readSettled(result, fallback = null) {
    if (result && result.status === 'fulfilled') return result.value ?? fallback;
    return fallback;
}

function statusOf(result, hasApi) {
    if (!hasApi) return 'unavailable';
    if (!result) return 'unavailable';
    return result.status === 'fulfilled' ? 'ok' : 'error';
}

function buildNextSteps({ character, classes, spells, quest, collectibles, talents }) {
    const steps = [];

    if (quest && !quest.journeyCompleted && quest.activeTitle) {
        steps.push({
            id: 'active-quest',
            kind: 'quest',
            title: quest.activeTitle,
            detail: quest.activeObjective || 'Acompanhe o objetivo principal em andamento.',
            ctaLabel: 'Ver Missão',
            target: 'quests',
        });
    }

    if (character.house === 'unaffiliated' && quest?.journeyCompleted !== false) {
        steps.push({
            id: 'sorting-house',
            kind: 'house',
            title: 'Seleção de Casa pendente',
            detail: 'Aguarde a Cerimônia do Chapéu Seletor no Salão Principal.',
            ctaLabel: 'Aguardar',
            target: null,
        });
    }

    if (classes.missed > 0 && classes.makeupRemaining > 0) {
        steps.push({
            id: 'makeup-classes',
            kind: 'makeup',
            title: `${classes.missed} aula(s) perdida(s) para repor`,
            detail: `Você tem ${classes.makeupRemaining} página(s) no Caderno de Reposições.`,
            ctaLabel: 'Abrir Reposições',
            target: 'makeup',
        });
    }

    if (classes.openOfferingsCount > 0 && classes.enrolledCount === 0) {
        steps.push({
            id: 'enroll-class',
            kind: 'classes',
            title: `${classes.openOfferingsCount} aula(s) aberta(s) para inscrição`,
            detail: 'Inscreva-se em Aulas Marcadas para avançar no ano letivo e aprender feitiços.',
            ctaLabel: 'Aulas Marcadas',
            target: 'offerings',
        });
    }

    if (talents.pointsRemaining > 0) {
        steps.push({
            id: 'spend-talents',
            kind: 'talents',
            title: `${talents.pointsRemaining} ponto(s) de talento disponível(is)`,
            detail: 'Distribua na Árvore de Talentos para especializar seu bruxo.',
            ctaLabel: 'Talentos',
            target: 'talents',
        });
    }

    if (spells.totalCatalog > 0 && spells.learnedCount < spells.totalCatalog) {
        const remaining = spells.totalCatalog - spells.learnedCount;
        steps.push({
            id: 'learn-spells',
            kind: 'spells',
            title: `${remaining} feitiço(s) ainda não aprendido(s)`,
            detail: 'Participe das aulas práticas para liberar novos feitiços no Grimório.',
            ctaLabel: 'Minhas Aulas',
            target: 'myClasses',
        });
    }

    if (collectibles.total > 0 && collectibles.pct < 100) {
        steps.push({
            id: 'collectibles-progress',
            kind: 'collectibles',
            title: `Colecionáveis em ${collectibles.pct}%`,
            detail: `${collectibles.done} de ${collectibles.total} registros descobertos no mundo.`,
            ctaLabel: 'Explorar',
            target: 'collectibles',
        });
    }

    return steps.slice(0, 4);
}

function createStudentJourneyService({
    getOptApi = () => null,
    getCoreApi = () => null,
    logger = null,
} = {}) {
    function safeApi(name) {
        try {
            return getOptApi(name) || null;
        } catch (_) {
            return null;
        }
    }

    async function buildJourney(player) {
        const core = getCoreApi?.() || safeApi('hmp-core');
        const activeChar = core?.characters?.active?.(player) || null;
        const charId = Number(activeChar?.id || player?.characterId || 0);
        if (!charId) return null;

        const classesApi = safeApi('viccs-classes');
        const viccsCoreApi = safeApi('viccs-core');
        const housesApi = safeApi('hmp-houses');
        const charactersApi = safeApi('viccs-characters');
        const spellsApi = safeApi('viccs-spells');
        const questsApi = safeApi('viccs-quests');
        const collectiblesApi = safeApi('viccs-collectibles');
        const talentsApi = safeApi('viccs-talents');

        const callIf = (fn) => (typeof fn === 'function' ? Promise.resolve().then(fn) : Promise.resolve(null));

        const [
            classesRes,
            xpRes,
            standingsRes,
            profileRes,
            wandRes,
            spellsStateRes,
            spellsCatalogRes,
            questRes,
            collectiblesRes,
        ] = await Promise.allSettled([
            callIf(classesApi?.classes?.buildStudentState ? () => classesApi.classes.buildStudentState(player) : null),
            callIf(viccsCoreApi?.xp?.get ? () => viccsCoreApi.xp.get(charId) : null),
            callIf(housesApi?.points?.standings ? () => housesApi.points.standings() : null),
            callIf(charactersApi?.profiles?.get ? () => charactersApi.profiles.get(charId) : null),
            callIf(charactersApi?.wands?.get ? () => charactersApi.wands.get(charId) : null),
            callIf(spellsApi?.spells?.getState ? () => spellsApi.spells.getState(player) : null),
            callIf(spellsApi?.spells?.getCatalog ? () => spellsApi.spells.getCatalog() : null),
            callIf(questsApi?.quests?.getState ? () => questsApi.quests.getState(player) : null),
            callIf(collectiblesApi?.collectibles?.getProgress ? () => collectiblesApi.collectibles.getProgress(charId) : null),
        ]);

        const classesState = readSettled(classesRes, null);
        const xpState = readSettled(xpRes, null);
        const standingsRaw = readSettled(standingsRes, []);
        const profile = readSettled(profileRes, null);
        const wand = readSettled(wandRes, null);
        const spellsState = readSettled(spellsStateRes, null);
        const spellsCatalogRaw = readSettled(spellsCatalogRes, []);
        const questState = readSettled(questRes, null);
        const collectiblesState = readSettled(collectiblesRes, null);

        // Nível real vem de viccs-core (fallback viccs-classes ou 1)
        const level = Math.max(
            1,
            Number(xpState?.level ?? classesState?.register?.level ?? 1) || 1,
        );
        const xpTotal = Math.max(0, Number(xpState?.xpTotal ?? classesState?.register?.xpTotal ?? 0) || 0);
        const xpIntoLevel = Math.max(0, Number(xpState?.xpIntoLevel ?? classesState?.register?.xpIntoLevel ?? 0) || 0);
        const xpForNextLevel = Math.max(1, Number(xpState?.xpForNextLevel ?? classesState?.register?.xpForNextLevel ?? 100) || 100);
        const xpPct = Number.isFinite(Number(xpState?.xpPct))
            ? Math.max(0, Math.min(100, Math.round(Number(xpState.xpPct))))
            : pct(xpIntoLevel, xpForNextLevel);

        const [talentsRes] = await Promise.allSettled([
            callIf(talentsApi?.talents?.getPlayerState ? () => talentsApi.talents.getPlayerState(charId, { level }) : null),
        ]);
        const talentsState = readSettled(talentsRes, null);

        const rawHouse = String(
            activeChar?.house || profile?.house || classesState?.register?.house || 'unaffiliated',
        ).trim().toLowerCase() || 'unaffiliated';
        const houseLabel = HOUSE_LABELS_PT[rawHouse] || HOUSE_LABELS_PT.unaffiliated;
        const academicYear = Math.max(
            1,
            Math.min(7, Number(activeChar?.academicYear || profile?.academic_year || classesState?.register?.academicYear || 1) || 1),
        );

        const wandWood = wand?.ingame_wood || wand?.wood || null;
        const wandCore = wand?.ingame_core || wand?.core || null;
        const wandSummary = wandWood && wandCore ? `${wandWood} · ${wandCore}` : (wandWood || wandCore || null);

        const standings = Array.isArray(standingsRaw)
            ? [...standingsRaw].sort((a, b) => Number(b?.points || 0) - Number(a?.points || 0))
            : [];
        const standingIdx = standings.findIndex((s) => String(s?.house || s?.house_id || '').toLowerCase() === rawHouse);
        const myStanding = standingIdx >= 0 ? standings[standingIdx] : null;

        const clsSum = classesState?.myClasses?.summary || {};
        const classes = {
            completed: Number(clsSum.completed || 0),
            totalGiven: Number(clsSum.totalGiven || 0),
            totalProgram: Number(clsSum.totalProgram || 0),
            pct: Number(clsSum.pct || 0),
            missed: Number(clsSum.missed || 0),
            upcoming: Number(clsSum.upcoming || 0),
            enrolledCount: Array.isArray(classesState?.offerings?.myEnrollments) ? classesState.offerings.myEnrollments.length : 0,
            openOfferingsCount: Array.isArray(classesState?.offerings?.openOfferings) ? classesState.offerings.openOfferings.length : 0,
            makeupRemaining: Number(classesState?.makeup?.pagesRemaining ?? 0),
            makeupTotal: Number(classesState?.makeup?.pagesTotal ?? 0),
        };

        const learnedList = Array.isArray(spellsState?.learned)
            ? spellsState.learned
            : (Array.isArray(spellsState?.spells) ? spellsState.spells.filter((s) => s?.learned !== false) : []);
        const totalCatalog = Array.isArray(spellsCatalogRaw) && spellsCatalogRaw.length > 0
            ? spellsCatalogRaw.length
            : Number(spellsState?.totalCatalog || spellsState?.catalogCount || 0);
        const learnedCount = Number.isFinite(Number(spellsState?.learnedCount))
            ? Number(spellsState.learnedCount)
            : learnedList.length;
        const spells = {
            learnedCount: Math.max(0, learnedCount),
            totalCatalog: Math.max(0, totalCatalog),
            pct: pct(learnedCount, totalCatalog),
        };

        const activeQ = questState?.activeQuest || null;
        const quest = {
            questId: activeQ?.id || null,
            activeTitle: activeQ?.title ? String(activeQ.title) : null,
            activeObjective: activeQ?.objective ? String(activeQ.objective) : null,
            journeyCompleted: Boolean(questState?.journeyCompleted),
        };

        const overallCol = collectiblesState?.overall || {};
        const collectibles = {
            done: Math.max(0, Number(overallCol.done || 0)),
            total: Math.max(0, Number(overallCol.total || 0)),
            pct: Number.isFinite(Number(overallCol.pct))
                ? Math.max(0, Math.min(100, Math.round(Number(overallCol.pct))))
                : pct(overallCol.done, overallCol.total),
        };

        const talents = {
            pointsEarned: Math.max(0, Number(talentsState?.pointsEarned || 0)),
            pointsSpent: Math.max(0, Number(talentsState?.pointsSpent || 0)),
            pointsRemaining: Math.max(0, Number(talentsState?.pointsRemaining || 0)),
        };

        const character = {
            id: charId,
            name: String(activeChar?.name || profile?.display_name || classesState?.register?.name || player?.nickname || 'Aluno'),
            house: rawHouse,
            houseLabel,
            academicYear,
            academicYearLabel: `${academicYear}º Ano`,
            hasWand: Boolean(wand),
            wandSummary,
        };

        const sources = {
            classes: statusOf(classesRes, Boolean(classesApi?.classes?.buildStudentState)),
            xp: statusOf(xpRes, Boolean(viccsCoreApi?.xp?.get)),
            houses: statusOf(standingsRes, Boolean(housesApi?.points?.standings)),
            characters: statusOf(profileRes, Boolean(charactersApi?.profiles?.get)),
            spells: statusOf(spellsStateRes, Boolean(spellsApi?.spells?.getState)),
            quests: statusOf(questRes, Boolean(questsApi?.quests?.getState)),
            collectibles: statusOf(collectiblesRes, Boolean(collectiblesApi?.collectibles?.getProgress)),
            talents: statusOf(talentsRes, Boolean(talentsApi?.talents?.getPlayerState)),
        };

        const anyError = Object.values(sources).some((s) => s === 'error');
        if (anyError) {
            logger?.debug?.(`[student-journey] falha parcial char=#${charId}: ${JSON.stringify(sources)}`);
        }

        return {
            available: true,
            generatedAt: new Date().toISOString(),
            character,
            houseStanding: {
                house: rawHouse,
                houseLabel,
                points: myStanding ? Number(myStanding.points || 0) : null,
                rank: standingIdx >= 0 ? standingIdx + 1 : null,
                totalHouses: standings.length,
            },
            progression: {
                level,
                xpTotal,
                xpIntoLevel,
                xpForNextLevel,
                xpPct,
            },
            classes,
            spells,
            quest,
            collectibles,
            talents,
            nextSteps: buildNextSteps({ character, classes, spells, quest, collectibles, talents }),
            sources,
        };
    }

    return Object.freeze({ buildJourney });
}

async function buildStudentJourney(player, deps = {}) {
    return createStudentJourneyService(deps).buildJourney(player);
}

module.exports = {
    createStudentJourneyService,
    buildStudentJourney,
    HOUSE_LABELS_PT,
};
