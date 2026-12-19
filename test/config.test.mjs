import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_CONFIG,
  PALETTES,
  ACCENTS,
  PRESETS,
  detectHostDark,
  createConfigStore,
} from '../src/core/config.js';
import { buildThemeCss, mountThemeStyles } from '../src/theme/palettes.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    _dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

function createFakeElement(tagName = 'div') {
  const attrs = new Map();
  const classes = new Set();
  const children = [];
  const el = {
    tagName: tagName.toUpperCase(),
    id: '',
    textContent: '',
    parentNode: null,
    children,
    classList: {
      add(...names) {
        names.forEach((n) => classes.add(n));
      },
      remove(...names) {
        names.forEach((n) => classes.delete(n));
      },
      contains(name) {
        return classes.has(name);
      },
    },
    get className() {
      return [...classes].join(' ');
    },
    set className(val) {
      classes.clear();
      String(val || '')
        .split(/\s+/)
        .filter(Boolean)
        .forEach((n) => classes.add(n));
    },
    getAttribute(name) {
      return attrs.has(name) ? attrs.get(name) : null;
    },
    setAttribute(name, value) {
      attrs.set(name, String(value));
    },
    removeAttribute(name) {
      attrs.delete(name);
    },
    hasAttribute(name) {
      return attrs.has(name);
    },
    appendChild(child) {
      child.parentNode = el;
      children.push(child);
      return child;
    },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx >= 0) {
        children.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    },
    remove() {
      if (el.parentNode) {
        el.parentNode.removeChild(el);
      }
    },
  };
  return el;
}

function createFakeDom({
  htmlClass = '',
  bodyClass = '',
  htmlTheme = null,
  bodyTheme = null,
  bodyBg = 'rgba(0, 0, 0, 0)',
  htmlBg = 'rgba(0, 0, 0, 0)',
  prefersDark = false,
} = {}) {
  const documentElement = createFakeElement('html');
  documentElement.className = htmlClass;
  if (htmlTheme !== null) {
    documentElement.setAttribute('data-theme', htmlTheme);
  }
  const head = createFakeElement('head');
  const body = createFakeElement('body');
  body.className = bodyClass;
  if (bodyTheme !== null) {
    body.setAttribute('data-theme', bodyTheme);
  }
  documentElement.appendChild(head);
  documentElement.appendChild(body);

  const doc = {
    documentElement,
    head,
    body,
    createElement(tag) {
      return createFakeElement(tag);
    },
    getElementById(id) {
      const stack = [documentElement];
      while (stack.length) {
        const node = stack.shift();
        if (node.id === id) return node;
        if (node.children) stack.push(...node.children);
      }
      return null;
    },
  };

  const win = {
    getComputedStyle(node) {
      if (node === body) return { backgroundColor: bodyBg };
      if (node === documentElement) return { backgroundColor: htmlBg };
      return { backgroundColor: 'rgba(0, 0, 0, 0)' };
    },
    matchMedia(query) {
      return {
        matches: query.includes('dark') ? Boolean(prefersDark) : !prefersDark,
      };
    },
  };

  return { doc, win };
}

test('DEFAULT_CONFIG matches specification and store returns defensive clones', () => {
  assert.deepEqual(DEFAULT_CONFIG, {
    themeMode: 'auto',
    darkPalette: 'obsidian',
    lightPalette: 'crystal',
    accent: 'default',
    ambientIntensity: 0.85,
    preset: 'full',
    modules: {
      rippleMatrix: true,
      prismRim: true,
      horizonAurora: true,
      contextVial: true,
      crystalSlider: true,
      themeStyles: true,
      whaleCompanions: true,
      homeStage: true,
    },
    vialPosition: { x: null, y: null },
  });

  const store = createConfigStore({ storage: null });
  const snap = store.get();
  assert.deepEqual(snap, DEFAULT_CONFIG);

  // Mutating returned snapshot must not affect store state
  snap.modules.rippleMatrix = false;
  snap.vialPosition.x = 999;
  assert.equal(store.get().modules.rippleMatrix, true);
  assert.equal(store.get().vialPosition.x, null);
});

