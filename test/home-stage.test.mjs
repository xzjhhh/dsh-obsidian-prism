import test from 'node:test';
import assert from 'node:assert/strict';

import { createConfigStore } from '../src/core/config.js';
import {
  HOME_STAGE_STYLE_ID,
  HERO_CYBER_DOT_INTERVAL_MS,
  HERO_CYBER_DOT_COUNT,
  HERO_DATAMOSH_SEED,
  findHomeHeroElement,
  findComposerCard,
  findComposerContainer,
  buildHomeStageCss,
  mountHomeStage,
} from '../src/engines/home-stage.js';
import { mountDomSettingsPanel } from '../src/ui/settings-panel.js';

function createFakeElement(tagName = 'div', opts = {}) {
  const attrs = new Map();
  const classes = new Set();
  const children = [];
  const listeners = new Map();
  let rect = opts.rect ? { ...opts.rect } : null;
  let ownText = opts.text ?? '';

  const style = {};
  const el = {
    tagName: tagName.toUpperCase(),
    id: opts.id ?? '',
    hidden: Boolean(opts.hidden),
    ownerDocument: opts.ownerDocument ?? null,
    parentNode: null,
    children,
    style,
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
    get textContent() {
      if (children.length === 0) return ownText;
      return ownText + children.map((c) => c.textContent).join(' ');
    },
    set textContent(val) {
      ownText = String(val ?? '');
      children.length = 0;
    },
    getAttribute(name) {
      if (name === 'class') return el.className;
      if (name === 'id') return el.id || null;
      return attrs.has(name) ? attrs.get(name) : null;
    },
    setAttribute(name, value) {
      if (name === 'class') {
        el.className = value;
        return;
      }
      if (name === 'id') {
        el.id = String(value);
        return;
      }
      attrs.set(name, String(value));
    },
    removeAttribute(name) {
      attrs.delete(name);
    },
    hasAttribute(name) {
      return attrs.has(name);
    },
    appendChild(child) {
      if (child.parentNode && child.parentNode !== el) {
        child.parentNode.removeChild(child);
      }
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
    contains(target) {
      if (!target) return false;
      if (target === el) return true;
      let cur = target.parentNode;
      while (cur) {
        if (cur === el) return true;
        cur = cur.parentNode;
      }
      return false;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    click() {
      for (const fn of [...(listeners.get('click') ?? [])]) {
        fn({ target: el, currentTarget: el, preventDefault() {} });
      }
    },
    dispatch(type, evt = {}) {
      for (const fn of [...(listeners.get(type) ?? [])]) {
        fn({ target: el, currentTarget: el, ...evt });
      }
    },
    getBoundingClientRect() {
      if (!rect) {
        return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
      }
      return {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        right: rect.right ?? rect.left + rect.width,
        bottom: rect.bottom ?? rect.top + rect.height,
      };
    },
    _setRect(nextRect) {
      rect = nextRect ? { ...nextRect } : null;
    },
  };

  if (opts.className) {
    el.className = opts.className;
  }
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) {
      el.setAttribute(k, v);
    }
  }
  return el;
}

function createFakeEnv() {
  const documentElement = createFakeElement('html');
  const head = createFakeElement('head');
  const body = createFakeElement('body');
  documentElement.appendChild(head);
  documentElement.appendChild(body);

  const winListeners = new Map();
  const resizeObservers = [];
  const mutationObservers = [];
  let intervalId = 0;
  const activeIntervals = new Map();

  class FakeResizeObserver {
    constructor(cb) {
      this._cb = cb;
      this.observed = new Set();
      this.disconnected = false;
      resizeObservers.push(this);
    }
    observe(target) {
      this.observed.add(target);
    }
    unobserve(target) {
      this.observed.delete(target);
    }
    disconnect() {
      this.disconnected = true;
      this.observed.clear();
    }
    _trigger(targets) {
      if (this.disconnected) return;
      this._cb(targets.map((target) => ({ target })));
    }
  }

  class FakeMutationObserver {
    constructor(cb) {
      this._cb = cb;
      this.disconnected = false;
      mutationObservers.push(this);
    }
    observe(target, options) {
      this.target = target;
      this.options = options;
    }
    disconnect() {
      this.disconnected = true;
    }
    _trigger(records = [{ type: 'childList', target: body }]) {
      if (this.disconnected) return;
      this._cb(records);
    }
  }

  function findById(root, id) {
    const stack = [root];
    while (stack.length > 0) {
      const node = stack.shift();
      if (node.id === id) return node;
      stack.push(...node.children);
    }
    return null;
  }

  function findAll(root, predicate) {
    const out = [];
    const stack = [root];
    while (stack.length > 0) {
      const node = stack.shift();
      if (predicate(node)) out.push(node);
      stack.push(...node.children);
    }
    return out;
  }

  const win = {
    ResizeObserver: FakeResizeObserver,
    MutationObserver: FakeMutationObserver,
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    getComputedStyle(el) {
      return {
        display: el.style?.display || '',
        visibility: el.style?.visibility || '',
        backgroundColor: 'rgb(244, 247, 251)',
      };
    },
    matchMedia() {
      return { matches: false };
    },
    setInterval(cb, delay) {
      const id = ++intervalId;
      activeIntervals.set(id, { cb, delay });
      return id;
    },
    clearInterval(id) {
      activeIntervals.delete(id);
    },
  };

  const doc = {
    documentElement,
    head,
    body,
    defaultView: win,
    createElement(tag) {
      return createFakeElement(tag, { ownerDocument: doc });
    },
    createTextNode(text) {
      return createFakeElement('#text', { text: String(text ?? ''), ownerDocument: doc });
    },
    getElementById(id) {
      return findById(documentElement, id);
    },
  };
  documentElement.ownerDocument = doc;
  head.ownerDocument = doc;
  body.ownerDocument = doc;

  return {
    doc,
    win,
    findAll: (pred) => findAll(documentElement, pred),
    winListeners,
    resizeObservers,
    mutationObservers,
    getIntervals: () => [...activeIntervals.entries()].map(([id, entry]) => ({ id, delay: entry.delay })),
    fireIntervals: () => {
      for (const entry of [...activeIntervals.values()]) {
        entry.cb();
      }
    },
  };
}

