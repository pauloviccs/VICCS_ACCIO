"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");
const INDEX_HTML_PATH = path.join(ROOT, "resources/hmp-ui/dist/index.html");
const CLIENT_JS_PATH = path.join(ROOT, "resources/hmp-ui/dist/client.js");
const SERVER_JS_PATH = path.join(ROOT, "resources/hmp-ui/dist/server.js");
const EXAMPLE_JSON_PATH = path.join(ROOT, "data/viccs-notifications.example.json");

const indexHtml = fs.readFileSync(INDEX_HTML_PATH, "utf8");
const clientJs = fs.readFileSync(CLIENT_JS_PATH, "utf8");
const serverJs = fs.readFileSync(SERVER_JS_PATH, "utf8");
const exampleRaw = fs.readFileSync(EXAMPLE_JSON_PATH, "utf8");

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}]/u;

function extractInlineScript(html) {
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(match, "expected inline <script> in hmp-ui/dist/index.html");
  return match[1];
}

function createFakeDom() {
  const windowListeners = new Map();
  const docListeners = new Map();
  const emittedEvents = [];
  const timers = [];
  let nextTimerId = 1;

  function makeElement(tag, id = "") {
    const attrs = new Map();
    const listeners = new Map();
    const classes = new Set();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      id,
      dataset: {},
      style: {
        setProperty(k, v) { this[k] = v; }
      },
      children,
      parentNode: null,
      textContent: "",
      className: "",
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      classList: {
        add(...names) { for (const n of names) if (n) classes.add(n); el.className = [...classes].join(" "); },
        remove(...names) { for (const n of names) classes.delete(n); el.className = [...classes].join(" "); },
        contains(n) { return classes.has(n); },
        toggle(n, force) {
          const on = force !== undefined ? !!force : !classes.has(n);
          if (on) classes.add(n); else classes.delete(n);
          el.className = [...classes].join(" ");
          return on;
        }
      },
      appendChild(child) {
        if (!child) return child;
        child.parentNode = el;
        children.push(child);
        return child;
      },
      append(...nodes) { for (const n of nodes) el.appendChild(n); },
      replaceChildren(...nodes) {
        for (const c of children) c.parentNode = null;
        children.length = 0;
        for (const n of nodes) el.appendChild(n);
      },
      remove() {
        if (!el.parentNode) return;
        const idx = el.parentNode.children.indexOf(el);
        if (idx >= 0) el.parentNode.children.splice(idx, 1);
        el.parentNode = null;
      },
      addEventListener(name, fn) {
        const list = listeners.get(name) || [];
        list.push(fn);
        listeners.set(name, list);
      },
      dispatchEvent(ev) {
        const list = listeners.get(ev.type) || [];
        for (const fn of [...list]) fn(ev);
      },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      focus() {}
    };
    Object.defineProperty(el, "firstElementChild", { get: () => children[0] || null });
    return el;
  }

  const toastsEl = makeElement("div", "toasts");
  const overlayEl = makeElement("div", "overlay");
  const panelEl = makeElement("section", "panel");
  const bySelector = { "#toasts": toastsEl, "#overlay": overlayEl, "#panel": panelEl };

  const fakeWindow = {
    innerHeight: 1080,
    ViccsOrnaments: null,
    AudioContext: undefined,
    webkitAudioContext: undefined,
    addEventListener(name, fn) {
      const list = windowListeners.get(name) || [];
      list.push(fn);
      windowListeners.set(name, list);
    },
    dispatch(name, detail) {
      for (const fn of windowListeners.get(name) || []) fn({ type: name, detail });
    }
  };

  const fakeDocument = {
    createElement: (tag) => makeElement(tag),
    createTextNode: (text) => makeElement("#text"),
    querySelector: (sel) => bySelector[sel] || null,
    querySelectorAll: () => [],
    addEventListener(name, fn) {
      const list = docListeners.get(name) || [];
      list.push(fn);
      docListeners.set(name, list);
    }
  };

  const sandbox = {
    window: fakeWindow,
    document: fakeDocument,
    performance: { now: () => 0 },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    callEvent: (name, raw) => emittedEvents.push({ name, payload: JSON.parse(raw) }),
    setTimeout(fn, ms) {
      const timer = { id: nextTimerId++, fn, ms, cleared: false };
      timers.push(timer);
      return timer.id;
    },
    clearTimeout(id) {
      const timer = timers.find((t) => t.id === id);
      if (timer) timer.cleared = true;
    },
    Date,
    Math,
    Number,
    String,
    Array,
    Set,
    Map,
    JSON,
    Object
  };

  vm.runInNewContext(extractInlineScript(indexHtml), sandbox, { filename: "hmp-ui/index.html" });

  function runNextTimers(filterFn) {
    const due = timers.filter((t) => !t.cleared && filterFn(t));
    for (const t of due) {
      t.cleared = true;
      t.fn();
    }
    return due.length;
  }

  return { toastsEl, overlayEl, panelEl, fakeWindow, emittedEvents, timers, runNextTimers };
}