test('set(), setModule(), subscribe(), and reset() behave accurately', () => {
  const storage = createMemoryStorage();
  const store = createConfigStore({ storage });

  const events = [];
  const unsubscribe = store.subscribe((cfg) => events.push(cfg));

  store.set({
    themeMode: 'dark',
    darkPalette: 'warm',
    accent: 'amber',
    vialPosition: { x: 42 },
  });

  assert.equal(store.get().themeMode, 'dark');
  assert.equal(store.get().darkPalette, 'warm');
  assert.equal(store.get().accent, 'amber');
  assert.deepEqual(store.get().vialPosition, { x: 42, y: null });
  assert.equal(events.length, 1);

  store.setModule('rippleMatrix', false);
  assert.equal(store.get().modules.rippleMatrix, false);
  assert.equal(store.get().modules.prismRim, true);
  assert.equal(events.length, 2);

  store.setModule('whaleCompanions', false);
  store.setModule('homeStage', false);
  assert.equal(store.get().modules.whaleCompanions, false);
  assert.equal(store.get().modules.homeStage, false);
  assert.equal(events.length, 4);

  // Unknown module key is ignored
  store.setModule('nonExistentModule', false);
  assert.equal('nonExistentModule' in store.get().modules, false);

  unsubscribe();
  store.reset();
  assert.deepEqual(store.get(), DEFAULT_CONFIG);
  assert.equal(events.length, 4);
});

test('applyPreset() configures full, focus, and silent presets properly', () => {
  const store = createConfigStore({ storage: null });

  store.applyPreset('focus');
  assert.equal(store.get().preset, 'focus');
  assert.equal(store.get().ambientIntensity, 0.55);
  assert.deepEqual(store.get().modules, {
    rippleMatrix: false,
    prismRim: true,
    horizonAurora: true,
    contextVial: true,
    crystalSlider: true,
    themeStyles: true,
    whaleCompanions: true,
    homeStage: true,
  });

  store.applyPreset('silent');
  assert.equal(store.get().preset, 'silent');
  assert.equal(store.get().ambientIntensity, 0);
  assert.deepEqual(store.get().modules, {
    rippleMatrix: false,
    prismRim: false,
    horizonAurora: false,
    contextVial: false,
    crystalSlider: false,
    themeStyles: true,
    whaleCompanions: false,
    homeStage: true,
  });

  store.applyPreset('full');
  assert.equal(store.get().preset, 'full');
  assert.equal(store.get().ambientIntensity, 0.85);
  assert.deepEqual(store.get().modules, PRESETS.full.modules);

  // Invalid preset name does not corrupt state
  store.applyPreset('turbo-invalid');
  assert.equal(store.get().preset, 'full');
});

test('invalid enum values are rejected and ambientIntensity is clamped to [0, 1]', () => {
  const store = createConfigStore({ storage: null });

  store.set({
    themeMode: 'neon',
    darkPalette: 'midnight',
    lightPalette: 'paper',
    accent: 'ultraviolet',
    preset: 'hyper',
    ambientIntensity: 2.5,
  });

  assert.equal(store.get().themeMode, 'auto');
  assert.equal(store.get().darkPalette, 'obsidian');
  assert.equal(store.get().lightPalette, 'crystal');
  assert.equal(store.get().accent, 'default');
  assert.equal(store.get().preset, 'full');
  assert.equal(store.get().ambientIntensity, 1);

  store.set({ ambientIntensity: -0.75 });
  assert.equal(store.get().ambientIntensity, 0);

  store.set({ ambientIntensity: Number.NaN });
  assert.equal(store.get().ambientIntensity, 0);

  store.set({ ambientIntensity: 0.42, accent: 'iris' });
  assert.equal(store.get().ambientIntensity, 0.42);
  assert.equal(store.get().accent, 'iris');
});

