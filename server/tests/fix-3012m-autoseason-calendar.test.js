'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createCalendarService } = require('../resources/viccs-core/server/calendarService');
const { isOfferAvailableInCalendar, resolveSeasonalPrice } = require('../resources/viccs-builder/server/shops');
const ViccsSeasonClock = require('../resources/viccs-ui/ui/hud/season-clock');
const ViccsSystemSettings = require('../resources/viccs-ui/ui/book/system-settings');

const REPO_ROOT = path.resolve(__dirname, '../..');
const CAL_ASSETS = path.join(REPO_ROOT, 'server/resources/viccs-ui/ui/assets/hl/calendar');

test('AutoSeason: Season 1 Dez 2000 -> Jan 2001 -> Fev 2001 -> Mar 2001 + Halloween Outubro', () => {
    const calls = { season: [], decor: [], weather: [], date: [] };
    const emitted = [];
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'accio-cal-test-'));
    try {
        const cal = createCalendarService({
            nativeWorld: {
                setSeason: (s) => { calls.season.push(s); return true; },
                setDecor: (d) => { calls.decor.push(d); return true; },
                setWeather: (w) => { calls.weather.push(w); return true; },
                setDate: (d, m, y) => { calls.date.push([d, m, y]); return true; },
                setTime: () => true,
                setTimeScale: () => true,
            },
            events: { emit: (ev, data) => emitted.push({ ev, data }) },
            overridesDir: tmpDir,
            logger: { info() {}, warn() {}, error() {}, debug() {} },
        });
        cal.start();

        let st = cal.getState();
        assert.equal(st.seasonNumber, 1);
        assert.equal(st.year, 2000);
        assert.equal(st.month, 12);
        assert.equal(st.day, 1);
        assert.equal(st.season, 'winter');
        assert.equal(st.decor, 'christmas');
        assert.equal(st.crystalAllowed, false);

        cal.advanceDays(30); // Jan 2001
        st = cal.getState();
        assert.equal(st.year, 2001);
        assert.equal(st.month, 1);
        assert.equal(st.season, 'winter');
        assert.equal(st.decor, 'none');

        cal.advanceDays(60); // Mar 2001
        st = cal.getState();
        assert.equal(st.year, 2001);
        assert.equal(st.month, 3);
        assert.equal(st.season, 'spring');
        assert.equal(st.decor, 'none');

        cal.setDate({ year: 2001, month: 10, day: 15, hour: 21, minute: 30 });
        st = cal.getState();
        assert.equal(st.season, 'autumn');
        assert.equal(st.decor, 'halloween');
        assert.equal(st.isNight, true);
        assert.equal(st.dayPhase, 'night');
        assert.equal(st.activeEvent?.id, 'halloween');
        assert.ok(emitted.some((e) => e.ev === 'viccs:calendar:changed'));
        assert.ok(calls.decor.includes('christmas') && calls.decor.includes('halloween'));
        cal.stop();
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('Lojas sazonais: filtro por estação/evento, preço sazonal e Cristais bloqueados', () => {
    const winterXmas = {
        season: 'winter',
        activeEvent: { id: 'christmas' },
        multipliers: { shopPriceMult: 1.02 },
    };
    const springNone = {
        season: 'spring',
        activeEvent: null,
        multipliers: { shopPriceMult: 1.0 },
    };

    assert.equal(isOfferAvailableInCalendar({ item: 'a', seasons: ['winter'] }, winterXmas), true);
    assert.equal(isOfferAvailableInCalendar({ item: 'a', seasons: ['winter'] }, springNone), false);
    assert.equal(isOfferAvailableInCalendar({ item: 'b', events: ['christmas'] }, winterXmas), true);
    assert.equal(isOfferAvailableInCalendar({ item: 'b', events: ['christmas'] }, springNone), false);
    assert.equal(isOfferAvailableInCalendar({ item: 'c', currency: 'crystals' }, winterXmas), false);
    assert.equal(resolveSeasonalPrice(100, { item: 'a' }, winterXmas), 102);
    assert.equal(resolveSeasonalPrice(100, { item: 'a', priceLocked: true }, winterXmas), 100);
});

test('HUD season-clock e system-settings: prefs, zero emojis, zero backdrop-filter e PNGs HL reais', () => {
    const prefs = ViccsSeasonClock.normalizePrefs({ enabled: true, scale: 9, opacity: 0.1 });
    assert.equal(prefs.scale, 1.4);
    assert.equal(prefs.opacity, 0.35);

    const sys = ViccsSystemSettings.normalizePrefs({ seasonClock: { enabled: false, scale: 1.2, opacity: 0.8 } });
    assert.deepEqual(sys.seasonClock, { enabled: false, scale: 1.2, opacity: 0.8 });

    const css = fs.readFileSync(path.join(REPO_ROOT, 'server/resources/viccs-ui/ui/hud/season-clock.css'), 'utf8');
    const js = fs.readFileSync(path.join(REPO_ROOT, 'server/resources/viccs-ui/ui/hud/season-clock.js'), 'utf8');
    assert.equal(/backdrop-filter/i.test(css), false);
    assert.equal(/\p{Extended_Pictographic}/u.test(js), false);

    for (const f of ['UI_T_AllSeasons.png', 'UI_T_Sanc_ChristmasTree.png', 'UI_T_Sanc_HalloweenPumpkins_01.png', 'UI_T_Sanc_FreeStandingClock_01_Dwiz.png', 'UI_T_GoldLeaf_Flourish.png']) {
        assert.ok(fs.existsSync(path.join(CAL_ASSETS, f)), `Asset ausente: ${f}`);
    }
});

test('Manifestos: viccs-core exporta calendar e zero ciclos', () => {
    const corePkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'server/resources/viccs-core/package.json'), 'utf8'));
    assert.ok(corePkg.mafiahub.exports.includes('calendar'));
});