function buildHomeDom(env, { groupedToolbar = false } = {}) {
  const { body } = env.doc;

  // Sidebar with its own whale logo and buttons (must be ignored)
  const sidebar = createFakeElement('aside', { attrs: { 'data-sidebar': 'true' } });
  const sidebarSvg = createFakeElement('svg', { className: 'brand-whale' });
  const sidebarText = createFakeElement('span', { text: '默认工作区' });
  sidebar.appendChild(sidebarSvg);
  sidebar.appendChild(sidebarText);
  body.appendChild(sidebar);

  // Main workspace
  const main = createFakeElement('main', {
    attrs: { 'data-workspace': 'true', 'data-chat-canvas': 'true' },
  });
  const stage = createFakeElement('div', { className: 'workspace-inner' });

  // Hero block (whale svg + 探索未至之境 + 预览版)
  const heroBlock = createFakeElement('div', {
    className: 'hero-block',
    rect: { left: 420, top: 140, width: 320, height: 84 },
  });
  const heroWhale = createFakeElement('svg', { className: 'hero-whale' });
  const heroTitleRow = createFakeElement('div', { className: 'hero-title-row' });
  const heroTitle = createFakeElement('h1', { className: 'hero-title', text: '探索未至之境' });
  const heroBadge = createFakeElement('span', { className: 'hero-preview-badge', text: '预览版' });
  heroTitleRow.appendChild(heroTitle);
  heroTitleRow.appendChild(heroBadge);
  heroBlock.appendChild(heroWhale);
  heroBlock.appendChild(heroTitleRow);
  stage.appendChild(heroBlock);

  // Meta toolbar row (`默认工作区` / `标准模式`)
  const metaRow = createFakeElement('div', { className: 'composer-meta-row' });
  metaRow.appendChild(createFakeElement('button', { text: '默认工作区 ▾' }));
  metaRow.appendChild(createFakeElement('button', { text: '标准模式 ▾' }));

  // Composer card
  const composerCard = createFakeElement('div', {
    className: 'composer-card',
    attrs: { 'data-composer-seat': 'true' },
    rect: { left: 260, top: 610, width: 680, height: 128 },
  });
  const textarea = createFakeElement('textarea');
  const sendBtn = createFakeElement('button', { text: '↑' });
  composerCard.appendChild(textarea);
  composerCard.appendChild(sendBtn);

  let composerDock;
  if (groupedToolbar) {
    composerDock = createFakeElement('div', { className: 'composer-assembly' });
    composerDock.appendChild(metaRow);
    composerDock.appendChild(composerCard);
    stage.appendChild(composerDock);
  } else {
    composerDock = createFakeElement('div', { className: 'composer-wrap' });
    composerDock.appendChild(composerCard);
    stage.appendChild(metaRow);
    stage.appendChild(composerDock);
  }

  main.appendChild(stage);
  body.appendChild(main);

  return { sidebar, main, stage, heroBlock, heroTitle, metaRow, composerDock, composerCard, textarea };
}

