import test from 'node:test';
import assert from 'node:assert/strict';

import { createConfigStore } from '../src/core/config.js';
import {
  NON_CHAT_VIEW_ATTR,
  isPluginOrNonChatView,
  syncNonChatViewAttribute,
  clearNonChatViewAttribute,
} from '../src/core/view-guard.js';
import { mountHorizonAurora } from '../src/engines/horizon-aurora.js';
import { mountRippleMatrix } from '../src/engines/ripple-matrix.js';
import { createCompanionRig, mountWhaleCompanions } from '../src/engines/whale-companions.js';

function createMock2DContext() {
  const clearRectCalls = [];
  const fillRectCalls = [];
  return {
    clearRectCalls,
    fillRectCalls,
    imageSmoothingEnabled: true,
    fillStyle: '',
    strokeStyle: '',
    globalAlpha: 1,
    lineWidth: 1,
    font: '12px monospace',
    textAlign: 'center',
    textBaseline: 'middle',
    save() {},
    restore() {},
    setTransform() {},
    translate() {},
    scale() {},
    beginPath() {},
    closePath() {},
    arc() {},
    ellipse() {},
    fill() {},
    stroke() {},
    roundRect() {},
    fillText() {},
    createLinearGradient() {
      return { addColorStop() {} };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    clearRect(x, y, w, h) {
      clearRectCalls.push({ x, y, w, h });
    },
    fillRect(x, y, w, h) {
      fillRectCalls.push({ x, y, w, h });
    },
  };
}

function createTestEnv() {
  const docListeners = new Map();
  const winListeners = new Map();
  const resizeObservers = [];
  const mutationObservers = [];
  let rafSeq = 1;
  const rafQueue = new Map();
  let timerSeq = 1;
  const timers = new Map();
  let nowMs = 1000;

  function makeEl(tag, attrs = {}) {
    const attrMap = new Map(Object.entries(attrs));
    const listeners = new Map();
    const children = [];
    const ctx2d = tag.toLowerCase() === 'canvas' ? createMock2DContext() : null;

    const el = {
      tagName: tag.toUpperCase(),
      style: {},
      children,
      parentNode: null,
      isConnected: true,
      width: 0,
      height: 0,
      textContent: '',
      _rect: { left: 260, top: 620, width: 640, height: 110, right: 900, bottom: 730 },
      _computedStyle: null,
      _ctx2d: ctx2d,
      getAttribute(k) {
        return attrMap.has(k) ? attrMap.get(k) : null;
      },
      setAttribute(k, v) {
        attrMap.set(k, String(v));
      },
      removeAttribute(k) {
        attrMap.delete(k);
      },
      hasAttribute(k) {
        return attrMap.has(k);
      },
      getBoundingClientRect() {
        return { ...el._rect };
      },
      _setRect(next) {
        const merged = { ...el._rect, ...next };
        if (!('right' in next)) merged.right = merged.left + merged.width;
        if (!('bottom' in next)) merged.bottom = merged.top + merged.height;
        el._rect = merged;
      },
      getContext(type) {
        return type === '2d' ? ctx2d : null;
      },
      appendChild(child) {
        child.parentNode = el;
        child.isConnected = true;
        children.push(child);
        return child;
      },
      removeChild(child) {
        const idx = children.indexOf(child);
        if (idx >= 0) {
          children.splice(idx, 1);
          child.parentNode = null;
          child.isConnected = false;
        }
        return child;
      },
      remove() {
        if (el.parentNode) el.parentNode.removeChild(el);
      },
      contains(target) {
        let cur = target;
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
      dispatchEvent(ev) {
        for (const fn of [...(listeners.get(ev.type) ?? [])]) fn(ev);
      },
      matches(selector) {
        return selector.split(',').some((part) => {
          const s = part.trim();
          if (!s) return false;
          // Handle compound attribute selectors like [role="tab"][aria-selected="true"]
          if (s.includes('[')) {
            const firstBracket = s.indexOf('[');
            const tagPart = s.slice(0, firstBracket).trim();
            if (tagPart) {
              if (tagPart.startsWith('.')) {
                const cls = String(el.getAttribute('class') || '').split(/\s+/);
                if (!cls.includes(tagPart.slice(1))) return false;
              } else if (el.tagName.toLowerCase() !== tagPart.toLowerCase()) {
                return false;
              }
            }
            const bracketMatches = s.slice(firstBracket).match(/\[[^\]]+\]/g);
            if (!bracketMatches) return false;
            return bracketMatches.every((bm) => {
              const inner = bm.slice(1, -1);
              if (inner.includes('*=')) {
                const [k, rawV] = inner.split('*=');
                const v = rawV.replace(/^["']|["']$/g, '');
                return String(el.getAttribute(k.trim()) || '').includes(v);
              }
              if (inner.includes('=')) {
                const [k, rawV] = inner.split('=');
                const v = rawV.replace(/^["']|["']$/g, '');
                return el.getAttribute(k.trim()) === v;
              }
              return el.hasAttribute(inner);
            });
          }
          if (s.startsWith('.')) {
            const cls = String(el.getAttribute('class') || '').split(/\s+/);
            return cls.includes(s.slice(1));
          }
          return el.tagName.toLowerCase() === s.toLowerCase();
        });
      },
      closest(selector) {
        let cur = el;
        while (cur) {
          if (cur.matches?.(selector)) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      querySelectorAll(selector) {
        const out = [];
        const walk = (node) => {
          for (const ch of node.children || []) {
            if (ch.matches?.(selector)) out.push(ch);
            walk(ch);
          }
        };
        walk(el);
        return out;
      },
      querySelector(selector) {
        return el.querySelectorAll(selector)[0] ?? null;
      },
    };
    return el;
  }

  const documentElement = makeEl('html');
  const body = makeEl('body');
  documentElement.appendChild(body);

  const doc = {
    hidden: false,
    documentElement,
    body,
    createElement: (tag, attrs) => makeEl(tag, attrs),
    querySelector: (sel) => body.querySelector(sel),
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev) {
      for (const fn of [...(docListeners.get(ev.type) ?? [])]) fn(ev);
    },
  };

  class MockResizeObserver {
    constructor(cb) {
      this.cb = cb;
      this.observed = new Set();
      this.disconnected = false;
      resizeObservers.push(this);
    }
    observe(el) {
      this.observed.add(el);
    }
    unobserve(el) {
      this.observed.delete(el);
    }
    disconnect() {
      this.disconnected = true;
      this.observed.clear();
    }
    trigger(entries = []) {
      this.cb(entries, this);
    }
  }

  class MockMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.options = null;
      this.disconnected = false;
      mutationObservers.push(this);
    }
    observe(_target, options) {
      this.options = options;
    }
    disconnect() {
      this.disconnected = true;
    }
    trigger(records = []) {
      this.cb(records, this);
    }
  }

  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    ResizeObserver: MockResizeObserver,
    MutationObserver: MockMutationObserver,
    performance: { now: () => nowMs },
    getComputedStyle(el) {
      const base = {
        display: el?.style?.display || 'block',
        visibility: el?.style?.visibility || 'visible',
        opacity: el?.style?.opacity ?? '1',
        borderTopLeftRadius: '16px',
        backgroundColor: el?.style?.backgroundColor || 'rgba(18, 22, 32, 0.92)',
      };
      return el?._computedStyle ? { ...base, ...el._computedStyle } : base;
    },
    requestAnimationFrame(cb) {
      const id = rafSeq++;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame(id) {
      rafQueue.delete(id);
    },
    setTimeout(cb, ms) {
      const id = timerSeq++;
      timers.set(id, { cb, ms });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    setInterval(cb, ms) {
      const id = timerSeq++;
      timers.set(id, { cb, ms, interval: true });
      return id;
    },
    clearInterval(id) {
      timers.delete(id);
    },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev) {
      for (const fn of [...(winListeners.get(ev.type) ?? [])]) fn(ev);
    },
  };

  function flushRaf(nextNow = nowMs + 16) {
    nowMs = nextNow;
    const entries = [...rafQueue.entries()];
    rafQueue.clear();
    for (const [, cb] of entries) cb(nowMs);
  }

  function advanceNow(ms) {
    nowMs += ms;
  }

  function countListeners(map) {
    let total = 0;
    for (const set of map.values()) total += set.size;
    return total;
  }

  return {
    doc,
    win,
    body,
    makeEl,
    resizeObservers,
    mutationObservers,
    rafQueue,
    timers,
    flushRaf,
    advanceNow,
    getDocListenerCount: () => countListeners(docListeners),
    getWinListenerCount: () => countListeners(winListeners),
  };
}

// ============================================================================
// 1. isPluginOrNonChatView unit tests
// ============================================================================

test('isPluginOrNonChatView returns false on minimal preview/unit DOM and normal chat view', () => {
  const env = createTestEnv();
  // Minimal DOM (no DSH shell, no plugin panels)
  assert.equal(isPluginOrNonChatView(env.doc, env.win), false);

  // Normal chat view with conversation tabs (对话 active) + chat surface + composer
  const tabs = env.makeEl('div', { 'data-conversation-tabs': 'true' });
  tabs._setRect({ left: 260, top: 36, width: 1020, height: 36 });
  const chatTab = env.makeEl('button', { role: 'tab', 'aria-selected': 'true' });
  chatTab.textContent = '对话';
  const ctxTab = env.makeEl('button', { role: 'tab', 'aria-selected': 'false' });
  ctxTab.textContent = '上下文';
  tabs.appendChild(chatTab);
  tabs.appendChild(ctxTab);

  const chatContent = env.makeEl('div', { 'data-conversation-content': 'true', 'data-conversation-region': 'chat' });
  chatContent._setRect({ left: 260, top: 72, width: 1020, height: 728 });
  const composer = env.makeEl('div', { 'data-composer-card': 'true' });
  composer._setRect({ left: 360, top: 620, width: 680, height: 110 });
  chatContent.appendChild(composer);

  env.body.appendChild(tabs);
  env.body.appendChild(chatContent);

  assert.equal(isPluginOrNonChatView(env.doc, env.win), false);
});

test('isPluginOrNonChatView returns true when switching [data-conversation-tabs] to plugin tab (上下文) or opening [data-plugin-panel]', () => {
  const env = createTestEnv();

  const tabs = env.makeEl('div', { 'data-conversation-tabs': 'true' });
  tabs._setRect({ left: 260, top: 36, width: 1020, height: 36 });
  const chatTab = env.makeEl('button', { role: 'tab', 'aria-selected': 'false' });
  chatTab.textContent = '对话';
  const ctxTab = env.makeEl('button', { role: 'tab', 'aria-selected': 'true' });
  ctxTab.textContent = '上下文';
  tabs.appendChild(chatTab);
  tabs.appendChild(ctxTab);
  env.body.appendChild(tabs);

  // Chat surface unmounted/hidden -> plugin tab is active
  assert.equal(isPluginOrNonChatView(env.doc, env.win), true);

  // Explicit [data-plugin-panel] also returns true even if chat surface is still mounted behind it
  const chatContent = env.makeEl('div', { 'data-conversation-content': 'true' });
  const composer = env.makeEl('div', { 'data-composer-card': 'true' });
  chatContent.appendChild(composer);
  env.body.appendChild(chatContent);
  chatTab.setAttribute('aria-selected', 'true');
  ctxTab.setAttribute('aria-selected', 'false');
  assert.equal(isPluginOrNonChatView(env.doc, env.win), false);

  const pluginPanel = env.makeEl('div', { 'data-plugin-panel': 'billion-context' });
  pluginPanel._setRect({ left: 260, top: 72, width: 1020, height: 728 });
  env.body.appendChild(pluginPanel);
  assert.equal(isPluginOrNonChatView(env.doc, env.win), true);

  // Hiding the plugin panel restores false
  pluginPanel.setAttribute('hidden', '');
  assert.equal(isPluginOrNonChatView(env.doc, env.win), false);
});

test('isPluginOrNonChatView returns true on non-chat tab (轨迹) even when [data-composer-card] remains visible', () => {
  const env = createTestEnv();

  const tabs = env.makeEl('div', { 'data-conversation-tabs': 'true' });
  tabs._setRect({ left: 260, top: 36, width: 1020, height: 36 });
  const chatTab = env.makeEl('button', { role: 'tab', 'aria-selected': 'false' });
  chatTab.textContent = '对话';
  const trajTab = env.makeEl('button', { role: 'tab', 'aria-selected': 'true' });
  trajTab.textContent = '轨迹';
  const ctxTab = env.makeEl('button', { role: 'tab', 'aria-selected': 'false' });
  ctxTab.textContent = '上下文';
  tabs.appendChild(chatTab);
  tabs.appendChild(trajTab);
  tabs.appendChild(ctxTab);

  // Composer stays mounted and visible while 轨迹 tab is active (mirrors real DSH)
  const chatContent = env.makeEl('div', { 'data-conversation-content': 'true', 'data-conversation-region': 'chat' });
  chatContent._setRect({ left: 260, top: 72, width: 1020, height: 728 });
  const composer = env.makeEl('div', { 'data-composer-card': 'true' });
  composer._setRect({ left: 360, top: 620, width: 680, height: 110 });
  chatContent.appendChild(composer);

  env.body.appendChild(tabs);
  env.body.appendChild(chatContent);

  assert.equal(
    isPluginOrNonChatView(env.doc, env.win),
    true,
    'non-chat tab (轨迹) must unconditionally yield even when [data-composer-card] is still visible',
  );

  // Switching back to 对话 restores false
  chatTab.setAttribute('aria-selected', 'true');
  trajTab.setAttribute('aria-selected', 'false');
  assert.equal(isPluginOrNonChatView(env.doc, env.win), false);
});

test('isPluginOrNonChatView returns true on non-chat DSH shell pages and full-panel plugin iframes without composer', () => {
  const env = createTestEnv();
  const centerCol = env.makeEl('div', { class: 'dsh_centerCol' });
  centerCol._setRect({ left: 260, top: 36, width: 1020, height: 764 });
  env.body.appendChild(centerCol);

  // DSH shell without chat surface or hero phrase -> true (e.g. Automations / Schedule / Plugins)
  assert.equal(isPluginOrNonChatView(env.doc, env.win), true);

  // Adding visible hero phrase restores false
  const hero = env.makeEl('h1', { 'data-hero': 'true' });
  hero.textContent = '探索未至之境';
  hero._setRect({ left: 540, top: 280, width: 200, height: 36 });
  centerCol.appendChild(hero);
  assert.equal(isPluginOrNonChatView(env.doc, env.win), false);

  // Full-panel plugin iframe inside centerCol with no composer -> true
  const iframe = env.makeEl('iframe');
  iframe._setRect({ left: 280, top: 80, width: 960, height: 680 });
  centerCol.appendChild(iframe);
  assert.equal(isPluginOrNonChatView(env.doc, env.win), true);
});

// ============================================================================
// 2. Horizon Aurora: plugin tab hiding + composer ResizeObserver refresh
// ============================================================================

test('horizon-aurora hides canvas and sleeps on plugin tab, restores on 对话, and refreshes composer cutout on resize', async () => {
  const env = createTestEnv();

  const tabs = env.makeEl('div', { 'data-conversation-tabs': 'true' });
  tabs._setRect({ left: 260, top: 36, width: 1020, height: 36 });
  const chatTab = env.makeEl('button', { role: 'tab', 'aria-selected': 'true' });
  chatTab.textContent = '对话';
  const ctxTab = env.makeEl('button', { role: 'tab', 'aria-selected': 'false' });
  ctxTab.textContent = '上下文';
  tabs.appendChild(chatTab);
  tabs.appendChild(ctxTab);

  const chatContent = env.makeEl('div', { 'data-conversation-content': 'true' });
  chatContent._setRect({ left: 260, top: 72, width: 1020, height: 728 });
  const composer = env.makeEl('div', { 'data-composer-card': 'true' });
  composer._setRect({ left: 360, top: 640, width: 680, height: 110 });
  chatContent.appendChild(composer);
  env.body.appendChild(tabs);
  env.body.appendChild(chatContent);

  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });
  const aurora = mountHorizonAurora(store, { doc: env.doc, win: env.win });
  const canvas = env.body.children.find((el) => el.getAttribute('data-dsh-prism-layer') === 'horizon-aurora');
  assert.ok(canvas, 'horizon-aurora canvas should mount');
  assert.equal(canvas.style.display, 'block');
  assert.equal(aurora.getStats().hiddenByPluginView, false);

  // Composer must be observed by ResizeObserver
  const ro = env.resizeObservers.find((obs) => obs.observed.has(composer));
  assert.ok(ro, 'horizon-aurora ResizeObserver must observe [data-composer-card]');

  // Grow composer taller (>3 lines) and trigger ResizeObserver -> cutout updates immediately
  const clearBefore = canvas._ctx2d.clearRectCalls.length;
  composer._setRect({ left: 360, top: 560, width: 680, height: 190 });
  ro.trigger([{ target: composer }]);
  assert.ok(canvas._ctx2d.clearRectCalls.length > clearBefore, 'resizing composer should immediately re-render cutout');
  const lastClear = canvas._ctx2d.clearRectCalls[canvas._ctx2d.clearRectCalls.length - 1];
  assert.ok(lastClear.h >= 180, `expected cutout height to reflect expanded composer (~190), got ${lastClear.h}`);

  // Switch to plugin tab (上下文) -> hide chatContent, select ctxTab, fire MutationObserver
  aurora.setActive(true);
  assert.equal(aurora.getStats().sleeping, false);

  const mo = env.mutationObservers[0];
  assert.ok(mo.options.attributeFilter.includes('aria-selected'), 'mutationObserver must watch aria-selected');
  assert.ok(mo.options.attributeFilter.includes('hidden'), 'mutationObserver must watch hidden');

  chatTab.setAttribute('aria-selected', 'false');
  ctxTab.setAttribute('aria-selected', 'true');
  chatContent.setAttribute('hidden', '');
  mo.trigger([{ target: ctxTab }]);
  await Promise.resolve();

  assert.equal(aurora.getStats().hiddenByPluginView, true);
  assert.equal(canvas.style.display, 'none');
  assert.equal(aurora.getStats().sleeping, true);

  // Switch back to 对话 -> restores display and wakes
  chatTab.setAttribute('aria-selected', 'true');
  ctxTab.setAttribute('aria-selected', 'false');
  chatContent.removeAttribute('hidden');
  mo.trigger([{ target: chatTab }]);
  await Promise.resolve();

  assert.equal(aurora.getStats().hiddenByPluginView, false);
  assert.equal(canvas.style.display, 'block');
  assert.equal(aurora.getStats().sleeping, false);

  aurora.dispose();
});

// ============================================================================
// 3. Ripple Matrix: plugin tab hiding + composer ResizeObserver refresh
// ============================================================================

test('ripple-matrix hides canvas on plugin tab, restores on 对话, and observes composer resize', () => {
  const env = createTestEnv();

  const tabs = env.makeEl('div', { 'data-conversation-tabs': 'true' });
  tabs._setRect({ left: 260, top: 36, width: 1020, height: 36 });
  const chatTab = env.makeEl('button', { role: 'tab', 'aria-selected': 'true' });
  chatTab.textContent = '对话';
  const ctxTab = env.makeEl('button', { role: 'tab', 'aria-selected': 'false' });
  ctxTab.textContent = '上下文';
  tabs.appendChild(chatTab);
  tabs.appendChild(ctxTab);

  const chatContent = env.makeEl('div', { 'data-conversation-content': 'true' });
  chatContent._setRect({ left: 260, top: 72, width: 1020, height: 728 });
  const composer = env.makeEl('div', { 'data-composer-card': 'true' });
  composer._setRect({ left: 360, top: 640, width: 680, height: 110 });
  chatContent.appendChild(composer);
  env.body.appendChild(tabs);
  env.body.appendChild(chatContent);

  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });
  const ripple = mountRippleMatrix(store, { doc: env.doc, win: env.win });
  const canvas = env.body.children.find((el) => el.getAttribute('data-dsh-prism-layer') === 'ripple-matrix');
  assert.ok(canvas, 'ripple-matrix canvas should mount');
  assert.equal(canvas.style.display, 'block');
  assert.equal(ripple.getStats().hiddenByPluginView, false);

  // Composer must be observed by ResizeObserver
  const ro = env.resizeObservers.find((obs) => obs.observed.has(composer));
  assert.ok(ro, 'ripple-matrix ResizeObserver must observe [data-composer-card]');

  // MutationObserver watches aria-selected
  const mo = env.mutationObservers[0];
  assert.ok(mo.options.attributeFilter.includes('aria-selected'), 'ripple-matrix mutationObserver must watch aria-selected');

  // Switch to plugin tab -> hides canvas and sleeps
  chatTab.setAttribute('aria-selected', 'false');
  ctxTab.setAttribute('aria-selected', 'true');
  chatContent.setAttribute('hidden', '');
  mo.trigger([{ target: ctxTab }]);

  assert.equal(ripple.getStats().hiddenByPluginView, true);
  assert.equal(canvas.style.display, 'none');
  assert.equal(ripple.getStats().sleeping, true);

  // Switch back to 对话 -> restores canvas
  chatTab.setAttribute('aria-selected', 'true');
  ctxTab.setAttribute('aria-selected', 'false');
  chatContent.removeAttribute('hidden');
  env.advanceNow(200);
  mo.trigger([{ target: chatTab }]);

  assert.equal(ripple.getStats().hiddenByPluginView, false);
  assert.equal(canvas.style.display, 'block');

  ripple.dispose();
});