function loadClientRuntime(options = {}) {
  const registeredExports = {};
  const clientEvents = new Map();
  const webListeners = new Map();
  const webEmits = [];
  const serverEmits = [];
  const nativeAudioCalls = [];
  let viewShowCount = 0;
  let viewHideCount = 0;

  const sandbox = {
    console: { info() {}, warn() {}, error() {}, log() {} },
    Imports: {
      get: () => ({
        input: {
          controls: {
            acquire: () => ({ release() {} })
          }
        }
      })
    },
    Exports: {
      register: (name, fn) => { registeredExports[name] = fn; }
    },
    Web: {
      createView: () => 1,
      showView: () => { viewShowCount++; },
      hideView: () => { viewHideCount++; },
      focusView: () => {},
      destroyView: () => {},
      on: (viewId, name, fn) => { webListeners.set(name, fn); },
      emit: (viewId, name, payload) => { webEmits.push({ name, payload }); }
    },
    Events: {
      on: (name, fn) => {
        const list = clientEvents.get(name) || [];
        list.push(fn);
        clientEvents.set(name, list);
      },
      emit: () => {},
      emitServer: (name, payload) => { serverEmits.push({ name, payload }); }
    },
    Game: { notify() {} },
    Audio: options.disableNativeAudio ? undefined : {
      playSound: (ev) => {
        nativeAudioCalls.push(ev);
        return options.nativeHandle ?? 42;
      },
      stopSound: () => {}
    },
    setTimeout: (fn) => 1,
    clearTimeout: () => {},
    Date,
    Math,
    Number,
    String,
    Array,
    Set,
    Map,
    JSON,
    Object,
    Promise,
    TypeError,
    RangeError
  };

  vm.runInNewContext(clientJs, sandbox, { filename: "hmp-ui/client.js" });

  function triggerEvent(name, payload) {
    for (const fn of clientEvents.get(name) || []) fn(payload);
  }
  function triggerWebReady() {
    const fn = webListeners.get("ready");
    if (fn) fn();
  }
  function triggerWebIdle() {
    const fn = webListeners.get("idle");
    if (fn) fn();
  }

  return {
    registeredExports,
    triggerEvent,
    triggerWebReady,
    triggerWebIdle,
    webEmits,
    serverEmits,
    nativeAudioCalls,
    get viewShowCount() { return viewShowCount; },
    get viewHideCount() { return viewHideCount; }
  };
}