test('storage persistence reloads saved config and safely handles broken/throwing storage', () => {
  const storage = createMemoryStorage();
  const key = 'dsh-obsidian-prism:test';

  const storeA = createConfigStore({ storage, storageKey: key });
  storeA.set({
    themeMode: 'light',
    lightPalette: 'alabaster',
    accent: 'cobalt',
    ambientIntensity: 0.6,
    vialPosition: { x: 120, y: 340 },
  });
  storeA.setModule('horizonAurora', false);

  const storeB = createConfigStore({ storage, storageKey: key });
  assert.equal(storeB.get().themeMode, 'light');
  assert.equal(storeB.get().lightPalette, 'alabaster');
  assert.equal(storeB.get().accent, 'cobalt');
  assert.equal(storeB.get().ambientIntensity, 0.6);
  assert.equal(storeB.get().modules.horizonAurora, false);
  assert.equal(storeB.get().modules.prismRim, true);
  assert.deepEqual(storeB.get().vialPosition, { x: 120, y: 340 });

  // Malformed JSON falls back to defaults without throwing
  const badStorage = createMemoryStorage({ [key]: '{not valid json' });
  const storeC = createConfigStore({ storage: badStorage, storageKey: key });
  assert.deepEqual(storeC.get(), DEFAULT_CONFIG);

  // Storage that throws on get/set must not throw from store methods
  const throwingStorage = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('quota exceeded');
    },
  };
  const storeD = createConfigStore({ storage: throwingStorage, storageKey: key });
  assert.doesNotThrow(() => storeD.set({ accent: 'mono' }));
  assert.equal(storeD.get().accent, 'mono');
});

test('detectHostDark handles classes, data-theme, body background luminance, and matchMedia', () => {
  // Explicit dark class on html
  {
    const { doc, win } = createFakeDom({ htmlClass: 'app dark' });
    assert.equal(detectHostDark(doc, win), true);
  }
  // Explicit light class on body
  {
    const { doc, win } = createFakeDom({ bodyClass: 'light', prefersDark: true });
    assert.equal(detectHostDark(doc, win), false);
  }
  // data-theme attribute
  {
    const { doc, win } = createFakeDom({ htmlTheme: 'dark', prefersDark: false });
    assert.equal(detectHostDark(doc, win), true);
  }
  {
    const { doc, win } = createFakeDom({ bodyTheme: 'light', prefersDark: true });
    assert.equal(detectHostDark(doc, win), false);
  }
  // Computed body background luminance (dark vs light)
  {
    const { doc, win } = createFakeDom({ bodyBg: 'rgb(14, 14, 17)', prefersDark: false });
    assert.equal(detectHostDark(doc, win), true);
  }
  {
    const { doc, win } = createFakeDom({ bodyBg: 'rgb(244, 247, 251)', prefersDark: true });
    assert.equal(detectHostDark(doc, win), false);
  }
  // Transparent body falls back to matchMedia
  {
    const { doc, win } = createFakeDom({ bodyBg: 'rgba(0, 0, 0, 0)', prefersDark: true });
    assert.equal(detectHostDark(doc, win), true);
  }
  {
    const { doc, win } = createFakeDom({ bodyBg: 'rgba(0, 0, 0, 0)', prefersDark: false });
    assert.equal(detectHostDark(doc, win), false);
  }
});

