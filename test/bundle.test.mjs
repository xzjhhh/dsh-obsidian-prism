import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import * as hostEntry from '../lib/index.js';
import { buildClientBundle } from '../scripts/build.mjs';
import { createConfigStore } from '../src/core/config.js';
import {
  createReactSettingsSection,
  mountDomSettingsPanel,
} from '../src/ui/settings-panel.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function createMockElement(tagName, ownerDocument) {
  const attrs = new Map();
  const listeners = new Map();
  const children = [];
  const styleProps = new Map();
  const style = {
    setProperty(k, v) {
      styleProps.set(k, String(v));
      this[k] = String(v);
    },
    getPropertyValue(k) {
      return styleProps.get(k) ?? '';
    },
    removeProperty(k) {
      styleProps.delete(k);
      delete this[k];
    },
  };
  const classSet = new Set();

  const el = {
    tagName: String(tagName || 'div').toUpperCase(),
    nodeName: String(tagName || 'div').toUpperCase(),
    ownerDocument,
    parentNode: null,
    children,
    style,
    type: '',
    value: '',
    min: '',
    max: '',
    step: '',
    id: '',
    _textContent: '',
    get textContent() {
      if (children.length === 0) return this._textContent;
      return children.map((c) => c.textContent ?? '').join('');
    },
    set textContent(v) {
      this._textContent = String(v ?? '');
      children.length = 0;
    },
    get className() {
      return [...classSet].join(' ');
    },
    set className(v) {
      classSet.clear();
      for (const token of String(v ?? '').split(/\s+/).filter(Boolean)) {
        classSet.add(token);
      }
    },
    classList: {
      add(...names) {
        for (const n of names) classSet.add(n);
      },
      remove(...names) {
        for (const n of names) classSet.delete(n);
      },
      contains(n) {
        return classSet.has(n);
      },
    },
    get firstChild() {
      return children[0] ?? null;
    },
    appendChild(child) {
      if (child.parentNode && child.parentNode !== el) {
        child.parentNode.removeChild(child);
      }
      child.parentNode = el;
      children.push(child);
      return child;
    },
    insertBefore(child, ref) {
      if (child.parentNode && child.parentNode !== el) {
        child.parentNode.removeChild(child);
      }
      child.parentNode = el;
      const idx = children.indexOf(ref);
      if (idx >= 0) children.splice(idx, 0, child);
      else children.push(child);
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
      if (this.parentNode) {
        this.parentNode.removeChild(this);
      }
    },
    setAttribute(name, val) {
      if (name === 'id') this.id = String(val);
      if (name === 'class') this.className = String(val);
      attrs.set(name, String(val));
    },
    getAttribute(name) {
      if (name === 'id' && this.id) return this.id;
      return attrs.has(name) ? attrs.get(name) : null;
    },
    hasAttribute(name) {
      return attrs.has(name) || (name === 'id' && Boolean(this.id));
    },
    removeAttribute(name) {
      if (name === 'id') this.id = '';
      attrs.delete(name);
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(evt) {
      const set = listeners.get(evt.type);
      if (!set) return true;
      for (const fn of [...set]) {
        fn({ ...evt, target: el, currentTarget: el, stopPropagation() {} });
      }
      return true;
    },
    click() {
      this.dispatchEvent({ type: 'click' });
    },
    getContext() {
      return null;
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, right: 320, bottom: 200, width: 320, height: 200 };
    },
    closest() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
  };

  return el;
}