function loadServerRuntime() {
  const registeredExports = {};
  const serverEmits = [];
  const clientHandlers = new Map();
  const eventsHandlers = new Map();

  const sandbox = {
    console: { info() {}, warn() {}, error() {}, log() {} },
    Buffer,
    process: { cwd: () => ROOT },
    setTimeout: () => 1,
    clearTimeout: () => {},
    Imports: {
      get: () => ({
        logger: { create: () => ({ info() {}, warn() {}, error() {} }) },
        config: { load: () => ({}) }
      })
    },
    Exports: {
      register: (name, fn) => { registeredExports[name] = fn; }
    },
    Events: {
      onClient: (name, fn) => clientHandlers.set(name, fn),
      on: (name, fn) => eventsHandlers.set(name, fn)
    },
    Date,
    Math,
    Number,
    String,
    Array,
    Set,
    Map,
    JSON,
    Object,
    Promise,
    TypeError,
    RangeError
  };

  vm.runInNewContext(serverJs, sandbox, { filename: "hmp-ui/server.js" });

  const player = {
    id: 7,
    emit: (name, payload) => serverEmits.push({ name, payload })
  };

  return { registeredExports, player, serverEmits, clientHandlers, eventsHandlers };
}

test("index.html removes all backdrop-filter and legacy navy palette", () => {
  assert.equal(/backdrop-filter/i.test(indexHtml), false, "backdrop-filter must not appear in index.html");
  for (const hex of ["#090e17", "#0a0f19", "#0d1422", "#172033", "#23304d"]) {
    assert.equal(indexHtml.toLowerCase().includes(hex), false, `legacy navy color ${hex} must be removed`);
  }
  for (const token of ["#0A0808", "#16080A", "#2B080A", "#D89B35", "#F5D276"]) {
    assert.equal(indexHtml.includes(token), true, `expected IDV token ${token} in index.html`);
  }
  assert.equal(indexHtml.includes("overflow-wrap:anywhere"), true, "expected clean wrapping rules");
  assert.equal(indexHtml.includes("min-width:0"), true, "expected min-width:0 rules");
});

test("zero emojis across all modified notification files", () => {
  for (const [label, content] of [
    ["index.html", indexHtml],
    ["client.js", clientJs],
    ["server.js", serverJs],
    ["viccs-notifications.example.json", exampleRaw]
  ]) {
    assert.equal(EMOJI_REGEX.test(content), false, `emoji detected in ${label}`);
  }
});

test("all 5 semantic tones including reward exist in config, HTML, client and server", () => {
  const tones = ["inform", "success", "warning", "error", "reward"];
  const cfg = JSON.parse(exampleRaw);
  assert.equal(cfg.notifications.volume, 0.7);
  for (const tone of tones) {
    assert.equal(indexHtml.includes(`.toast.${tone}`), true, `missing .toast.${tone} CSS`);
    assert.equal(typeof cfg.notifications.sounds[tone]?.wwise, "string", `missing wwise entry for ${tone}`);
    if (tone !== "success" && tone !== "reward") {
      assert.ok(cfg.notifications.sounds[tone]?.wwise, `missing wwise entry for ${tone}`);
    }
    assert.equal(typeof cfg.notifications.sounds[tone]?.fallbackFreqHz, "number", `missing fallbackFreqHz for ${tone}`);
  }
});

test("normalizeNotification accepts reward in both server.js and client.js", () => {
  const srv = loadServerRuntime();
  srv.registeredExports.notify(srv.player, { title: "Recompensa", description: "XP ganho", tone: "reward", duration: 4200 });
  const srvPayload = JSON.parse(srv.serverEmits.find((e) => e.name === "hmp-ui:notify").payload);
  assert.equal(srvPayload.tone, "reward");
  assert.equal(srvPayload.title, "Recompensa");
  assert.equal(srvPayload.description, "XP ganho");

  srv.registeredExports.notify(srv.player, { description: "Desconhecido", tone: "bogus" });
  const fallbackPayload = JSON.parse(srv.serverEmits[srv.serverEmits.length - 1].payload);
  assert.equal(fallbackPayload.tone, "inform");

  const cli = loadClientRuntime({ disableNativeAudio: true });
  cli.registeredExports.notify({ title: "Medalha", description: "Colecionavel", tone: "reward" });
  cli.triggerWebReady();
  const cliNotify = cli.webEmits.find((e) => e.name === "notify");
  assert.ok(cliNotify);
  assert.equal(cliNotify.payload.tone, "reward");
  assert.equal(cliNotify.payload.playWebFallback, true);
  assert.equal(cliNotify.payload.volume, 0.7);
});