test('getActivePalette() returns complete token sets for all 4 palettes and getAccentTokens() covers all 5 accents', () => {
  const requiredPaletteFields = [
    'sidebar',
    'canvas',
    'surface',
    'ink',
    'isDark',
    'inkRgb',
    'waveRgb',
    'rimStops',
    'accentHex',
    'borderCss',
    'composerBg',
  ];

  const expectedHex = {
    obsidian: { sidebar: '#08090D', canvas: '#101218', surface: '#171A22', ink: '#E8ECF4', isDark: true },
    warm: { sidebar: '#0E0D0C', canvas: '#151413', surface: '#1E1C1A', ink: '#EFECE6', isDark: true },
    crystal: { sidebar: '#E3EBF6', canvas: '#F6F9FD', surface: '#FFFFFF', ink: '#18212F', isDark: false },
    alabaster: { sidebar: '#E6E0D3', canvas: '#F6F3EB', surface: '#FFFDF9', ink: '#26211B', isDark: false },
  };

  for (const [id, exp] of Object.entries(expectedHex)) {
    const pal = PALETTES[id];
    assert.ok(pal, `PALETTES.${id} should exist`);
    for (const field of requiredPaletteFields) {
      assert.ok(pal[field] !== undefined, `PALETTES.${id}.${field} must be defined`);
    }
    assert.equal(pal.sidebar.toUpperCase(), exp.sidebar);
    assert.equal(pal.canvas.toUpperCase(), exp.canvas);
    assert.equal(pal.surface.toUpperCase(), exp.surface);
    assert.equal(pal.ink.toUpperCase(), exp.ink);
    assert.equal(pal.isDark, exp.isDark);
    assert.equal(pal.inkRgb.length, 3);
    assert.equal(pal.waveRgb.length, 3);
    assert.ok(Array.isArray(pal.rimStops) && pal.rimStops.length >= 2);
  }

  const store = createConfigStore({ storage: null });

  store.set({ themeMode: 'dark', darkPalette: 'obsidian' });
  assert.equal(store.resolveDark(), true);
  assert.equal(store.getActivePalette().canvas.toUpperCase(), '#101218');

  store.set({ themeMode: 'dark', darkPalette: 'warm' });
  assert.equal(store.getActivePalette().canvas.toUpperCase(), '#151413');

  store.set({ themeMode: 'light', lightPalette: 'crystal' });
  assert.equal(store.resolveDark(), false);
  assert.equal(store.getActivePalette().canvas.toUpperCase(), '#F6F9FD');

  store.set({ themeMode: 'light', lightPalette: 'alabaster' });
  assert.equal(store.getActivePalette().canvas.toUpperCase(), '#F6F3EB');

  // Verify all 5 accents with shader codes 0..4 and dark/light tokens
  const accentNames = ['default', 'cobalt', 'iris', 'amber', 'mono'];
  accentNames.forEach((name, idx) => {
    assert.ok(ACCENTS[name], `ACCENTS.${name} should exist`);
    assert.equal(ACCENTS[name].code, idx);

    store.set({ themeMode: 'dark', accent: name });
    const darkAccent = store.getAccentTokens();
    assert.equal(darkAccent.code, idx);
    assert.equal(darkAccent.isDark, true);
    assert.ok(Array.isArray(darkAccent.stops) && darkAccent.stops.length >= 2);

    store.set({ themeMode: 'light', accent: name });
    const lightAccent = store.getAccentTokens();
    assert.equal(lightAccent.code, idx);
    assert.equal(lightAccent.isDark, false);
    assert.ok(Array.isArray(lightAccent.stops) && lightAccent.stops.length >= 2);
  });
});

test('buildThemeCss and mountThemeStyles inject, update, toggle off, and cleanly dispose', () => {
  const { doc, win } = createFakeDom({ bodyBg: 'rgb(14, 14, 17)' });
  const store = createConfigStore({ storage: null, doc, win });

  const css = buildThemeCss(store.getActivePalette(), store.getAccentTokens(), store.get());
  assert.ok(css.includes('#08090D') || css.includes('#08090d'));
  assert.ok(css.includes('--dsw-specific-sidebar-fill'));
  assert.ok(css.includes('--dsw-alias-bg-base'));
  assert.ok(css.includes('--dsh-windows-content-radius: 0px'));
  assert.ok(css.includes('border-top-left-radius: 0px !important'));
  assert.ok(css.includes('border-top: 1px solid var(--dsh-prism-border)'));
  assert.ok(css.includes('[data-composer-seat]'));
  assert.ok(css.includes('::selection'));

  const handle = mountThemeStyles(store, { doc });
  const styleEl = doc.getElementById('dsh-obsidian-prism-theme');
  assert.ok(styleEl, 'style element should be injected into document.head');
  assert.equal(styleEl.parentNode, doc.head);
  assert.equal(doc.documentElement.getAttribute('data-dsh-prism-palette'), 'obsidian');
  assert.equal(doc.documentElement.getAttribute('data-dsh-prism-dark'), 'true');
  assert.equal(doc.documentElement.getAttribute('data-dsh-prism-accent'), 'default');

  // Updating config updates attributes and CSS automatically
  store.set({ themeMode: 'light', lightPalette: 'alabaster', accent: 'amber' });
  assert.equal(doc.documentElement.getAttribute('data-dsh-prism-palette'), 'alabaster');
  assert.equal(doc.documentElement.getAttribute('data-dsh-prism-dark'), 'false');
  assert.equal(doc.documentElement.getAttribute('data-dsh-prism-accent'), 'amber');
  assert.ok(styleEl.textContent.toUpperCase().includes('#F6F3EB'));

  // Disabling themeStyles clears applied styles and attributes without breaking subscription
  store.setModule('themeStyles', false);
  assert.equal(doc.getElementById('dsh-obsidian-prism-theme'), null);
  assert.equal(doc.documentElement.hasAttribute('data-dsh-prism-palette'), false);

  // Re-enabling themeStyles re-injects style and attributes
  store.setModule('themeStyles', true);
  assert.ok(doc.getElementById('dsh-obsidian-prism-theme'));
  assert.equal(doc.documentElement.getAttribute('data-dsh-prism-palette'), 'alabaster');

  // Calling dispose() completely cleans up and unsubscribes
  handle.dispose();
  assert.equal(doc.getElementById('dsh-obsidian-prism-theme'), null);
  assert.equal(doc.documentElement.hasAttribute('data-dsh-prism-palette'), false);
  assert.equal(doc.documentElement.hasAttribute('data-dsh-prism-dark'), false);
  assert.equal(doc.documentElement.hasAttribute('data-dsh-prism-accent'), false);

  // Further store updates after dispose() must not re-inject anything
  store.set({ themeMode: 'dark', darkPalette: 'warm' });
  assert.equal(doc.getElementById('dsh-obsidian-prism-theme'), null);
  assert.equal(doc.documentElement.hasAttribute('data-dsh-prism-palette'), false);

  // Double dispose is safe
  assert.doesNotThrow(() => handle.dispose());
});