// ============================================================================
// 4. Whale Companions: obstacle avoidance for dock pills + immediate resize tracking
// ============================================================================

test('createCompanionRig setObstacles keeps grounded companions clear of narrow dock pills', () => {
  const rig = createCompanionRig({ railWidth: 640, seed: 42 });
  // Simulate centered narrow dock pill "● 领域规则内核已激活" spanning [250, 390]
  const obs = { left: 250, right: 390 };
  rig.setObstacles([obs]);

  // Step 10 seconds of autonomous patrol — no grounded companion may overlap [250, 390]
  for (let i = 0; i < 600; i += 1) {
    rig.step(1 / 60);
    for (const c of rig.getCompanions()) {
      if (c.dragging || c.stackParentId !== null) continue;
      const halfW = c.width * 0.5;
      const overlaps = c.x + halfW > obs.left + 1 && c.x - halfW < obs.right - 1;
      assert.equal(
        overlaps,
        false,
        `${c.id} at x=${c.x.toFixed(1)} (halfW=${halfW}) overlapped dock obstacle [${obs.left}, ${obs.right}]`,
      );
    }
  }
});

test('mountWhaleCompanions tracks composer height growth immediately (ResizeObserver, input, tick) and avoids narrow dock pills', () => {
  const env = createTestEnv();

  const seat = env.makeEl('div', { 'data-composer-seat': 'true' });
  seat._setRect({ left: 320, top: 580, width: 640, height: 150 });

  // Transparent full-width dock wrapper containing narrow centered pill "● 领域规则内核已激活"
  const dockWrap = env.makeEl('div', { class: 'conversation-input-dock' });
  dockWrap.style.backgroundColor = 'transparent';
  dockWrap._setRect({ left: 320, top: 584, width: 640, height: 28 });

  const pill = env.makeEl('div', { 'data-skillcore': 'true' });
  pill.textContent = '● 领域规则内核已激活';
  pill.style.backgroundColor = 'rgba(16, 185, 129, 0.14)';
  pill._setRect({ left: 560, top: 586, width: 160, height: 24 });
  dockWrap.appendChild(pill);

  const card = env.makeEl('div', { 'data-composer-card': 'true' });
  card._setRect({ left: 320, top: 616, width: 640, height: 114 });
  const textarea = env.makeEl('textarea');
  card.appendChild(textarea);

  seat.appendChild(dockWrap);
  seat.appendChild(card);
  env.body.appendChild(seat);

  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });
  const handle = mountWhaleCompanions(store, { doc: env.doc, win: env.win });

  const stage = env.body.children.find((el) => el.getAttribute('data-dsh-whale-companions') === 'stage');
  assert.ok(stage, 'stage should mount');

  // Both targetEl (card) and its closest [data-composer-seat] ancestor must be observed
  const ro = env.resizeObservers[0];
  assert.ok(ro.observed.has(card), 'ResizeObserver must observe [data-composer-card]');
  assert.ok(ro.observed.has(seat), 'ResizeObserver must observe [data-composer-seat]');

  // Narrow pill -> stage stays perched on card.top (616), stage.top = 616 - 120 = 496
  assert.equal(stage.style.top, `${616 - 120}px`);

  // Simulate composer growing taller (>3 lines) WITHOUT firing ResizeObserver yet:
  // 1) Typing input event schedules immediate rAF measureTarget()
  card._setRect({ left: 320, top: 536, width: 640, height: 194 });
  pill._setRect({ left: 560, top: 506, width: 160, height: 24 });
  dockWrap._setRect({ left: 320, top: 504, width: 640, height: 28 });
  env.doc.dispatchEvent({ type: 'input', target: textarea });
  env.flushRaf(1032);
  assert.equal(stage.style.top, `${536 - 120}px`, 'input event must immediately sync stage top');

  // 2) Geometry change detected inside tick() even without input/ResizeObserver
  card._setRect({ left: 320, top: 486, width: 640, height: 244 });
  pill._setRect({ left: 560, top: 456, width: 160, height: 24 });
  dockWrap._setRect({ left: 320, top: 454, width: 640, height: 28 });
  env.flushRaf(1048);
  assert.equal(stage.style.top, `${486 - 120}px`, 'tick() geometry check must immediately sync stage top');

  handle.dispose();
  assert.equal(env.getDocListenerCount(), 0, 'dispose must clean up doc listeners including input');
  assert.equal(env.getWinListenerCount(), 0, 'dispose must clean up win listeners');
});