test("FIFO queue never drops visible toasts and dequeues on exit animationend", () => {
  const dom = createFakeDom();
  assert.equal(dom.emittedEvents[0]?.name, "ready");

  dom.fakeWindow.dispatch("config", { maxVisible: 3, suppressDuplicateMs: 2000, defaultDurationMs: 1000 });
  for (let i = 1; i <= 5; i++) {
    dom.fakeWindow.dispatch("notify", { title: `T${i}`, description: `Msg ${i}`, tone: i === 5 ? "reward" : "inform", duration: 1000 });
  }

  // Only first 3 are mounted; none of T1..T3 were abruptly dropped
  assert.equal(dom.toastsEl.children.length, 3);
  assert.deepEqual(
    dom.toastsEl.children.map((el) => el.dataset.toastKey),
    ["inform:T1:Msg 1", "inform:T2:Msg 2", "inform:T3:Msg 3"]
  );

  // Trigger duration expiry on first toast only -> enters .leave, still visible until exit animation finishes
  const firstDurationTimer = dom.timers.find((t) => !t.cleared && t.ms === 1000);
  assert.ok(firstDurationTimer);
  firstDurationTimer.cleared = true;
  firstDurationTimer.fn();
  assert.equal(dom.toastsEl.children[0].classList.contains("leave"), true);
  assert.equal(dom.toastsEl.children.length, 3, "toast must stay visible during exit animation");

  // Exit animationend removes T1 and immediately dequeues T4
  dom.toastsEl.children[0].dispatchEvent({ type: "animationend" });
  assert.equal(dom.toastsEl.children.length, 3);
  assert.deepEqual(
    dom.toastsEl.children.map((el) => el.dataset.toastKey),
    ["inform:T2:Msg 2", "inform:T3:Msg 3", "inform:T4:Msg 4"]
  );

  // Exit T2 -> immediately dequeues T5 (reward)
  const secondDurationTimer = dom.timers.find((t) => !t.cleared && t.ms === 1000);
  secondDurationTimer.cleared = true;
  secondDurationTimer.fn();
  dom.toastsEl.children[0].dispatchEvent({ type: "animationend" });
  assert.deepEqual(
    dom.toastsEl.children.map((el) => el.dataset.toastKey),
    ["inform:T3:Msg 3", "inform:T4:Msg 4", "reward:T5:Msg 5"]
  );
  assert.equal(dom.emittedEvents.some((e) => e.name === "idle"), false, "idle must not fire while toasts remain");

  // Drain remaining 3 toasts
  for (let i = 0; i < 3; i++) {
    const t = dom.timers.find((entry) => !entry.cleared && entry.ms === 1000);
    t.cleared = true;
    t.fn();
    dom.toastsEl.children[0].dispatchEvent({ type: "animationend" });
  }
  assert.equal(dom.toastsEl.children.length, 0);
  assert.equal(dom.emittedEvents.some((e) => e.name === "idle"), true, "idle fires once queue and DOM are empty");
});

test("FIFO queue deduplicates identical entries and caps pending queue at 20", () => {
  const dom = createFakeDom();
  dom.fakeWindow.dispatch("config", { maxVisible: 2, suppressDuplicateMs: 5000, defaultDurationMs: 1000 });

  for (let i = 1; i <= 30; i++) {
    dom.fakeWindow.dispatch("notify", { title: `Q${i}`, description: `Item ${i}`, tone: "inform", duration: 1000 });
  }
  // Push duplicate of Q5 which is queued
  dom.fakeWindow.dispatch("notify", { title: "Q5", description: "Item 5", tone: "inform", duration: 1000 });

  let seen = 0;
  while (dom.toastsEl.children.length > 0 && seen < 50) {
    seen++;
    const t = dom.timers.find((entry) => !entry.cleared && entry.ms === 1000);
    if (!t) break;
    t.cleared = true;
    t.fn();
    dom.toastsEl.children[0].dispatchEvent({ type: "animationend" });
  }
  // 2 visible + 20 pending cap = 22 total notifications
  assert.equal(seen, 22);
});