test('buildThemeCss emits universal stacking-layer rules keeping foreground chrome and non-chat views above z-index:0 canvases', () => {
  const { doc, win } = createFakeDom({ bodyBg: 'rgb(14, 14, 17)' });
  const store = createConfigStore({ storage: null, doc, win });
  const css = buildThemeCss(store.getActivePalette(), store.getAccentTokens(), store.get());

  // Root hero shell must not trap foreground content in an isolated stacking context
  assert.match(
    css,
    /\[class\*="root"\]\[data-phase="hero"\]\s*\{[^}]*isolation:\s*auto\s*!important;/,
    'root hero phase must reset isolation: auto !important',
  );

  // Sidebar elevated to z-index: 2
  assert.match(
    css,
    /\[class\*="SidebarCol"\]\s*\{[^}]*position:\s*relative;[^}]*z-index:\s*2;/,
    'sidebar must be elevated to position: relative; z-index: 2',
  );

  // Conversation header & tab bar elevated to z-index: 2
  assert.match(
    css,
    /\[class\*="header"\],\s*:root\[data-dsh-prism-palette\]\s*\[data-conversation-tabs\]\s*\{[^}]*position:\s*relative;[^}]*z-index:\s*2;/,
    'header and [data-conversation-tabs] must be elevated to position: relative; z-index: 2',
  );

  // Chat content elevated to z-index: 2 with transparent background
  assert.match(
    css,
    /\[data-conversation-content\],\s*:root\[data-dsh-prism-palette\]\s*\[data-conversation-region="chat"\]\s*\{[^}]*position:\s*relative;[^}]*z-index:\s*2;[^}]*background:\s*transparent\s*!important;/,
    '[data-conversation-content] and [data-conversation-region="chat"] must be z-index: 2 and transparent',
  );

  // All non-chat viewArea children and plugin panels elevated to z-index: 2 on opaque canvas
  assert.match(
    css,
    /\[class\*="viewArea"\]\s*>\s*:not\(\[data-conversation-content\]\):not\(\[data-conversation-region="chat"\]\),\s*:root\[data-dsh-prism-palette\]\s*\[data-plugin-panel\]\s*\{[^}]*position:\s*relative;[^}]*z-index:\s*2;[^}]*background-color:\s*var\(--dsh-prism-canvas\);/,
    'non-chat viewArea views and [data-plugin-panel] must be elevated to z-index: 2 with opaque canvas bg',
  );

  // Composer seat must NOT force position: relative (preserves native sticky in active chat)
  assert.equal(
    /\[data-composer-seat\]\s*\{[^}]*position:\s*relative;/.test(css),
    false,
    '[data-composer-seat] must not force position: relative',
  );

  // Home/hero/blank phase keeps [data-composer-seat] transparent at z-index: 2
  assert.match(
    css,
    /\[data-phase="hero"\]\s*\[data-composer-seat\][\s\S]*?\[data-composer-seat\]:has\(\[data-dsh-prism-home-stage="true"\]\)\s*\{[^}]*z-index:\s*2;[^}]*background:\s*transparent\s*!important;/,
    'home/hero/blank [data-composer-seat] must stay transparent at z-index: 2',
  );

  // Active chat [data-composer-seat] uses sticky positioning + ::before linear-blur bottom veil
  assert.match(
    css,
    /\[data-phase="active"\]\s*\[data-composer-seat\],\s*:root\[data-dsh-prism-palette\]\s*\[data-content-phase="active"\]\s*\[data-composer-seat\]\s*\{[^}]*position:\s*sticky;[^}]*bottom:\s*0;[^}]*z-index:\s*9;[^}]*isolation:\s*isolate;[^}]*background:\s*transparent\s*!important;/,
    'active-chat [data-composer-seat] must use sticky bottom: 0; z-index: 9; isolation: isolate',
  );
  assert.match(
    css,
    /\[data-phase="active"\]\s*\[data-composer-seat\]::before,\s*:root\[data-dsh-prism-palette\]\s*\[data-content-phase="active"\]\s*\[data-composer-seat\]::before\s*\{[^}]*inset:\s*-36px 0 0 0;[^}]*z-index:\s*-1;[^}]*pointer-events:\s*none;[^}]*background:\s*linear-gradient\(180deg,\s*transparent 0px,\s*color-mix\(in srgb,\s*var\(--dsh-prism-canvas\) 68%,\s*transparent\) 22px,\s*color-mix\(in srgb,\s*var\(--dsh-prism-canvas\) 92%,\s*transparent\) 46px,\s*var\(--dsh-prism-canvas\) 100%\);[^}]*backdrop-filter:\s*blur\(11px\);[^}]*mask-image:\s*linear-gradient\(180deg,\s*transparent 0px,\s*rgba\(0, 0, 0, 0\.48\) 18px,\s*#000 44px,\s*#000 100%\);/,
    'active-chat [data-composer-seat]::before must use full-width inset: -36px 0 0 0 with vertical linear-blur mask',
  );
  assert.equal(
    /\[data-composer-seat\]::before\s*\{[^}]*mask-composite\s*:/.test(css),
    false,
    'active-chat [data-composer-seat]::before must not use horizontal mask-composite now that horizon-aurora paints above at z-index: 10',
  );

  // Universal non-chat boundary hides composer seat, ambient layers, whales, and halo
  assert.match(
    css,
    /:root\[data-dsh-prism-palette\]\[data-dsh-prism-non-chat-view="true"\]\s*\[data-composer-seat\][\s\S]*?\[data-dsh-prism-composer-halo\]\s*\{[^}]*display:\s*none\s*!important;/,
    'universal non-chat boundary rule must hide composer seat, ambient layers, whales, and halo',
  );

  assert.match(
    css,
    /\[data-composer-card\][^\{]*\{[^}]*position:\s*relative;[^}]*z-index:\s*2;/,
    '[data-composer-card] must be elevated to position: relative; z-index: 2',
  );

  // centerCol / main backdrop block must NOT have z-index: 2 (keeps backdrop behind z-index: 0 canvases)
  const centerColBgMatch = css.match(/:root\[data-dsh-prism-palette\]\s*main,\s*[\s\S]*?\.dsh-canvas\s*\{([^}]*)\}/);
  assert.ok(centerColBgMatch, 'main / centerCol backdrop rule should exist');
  assert.equal(
    /z-index\s*:/.test(centerColBgMatch[1]),
    false,
    'main / centerCol backdrop rule must not set z-index',
  );
});

test('buildThemeCss does not target generic aside elements (keeps DSH session panel absolute docking)', () => {
  const { doc, win } = createFakeDom({ bodyBg: 'rgb(14, 14, 17)' });
  const store = createConfigStore({ storage: null, doc, win });
  const css = buildThemeCss(store.getActivePalette(), store.getAccentTokens(), store.get());

  // DSH 0.3.x renders the docked session panel as <aside data-session-panel>
  // with .panel { position: absolute; top: 12px; right: 8px }. A bare `aside`
  // selector outranks `.panel` and drops the panel into normal flow at the
  // chat's top-left edge; sidebar theme rules must not match generic <aside>.
  assert.equal(
    /(^|[,\s])aside(\s*[,{])/.test(css),
    false,
    'sidebar theme rule must not match generic <aside> elements',
  );
});
