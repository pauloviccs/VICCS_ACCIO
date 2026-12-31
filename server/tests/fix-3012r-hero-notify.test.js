"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");
const INDEX_HTML_PATH = path.join(ROOT, "resources/hmp-ui/dist/index.html");
const CLIENT_JS_PATH = path.join(ROOT, "resources/hmp-ui/dist/client.js");

const indexHtml = fs.readFileSync(INDEX_HTML_PATH, "utf8");
const clientJs = fs.readFileSync(CLIENT_JS_PATH, "utf8");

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
      src: "",
      alt: "",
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
      replaceWith(replacement) {
        if (!el.parentNode) return;
        const idx = el.parentNode.children.indexOf(el);
        if (idx >= 0) {
          el.parentNode.children[idx] = replacement;
          replacement.parentNode = el.parentNode;
          el.parentNode = null;
        }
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
  return { toastsEl, overlayEl, panelEl, fakeWindow, emittedEvents, timers };
}

function loadClientRuntime() {
  const registeredExports = {};
  const clientEvents = new Map();
  const webListeners = new Map();
  const webEmits = [];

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
      showView: () => {},
      hideView: () => {},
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
      emitServer: () => {}
    },
    Game: { notify() {} },
    Audio: undefined,
    setTimeout: () => 1,
    clearTimeout: () => {},
    Date, Math, Number, String, Array, Set, Map, JSON, Object, Promise, TypeError, RangeError
  };

  vm.runInNewContext(clientJs, sandbox, { filename: "hmp-ui/client.js" });
  return {
    registeredExports,
    webEmits,
    triggerEvent(name, payload) {
      for (const fn of clientEvents.get(name) || []) fn(payload);
    },
    triggerWebReady() {
      const fn = webListeners.get("ready");
      if (fn) fn();
    }
  };
}