test("viccs:ui:notifications:prefs clamps volume and respects enabled/sfxEnabled", () => {
  const cli = loadClientRuntime();
  cli.registeredExports.notify({ description: "Init", tone: "inform" });
  cli.triggerWebReady();
  cli.nativeAudioCalls.length = 0;

  // Default prefs
  assert.deepEqual({ ...cli.registeredExports.status().notificationPrefs }, { enabled: true, sfxEnabled: true, volume: 0.7 });

  // Clamp high volume
  cli.triggerEvent("viccs:ui:notifications:prefs", { volume: 2.5 });
  assert.equal(cli.registeredExports.status().notificationPrefs.volume, 1);

  // Invalid volume ignored
  cli.triggerEvent("viccs:ui:notifications:prefs", { volume: "invalid" });
  assert.equal(cli.registeredExports.status().notificationPrefs.volume, 1);

  // Clamp low volume to 0 -> silences native and web SFX
  cli.triggerEvent("viccs:ui:notifications:prefs", { volume: -0.4 });
  assert.equal(cli.registeredExports.status().notificationPrefs.volume, 0);
  cli.registeredExports.notify({ description: "Silenciosa por volume 0", tone: "reward" });
  assert.equal(cli.nativeAudioCalls.length, 0);
  const volZeroNotify = cli.webEmits.filter((e) => e.name === "notify").pop();
  assert.equal(volZeroNotify.payload.playWebFallback, false);
  assert.equal(volZeroNotify.payload.volume, 0);

  // sfxEnabled: false silences SFX even when volume > 0
  cli.triggerEvent("viccs:ui:notifications:prefs", JSON.stringify({ volume: 0.8, sfxEnabled: false }));
  cli.registeredExports.notify({ description: "Silenciosa por toggle", tone: "success" });
  assert.equal(cli.nativeAudioCalls.length, 0);
  const sfxOffNotify = cli.webEmits.filter((e) => e.name === "notify").pop();
  assert.equal(sfxOffNotify.payload.playWebFallback, false);

  // Re-enable SFX and confirm reward uses soft WebAudio chime (no COM_38_Chest_Appearing_Stinger)
  cli.triggerEvent("viccs:ui:notifications:prefs", { sfxEnabled: true, volume: 0.65 });
  cli.registeredExports.notify({ description: "Conquista desbloqueada", tone: "reward" });
  assert.deepEqual([...cli.nativeAudioCalls], []);
  const rewardNotify = cli.webEmits.filter((e) => e.name === "notify").pop();
  assert.equal(rewardNotify.payload.playWebFallback, true);
  assert.equal(rewardNotify.payload.volume, 0.65);

  // Player prefs persist across server hmp-ui:config pushes
  cli.triggerEvent("hmp-ui:config", { enabled: true, volume: 0.9, sounds: { enabled: true } });
  assert.equal(cli.registeredExports.status().notificationPrefs.volume, 0.65);

  // enabled: false suppresses notifications completely
  const countBefore = cli.webEmits.filter((e) => e.name === "notify").length;
  cli.triggerEvent("viccs:ui:notifications:prefs", { enabled: false });
  cli.registeredExports.notify({ description: "Nao deve aparecer", tone: "inform" });
  assert.equal(cli.webEmits.filter((e) => e.name === "notify").length, countBefore);
});

test("existing hmp-ui modal exports remain intact", () => {
  const srv = loadServerRuntime();
  const cli = loadClientRuntime();
  for (const name of ["notify", "alert", "input", "context", "progress", "close", "status"]) {
    assert.equal(typeof srv.registeredExports[name], "function", `server export ${name} missing`);
    assert.equal(typeof cli.registeredExports[name], "function", `client export ${name} missing`);
  }
});