test('findHomeHeroElement and findComposerContainer identify hero vs composer without confusion', () => {
  // Case 1: ungrouped sibling meta row (preview.html layout)
  {
    const env = createFakeEnv();
    const dom = buildHomeDom(env, { groupedToolbar: false });

    const hero = findHomeHeroElement(env.doc, dom.main);
    const composer = findComposerContainer(env.doc, dom.main);

    assert.equal(hero, dom.heroBlock, 'hero should group whale icon + 探索未至之境 + 预览版');
    assert.equal(hero.contains(dom.composerCard), false, 'hero must never swallow composer');
    assert.equal(composer, dom.composerCard, 'composer container should locate [data-composer-seat]');
    assert.equal(composer.contains(dom.heroBlock), false, 'composer must never swallow hero');
  }

  // Case 2: grouped assembly wrapping toolbar + composer card
  {
    const env = createFakeEnv();
    const dom = buildHomeDom(env, { groupedToolbar: true });

    const hero = findHomeHeroElement(env.doc, dom.main);
    const composer = findComposerContainer(env.doc, dom.main);

    assert.equal(hero, dom.heroBlock);
    assert.equal(composer, dom.composerDock, 'grouped toolbar + composer should return assembly block');
    assert.equal(composer.contains(dom.heroBlock), false);
  }

  // Case 3: textarea fallback without [data-composer-seat]
  {
    const env = createFakeEnv();
    const dom = buildHomeDom(env, { groupedToolbar: false });
    dom.composerCard.removeAttribute('data-composer-seat');
    dom.composerCard.className = 'input-shell';

    const composer = findComposerContainer(env.doc, dom.main);
    assert.equal(composer, dom.composerCard, 'should identify composer card wrapping textarea + button');
  }
});

test('mountHomeStage applies layout attributes, hero veil CSS, blurred composer halo, and caches rects via ResizeObserver', () => {
  const env = createFakeEnv();
  const dom = buildHomeDom(env, { groupedToolbar: false });
  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });
  store.set({ themeMode: 'light', lightPalette: 'crystal', accent: 'default', ambientIntensity: 0.85 });

  const handle = mountHomeStage(store, { doc: env.doc, win: env.win });

  // Layout attributes applied cleanly
  assert.equal(dom.stage.getAttribute('data-dsh-prism-home-stage'), 'true');
  assert.equal(dom.heroBlock.getAttribute('data-dsh-prism-hero'), 'true');
  assert.equal(dom.heroBlock.getAttribute('data-glitch-text'), '探索未至之境');
  assert.equal(dom.composerDock.getAttribute('data-dsh-prism-composer-dock'), 'true');
  assert.equal(dom.metaRow.getAttribute('data-dsh-prism-composer-meta'), 'true');
  assert.equal(dom.composerCard.getAttribute('data-dsh-prism-composer-elevated'), 'true');

  // Injected stylesheet has stage flex column, blurred edge-wisp text-shadow on hero title (zero rectangular box), clean whale/badge backing, whale swimming, Figure 1 RGB-Offset + Scanline + VHS + Seed-512 Datamosh blocks on hover (~2s cadence), and blurred multi-color halo
  const styleEl = env.doc.getElementById(HOME_STAGE_STYLE_ID);
  assert.ok(styleEl, 'style element should be injected into document.head');
  assert.equal(styleEl.parentNode, env.doc.head);
  assert.match(styleEl.textContent, /align-items:\s*stretch !important/);
  assert.match(styleEl.textContent, /justify-content:\s*flex-start !important/);
  assert.match(styleEl.textContent, /padding-top:\s*clamp\(72px,\s*18vh,\s*185px\) !important/);
  assert.match(styleEl.textContent, /margin-bottom:\s*auto !important/);
  assert.match(styleEl.textContent, /\[data-dsh-prism-hero="true"\]/);
  assert.match(styleEl.textContent, /padding:\s*2px 10px !important/);
  assert.match(styleEl.textContent, /backdrop-filter:\s*none !important/);
  assert.match(styleEl.textContent, /text-shadow:\s*0 0 6px rgba\(246,\s*249,\s*253,\s*0\.62\),\s*0 0 16px rgba\(246,\s*249,\s*253,\s*0\.34\),\s*0 0 26px rgba\(246,\s*249,\s*253,\s*0\.34\)/);
  assert.match(styleEl.textContent, /text-shadow:\s*none !important/);
  assert.match(styleEl.textContent, /filter:\s*none !important/);
  assert.match(styleEl.textContent, /\[class\*="fishHitbox"\]/);
  assert.match(styleEl.textContent, /\[class\*="previewBadge"\]/);
  assert.match(styleEl.textContent, /--dsh-prism-hero-veil:\s*var\(--dsh-prism-canvas,\s*rgba\(246,\s*249,\s*253,\s*0\.88\)\)/);
  assert.match(styleEl.textContent, /@keyframes dsh-prism-whale-idle-swim/);
  assert.match(styleEl.textContent, /@keyframes dsh-prism-cyber-dots-cycle/);
  assert.match(styleEl.textContent, /@keyframes dsh-prism-vhs-tracking-sweep/);
  assert.match(styleEl.textContent, /@keyframes dsh-prism-vhs-rgb-pulse/);
  assert.match(styleEl.textContent, /\[data-dsh-prism-glitch-dots="true"\]/);
  assert.match(styleEl.textContent, /\.dsh-prism-cyber-dot/);
  assert.match(styleEl.textContent, /mix-blend-mode:\s*hard-light/);
  assert.match(styleEl.textContent, /hue-rotate\(var\(--dot-hue,\s*90deg\)\)/);
  assert.match(styleEl.textContent, /6000ms steps\(3,\s*end\) infinite/);
  assert.match(styleEl.textContent, /filter:\s*blur\(88px\)/);
  assert.match(styleEl.textContent, /radial-gradient/);
  assert.equal(styleEl.textContent.includes('content: attr(data-glitch-text)'), false, 'must not duplicate text via ::before/::after');

  // Halo mounted with pointer-events: none behind composer card
  const haloNodes = env.findAll((n) => n.getAttribute('data-dsh-prism-composer-halo') === 'true');
  assert.equal(haloNodes.length, 1);
  const halo = haloNodes[0];
  assert.equal(halo.style.pointerEvents, 'none');
  assert.equal(halo.style.zIndex, '0');
  assert.equal(halo.style.display, 'block');
  assert.equal(halo.getAttribute('data-breathing'), 'true');
  assert.equal(halo.style.left, `${260 - 160}px`);
  assert.equal(halo.style.top, `${610 - 85}px`);
  assert.equal(halo.style.width, `${680 + 320}px`);
  assert.equal(halo.style.height, `${128 + 170}px`);

  // Zero pointermove listeners registered
  assert.equal(env.winListeners.has('pointermove'), false, 'must not attach pointermove listener');

  // Cached rects exposed accurately and updated by ResizeObserver
  assert.deepEqual(handle.getComposerRect(), {
    left: 260,
    top: 610,
    width: 680,
    height: 128,
    right: 940,
    bottom: 738,
  });
  assert.deepEqual(handle.getHeroRect(), {
    left: 420,
    top: 140,
    width: 320,
    height: 84,
    right: 740,
    bottom: 224,
  });

  // Simulate ResizeObserver update on composer card
  dom.composerCard._setRect({ left: 240, top: 640, width: 720, height: 140 });
  env.resizeObservers[0]._trigger([dom.composerCard]);
  assert.equal(handle.getComposerRect().width, 720);
  assert.equal(halo.style.width, `${720 + 320}px`);

  // Dark palette switches veil CSS to smoked obsidian/warm backdrop
  store.set({ themeMode: 'dark', darkPalette: 'obsidian', accent: 'amber' });
  assert.match(styleEl.textContent, /rgba\(16,\s*18,\s*24,\s*0\.88\)/);
  assert.match(styleEl.textContent, /251,\s*188,\s*4/); // amber halo lobe

  // Silent preset keeps homeStage layout steady (no violent jump) while hiding/pausing halo
  store.applyPreset('silent');
  assert.equal(dom.stage.getAttribute('data-dsh-prism-home-stage'), 'true');
  assert.equal(halo.style.display, 'none');
  assert.equal(halo.getAttribute('data-breathing'), 'false');

  // Switching back to full re-activates halo
  store.applyPreset('full');
  assert.equal(halo.style.display, 'block');
  assert.equal(halo.getAttribute('data-breathing'), 'true');

  // Stats report healthy active state
  const stats = handle.getStats();
  assert.equal(stats.active, true);
  assert.equal(stats.stageActive, true);
  assert.equal(stats.haloActive, true);
  assert.equal(stats.hasHero, true);
  assert.equal(stats.hasComposer, true);

  handle.dispose();
});