test("Hero Card CSS uses centered compact top position, GPU-only animations, zero backdrop-filter, zero ellipsis, zero emojis", () => {
  assert.equal(/backdrop-filter/i.test(indexHtml), false);
  assert.equal(EMOJI_REGEX.test(indexHtml), false);
  assert.equal(EMOJI_REGEX.test(clientJs), false);

  assert.match(indexHtml, /#toasts\s*\{[^}]*top:\s*var\(--toast-top,\s*112px\)/s);
  assert.match(indexHtml, /#toasts\s*\{[^}]*left:\s*var\(--toast-left,\s*50%\)/s);
  assert.match(indexHtml, /#toasts\s*\{[^}]*transform:\s*translate3d\(-50%,\s*0,\s*0\)\s*scale\(var\(--toast-scale,\s*1\)\)/s);
  assert.match(indexHtml, /#toasts\s*\{[^}]*width:\s*min\(380px,\s*calc\(100vw - 48px\)\)/s);
  assert.match(indexHtml, /#toasts\s*\{[^}]*opacity:\s*var\(--toast-opacity,\s*1\)/s);
  assert.match(indexHtml, /#toasts\.is-hidden\s*\{\s*display:\s*none;/);

  // Zero truncation on toast title/description
  assert.equal(/text-overflow\s*:\s*ellipsis/i.test(indexHtml), false);
  assert.equal(/-webkit-line-clamp/i.test(indexHtml), false);

  // GPU-only Hero animations
  assert.match(indexHtml, /@keyframes toastIn[^\n]*translate3d\(0,-10px,0\)\s*scale\(\.96\)/);
  assert.match(indexHtml, /@keyframes toastOut[^\n]*translate3d\(0,-6px,0\)\s*scale\(\.98\)/);
  assert.match(indexHtml, /@keyframes toastProgress[^\n]*scaleX\(1\)[^\n]*scaleX\(0\)/);
  assert.match(indexHtml, /@keyframes toastShimmer/);

  // Typography & icon frame
  assert.match(indexHtml, /\.toast strong\s*\{[^}]*font-family:var\(--cinzel\);[^}]*font-size:11px;[^}]*letter-spacing:\.16em;[^}]*text-transform:uppercase;/s);
  assert.match(indexHtml, /\.toast-icon\s*\{[^}]*width:24px;[^}]*height:24px;[^}]*object-fit:contain;/s);
});

test("notify:prefs and viccs:ui:notifications:prefs update CSS variables and hidden state", () => {
  const dom = createFakeDom();

  dom.fakeWindow.dispatch("notify:prefs", {
    enabled: false,
    opacity: 0.72,
    scale: 1.15,
    leftPct: 35,
    topPct: 18
  });

  assert.equal(dom.toastsEl.classList.contains("is-hidden"), true);
  assert.equal(dom.toastsEl.style["--toast-opacity"], "0.72");
  assert.equal(dom.toastsEl.style["--toast-scale"], "1.15");
  assert.equal(dom.toastsEl.style["--toast-left"], "35%");
  assert.equal(dom.toastsEl.style["--toast-top"], "18%");

  // Reset position to default center / 112px and re-enable via viccs:ui:notifications:prefs
  dom.fakeWindow.dispatch("viccs:ui:notifications:prefs", {
    enabled: true,
    leftPct: null,
    topPct: null
  });
  assert.equal(dom.toastsEl.classList.contains("is-hidden"), false);
  assert.equal(dom.toastsEl.style["--toast-left"], "50%");
  assert.equal(dom.toastsEl.style["--toast-top"], "112px");

  // Clamping guards
  dom.fakeWindow.dispatch("notify:prefs", { opacity: 0.05, scale: 9, leftPct: 0, topPct: 99 });
  assert.equal(dom.toastsEl.style["--toast-opacity"], "0.25");
  assert.equal(dom.toastsEl.style["--toast-scale"], "1.35");
  assert.equal(dom.toastsEl.style["--toast-left"], "5%");
  assert.equal(dom.toastsEl.style["--toast-top"], "90%");
});

test("Hero Card renders fw:// icon frame when valid and falls back to seal for unsafe URLs or image error", () => {
  const dom = createFakeDom();

  dom.fakeWindow.dispatch("notify", {
    title: "Reliquia",
    description: "Item raro encontrado",
    tone: "reward",
    icon: "fw://resources/viccs-ui/icons/relic.png"
  });
  assert.equal(dom.toastsEl.children.length, 1);
  const firstCard = dom.toastsEl.children[0];
  const crest = firstCard.children[0];
  const row = firstCard.children[1];
  assert.equal(crest.className, "toast-crest");
  assert.equal(row.children[0].className, "toast-icon-frame");
  assert.equal(row.children[0].children[0].src, "fw://resources/viccs-ui/icons/relic.png");

  // Image error swaps frame cleanly for seal
  row.children[0].children[0].onerror();
  assert.equal(row.children[0].className, "toast-seal");

  // Non-fw:// URLs rejected
  dom.fakeWindow.dispatch("notify", {
    title: "Aviso",
    description: "URL externa ignorada",
    tone: "inform",
    icon: "https://example.com/evil.png"
  });
  const secondRow = dom.toastsEl.children[1].children[1];
  assert.equal(secondRow.children[0].className, "toast-seal");
});

test("client.js preserves extended playerPrefs, emits notify:prefs on ready and update, and sanitizes fw:// icons", () => {
  const cli = loadClientRuntime();

  // Set prefs BEFORE view is ready
  cli.triggerEvent("viccs:ui:notifications:prefs", {
    enabled: true,
    sfxEnabled: false,
    volume: 0.55,
    opacity: 0.85,
    scale: 1.1,
    leftPct: 42,
    topPct: 16
  });

  // Notify with valid fw:// icon
  cli.registeredExports.notify({
    title: "Conquista",
    description: "Feitico dominado",
    tone: "reward",
    icon: "fw://resources/viccs-ui/icons/spell.png"
  });
  cli.triggerWebReady();

  const readyPrefs = cli.webEmits.find((e) => e.name === "notify:prefs");
  assert.ok(readyPrefs, "client must emit notify:prefs on ready");
  assert.deepEqual(
    { ...readyPrefs.payload },
    { enabled: true, sfxEnabled: false, volume: 0.55, opacity: 0.85, scale: 1.1, leftPct: 42, topPct: 16 }
  );

  const notifyEmit = cli.webEmits.find((e) => e.name === "notify");
  assert.ok(notifyEmit);
  assert.equal(notifyEmit.payload.icon, "fw://resources/viccs-ui/icons/spell.png");

  // Unsafe icon URL stripped by normalizeNotification
  cli.registeredExports.notify({
    title: "Teste",
    description: "Sem icone inseguro",
    tone: "inform",
    icon: "javascript:alert(1)"
  });
  const unsafeEmit = cli.webEmits.filter((e) => e.name === "notify").pop();
  assert.equal(unsafeEmit.payload.icon, undefined);

  // Subsequent prefs update emits notify:prefs immediately
  const beforeCount = cli.webEmits.filter((e) => e.name === "notify:prefs").length;
  cli.triggerEvent("viccs:ui:notifications:prefs", { opacity: 0.6, scale: 0.9, leftPct: null, topPct: null });
  const afterEmits = cli.webEmits.filter((e) => e.name === "notify:prefs");
  assert.equal(afterEmits.length, beforeCount + 1);
  assert.deepEqual(
    { ...afterEmits.pop().payload },
    { enabled: true, sfxEnabled: false, volume: 0.55, opacity: 0.6, scale: 0.9, leftPct: null, topPct: null }
  );
});

test("modal progress Aguarde remains intact in index.html", () => {
  const dom = createFakeDom();
  dom.fakeWindow.dispatch("request", {
    id: "p1",
    type: "progress",
    payload: { label: "Canalizando feitiço", duration: 3000, canCancel: false }
  });
  assert.equal(dom.overlayEl.classList.contains("open"), true);
  assert.equal(dom.panelEl.children.some((c) => c.tagName === "H1" && c.textContent === "Aguarde"), true);
});