test('mountWhaleCompanions perches rail on top of wide dock panels above composer', () => {
  const env = createTestEnv();

  const seat = env.makeEl('div', { 'data-composer-seat': 'true' });
  seat._setRect({ left: 320, top: 560, width: 640, height: 170 });

  const wideDock = env.makeEl('div', { 'data-plugin': 'dock-bar' });
  wideDock.style.backgroundColor = 'rgba(20, 24, 36, 0.9)';
  wideDock._setRect({ left: 340, top: 576, width: 600, height: 32 });

  const card = env.makeEl('div', { 'data-composer-card': 'true' });
  card._setRect({ left: 320, top: 616, width: 640, height: 114 });

  seat.appendChild(wideDock);
  seat.appendChild(card);
  env.body.appendChild(seat);

  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });
  const handle = mountWhaleCompanions(store, { doc: env.doc, win: env.win });

  const stage = env.body.children.find((el) => el.getAttribute('data-dsh-whale-companions') === 'stage');
  assert.ok(stage);
  assert.equal(
    stage.style.top,
    `${576 - 120}px`,
    'wide dock (>= 58% composer width) must perch companion rail on top of dock.top',
  );

  handle.dispose();
});

test('syncNonChatViewAttribute sets and removes data-dsh-prism-non-chat-view on documentElement and clearNonChatViewAttribute clears it', () => {
  const env = createTestEnv();
  assert.equal(NON_CHAT_VIEW_ATTR, 'data-dsh-prism-non-chat-view');

  const tabs = env.makeEl('div', { 'data-conversation-tabs': 'true' });
  tabs._setRect({ left: 260, top: 36, width: 1020, height: 36 });
  const chatTab = env.makeEl('button', { role: 'tab', 'aria-selected': 'true' });
  chatTab.textContent = '对话';
  const trajTab = env.makeEl('button', { role: 'tab', 'aria-selected': 'false' });
  trajTab.textContent = '轨迹';
  tabs.appendChild(chatTab);
  tabs.appendChild(trajTab);

  const chatContent = env.makeEl('div', { 'data-conversation-content': 'true', 'data-conversation-region': 'chat' });
  chatContent._setRect({ left: 260, top: 72, width: 1020, height: 728 });
  const composer = env.makeEl('div', { 'data-composer-card': 'true' });
  composer._setRect({ left: 360, top: 620, width: 680, height: 110 });
  chatContent.appendChild(composer);
  env.body.appendChild(tabs);
  env.body.appendChild(chatContent);

  assert.equal(syncNonChatViewAttribute(env.doc, env.win), false);
  assert.equal(env.doc.documentElement.hasAttribute(NON_CHAT_VIEW_ATTR), false);

  // Switch to 轨迹 -> sets attribute to "true"
  chatTab.setAttribute('aria-selected', 'false');
  trajTab.setAttribute('aria-selected', 'true');
  assert.equal(syncNonChatViewAttribute(env.doc, env.win), true);
  assert.equal(env.doc.documentElement.getAttribute(NON_CHAT_VIEW_ATTR), 'true');

  // Switch back to 对话 -> removes attribute
  chatTab.setAttribute('aria-selected', 'true');
  trajTab.setAttribute('aria-selected', 'false');
  assert.equal(syncNonChatViewAttribute(env.doc, env.win), false);
  assert.equal(env.doc.documentElement.hasAttribute(NON_CHAT_VIEW_ATTR), false);

  // Explicit clear removes attribute even if set
  env.doc.documentElement.setAttribute(NON_CHAT_VIEW_ATTR, 'true');
  clearNonChatViewAttribute(env.doc);
  assert.equal(env.doc.documentElement.hasAttribute(NON_CHAT_VIEW_ATTR), false);
});