test('mountHomeStage removes home layout overrides when conversation turns appear while preserving composer halo, and cleans up 100% on dispose', () => {
  const env = createFakeEnv();
  const dom = buildHomeDom(env, { groupedToolbar: true });
  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });
  const handle = mountHomeStage(store, { doc: env.doc, win: env.win });

  assert.equal(dom.stage.getAttribute('data-dsh-prism-home-stage'), 'true');
  assert.equal(dom.heroBlock.getAttribute('data-dsh-prism-hero'), 'true');
  assert.equal(dom.composerDock.getAttribute('data-dsh-prism-composer-dock'), 'true');

  const halo = env.findAll((n) => n.getAttribute('data-dsh-prism-composer-halo') === 'true')[0];
  assert.ok(halo);
  assert.equal(halo.style.display, 'block');

  // Conversation turn arrives -> home stage layout attributes must be removed immediately
  const turn = createFakeElement('div', {
    className: 'chat-message',
    attrs: { 'data-message-role': 'user' },
    text: '你好，帮我优化一下布局',
  });
  dom.stage.appendChild(turn);
  handle.refreshLayout();

  assert.equal(dom.stage.hasAttribute('data-dsh-prism-home-stage'), false);
  assert.equal(dom.heroBlock.hasAttribute('data-dsh-prism-hero'), false);
  assert.equal(dom.composerDock.hasAttribute('data-dsh-prism-composer-dock'), false);
  assert.equal(handle.getHeroRect(), null);

  // Composer halo remains active in active chats!
  assert.equal(halo.style.display, 'block');
  assert.ok(handle.getComposerRect());
  assert.equal(handle.getStats().stageActive, false);
  assert.equal(handle.getStats().haloActive, true);

  // Navigating away to Plugins/Settings (remove composer & hero) hides halo too
  dom.stage.removeChild(dom.heroBlock);
  dom.stage.removeChild(dom.composerDock);
  handle.refreshLayout();
  assert.equal(halo.style.display, 'none');
  assert.equal(handle.getComposerRect(), null);
  assert.equal(handle.getStats().active, false);

  // Re-entering Home view restores layout and halo
  dom.stage.removeChild(turn);
  dom.stage.appendChild(dom.heroBlock);
  dom.stage.appendChild(dom.composerDock);
  handle.refreshLayout();
  assert.equal(dom.stage.getAttribute('data-dsh-prism-home-stage'), 'true');
  assert.equal(halo.style.display, 'block');

  // Disabling homeStage module clears layout, style, and hides halo
  store.setModule('homeStage', false);
  assert.equal(dom.stage.hasAttribute('data-dsh-prism-home-stage'), false);
  assert.equal(env.doc.getElementById(HOME_STAGE_STYLE_ID), null);
  assert.equal(halo.style.display, 'none');

  // Re-enabling homeStage restores everything
  store.setModule('homeStage', true);
  assert.equal(dom.stage.getAttribute('data-dsh-prism-home-stage'), 'true');
  assert.ok(env.doc.getElementById(HOME_STAGE_STYLE_ID));
  assert.equal(halo.style.display, 'block');

  // Full cleanup on dispose()
  handle.dispose();
  assert.equal(dom.stage.hasAttribute('data-dsh-prism-home-stage'), false);
  assert.equal(dom.heroBlock.hasAttribute('data-dsh-prism-hero'), false);
  assert.equal(dom.composerDock.hasAttribute('data-dsh-prism-composer-dock'), false);
  assert.equal(dom.composerCard.hasAttribute('data-dsh-prism-composer-elevated'), false);
  assert.equal(env.doc.getElementById(HOME_STAGE_STYLE_ID), null);
  assert.equal(
    env.findAll((n) => n.getAttribute('data-dsh-prism-composer-halo') === 'true').length,
    0,
  );
  assert.equal(env.resizeObservers.every((o) => o.disconnected), true);
  assert.equal(env.mutationObservers.every((o) => o.disconnected), true);
  assert.equal(env.winListeners.get('resize')?.size ?? 0, 0);
  assert.equal(env.winListeners.get('scroll')?.size ?? 0, 0);
  assert.equal(handle.getComposerRect(), null);
  assert.equal(handle.getHeroRect(), null);

  // Post-dispose store mutations must not re-inject anything
  store.set({ themeMode: 'dark', accent: 'iris' });
  assert.equal(env.doc.getElementById(HOME_STAGE_STYLE_ID), null);
  assert.equal(dom.stage.hasAttribute('data-dsh-prism-home-stage'), false);
  assert.doesNotThrow(() => handle.dispose());
});