function createMockDom() {
  const doc = {
    documentElement: null,
    head: null,
    body: null,
    visibilityState: 'visible',
    hidden: false,
    _listeners: new Map(),
    createElement(tag) {
      return createMockElement(tag, doc);
    },
    createTextNode(text) {
      return {
        nodeType: 3,
        parentNode: null,
        textContent: String(text ?? ''),
        remove() {
          this.parentNode?.removeChild(this);
        },
      };
    },
    getElementById(id) {
      const walk = (node) => {
        if (!node) return null;
        if (node.id === id) return node;
        for (const child of node.children ?? []) {
          const hit = walk(child);
          if (hit) return hit;
        }
        return null;
      };
      return walk(doc.head) || walk(doc.body) || walk(doc.documentElement);
    },
    querySelectorAll(selector) {
      const results = [];
      const tokens = selector
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const matches = (node) => {
        for (const tok of tokens) {
          const attrMatch = /^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/.exec(tok);
          if (attrMatch) {
            const [, attrName, attrVal] = attrMatch;
            if (attrVal === undefined) {
              if (node.hasAttribute?.(attrName)) return true;
            } else if (node.getAttribute?.(attrName) === attrVal) {
              return true;
            }
          }
        }
        return false;
      };
      const walk = (node) => {
        if (!node) return;
        if (matches(node)) results.push(node);
        for (const child of node.children ?? []) {
          walk(child);
        }
      };
      walk(doc.head);
      walk(doc.body);
      return results;
    },
    querySelector(selector) {
      return doc.querySelectorAll(selector)[0] ?? null;
    },
    addEventListener(type, fn) {
      if (!doc._listeners.has(type)) doc._listeners.set(type, new Set());
      doc._listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      doc._listeners.get(type)?.delete(fn);
    },
  };

  doc.documentElement = createMockElement('html', doc);
  doc.head = createMockElement('head', doc);
  doc.body = createMockElement('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  return doc;
}

function createMockReact() {
  return {
    createElement(type, props, ...children) {
      return {
        type,
        props: props ?? {},
        children: children.flat(),
      };
    },
    useState(initial) {
      const value = typeof initial === 'function' ? initial() : initial;
      return [value, () => {}];
    },
    useEffect() {},
  };
}

function collectNodes(tree, out = []) {
  if (!tree || typeof tree !== 'object') return out;
  out.push(tree);
  for (const child of tree.children ?? []) {
    collectNodes(child, out);
  }
  return out;
}

test('package.json contains valid DSH bundle manifest with zero runtime dependencies', () => {
  const pkgPath = path.resolve(ROOT_DIR, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

  assert.equal(pkg.name, 'dsh-obsidian-prism');
  assert.equal(pkg.icon, './assets/icon.svg');
  assert.equal(pkg.dsh?.bundle?.patch, './cordis.patch.yml');
  assert.equal(pkg.dsh?.client?.platform, 'web');
  assert.ok(pkg.dsh?.compatibility?.dshReleases, 'dsh.compatibility.dshReleases must be declared');
  assert.equal(pkg.exports?.['./client'], './lib/client.js');
  assert.equal(pkg.exports?.['./locale/*.json'], './locale/*.json');
  assert.equal(pkg.exports?.['./icon'], './assets/icon.svg');
  assert.ok(Array.isArray(pkg.files) && pkg.files.includes('lib') && pkg.files.includes('locale/*.json'));
  assert.equal(Object.keys(pkg.dependencies ?? {}).length, 0);
});

test('DSH plugin package assets (locale/en.json, locale/zh.json, docs/DETAIL*.md, assets/icon.svg, LICENSE, README.md) conform to DSH specification', () => {
  const enPath = path.resolve(ROOT_DIR, 'locale/en.json');
  const zhPath = path.resolve(ROOT_DIR, 'locale/zh.json');
  assert.ok(fs.existsSync(enPath), 'locale/en.json must exist');
  assert.ok(fs.existsSync(zhPath), 'locale/zh.json must exist');

  const en = JSON.parse(fs.readFileSync(enPath, 'utf8'));
  const zh = JSON.parse(fs.readFileSync(zhPath, 'utf8'));
  assert.ok(en.meta?.title && typeof en.meta.title === 'string');
  assert.ok(en.meta?.description && typeof en.meta.description === 'string');
  assert.equal(en.meta?.detail, 'docs/DETAIL.md');
  assert.ok(zh.meta?.title && typeof zh.meta.title === 'string');
  assert.ok(zh.meta?.description && typeof zh.meta.description === 'string');
  assert.equal(zh.meta?.detail, 'docs/DETAIL.zh.md');

  // Verify detail markdown files exist, are within 1 MiB, and contain no raw HTML tags
  for (const relDetail of [en.meta.detail, zh.meta.detail]) {
    const detailPath = path.resolve(ROOT_DIR, relDetail);
    assert.ok(fs.existsSync(detailPath), `${relDetail} must exist`);
    const stat = fs.statSync(detailPath);
    assert.ok(stat.size > 100 && stat.size <= 1024 * 1024, `${relDetail} must be non-empty and <= 1 MiB`);
    const md = fs.readFileSync(detailPath, 'utf8');
    assert.equal(/<(script|style|div|span|iframe|img)\b/i.test(md), false, `${relDetail} must be pure Markdown without raw HTML tags`);
  }

  // Verify self-contained SVG icon exists and is <= 256 KiB
  const iconPath = path.resolve(ROOT_DIR, 'assets/icon.svg');
  assert.ok(fs.existsSync(iconPath), 'assets/icon.svg must exist');
  const iconStat = fs.statSync(iconPath);
  assert.ok(iconStat.size > 100 && iconStat.size <= 256 * 1024, 'assets/icon.svg must be <= 256 KiB');
  const svg = fs.readFileSync(iconPath, 'utf8');
  assert.match(svg, /<svg[\s\S]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"[\s\S]*<\/svg>/);

  // Verify LICENSE and README files exist
  assert.ok(fs.existsSync(path.resolve(ROOT_DIR, 'LICENSE')), 'LICENSE must exist');
  assert.ok(fs.existsSync(path.resolve(ROOT_DIR, 'README.md')), 'README.md must exist');
  assert.ok(fs.existsSync(path.resolve(ROOT_DIR, 'README.zh-CN.md')), 'README.zh-CN.md must exist');
});

test('cordis.patch.yml declares id: dsh-obsidian-prism with no inline comment on id line', () => {
  const patchPath = path.resolve(ROOT_DIR, 'cordis.patch.yml');
  const text = fs.readFileSync(patchPath, 'utf8');
  const lines = text.split(/\r?\n/);
  const idLine = lines.find((line) => /\bid\s*:/.test(line));

  assert.ok(idLine, 'cordis.patch.yml must declare an id: line');
  assert.match(idLine, /^\s*-\s+id:\s+dsh-obsidian-prism\s*$/);
  assert.equal(idLine.includes('#'), false, 'id: line must not have an inline comment');
});

test('lib/index.js exports name and apply()', () => {
  assert.equal(hostEntry.name, 'dsh-obsidian-prism');
  assert.equal(typeof hostEntry.apply, 'function');
  assert.doesNotThrow(() => hostEntry.apply());
});

test('scripts/build.mjs produces syntax-valid lib/client.js', () => {
  const result = buildClientBundle({ rootDir: ROOT_DIR, verify: true });
  assert.ok(fs.existsSync(result.outPath), 'lib/client.js must exist');
  assert.ok(result.bytes > 1024, 'lib/client.js must be non-empty');
  assert.equal(result.modules, 12);

  assert.doesNotThrow(() => {
    execFileSync(process.execPath, ['--check', result.outPath], { stdio: 'pipe' });
  });
});

test('lib/client.js registers via window.__ModuleLoader__ and cleans up on ctx.effect dispose', () => {
  const clientPath = path.resolve(ROOT_DIR, 'lib/client.js');
  const bundleCode = fs.readFileSync(clientPath, 'utf8');
  const doc = createMockDom();
  const loaderCalls = [];
  const winListeners = new Map();

  const win = {
    document: doc,
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    __ModuleLoader__: {
      load(payload) {
        loaderCalls.push(payload);
      },
    },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    matchMedia() {
      return {
        matches: true,
        addEventListener() {},
        removeEventListener() {},
      };
    },
    getComputedStyle() {
      return {
        backgroundColor: 'rgb(14, 14, 17)',
        borderTopLeftRadius: '14px',
        position: 'static',
      };
    },
    requestAnimationFrame() {
      return 1;
    },
    cancelAnimationFrame() {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  };

  const sandbox = {
    window: win,
    document: doc,
    globalThis: null,
    console,
    performance,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Float32Array,
    Uint8Array,
    Uint32Array,
    Int32Array,
    Math,
    Date,
    Object,
    Array,
    Map,
    Set,
    WeakSet,
    WeakMap,
    Number,
    String,
    Boolean,
    JSON,
    RegExp,
    Error,
    TypeError,
  };
  sandbox.globalThis = sandbox;
  sandbox.self = win;

  vm.runInNewContext(bundleCode, sandbox, { filename: 'lib/client.js' });

  // Global standalone API exposed for preview.html
  assert.ok(sandbox.__DSH_OBSIDIAN_PRISM__, '__DSH_OBSIDIAN_PRISM__ must be attached');
  assert.equal(typeof sandbox.__DSH_OBSIDIAN_PRISM__.createPrismRuntime, 'function');
  assert.equal(typeof sandbox.__DSH_OBSIDIAN_PRISM__.mountDomSettingsPanel, 'function');
  assert.ok(sandbox.__DSH_OBSIDIAN_PRISM__.PALETTES.obsidian);
  assert.ok(sandbox.__DSH_OBSIDIAN_PRISM__.ACCENTS.default);
  assert.ok(sandbox.__DSH_OBSIDIAN_PRISM__.PRESETS.full);

  // Native DSH __ModuleLoader__ registration
  assert.equal(loaderCalls.length, 1);
  assert.equal(loaderCalls[0].id, 'dsh-obsidian-prism');
  assert.equal(typeof loaderCalls[0].factory, 'function');

  const mockReact = createMockReact();
  const pluginMod = loaderCalls[0].factory((id) => {
    if (id === 'react') return mockReact;
    return null;
  });

  assert.equal(pluginMod.name, 'dsh-obsidian-prism');
  assert.deepEqual(Array.from(pluginMod.inject), ['slots']);
  assert.equal(typeof pluginMod.apply, 'function');

  const registeredSlots = [];
  const effectDisposers = [];

  const mockCtx = {
    effect(fn) {
      const disposer = fn();
      if (typeof disposer === 'function') effectDisposers.push(disposer);
    },
    slots: {
      inject(slotName, factoryFn) {
        factoryFn();
      },
      register(descriptor, component) {
        registeredSlots.push({ descriptor, component });
      },
    },
  };

  pluginMod.apply(mockCtx);

  assert.equal(effectDisposers.length, 1, 'ctx.effect must register runtime disposer');
  assert.equal(registeredSlots.length, 2, 'must register both settings.section and plugins.bundle.config');

  const settingsSlot = registeredSlots.find((s) => s.descriptor.name === 'settings.section');
  const bundleConfigSlot = registeredSlots.find((s) => s.descriptor.name === 'plugins.bundle.config');

  assert.ok(settingsSlot, 'settings.section slot must be registered');
  assert.equal(settingsSlot.descriptor.id, 'obsidian-prism');
  assert.equal(settingsSlot.descriptor.order, 40);
  assert.equal(settingsSlot.descriptor.label(), '黑曜棱镜 · 光学');

  assert.ok(bundleConfigSlot, 'plugins.bundle.config slot must be registered');
  assert.equal(bundleConfigSlot.descriptor.key, 'dsh-obsidian-prism');

  // Render React SettingsSection using pure React.createElement
  const rendered = settingsSlot.component();
  const nodes = collectNodes(rendered);
  assert.ok(nodes.some((n) => n.props?.['data-setting'] === 'themeMode' && n.props?.['data-value'] === 'auto'));
  assert.ok(nodes.some((n) => n.props?.['data-setting'] === 'darkPalette' && n.props?.['data-value'] === 'obsidian'));
  assert.ok(nodes.some((n) => n.props?.['data-setting'] === 'lightPalette' && n.props?.['data-value'] === 'crystal'));
  assert.ok(nodes.some((n) => n.props?.['data-setting'] === 'accent' && n.props?.['data-value'] === 'mono'));
  assert.ok(nodes.some((n) => n.props?.['data-setting'] === 'preset' && n.props?.['data-value'] === 'silent'));
  assert.ok(nodes.some((n) => n.props?.['data-module-toggle'] === 'rippleMatrix'));
  assert.ok(nodes.some((n) => n.props?.['data-module-toggle'] === 'whaleCompanions'));
  assert.ok(nodes.some((n) => n.props?.['data-module-toggle'] === 'homeStage'));
  assert.ok(nodes.some((n) => n.props?.['data-module-toggle'] === 'themeStyles'));
  assert.ok(nodes.some((n) => n.props?.['data-prism-reset'] === 'true'));

  // Verify injected DOM nodes exist before disposal
  assert.ok(doc.head.children.length > 0, 'theme/engine styles should be mounted');
  assert.ok(doc.body.children.length > 0, 'engine layers/vial should be mounted');
  assert.ok(doc.getElementById('dsh-obsidian-prism-home-stage'), 'homeStage style should be mounted');
  assert.ok(
    doc.querySelector('[data-dsh-whale-companions="stage"]'),
    'whaleCompanions stage should be mounted',
  );

  // Run ctx.effect disposer -> verify 100% clean teardown
  for (const dispose of effectDisposers) {
    dispose();
  }

  assert.equal(doc.head.children.length, 0, 'all injected <style> elements must be removed on dispose');
  assert.equal(doc.body.children.length, 0, 'all injected DOM nodes/canvases must be removed on dispose');
  assert.equal(doc.documentElement.hasAttribute('data-dsh-prism-palette'), false);

  // Verify createPrismRuntime registers homeStage & whaleCompanions + helpers + clean dispose
  const runtime = sandbox.__DSH_OBSIDIAN_PRISM__.createPrismRuntime({ doc, win });
  assert.ok(runtime.engines.homeStage, 'runtime must register homeStage engine');
  assert.ok(runtime.engines.whaleCompanions, 'runtime must register whaleCompanions engine');
  assert.equal(Object.keys(runtime.engines)[0], 'homeStage', 'homeStage must mount first');
  assert.equal(typeof runtime.pokeCompanion, 'function');
  assert.equal(typeof runtime.triggerRainbow, 'function');

  const stats = runtime.getEngineStats();
  assert.ok(stats.homeStage, 'getEngineStats() must include homeStage');
  assert.ok(stats.whaleCompanions, 'getEngineStats() must include whaleCompanions');
  assert.equal(stats.whaleCompanions.companionCount, 4);

  assert.doesNotThrow(() => runtime.pokeCompanion('whale-chan'));
  assert.doesNotThrow(() => runtime.triggerRainbow());
  assert.ok(runtime.getEngineStats().whaleCompanions.rainbowTimer > 0);

  runtime.dispose();
  assert.equal(doc.head.children.length, 0, 'runtime.dispose() removes all injected <style> elements');
  assert.equal(doc.body.children.length, 0, 'runtime.dispose() removes all injected DOM nodes');
});

test('mountDomSettingsPanel renders controls, mutates configStore, and disposes cleanly', () => {
  const doc = createMockDom();
  const container = doc.createElement('div');
  doc.body.appendChild(container);

  const store = createConfigStore({ doc, win: null, storage: null });
  const panel = mountDomSettingsPanel(container, store, () => ({
    summary: { backend: 'webgl2', fps: 0, sleeping: true, activeCount: 0 },
  }));

  const findAll = (pred) => {
    const hits = [];
    const walk = (n) => {
      if (pred(n)) hits.push(n);
      for (const c of n.children ?? []) walk(c);
    };
    walk(container);
    return hits;
  };

  // Switch themeMode to dark
  const darkBtn = findAll((n) => n.getAttribute?.('data-setting') === 'themeMode' && n.getAttribute?.('data-value') === 'dark')[0];
  assert.ok(darkBtn);
  darkBtn.click();
  assert.equal(store.get().themeMode, 'dark');

  // Switch accent to iris
  const irisBtn = findAll((n) => n.getAttribute?.('data-setting') === 'accent' && n.getAttribute?.('data-value') === 'iris')[0];
  assert.ok(irisBtn);
  irisBtn.click();
  assert.equal(store.get().accent, 'iris');

  // Toggle rippleMatrix off
  const rippleToggle = findAll((n) => n.getAttribute?.('data-module-toggle') === 'rippleMatrix')[0];
  assert.ok(rippleToggle);
  rippleToggle.click();
  assert.equal(store.get().modules.rippleMatrix, false);

  // Status chips display backend and 0fps sleep
  const backendChip = findAll((n) => n.getAttribute?.('data-status-backend') === 'true')[0];
  const fpsChip = findAll((n) => n.getAttribute?.('data-status-fps') === 'true')[0];
  assert.equal(backendChip.textContent, 'WebGL2');
  assert.match(fpsChip.textContent, /0fps/);

  // Reset restores defaults
  const resetBtn = findAll((n) => n.getAttribute?.('data-prism-reset') === 'true')[0];
  assert.ok(resetBtn);
  resetBtn.click();
  assert.equal(store.get().themeMode, 'auto');
  assert.equal(store.get().accent, 'default');
  assert.equal(store.get().modules.rippleMatrix, true);

  // Dispose removes panel DOM
  panel.dispose();
  assert.equal(container.children.length, 0);
});

test('createReactSettingsSection validates React input', () => {
  const store = createConfigStore({ doc: null, win: null, storage: null });
  assert.throws(() => createReactSettingsSection(null, store), TypeError);
});

test('preview.html wires lib/client.js and all DeepSeek Harness optical anchors', () => {
  const previewPath = path.resolve(ROOT_DIR, 'preview.html');
  const html = fs.readFileSync(previewPath, 'utf8');

  assert.match(html, /<script\s+src="\.\/lib\/client\.js"><\/script>/);
  assert.match(html, /__DSH_OBSIDIAN_PRISM__/);
  assert.match(html, /createPrismRuntime/);
  assert.match(html, /mountDomSettingsPanel/);
  assert.match(html, /data-sidebar/);
  assert.match(html, /data-conversation-content/);
  assert.match(html, /data-conversation-scroll/);
  assert.match(html, /data-composer-seat/);
  assert.match(html, /data-composer-card/);
  assert.match(html, /data-prism-rim/);
  assert.match(html, /data-prism-crystal/);
  assert.match(html, /data-prism-effort/);
  assert.match(html, /data-effort-selector/);
  assert.match(html, /探索未至之境/);
  assert.match(html, /预览版/);
  assert.match(html, /triggerRainbow/);
});