test('mountWhaleCompanions hides and sleeps on non-chat tab (轨迹) even when [data-composer-card] stays mounted, and restores on 对话', () => {
  const env = createTestEnv();

  const tabs = env.makeEl('div', { 'data-conversation-tabs': 'true' });
  tabs._setRect({ left: 260, top: 36, width: 1020, height: 36 });
  const chatTab = env.makeEl('button', { role: 'tab', 'aria-selected': 'true' });
  chatTab.textContent = '对话';
  const trajTab = env.makeEl('button', { role: 'tab', 'aria-selected': 'false' });
  trajTab.textContent = '轨迹';
  tabs.appendChild(chatTab);
  tabs.appendChild(trajTab);

  const chatContent = env.makeEl('div', { 'data-conversation-content': 'true', 'data-conversation-region': 'chat' });
  chatContent._setRect({ left: 260, top: 72, width: 1020, height: 728 });
  const seat = env.makeEl('div', { 'data-composer-seat': 'true' });
  seat._setRect({ left: 320, top: 616, width: 640, height: 114 });
  const card = env.makeEl('div', { 'data-composer-card': 'true' });
  card._setRect({ left: 320, top: 616, width: 640, height: 114 });
  seat.appendChild(card);
  chatContent.appendChild(seat);

  env.body.appendChild(tabs);
  env.body.appendChild(chatContent);

  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });
  const handle = mountWhaleCompanions(store, { doc: env.doc, win: env.win });

  const stage = env.body.children.find((el) => el.getAttribute('data-dsh-whale-companions') === 'stage');
  assert.ok(stage, 'whale stage should mount');
  assert.equal(stage.style.display, 'block');
  assert.equal(handle.getStats().hiddenByPluginView, false);
  assert.equal(handle.getStats().sleeping, false);

  const mo = env.mutationObservers[0];
  assert.ok(mo?.options?.attributeFilter?.includes('aria-selected'), 'whale mutationObserver must watch aria-selected');
  assert.ok(mo?.options?.attributeFilter?.includes('hidden'), 'whale mutationObserver must watch hidden');

  // Switch to 轨迹 while [data-composer-card] remains mounted in DOM
  chatTab.setAttribute('aria-selected', 'false');
  trajTab.setAttribute('aria-selected', 'true');
  mo.trigger([{ target: trajTab }]);

  assert.equal(handle.getStats().hiddenByPluginView, true);
  assert.equal(handle.getStats().sleeping, true);
  assert.equal(handle.getStats().active, false);
  assert.equal(stage.style.display, 'none');
  assert.equal(env.doc.documentElement.getAttribute(NON_CHAT_VIEW_ATTR), 'true');

  // Switch back to 对话 -> restores stage and wakes
  chatTab.setAttribute('aria-selected', 'true');
  trajTab.setAttribute('aria-selected', 'false');
  mo.trigger([{ target: chatTab }]);

  assert.equal(handle.getStats().hiddenByPluginView, false);
  assert.equal(handle.getStats().sleeping, false);
  assert.equal(stage.style.display, 'block');
  assert.equal(env.doc.documentElement.hasAttribute(NON_CHAT_VIEW_ATTR), false);

  handle.dispose();
});