test('buildHomeStageCss adapts to all 4 palettes and returns empty string when homeStage module is disabled', () => {
  const store = createConfigStore({ storage: null });
  store.set({ themeMode: 'light', lightPalette: 'alabaster' });
  const alabasterCss = buildHomeStageCss(store.getActivePalette(), store.getAccentTokens(), store.get());
  assert.match(alabasterCss, /rgba\(246,\s*243,\s*235,\s*0\.88\)/);

  store.set({ themeMode: 'dark', darkPalette: 'warm' });
  const warmCss = buildHomeStageCss(store.getActivePalette(), store.getAccentTokens(), store.get());
  assert.match(warmCss, /rgba\(21,\s*20,\s*19,\s*0\.88\)/);

  store.setModule('homeStage', false);
  assert.equal(buildHomeStageCss(store.getActivePalette(), store.getAccentTokens(), store.get()), '');
});

test('buildHomeStageCss scopes transparent [data-composer-seat] to home stage only and renders borderless mode bar without clipped capsule shadow', () => {
  const store = createConfigStore({ storage: null });
  store.set({ themeMode: 'light', lightPalette: 'crystal' });
  const lightCss = buildHomeStageCss(store.getActivePalette(), store.getAccentTokens(), store.get());

  // Must NOT unconditionally force [data-composer-seat] transparent across all phases
  assert.equal(
    /(?:^|\n)(?::root\[data-dsh-prism-palette\]\s*)?\[data-composer-seat\]\s*\{/.test(lightCss),
    false,
    'buildHomeStageCss must not unconditionally target [data-composer-seat] across all phases',
  );
  assert.match(
    lightCss,
    /\[data-composer-seat\]:has\(\[data-dsh-prism-home-stage="true"\]\),\s*\[data-composer-seat\]\[data-dsh-prism-home-stage="true"\]\s*\{[^}]*background:\s*transparent\s*!important;/,
    'buildHomeStageCss must scope transparent [data-composer-seat] to home stage',
  );

  // Mode bar container is borderless & transparent
  assert.match(
    lightCss,
    /\[data-dsh-prism-composer-meta="true"\],\s*\[class\*="heroWorkspaceRow"\],\s*\[class\*="workspaceRow"\]\s*\{[^}]*background:\s*transparent\s*!important;[^}]*border:\s*none\s*!important;[^}]*box-shadow:\s*none\s*!important;[^}]*backdrop-filter:\s*none\s*!important;/,
    'mode bar row must be seamless transparent without borders or shadows',
  );

  // Rest-state mode bar buttons are transparent with overflow: visible and text-shadow: none (zero clipped capsule)
  assert.match(
    lightCss,
    /\[class\*="heroWorkspaceRow"\]\s*button[\s\S]*?\{[^}]*background:\s*transparent\s*!important;[^}]*background-color:\s*transparent\s*!important;[^}]*border:\s*1px solid transparent\s*!important;[^}]*box-shadow:\s*none\s*!important;[^}]*border-radius:\s*999px\s*!important;[^}]*overflow:\s*visible\s*!important;[^}]*text-shadow:\s*none\s*!important;/,
    'rest-state mode bar buttons must use overflow: visible !important and text-shadow: none !important (zero clipped capsule)',
  );

  // Hover/expanded state renders soft translucent feathered pill
  assert.match(
    lightCss,
    /\[class\*="heroWorkspaceRow"\]\s*button:hover[\s\S]*?\{[^}]*background:\s*color-mix\(in srgb,\s*var\(--dsh-prism-composer-bg,\s*#FFFFFF\)\s*54%,\s*transparent\)\s*!important;[^}]*backdrop-filter:\s*blur\(8px\);/,
    'hover/expanded mode bar buttons must render soft translucent pill',
  );

  store.set({ themeMode: 'dark', darkPalette: 'obsidian' });
  const darkCss = buildHomeStageCss(store.getActivePalette(), store.getAccentTokens(), store.get());
  assert.match(
    darkCss,
    /var\(--dsh-prism-composer-bg,\s*#151B2B\)\s*54%,\s*transparent/,
    'dark mode hover pill should use dark fallback surface',
  );
});

test('settings panel exposes whaleCompanions and homeStage toggles and updates config store', () => {
  const env = createFakeEnv();
  const container = env.doc.createElement('div');
  env.doc.body.appendChild(container);
  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });

  const panel = mountDomSettingsPanel(container, store, () => ({
    summary: { backend: 'webgl2', fps: 0, sleeping: true },
  }));

  const whaleToggle = env.findAll(
    (n) => n.getAttribute('data-module-toggle') === 'whaleCompanions',
  )[0];
  const homeStageToggle = env.findAll(
    (n) => n.getAttribute('data-module-toggle') === 'homeStage',
  )[0];

  assert.ok(whaleToggle, 'whaleCompanions toggle should exist in settings panel');
  assert.ok(homeStageToggle, 'homeStage toggle should exist in settings panel');
  assert.match(whaleToggle.textContent, /鲸鱼娘像素伙伴/);
  assert.match(homeStageToggle.textContent, /首页布局与柔光/);
  assert.match(container.textContent, /8 \/ 8 已启用/);

  whaleToggle.click();
  assert.equal(store.get().modules.whaleCompanions, false);
  homeStageToggle.click();
  assert.equal(store.get().modules.homeStage, false);
  assert.match(container.textContent, /6 \/ 8 已启用/);

  panel.dispose();
});

test('Real DeepSeek Harness DOM tree regression: plain div sidebar with search input + outer [data-composer-seat] wrapping HeroShell, heroWorkspaceRow, and InputBar > [data-composer-card]', () => {
  const env = createFakeEnv();
  const { body } = env.doc;

  // Outer app shell containing plain <div> left sidebar (no <aside>) and right chat area (no <main>)
  const appShell = createFakeElement('div', { className: 'AppShell_root' });

  // Left sidebar is a plain <div> with a search <input type="text"> and "默认工作区" text
  const leftSidebar = createFakeElement('div', {
    className: 'Sidebar_root',
    rect: { left: 0, top: 36, width: 220, height: 764 },
  });
  const sidebarSearchInput = createFakeElement('input', {
    attrs: { type: 'text', placeholder: '搜索会话' },
    rect: { left: 12, top: 84, width: 196, height: 32 },
  });
  const sidebarWorkspaceLabel = createFakeElement('div', { text: '默认工作区' });
  leftSidebar.appendChild(sidebarSearchInput);
  leftSidebar.appendChild(sidebarWorkspaceLabel);
  appShell.appendChild(leftSidebar);

  // Exact Real DeepSeek Harness conversation DOM hierarchy from app.asar
  const convBody = createFakeElement('div', {
    className: 'an3WzG_body',
    attrs: {
      'data-conversation-content': '',
      'data-conversation-region': 'chat',
      'data-content-phase': 'hero',
    },
    rect: { left: 220, top: 36, width: 1060, height: 764 },
  });
  const scrollBody = createFakeElement('div', {
    className: 'an3WzG_scrollBody',
    attrs: { 'data-conversation-scroll': '' },
    rect: { left: 220, top: 36, width: 1060, height: 764 },
  });
  const composerSeat = createFakeElement('div', {
    className: 'an3WzG_composerSeat',
    attrs: {
      'data-composer-seat': '',
      'data-conversation-region': 'composer',
    },
    rect: { left: 220, top: 36, width: 1060, height: 764 },
  });
  const composerStack = createFakeElement('div', {
    className: 'an3WzG_composerStack an3WzG_composerHero composerStack composerHero',
    rect: { left: 370, top: 120, width: 760, height: 640 },
  });

  // Child 1: HeroShell (WOwLGG_root -> WOwLGG_stack -> WOwLGG_headline + WOwLGG_body)
  const heroRoot = createFakeElement('div', {
    className: 'WOwLGG_root',
    rect: { left: 530, top: 180, width: 440, height: 96 },
  });
  const heroStack = createFakeElement('div', { className: 'WOwLGG_stack' });
  const heroHeadline = createFakeElement('div', {
    className: 'WOwLGG_headline',
    text: '探索未至之境 预览版',
  });
  const heroBody = createFakeElement('div', { className: 'WOwLGG_body' });
  heroStack.appendChild(heroHeadline);
  heroStack.appendChild(heroBody);
  heroRoot.appendChild(heroStack);

  // Child 2: heroWorkspaceRow ("默认工作区" + "标准模式")
  const heroWorkspaceRow = createFakeElement('div', {
    className: 'an3WzG_heroWorkspaceRow',
    rect: { left: 370, top: 568, width: 760, height: 32 },
  });
  heroWorkspaceRow.appendChild(createFakeElement('button', { text: '默认工作区' }));
  heroWorkspaceRow.appendChild(createFakeElement('button', { text: '标准模式' }));

  // Child 3: InputBar wrapper containing the actual rounded composer card [data-composer-card]
  const inputBarRoot = createFakeElement('div', {
    className: 'InputBar_root',
    rect: { left: 370, top: 608, width: 760, height: 132 },
  });
  const inputBarCard = createFakeElement('div', {
    className: 'InputBar_card',
    attrs: { 'data-composer-card': 'true' },
    rect: { left: 370, top: 608, width: 760, height: 132 },
  });
  const lexicalEditor = createFakeElement('div', {
    attrs: { contenteditable: 'true', role: 'textbox' },
  });
  const sendBtn = createFakeElement('button', { text: '↑' });
  inputBarCard.appendChild(lexicalEditor);
  inputBarCard.appendChild(sendBtn);
  inputBarRoot.appendChild(inputBarCard);

  composerStack.appendChild(heroRoot);
  composerStack.appendChild(heroWorkspaceRow);
  composerStack.appendChild(inputBarRoot);
  composerSeat.appendChild(composerStack);
  scrollBody.appendChild(composerSeat);
  convBody.appendChild(scrollBody);
  appShell.appendChild(convBody);
  body.appendChild(appShell);

  // 1. findHomeHeroElement selects compact headline (.WOwLGG_headline) instead of giant full-height .WOwLGG_root
  const detectedHero = findHomeHeroElement(env.doc);
  assert.equal(detectedHero, heroHeadline, 'findHomeHeroElement must select compact WOwLGG_headline without walking up into WOwLGG_stack/WOwLGG_root');

  // 2. findComposerCard selects [data-composer-card] (NOT [data-composer-seat] and NOT sidebar <input>)
  const detectedCard = findComposerCard(env.doc);
  assert.equal(detectedCard, inputBarCard, 'findComposerCard must select [data-composer-card]');
  assert.notEqual(detectedCard, composerSeat, 'findComposerCard must not select outer [data-composer-seat]');
  assert.notEqual(detectedCard, sidebarSearchInput, 'findComposerCard must not select sidebar <input>');

  // Mount homeStage without passing explicit mainScope (just like production DSH)
  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });
  const handle = mountHomeStage(store, { doc: env.doc, win: env.win });

  // 3. stageEl is .composerStack.composerHero inside [data-composer-seat] (NEVER appShell or body!)
  assert.equal(composerStack.getAttribute('data-dsh-prism-home-stage'), 'true');
  assert.equal(appShell.hasAttribute('data-dsh-prism-home-stage'), false, 'outer appShell must NEVER get home-stage attribute');
  assert.equal(body.hasAttribute('data-dsh-prism-home-stage'), false, 'document.body must NEVER get home-stage attribute');
  assert.equal(heroRoot.getAttribute('data-dsh-prism-hero-slot'), 'true', 'direct stage child WOwLGG_root must get data-dsh-prism-hero-slot');
  assert.equal(heroHeadline.getAttribute('data-dsh-prism-hero'), 'true');
  assert.equal(heroRoot.hasAttribute('data-dsh-prism-hero'), false, 'giant WOwLGG_root must not get data-dsh-prism-hero');
  assert.equal(heroWorkspaceRow.getAttribute('data-dsh-prism-composer-meta'), 'true');
  assert.equal(inputBarRoot.getAttribute('data-dsh-prism-composer-dock'), 'true');
  assert.equal(inputBarCard.getAttribute('data-dsh-prism-composer-elevated'), 'true');

  // 4. getComposerRect() matches [data-composer-card]'s rect (not [data-composer-seat])
  assert.deepEqual(handle.getComposerRect(), {
    left: 370,
    top: 608,
    width: 760,
    height: 132,
    right: 1130,
    bottom: 740,
  });

  handle.dispose();
  assert.equal(heroRoot.hasAttribute('data-dsh-prism-hero-slot'), false);
  assert.equal(heroHeadline.hasAttribute('data-dsh-prism-hero'), false);
  assert.equal(heroHeadline.hasAttribute('data-glitch-text'), false);
});

test('mountHomeStage renders Figure 1 Cyberpunk Datamosh / RGB-Offset / Scanline / VHS blocks (Seed 512) on hero hover with 2000ms (2s) update cadence and cleans up on pointerleave and dispose', () => {
  assert.equal(HERO_CYBER_DOT_INTERVAL_MS, 2000, 'cyberpunk datamosh blocks must update on a slow 2000ms (2s) cadence');
  assert.equal(HERO_CYBER_DOT_COUNT, 16);
  assert.equal(HERO_DATAMOSH_SEED, 512, 'datamosh block corruption must use reference seed 512');

  const env = createFakeEnv();
  const dom = buildHomeDom(env, { groupedToolbar: false });
  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });
  const handle = mountHomeStage(store, { doc: env.doc, win: env.win });

  assert.equal(dom.heroBlock.getAttribute('data-dsh-prism-hero'), 'true');
  assert.equal(dom.heroBlock.getAttribute('data-glitch-text'), '探索未至之境');
  assert.equal(dom.heroBlock.hasAttribute('data-dsh-prism-glitch-active'), false);

  // Lightweight rectangular datamosh block container is mounted inside hero with seed 512
  const dotContainers = env.findAll((n) => n.getAttribute('data-dsh-prism-glitch-dots') === 'true');
  assert.equal(dotContainers.length, 1, 'expected exactly one datamosh overlay container inside hero');
  const dotContainer = dotContainers[0];
  assert.equal(dotContainer.parentNode, dom.heroBlock);
  assert.equal(dotContainer.getAttribute('data-datamosh-seed'), '512');
  const dots = env.findAll((n) => n.getAttribute('data-dsh-prism-cyber-dot') === 'true');
  assert.equal(dots.length, HERO_CYBER_DOT_COUNT, 'expected 16 lightweight rectangular datamosh blocks');
  assert.equal(dots[0].getAttribute('data-datamosh-seed'), '512');

  const initialStep = dotContainer.getAttribute('data-dot-step');
  const initialFirstDotLeft = dots[0].style.left;

  // Hover enter activates glitch state, shuffles pixel dots immediately, and schedules 2000ms interval timer
  dom.heroBlock.dispatch('pointerenter');
  assert.equal(dom.heroBlock.getAttribute('data-dsh-prism-glitch-active'), 'true');
  const stepOnEnter = dotContainer.getAttribute('data-dot-step');
  assert.notEqual(stepOnEnter, initialStep, 'pointerenter must advance dot generation');
  assert.notEqual(dots[0].style.left, initialFirstDotLeft, 'pointerenter must relocate small colorful pixel dots');

  const intervals = env.getIntervals();
  assert.equal(intervals.length, 1, 'hovering hero must schedule exactly one 2000ms pixel-dot cadence timer');
  assert.equal(intervals[0].delay, 2000);

  // Firing the 2000ms interval updates the small colorful pixel dots once per 2s beat
  const beforeBeatLeft = dots[0].style.left;
  env.fireIntervals();
  const afterBeatStep = dotContainer.getAttribute('data-dot-step');
  assert.notEqual(afterBeatStep, stepOnEnter, '2000ms beat must advance dot generation');
  assert.notEqual(dots[0].style.left, beforeBeatLeft, '2000ms beat must relocate small colorful pixel dots');

  // Pointer leave stops the 2000ms timer and clears active attribute
  dom.heroBlock.dispatch('pointerleave');
  assert.equal(dom.heroBlock.hasAttribute('data-dsh-prism-glitch-active'), false);
  assert.equal(env.getIntervals().length, 0, 'pointerleave must clear the 2000ms pixel-dot timer');

  handle.dispose();
  assert.equal(dom.heroBlock.hasAttribute('data-dsh-prism-hero'), false);
  assert.equal(dom.heroBlock.hasAttribute('data-glitch-text'), false);
  assert.equal(dom.heroBlock.hasAttribute('data-dsh-prism-glitch-active'), false);
  assert.equal(
    env.findAll((n) => n.getAttribute('data-dsh-prism-glitch-dots') === 'true').length,
    0,
    'dispose must remove pixel-dot overlay container',
  );
});
