import test from 'node:test';
import assert from 'node:assert/strict';

import { createConfigStore } from '../src/core/config.js';
import {
  COMPOSER_PULSE_INTERVAL_MS,
  COMPOSER_SQUARE_INNER_PX,
  COMPOSER_SQUARE_OUTER_PX,
  DEFAULT_BASE_SPEED_PX,
  HOVER_AURA_RADIUS_PX,
  CLICK_IMPULSE_RADIUS_PX,
  createWaveField,
  computeCalmMask,
  computeComposerProximityMask,
  computeAmbientDepthField,
  mountRippleMatrix,
} from '../src/engines/ripple-matrix.js';
import { mountPrismRim } from '../src/engines/prism-rim.js';
import { mountHorizonAurora } from '../src/engines/horizon-aurora.js';

function createMock2DContext() {
  const ops = [];
  const fillTextCalls = [];
  const fillRectCalls = [];
  const roundRectCalls = [];
  const clearRectCalls = [];
  const ctx = {
    ops,
    fillTextCalls,
    fillRectCalls,
    roundRectCalls,
    clearRectCalls,
    save() { ops.push('save'); },
    restore() { ops.push('restore'); },
    scale() {},
    setTransform() {},
    clearRect(x, y, w, h) {
      ops.push('clearRect');
      clearRectCalls.push({ x, y, w, h });
    },
    fillRect(x, y, w, h) {
      ops.push('fillRect');
      fillRectCalls.push({ x, y, w, h, fillStyle: ctx.fillStyle });
    },
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    arcTo() {},
    quadraticCurveTo() {},
    roundRect(x, y, w, h, r) {
      roundRectCalls.push({ x, y, w, h, r, fillStyle: ctx.fillStyle });
    },
    clip() {},
    stroke() { ops.push('stroke'); },
    fill() { ops.push('fill'); },
    fillText(text, x, y) {
      ops.push('fillText');
      fillTextCalls.push({ text, x, y, fillStyle: ctx.fillStyle });
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    createLinearGradient() {
      return { addColorStop() {} };
    },
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '12px monospace',
    textAlign: 'center',
    textBaseline: 'middle',
  };
  return ctx;
}

function createMockDom({ withTargets = false, streaming = false, mockTimers = false } = {}) {
  const docListeners = new Map();
  const winListeners = new Map();
  let rafId = 0;
  const rafQueue = new Map();
  let intervalId = 0;
  const activeIntervals = new Map();
  let clearedIntervalCount = 0;
  let nowMs = 1000;
  let rectCalls = 0;

  function makeElement(tagName, attrs = {}) {
    const attrMap = new Map(Object.entries(attrs));
    const children = [];
    const style = {};
    const ctx2d = tagName.toLowerCase() === 'canvas' ? createMock2DContext() : null;
    const el = {
      tagName: tagName.toUpperCase(),
      style,
      children,
      parentNode: null,
      isConnected: true,
      width: 0,
      height: 0,
      textContent: '',
      _rect: { left: 260, top: 120, width: 640, height: 120, right: 900, bottom: 240 },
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
        rectCalls += 1;
        return { ...el._rect };
      },
      getContext(type) {
        if (type === '2d') return ctx2d;
        return null; // force 2D fallback in headless mock DOM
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
      addEventListener() {},
      removeEventListener() {},
      matches(selector) {
        return selector.split(',').some((part) => {
          const s = part.trim();
          if (!s) return false;
          if (s.startsWith('.')) {
            const cls = (el.getAttribute('class') || '').split(/\s+/);
            return cls.includes(s.slice(1));
          }
          const attrIdx = s.indexOf('[');
          if (attrIdx >= 0 && s.endsWith(']')) {
            const tagPart = s.slice(0, attrIdx).trim();
            if (tagPart && el.tagName.toLowerCase() !== tagPart.toLowerCase()) return false;
            const inner = s.slice(attrIdx + 1, -1);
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

  const documentElement = makeElement('html');
  const body = makeElement('body');
  documentElement.appendChild(body);

  const sidebar = makeElement('aside', { 'data-sidebar': 'true' });
  sidebar._rect = { left: 0, top: 0, width: 240, height: 800, right: 240, bottom: 800 };
  body.appendChild(sidebar);

  if (withTargets) {
    const composer = makeElement('div', { 'data-composer-seat': 'true' });
    composer._rect = { left: 320, top: 620, width: 580, height: 110, right: 900, bottom: 730 };
    const card = makeElement('div', { 'data-prism-rim': 'true' });
    card._rect = { left: 20, top: 80, width: 200, height: 42, right: 220, bottom: 122 };
    body.appendChild(composer);
    sidebar.appendChild(card);
  }

  if (streaming) {
    const streamEl = makeElement('div', { 'data-streaming': 'true' });
    body.appendChild(streamEl);
  }

  const doc = {
    hidden: false,
    documentElement,
    body,
    createElement(tag) {
      return makeElement(tag);
    },
    querySelector(selector) {
      return body.querySelector(selector);
    },
    querySelectorAll(selector) {
      return body.querySelectorAll(selector);
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    dispatch(type, evt = {}) {
      for (const fn of [...(docListeners.get(type) ?? [])]) fn(evt);
    },
  };

  class MockResizeObserver {
    constructor(cb) {
      this._cb = cb;
      this.observed = new Set();
    }
    observe(el) {
      this.observed.add(el);
    }
    unobserve(el) {
      this.observed.delete(el);
    }
    disconnect() {
      this.observed.clear();
    }
  }

  class MockMutationObserver {
    constructor(cb) {
      this._cb = cb;
      this.connected = false;
    }
    observe() {
      this.connected = true;
    }
    disconnect() {
      this.connected = false;
    }
  }

  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    ResizeObserver: MockResizeObserver,
    MutationObserver: MockMutationObserver,
    performance: {
      now: () => nowMs,
    },
    getComputedStyle() {
      return {
        borderTopLeftRadius: '16px',
        backgroundColor: 'rgba(14, 14, 17, 1)',
        display: 'block',
        visibility: 'visible',
        opacity: '1',
      };
    },
    requestAnimationFrame(cb) {
      const id = ++rafId;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame(id) {
      rafQueue.delete(id);
    },
    ...(mockTimers
      ? {
          setInterval(cb, delay) {
            const id = ++intervalId;
            activeIntervals.set(id, { cb, delay });
            return id;
          },
          clearInterval(id) {
            if (activeIntervals.delete(id)) {
              clearedIntervalCount += 1;
            }
          },
        }
      : {}),
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    dispatch(type, evt = {}) {
      for (const fn of [...(winListeners.get(type) ?? [])]) fn(evt);
    },
  };

  function flushRaf(stepMs = 16.667) {
    nowMs += stepMs;
    const entries = [...rafQueue.entries()];
    rafQueue.clear();
    for (const [, cb] of entries) cb(nowMs);
  }

  return {
    doc,
    win,
    body,
    flushRaf,
    getNow: () => nowMs,
    advanceNow: (ms) => { nowMs += ms; },
    getRafCount: () => rafQueue.size,
    getIntervals: () => [...activeIntervals.entries()].map(([id, entry]) => ({ id, delay: entry.delay })),
    getClearedIntervalCount: () => clearedIntervalCount,
    fireIntervals: () => {
      for (const entry of [...activeIntervals.values()]) {
        entry.cb();
      }
    },
    getRectCallCount: () => rectCalls,
    resetRectCallCount: () => { rectCalls = 0; },
    getListenerCount: () => {
      let total = 0;
      for (const s of docListeners.values()) total += s.size;
      for (const s of winListeners.values()) total += s.size;
      return total;
    },
  };
}

// ============================================================================
// Pure Physics: createWaveField
// ============================================================================

test('createWaveField initializes quiescent with Float32Array height buffer and default cell geometry', () => {
  const field = createWaveField(32, 20);
  assert.equal(field.cols, 32);
  assert.equal(field.rows, 20);
  assert.equal(field.cellWidth, 7);
  assert.equal(field.cellHeight, 15);
  assert.equal(field.isMoving(), false);

  const height = field.getHeight();
  assert.ok(height instanceof Float32Array);
  assert.equal(height.length, 32 * 20);
  for (let i = 0; i < height.length; i += 1) {
    assert.equal(height[i], 0);
  }
});

test('createWaveField stays strictly finite and bounded under extreme impulses and dt spikes', () => {
  const field = createWaveField(40, 28);
  field.addImpulse(20, 14, 1e6, 4);
  field.addImpulse(21, 14, -5e5, 3);
  assert.equal(field.isMoving(), true);

  // Include large dt spikes (simulating tab switch) and regular 60Hz frames
  field.step(4.5);
  for (let i = 0; i < 180; i += 1) {
    field.step(1 / 60);
  }

  const h = field.getHeight();
  let maxAbs = 0;
  for (let i = 0; i < h.length; i += 1) {
    assert.ok(Number.isFinite(h[i]), `height[${i}] must be finite, got ${h[i]}`);
    const a = Math.abs(h[i]);
    if (a > maxAbs) maxAbs = a;
  }
  assert.ok(maxAbs <= 3.0, `peak height must remain bounded, got ${maxAbs}`);
});

test('createWaveField expands active bounding box on impulse, contracts as wave settles, and converges to isMoving() === false', () => {
  const field = createWaveField(48, 32);
  assert.equal(field.isMoving(), false);

  field.addImpulse(24, 16, 1.2, 2);
  assert.equal(field.isMoving(), true);
  const initialBounds = field.getActiveBounds();
  const initialSpan = (initialBounds.c1 - initialBounds.c0) + (initialBounds.r1 - initialBounds.r0);

  // Step so wavefront radiates outward and then contracts as it settles
  let peakSpan = initialSpan;
  let sawContractionWhileMoving = false;
  for (let i = 0; i < 600 && field.isMoving(); i += 1) {
    field.step(1 / 60);
    if (field.isMoving()) {
      const b = field.getActiveBounds();
      const span = (b.c1 - b.c0) + (b.r1 - b.r0);
      if (span > peakSpan) {
        peakSpan = span;
      } else if (peakSpan > initialSpan && span < peakSpan) {
        sawContractionWhileMoving = true;
      }
    }
  }
  assert.ok(
    peakSpan > initialSpan,
    `expected active bounds to expand as wave propagates (${peakSpan} > ${initialSpan})`,
  );
  assert.equal(
    sawContractionWhileMoving,
    true,
    'expected active bounds to contract as outer wave energy decays before full rest',
  );
  assert.equal(field.isMoving(), false, 'wave field must converge to rest');
  assert.equal(field.getActiveBounds().empty, true, 'settled bounds must report empty');

  // Residual active cells should be cleanly zeroed
  const h = field.getHeight();
  let residual = 0;
  for (let i = 0; i < h.length; i += 1) {
    residual = Math.max(residual, Math.abs(h[i]));
  }
  assert.equal(residual, 0, 'settled wave field must zero residual heights');
});

test('createWaveField maintains consistent bounded behavior across 60Hz vs 240Hz stepping', () => {
  const f60 = createWaveField(36, 24, { seed: 42 });
  const f240 = createWaveField(36, 24, { seed: 42 });

  f60.addImpulse(18, 12, 1.0, 2.5);
  f240.addImpulse(18, 12, 1.0, 2.5);

  // Simulate exactly 0.5 seconds in both refresh rates
  for (let i = 0; i < 30; i += 1) f60.step(1 / 60);
  for (let i = 0; i < 120; i += 1) f240.step(1 / 240);

  const h60 = f60.getHeight();
  const h240 = f240.getHeight();
  let maxDiff = 0;
  let energy60 = 0;
  for (let i = 0; i < h60.length; i += 1) {
    assert.ok(Number.isFinite(h60[i]) && Number.isFinite(h240[i]));
    const d = Math.abs(h60[i] - h240[i]);
    if (d > maxDiff) maxDiff = d;
    energy60 += Math.abs(h60[i]);
  }
  assert.ok(energy60 > 0.05, 'wave should still carry non-trivial energy at t=0.5s');
  assert.ok(
    maxDiff < 1e-4,
    `60Hz and 240Hz fixed-step integration must match closely, got maxDiff=${maxDiff}`,
  );

  // Wake and reset checks
  f60.addWake(10, 8, 0.8);
  assert.equal(f60.isMoving(), true);
  f60.reset();
  assert.equal(f60.isMoving(), false);
});

// ============================================================================
// Renderer Exports & Lifecycle Safety (Non-DOM and Mock DOM)
// ============================================================================

test('all three engine mounts degrade gracefully without DOM and dispose safely', () => {
  const store = createConfigStore({ storage: null, doc: null, win: null });

  const ripple = mountRippleMatrix(store, { doc: null, win: null });
  assert.equal(typeof ripple.update, 'function');
  assert.equal(typeof ripple.triggerBurst, 'function');
  assert.equal(typeof ripple.dispose, 'function');
  assert.equal(typeof ripple.getStats, 'function');
  assert.deepEqual(ripple.getStats(), {
    active: false,
    sleeping: true,
    backend: 'none',
    fps: 0,
    hiddenByPluginView: false,
  });
  ripple.update();
  ripple.triggerBurst(100, 100);
  ripple.dispose();
  ripple.dispose();

  const rim = mountPrismRim(store, { doc: null, win: null });
  assert.equal(typeof rim.update, 'function');
  assert.equal(typeof rim.refreshTargets, 'function');
  assert.equal(typeof rim.dispose, 'function');
  assert.equal(typeof rim.getStats, 'function');
  rim.update();
  rim.refreshTargets();
  rim.dispose();
  rim.dispose();

  const aurora = mountHorizonAurora(store, { doc: null, win: null });
  assert.equal(typeof aurora.update, 'function');
  assert.equal(typeof aurora.setActive, 'function');
  assert.equal(typeof aurora.dispose, 'function');
  assert.equal(typeof aurora.getStats, 'function');
  assert.equal(aurora.getStats().backend, 'none');
  aurora.setActive(true);
  aurora.update();
  aurora.dispose();
  aurora.dispose();
});

test('mountRippleMatrix falls back to 2D Canvas, sleeps at 0fps after idle, and cleans up on dispose()', () => {
  const env = createMockDom();
  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });

  const ripple = mountRippleMatrix(store, { doc: env.doc, win: env.win, idleSleepMs: 1200 });
  const initialStats = ripple.getStats();
  assert.equal(initialStats.backend, '2d');

  const canvases = env.body.children.filter((el) => el.tagName === 'CANVAS');
  assert.equal(canvases.length, 1);
  assert.equal(canvases[0].style.pointerEvents, 'none');

  // Trigger a burst and verify it wakes and steps
  ripple.triggerBurst(500, 300);
  assert.equal(ripple.getStats().sleeping, false);
  env.flushRaf(16.667);

  // Advance frames until field settles + idle timeout elapses
  for (let i = 0; i < 400 && !ripple.getStats().sleeping; i += 1) {
    env.flushRaf(16.667);
  }
  assert.equal(ripple.getStats().sleeping, true, 'ripple matrix should enter 0fps sleep when settled');
  assert.equal(ripple.getStats().fps, 0);
  assert.equal(env.getRafCount(), 0);

  // Dispose must remove canvas and all listeners cleanly
  ripple.dispose();
  assert.equal(env.body.children.filter((el) => el.tagName === 'CANVAS').length, 0);
  assert.equal(env.getListenerCount(), 0);
});

test('mountPrismRim caches geometry with zero getBoundingClientRect calls during pointermove and cleans up on dispose()', () => {
  const env = createMockDom({ withTargets: true });
  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });

  const rim = mountPrismRim(store, { doc: env.doc, win: env.win });
  const stats = rim.getStats();
  assert.ok(stats.targetCount >= 2, `expected >=2 discovered targets, got ${stats.targetCount}`);

  // Reset rect call counter after initial discovery/caching
  env.resetRectCallCount();

  // Dispatch multiple pointermove events across near-field and interior
  env.win.dispatch('pointermove', { clientX: 400, clientY: 650 });
  env.flushRaf(16.667);
  env.win.dispatch('pointermove', { clientX: 420, clientY: 660 });
  env.flushRaf(16.667);
  env.win.dispatch('pointermove', { clientX: 120, clientY: 100 });
  env.flushRaf(16.667);

  assert.equal(
    env.getRectCallCount(),
    0,
    'pointermove must never trigger synchronous getBoundingClientRect reflow',
  );

  // 1.5px deadzone: sub-threshold micro-movement must not schedule a repaint
  env.win.dispatch('pointermove', { clientX: 120.5, clientY: 100.4 });
  assert.equal(env.getRafCount(), 0, 'sub-1.5px pointer jitter must be ignored by deadzone');

  // Window blur must clear painted overlays immediately
  assert.ok(rim.getStats().paintedCount >= 1, 'near-field pointer should paint target overlay');
  env.win.dispatch('blur');
  assert.equal(rim.getStats().paintedCount, 0, 'blur must clear painted prism overlays');

  // All injected overlay canvases must be pointer-events: none
  const layer = env.body.children.find((el) => el.getAttribute('data-dsh-prism-layer') === 'prism-rim');
  assert.ok(layer, 'prism-rim overlay container should exist');
  assert.equal(layer.style.pointerEvents, 'none');

  rim.dispose();
  assert.equal(
    env.body.children.find((el) => el.getAttribute('data-dsh-prism-layer') === 'prism-rim'),
    undefined,
  );
  assert.equal(env.getListenerCount(), 0);
  assert.equal(env.getRafCount(), 0);
});

test('mountHorizonAurora supports 2D fallback, 30fps cap, activity surge, 1200ms idle sleep, and clean dispose()', () => {
  const env = createMockDom({ streaming: false });
  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });

  const aurora = mountHorizonAurora(store, { doc: env.doc, win: env.win, idleSleepMs: 1200 });
  assert.equal(aurora.getStats().backend, '2d');

  const canvas = env.body.children.find((el) => el.getAttribute('data-dsh-prism-layer') === 'horizon-aurora');
  assert.ok(canvas, 'horizon-aurora canvas should be mounted');
  assert.equal(canvas.style.pointerEvents, 'none');
  assert.equal(canvas.style.height, '36vh');

  // Activate streaming mode -> wakes and stays active, capped at <= 30fps
  aurora.setActive(true);
  assert.equal(aurora.getStats().active, true);
  assert.equal(aurora.getStats().sleeping, false);
  const opsBefore = canvas._ctx2d.ops.length;
  env.flushRaf(16); // first active render
  const opsAfterFirst = canvas._ctx2d.ops.length;
  assert.ok(opsAfterFirst > opsBefore, 'first active tick should render');
  env.flushRaf(16); // only 16ms elapsed (< 33ms cap) -> must skip draw
  assert.equal(canvas._ctx2d.ops.length, opsAfterFirst, '30fps cap must skip renders < 33ms apart');
  env.flushRaf(20); // total 36ms elapsed (>= 33ms cap) -> renders again
  assert.ok(canvas._ctx2d.ops.length > opsAfterFirst, 'render resumes once >= 33ms elapsed');

  for (let i = 0; i < 8; i += 1) {
    env.flushRaf(40);
  }
  assert.equal(aurora.getStats().sleeping, false);
  assert.ok(aurora.getStats().fps <= 30, `expected fps <= 30, got ${aurora.getStats().fps}`);

  // Visibility hidden pauses immediately
  env.doc.hidden = true;
  env.doc.dispatch('visibilitychange');
  assert.equal(aurora.getStats().sleeping, true);
  assert.equal(env.getRafCount(), 0);
  env.doc.hidden = false;
  env.doc.dispatch('visibilitychange');
  assert.equal(aurora.getStats().sleeping, false);

  // Deactivate -> smoothly settles over 1200ms then enters 0fps sleep
  aurora.setActive(false);
  for (let i = 0; i < 80 && !aurora.getStats().sleeping; i += 1) {
    env.flushRaf(35);
  }
  assert.equal(aurora.getStats().sleeping, true, 'horizon aurora must enter 0fps sleep after idle decay');
  assert.equal(aurora.getStats().fps, 0);
  assert.equal(env.getRafCount(), 0);

  aurora.dispose();
  assert.equal(
    env.body.children.find((el) => el.getAttribute('data-dsh-prism-layer') === 'horizon-aurora'),
    undefined,
  );
  assert.equal(env.getListenerCount(), 0);
});

// ============================================================================
// Regression Tests: Pixel Isotropy, Hover vs Click, Organic Ripples, Calm Zones
// ============================================================================

test('createWaveField propagates isotropically in physical pixel space for 7x15 cells', () => {
  const cellWidth = 7;
  const cellHeight = 15;
  const cols = 100; // 700px wide
  const rows = 48;  // 720px tall
  const cx = 50;
  const cy = 24;
  const field = createWaveField(cols, rows, { cellWidth, cellHeight, seed: 77 });

  field.addImpulse(cx, cy, 1.35, 34, { organic: false });
  // Step 0.45s so the circular wavefront expands well beyond the initial impulse
  for (let i = 0; i < 27; i += 1) {
    field.step(1 / 60);
  }

  const h = field.getHeight();
  let peak = 0;
  for (let i = 0; i < h.length; i += 1) {
    const a = Math.abs(h[i]);
    if (a > peak) peak = a;
  }
  assert.ok(peak > 0.03, `expected active wavefront energy after 0.45s, got peak=${peak}`);

  const thresh = peak * 0.08;
  let maxSpreadXPx = 0;
  let maxSpreadYPx = 0;
  let sumWeight = 0;
  let sumX2 = 0;
  let sumY2 = 0;

  for (let r = 0; r < rows; r += 1) {
    const dyPx = (r - cy) * cellHeight;
    for (let c = 0; c < cols; c += 1) {
      const a = Math.abs(h[r * cols + c]);
      if (a <= 0) continue;
      const dxPx = (c - cx) * cellWidth;
      sumWeight += a;
      sumX2 += a * dxPx * dxPx;
      sumY2 += a * dyPx * dyPx;
      if (a >= thresh) {
        if (Math.abs(dxPx) > maxSpreadXPx) maxSpreadXPx = Math.abs(dxPx);
        if (Math.abs(dyPx) > maxSpreadYPx) maxSpreadYPx = Math.abs(dyPx);
      }
    }
  }

  assert.ok(maxSpreadXPx > 60 && maxSpreadYPx > 60, `wavefront should propagate outward in both axes (x=${maxSpreadXPx}px, y=${maxSpreadYPx}px)`);
  const spreadRatio = maxSpreadXPx / maxSpreadYPx;
  assert.ok(
    spreadRatio >= 0.8 && spreadRatio <= 1.2,
    `horizontal/vertical pixel spread must be within ±20% (circular), got ratio=${spreadRatio.toFixed(3)} (x=${maxSpreadXPx}px, y=${maxSpreadYPx}px)`,
  );

  const rmsX = Math.sqrt(sumX2 / Math.max(1e-6, sumWeight));
  const rmsY = Math.sqrt(sumY2 / Math.max(1e-6, sumWeight));
  const rmsRatio = rmsX / rmsY;
  assert.ok(
    rmsRatio >= 0.8 && rmsRatio <= 1.2,
    `RMS pixel spread must be isotropic within ±20%, got ratio=${rmsRatio.toFixed(3)} (rmsX=${rmsX.toFixed(1)}px, rmsY=${rmsY.toFixed(1)}px)`,
  );
});

test('hover addWake peak energy is strictly much lower than organic click addImpulse', () => {
  const fWake = createWaveField(80, 40, { cellWidth: 7, cellHeight: 15, seed: 11 });
  const fClick = createWaveField(80, 40, { cellWidth: 7, cellHeight: 15, seed: 11 });

  fWake.addWake(40, 20, 0.8);
  fClick.addImpulse(40, 20, 1.35, 34, { organic: true, seed: 42 });

  const hWake = fWake.getHeight();
  const hClick = fClick.getHeight();

  let wakePeak = 0;
  let wakeEnergy = 0;
  let clickPeak = 0;
  let clickEnergy = 0;
  for (let i = 0; i < hWake.length; i += 1) {
    const aw = Math.abs(hWake[i]);
    const ac = Math.abs(hClick[i]);
    if (aw > wakePeak) wakePeak = aw;
    if (ac > clickPeak) clickPeak = ac;
    wakeEnergy += aw;
    clickEnergy += ac;
  }

  assert.ok(wakePeak > 0.01 && wakePeak <= 0.16, `hover wake peak must stay subtle (<= 0.16), got ${wakePeak.toFixed(4)}`);
  assert.ok(clickPeak >= 0.75, `organic click peak must be strong (>= 0.75), got ${clickPeak.toFixed(4)}`);
  assert.ok(
    wakePeak < clickPeak * 0.25,
    `hover peak (${wakePeak.toFixed(4)}) must be strictly much lower than click peak (${clickPeak.toFixed(4)})`,
  );
  assert.ok(
    wakeEnergy < clickEnergy * 0.2,
    `hover total energy (${wakeEnergy.toFixed(3)}) must be strictly much lower than click total energy (${clickEnergy.toFixed(3)})`,
  );
});

test('organic click ripples vary angularly by seed while staying circularly bounded', () => {
  const cellWidth = 7;
  const cellHeight = 15;
  const cols = 80;
  const rows = 40;
  const cx = 40;
  const cy = 20;
  const radiusPx = 34;

  const f1 = createWaveField(cols, rows, { cellWidth, cellHeight, turbulence: 0 });
  const f2 = createWaveField(cols, rows, { cellWidth, cellHeight, turbulence: 0 });
  const f1Repeat = createWaveField(cols, rows, { cellWidth, cellHeight, turbulence: 0 });

  f1.addImpulse(cx, cy, 1.35, radiusPx, { organic: true, seed: 101 });
  f2.addImpulse(cx, cy, 1.35, radiusPx, { organic: true, seed: 909 });
  f1Repeat.addImpulse(cx, cy, 1.35, radiusPx, { organic: true, seed: 101 });

  const h1 = f1.getHeight();
  const h2 = f2.getHeight();
  const h1Rep = f1Repeat.getHeight();

  // Deterministic for same seed, distinct for different seeds
  let maxDiffSeeds = 0;
  let maxDiffSame = 0;
  const sectors1 = new Float64Array(8);
  const sectors2 = new Float64Array(8);
  let maxDist1 = 0;
  let maxDist2 = 0;
  let maxX1 = 0;
  let maxY1 = 0;

  for (let r = 0; r < rows; r += 1) {
    const dyPx = (r - cy) * cellHeight;
    for (let c = 0; c < cols; c += 1) {
      const idx = r * cols + c;
      const dxPx = (c - cx) * cellWidth;
      const distPx = Math.hypot(dxPx, dyPx);
      const a1 = Math.abs(h1[idx]);
      const a2 = Math.abs(h2[idx]);
      const dSeeds = Math.abs(h1[idx] - h2[idx]);
      const dSame = Math.abs(h1[idx] - h1Rep[idx]);
      if (dSeeds > maxDiffSeeds) maxDiffSeeds = dSeeds;
      if (dSame > maxDiffSame) maxDiffSame = dSame;

      if (a1 > 0.01) {
        if (distPx > maxDist1) maxDist1 = distPx;
        if (Math.abs(dxPx) > maxX1) maxX1 = Math.abs(dxPx);
        if (Math.abs(dyPx) > maxY1) maxY1 = Math.abs(dyPx);
      }
      if (a2 > 0.01 && distPx > maxDist2) {
        maxDist2 = distPx;
      }

      if (distPx > 8) {
        const sector = Math.floor((((Math.atan2(dyPx, dxPx) + Math.PI) / (Math.PI * 2)) * 8)) % 8;
        sectors1[sector] += a1 * distPx;
        sectors2[sector] += a2 * distPx;
      }
    }
  }

  assert.equal(maxDiffSame, 0, 'same organic seed must be deterministic');
  assert.ok(maxDiffSeeds > 0.1, `different organic seeds must produce distinct height fields, got maxDiff=${maxDiffSeeds.toFixed(4)}`);

  // Angular distributions differ between seeds
  let sectorDiff = 0;
  for (let s = 0; s < 8; s += 1) {
    sectorDiff += Math.abs(sectors1[s] - sectors2[s]);
  }
  assert.ok(sectorDiff > 5, `different seeds must vary angular distribution, got sectorDiff=${sectorDiff.toFixed(2)}`);

  // Circular envelope bound (max jitter is <= 1.35 * radiusPx)
  const maxAllowedRadius = radiusPx * 1.38 + Math.hypot(cellWidth, cellHeight);
  assert.ok(maxDist1 <= maxAllowedRadius && maxDist2 <= maxAllowedRadius, `organic clicks must stay circularly bounded (${maxDist1.toFixed(1)}, ${maxDist2.toFixed(1)} <= ${maxAllowedRadius.toFixed(1)})`);
  const aspectRatio = maxX1 / Math.max(1, maxY1);
  assert.ok(aspectRatio >= 0.65 && aspectRatio <= 1.5, `organic click envelope must stay roughly circular, got x/y=${aspectRatio.toFixed(2)}`);
});

test('computeCalmMask returns 0 inside protected rects, smoothstep in feather band, and 1 outside', () => {
  const cols = 80;
  const rows = 40;
  const cellWidth = 7;
  const cellHeight = 15;
  const canvasRect = { left: 240, top: 0, width: cols * cellWidth, height: rows * cellHeight };
  const protectedRect = { left: 360, top: 240, right: 640, bottom: 390 };
  const featherPx = 28;

  const mask = computeCalmMask(cols, rows, cellWidth, cellHeight, canvasRect, [protectedRect], featherPx);
  assert.ok(mask instanceof Float32Array);
  assert.equal(mask.length, cols * rows);

  let insideCount = 0;
  let featherCount = 0;
  let outsideCount = 0;

  for (let r = 0; r < rows; r += 1) {
    const py = canvasRect.top + (r + 0.5) * cellHeight;
    for (let c = 0; c < cols; c += 1) {
      const px = canvasRect.left + (c + 0.5) * cellWidth;
      const val = mask[r * cols + c];
      const dx = px < protectedRect.left ? protectedRect.left - px : px > protectedRect.right ? px - protectedRect.right : 0;
      const dy = py < protectedRect.top ? protectedRect.top - py : py > protectedRect.bottom ? py - protectedRect.bottom : 0;
      const dist = Math.hypot(dx, dy);

      if (dist <= 0) {
        insideCount += 1;
        assert.equal(val, 0, `cell inside protected rect must have mask 0, got ${val}`);
      } else if (dist < featherPx) {
        featherCount += 1;
        assert.ok(val > 0 && val < 1, `cell in feather band (dist=${dist.toFixed(1)}) must be in (0, 1), got ${val}`);
        const t = dist / featherPx;
        const expected = t * t * (3 - 2 * t);
        assert.ok(Math.abs(val - expected) < 1e-5, `feather value must follow cubic smoothstep (${val} vs ${expected})`);
      } else {
        outsideCount += 1;
        assert.equal(val, 1, `cell outside feather band must have mask 1, got ${val}`);
      }
    }
  }

  assert.ok(insideCount > 50, `expected >50 cells inside protected rect, got ${insideCount}`);
  assert.ok(featherCount > 20, `expected >20 cells in feather band, got ${featherCount}`);
  assert.ok(outsideCount > 200, `expected >200 cells outside feather band, got ${outsideCount}`);
});

test('mountRippleMatrix masks composer and dense plugin pages with zero getBoundingClientRect during pointermove', () => {
  const env = createMockDom({ withTargets: true });
  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });

  // Add a hero heading and a Plugins page heading + switches
  const hero = env.doc.createElement('h1');
  hero.textContent = '探索未至之境';
  hero._rect = { left: 460, top: 200, width: 260, height: 44, right: 720, bottom: 244 };
  env.body.appendChild(hero);

  const ripple = mountRippleMatrix(store, { doc: env.doc, win: env.win, idleSleepMs: 1200 });
  const canvas = env.body.children.find((el) => el.getAttribute('data-dsh-prism-layer') === 'ripple-matrix');
  assert.ok(canvas, 'ripple canvas should exist');

  // Verify zero glyphs rendered inside composer rect (left: 320..900, top: 620..730; canvas starts at left=240),
  // while hero title ("探索未至之境") does NOT carve a hard rectangular calmMask cutout box
  canvas._ctx2d.fillTextCalls.length = 0;
  env.flushRaf(16.667);
  for (const call of canvas._ctx2d.fillTextCalls) {
    const clientX = 240 + call.x;
    const clientY = call.y;
    const inComposer = clientX >= 320 && clientX <= 900 && clientY >= 620 && clientY <= 730;
    assert.equal(inComposer, false, `glyph must never render inside composer box at (${clientX}, ${clientY})`);
  }

  // pointermove must never call getBoundingClientRect
  env.resetRectCallCount();
  env.win.dispatch('pointermove', { clientX: 300, clientY: 100 });
  env.win.dispatch('pointermove', { clientX: 330, clientY: 110 });
  assert.equal(env.getRectCallCount(), 0, 'pointermove must never trigger synchronous getBoundingClientRect');

  // Clicking inside composer must not wake/spawn a ripple wave
  for (let i = 0; i < 400 && !ripple.getStats().sleeping; i += 1) {
    env.flushRaf(16.667);
  }
  assert.equal(ripple.getStats().sleeping, true);
  env.win.dispatch('pointerdown', { clientX: 500, clientY: 660 });
  assert.equal(ripple.getStats().active, false, 'clicking inside protected composer must not spawn a wave');

  // Clicking in open blank area DOES spawn a wave
  env.win.dispatch('pointerdown', { clientX: 300, clientY: 80 });
  assert.equal(ripple.getStats().active, true, 'clicking in open canvas must spawn a wave');

  // Simulate switching to a dense Plugins page (插件 heading + 2 switches + plugin cards)
  const pluginsHeading = env.doc.createElement('h1');
  pluginsHeading.textContent = '插件';
  pluginsHeading._rect = { left: 280, top: 40, width: 120, height: 36, right: 400, bottom: 76 };
  const pluginList = env.doc.createElement('div');
  pluginList._rect = { left: 280, top: 90, width: 920, height: 620, right: 1200, bottom: 710 };
  const sw1 = env.doc.createElement('button');
  sw1.setAttribute('role', 'switch');
  sw1._rect = { left: 1100, top: 130, width: 44, height: 24, right: 1144, bottom: 154 };
  const sw2 = env.doc.createElement('button');
  sw2.setAttribute('role', 'switch');
  sw2._rect = { left: 1100, top: 220, width: 44, height: 24, right: 1144, bottom: 244 };
  const row1 = env.doc.createElement('p');
  row1.textContent = 'Obsidian Prism 光学材质主题引擎';
  row1._rect = { left: 300, top: 125, width: 420, height: 28, right: 720, bottom: 153 };
  pluginList.appendChild(sw1);
  pluginList.appendChild(sw2);
  pluginList.appendChild(row1);
  env.body.appendChild(pluginsHeading);
  env.body.appendChild(pluginList);

  // Trigger layout/content refresh via resize and render a frame
  env.win.dispatch('resize');
  canvas._ctx2d.fillTextCalls.length = 0;
  env.flushRaf(16.667);
  for (const call of canvas._ctx2d.fillTextCalls) {
    const clientX = 240 + call.x;
    const clientY = call.y;
    const inPluginList = clientX >= 280 && clientX <= 1200 && clientY >= 90 && clientY <= 710;
    assert.equal(inPluginList, false, `glyph must never render across Plugins page list at (${clientX}, ${clientY})`);
  }

  ripple.dispose();
  assert.equal(env.getListenerCount(), 0);
});

// ============================================================================
// Regression Tests: Composer Proximity Solid Squares & 3s Micro-Ripple Pulse
// ============================================================================

test('computeComposerProximityMask returns 0 inside composer, 1.0 in inner band, smooth cubic falloff in transition band, and 0 beyond outerPx', () => {
  assert.equal(COMPOSER_PULSE_INTERVAL_MS, 3000);
  assert.equal(COMPOSER_SQUARE_INNER_PX, 18);
  assert.equal(COMPOSER_SQUARE_OUTER_PX, 165);

  const cols = 100;
  const rows = 50;
  const cellWidth = 7;
  const cellHeight = 15;
  const canvasRect = { left: 240, top: 0, width: cols * cellWidth, height: rows * cellHeight };
  const composerRect = { left: 380, top: 480, right: 780, bottom: 580 };

  // Null composerRect returns all zeros
  const emptyMask = computeComposerProximityMask(cols, rows, cellWidth, cellHeight, canvasRect, null);
  assert.ok(emptyMask instanceof Float32Array);
  assert.equal(emptyMask.length, cols * rows);
  for (let i = 0; i < emptyMask.length; i += 1) {
    assert.equal(emptyMask[i], 0);
  }

  const mask = computeComposerProximityMask(
    cols,
    rows,
    cellWidth,
    cellHeight,
    canvasRect,
    composerRect,
    COMPOSER_SQUARE_INNER_PX,
    COMPOSER_SQUARE_OUTER_PX,
  );
  assert.ok(mask instanceof Float32Array);
  assert.equal(mask.length, cols * rows);

  let insideCount = 0;
  let innerBandCount = 0;
  let transitionCount = 0;
  let outsideCount = 0;

  for (let r = 0; r < rows; r += 1) {
    const py = canvasRect.top + (r + 0.5) * cellHeight;
    for (let c = 0; c < cols; c += 1) {
      const px = canvasRect.left + (c + 0.5) * cellWidth;
      const val = mask[r * cols + c];
      const dx = px < composerRect.left ? composerRect.left - px : px > composerRect.right ? px - composerRect.right : 0;
      const dy = py < composerRect.top ? composerRect.top - py : py > composerRect.bottom ? py - composerRect.bottom : 0;
      const dist = Math.hypot(dx, dy);

      if (dist <= 0) {
        insideCount += 1;
        assert.equal(val, 0, `cell inside composer must have proximity 0, got ${val}`);
      } else if (dist <= COMPOSER_SQUARE_INNER_PX) {
        innerBandCount += 1;
        assert.equal(val, 1, `cell right outside composer (dist=${dist.toFixed(1)}) must have proximity 1.0, got ${val}`);
      } else if (dist < COMPOSER_SQUARE_OUTER_PX) {
        transitionCount += 1;
        assert.ok(val > 0 && val < 1, `cell in transition band (dist=${dist.toFixed(1)}) must be in (0, 1), got ${val}`);
        const t = (dist - COMPOSER_SQUARE_INNER_PX) / (COMPOSER_SQUARE_OUTER_PX - COMPOSER_SQUARE_INNER_PX);
        const expected = 1 - (t * t * (3 - 2 * t));
        assert.ok(
          Math.abs(val - expected) < 1e-5,
          `transition proximity must follow 1 - smoothstep (${val} vs ${expected})`,
        );
      } else {
        outsideCount += 1;
        assert.equal(val, 0, `cell beyond outerPx (dist=${dist.toFixed(1)}) must have proximity 0, got ${val}`);
      }
    }
  }

  assert.ok(insideCount > 50, `expected >50 cells inside composer, got ${insideCount}`);
  assert.ok(innerBandCount > 10, `expected >10 cells in inner band, got ${innerBandCount}`);
  assert.ok(transitionCount > 100, `expected >100 cells in transition band, got ${transitionCount}`);
  assert.ok(outsideCount > 200, `expected >200 cells beyond outerPx, got ${outsideCount}`);

  // Verify strict monotonic decrease moving straight upward away from composer top edge
  const midCol = Math.floor(((composerRect.left + composerRect.right) * 0.5 - canvasRect.left) / cellWidth);
  let prevVal = Infinity;
  let sawTransitionStep = false;
  for (let r = Math.floor((composerRect.top - canvasRect.top) / cellHeight) - 1; r >= 0; r -= 1) {
    const val = mask[r * cols + midCol];
    assert.ok(val <= prevVal + 1e-6, `proximity must monotonically decrease moving away from composer (${val} <= ${prevVal})`);
    if (val > 0 && val < 1) sawTransitionStep = true;
    prevVal = val;
  }
  assert.equal(sawTransitionStep, true, 'expected smooth decreasing transition cells above composer');
});

test('mountRippleMatrix schedules 3000ms composer micro-ripple pulse, renders solid squares near composer, sleeps between beats, and clears timer cleanly', () => {
  const env = createMockDom({ withTargets: true, mockTimers: true });
  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });

  const ripple = mountRippleMatrix(store, { doc: env.doc, win: env.win, idleSleepMs: 1200 });
  const canvas = env.body.children.find((el) => el.getAttribute('data-dsh-prism-layer') === 'ripple-matrix');
  assert.ok(canvas, 'ripple canvas should be mounted');

  // Verify 3000ms periodic pulse timer is scheduled on mount when composer is visible
  const initialIntervals = env.getIntervals();
  assert.equal(initialIntervals.length, 1, 'expected exactly one periodic composer pulse timer');
  assert.equal(initialIntervals[0].delay, COMPOSER_PULSE_INTERVAL_MS);
  assert.equal(initialIntervals[0].delay, 3000);

  // Settle initial mount into 0fps idle sleep
  for (let i = 0; i < 400 && !ripple.getStats().sleeping; i += 1) {
    env.flushRaf(16.667);
  }
  assert.equal(ripple.getStats().sleeping, true, 'should enter 0fps sleep before first 3s pulse');
  assert.equal(ripple.getStats().active, false);
  assert.equal(env.getRafCount(), 0);

  // Fire the 3000ms periodic composer pulse
  canvas._ctx2d.roundRectCalls.length = 0;
  canvas._ctx2d.fillTextCalls.length = 0;
  env.fireIntervals();

  assert.equal(ripple.getStats().active, true, '3s composer pulse must inject a wave near the composer');
  assert.equal(ripple.getStats().sleeping, false, '3s composer pulse must gently wake the loop');
  assert.equal(env.getRafCount(), 1, 'woken loop must schedule a rAF frame');

  // Render a frame and inspect drawn solid squares around the composer perimeter (left: 320..900, top: 620..730; canvasLeft = 240)
  env.flushRaf(16.667);
  const squareCalls = canvas._ctx2d.roundRectCalls;
  assert.ok(squareCalls.length > 0, 'characters near composer must morph into solid colored micro-squares in 2D fallback');

  let nearHaloSquares = 0;
  for (const sq of squareCalls) {
    const cx = 240 + sq.x + sq.w * 0.5;
    const cy = sq.y + sq.h * 0.5;
    const inComposer = cx >= 320 && cx <= 900 && cy >= 620 && cy <= 730;
    assert.equal(inComposer, false, `solid square must never render inside composer at (${cx}, ${cy})`);
    const dx = cx < 320 ? 320 - cx : cx > 900 ? cx - 900 : 0;
    const dy = cy < 620 ? 620 - cy : cy > 730 ? cy - 730 : 0;
    const dist = Math.hypot(dx, dy);
    assert.ok(dist <= COMPOSER_SQUARE_OUTER_PX + 10, `squares should only appear within composer proximity band, got dist=${dist.toFixed(1)}`);
    if (dist <= 90) nearHaloSquares += 1;
  }
  assert.ok(nearHaloSquares > 10, `expected >10 solid squares along composer outer halo, got ${nearHaloSquares}`);

  // Let the gentle micro-ripple settle naturally back into 0fps idle sleep
  for (let i = 0; i < 400 && !ripple.getStats().sleeping; i += 1) {
    env.flushRaf(16.667);
  }
  assert.equal(ripple.getStats().sleeping, true, 'micro-ripple must settle back into 0fps sleep between 3s beats');
  assert.equal(ripple.getStats().fps, 0);
  assert.equal(env.getRafCount(), 0);

  // Window blur clears the timer immediately; focus restores it
  env.win.dispatch('blur');
  assert.equal(env.getIntervals().length, 0, 'window blur must clear composer pulse timer');
  env.win.dispatch('focus');
  assert.equal(env.getIntervals().length, 1, 'window focus must restore composer pulse timer');

  // Document hidden clears the timer immediately; visible restores it
  env.doc.hidden = true;
  env.doc.dispatch('visibilitychange');
  assert.equal(env.getIntervals().length, 0, 'document.hidden must clear composer pulse timer');
  env.doc.hidden = false;
  env.doc.dispatch('visibilitychange');
  assert.equal(env.getIntervals().length, 1, 'visible document must restore composer pulse timer');

  // Disabling rippleMatrix or setting ambientIntensity <= 0.01 clears the timer
  store.set({ ambientIntensity: 0.005 });
  assert.equal(env.getIntervals().length, 0, 'ambientIntensity <= 0.01 must clear composer pulse timer');
  store.set({ ambientIntensity: 0.85 });
  assert.equal(env.getIntervals().length, 1, 'restoring ambientIntensity must restart composer pulse timer');

  // Dense plugin/settings page clears the timer
  const pluginsHeading = env.doc.createElement('h1');
  pluginsHeading.textContent = '插件';
  pluginsHeading._rect = { left: 280, top: 40, width: 120, height: 36, right: 400, bottom: 76 };
  env.body.appendChild(pluginsHeading);
  env.win.dispatch('resize');
  assert.equal(env.getIntervals().length, 0, 'dense plugin/settings page must not run composer pulse timer');
  pluginsHeading.remove();
  env.win.dispatch('resize');
  assert.equal(env.getIntervals().length, 1, 'leaving dense page must restore composer pulse timer');

  // dispose() clears the timer cleanly
  const clearedBeforeDispose = env.getClearedIntervalCount();
  ripple.dispose();
  assert.equal(env.getIntervals().length, 0, 'dispose() must clear composer pulse timer');
  assert.ok(env.getClearedIntervalCount() > clearedBeforeDispose, 'dispose() must invoke clearInterval');
  assert.equal(env.getListenerCount(), 0);
});

test('mountRippleMatrix snaps canvasLeft to late-mounting React sidebarCol and masks overlapping sidebar drawers', () => {
  const env = createMockDom({ withTargets: false });
  // Remove initial <aside> to simulate React shell before sidebar mounts
  const initialAside = env.body.children.find((el) => el.tagName === 'ASIDE');
  initialAside?.remove();

  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });
  const ripple = mountRippleMatrix(store, { doc: env.doc, win: env.win, idleSleepMs: 1200 });
  const canvas = env.body.children.find((el) => el.getAttribute('data-dsh-prism-layer') === 'ripple-matrix');
  assert.ok(canvas);
  assert.equal(canvas.style.left, '0px');

  // Now React mounts div.mP3x-q_sidebarCol (264px wide) and div.mP3x-q_centerCol (left=264)
  const sidebarCol = env.doc.createElement('div');
  sidebarCol.setAttribute('class', 'mP3x-q_sidebarCol');
  sidebarCol._rect = { left: 0, top: 36, width: 264, height: 764, right: 264, bottom: 800 };
  const centerCol = env.doc.createElement('div');
  centerCol.setAttribute('class', 'mP3x-q_centerCol');
  centerCol._rect = { left: 264, top: 36, width: 1016, height: 764, right: 1280, bottom: 800 };
  env.body.appendChild(sidebarCol);
  env.body.appendChild(centerCol);

  // Advance clock and trigger calm zone refresh (as MutationObserver or scroll does)
  env.advanceNow(500);
  env.win.dispatch('scroll');

  assert.equal(canvas.style.left, '264px', 'canvasLeft must snap to 264px right edge of late-mounting .mP3x-q_sidebarCol');
  assert.equal(canvas.style.top, '36px', 'canvasTop must snap to 36px bottom edge of top status/titlebar so characters never appear in the top status bar');
  assert.equal(canvas.style.width, `${1280 - 264}px`);
  assert.equal(canvas.style.height, `${800 - 36}px`);

  ripple.dispose();
});

test('createWaveField top boundary (r = 0, top status bar line) acts as a solid reflection wall that bounces upward waves back downward', () => {
  const cols = 60;
  const rows = 36;
  const cellWidth = 7;
  const cellHeight = 15;

  // Compare default reflectTop: true against reflectTop: false (open absorbing top edge)
  const fieldReflectTop = createWaveField(cols, rows, { cellWidth, cellHeight, seed: 88, reflectTop: true });
  const fieldAbsorbTop = createWaveField(cols, rows, { cellWidth, cellHeight, seed: 88, reflectTop: false });

  // Launch impulse near the top status bar boundary at (30, 5)
  fieldReflectTop.addImpulse(30, 5, 1.35, 18, { organic: false });
  fieldAbsorbTop.addImpulse(30, 5, 1.35, 18, { organic: false });

  const probeIdx = 10 * cols + 30; // row 10 below the top status bar line
  let reflectedDiffEnergy = 0;
  let peakReflectedDiff = 0;

  for (let frame = 0; frame < 60; frame += 1) {
    fieldReflectTop.step(1 / 60);
    fieldAbsorbTop.step(1 / 60);
    if (frame >= 12) {
      const diff = Math.abs(fieldReflectTop.getHeight()[probeIdx] - fieldAbsorbTop.getHeight()[probeIdx]);
      reflectedDiffEnergy += diff;
      if (diff > peakReflectedDiff) peakReflectedDiff = diff;
    }
  }

  assert.ok(
    peakReflectedDiff > 0.012 && reflectedDiffEnergy > 0.15,
    `top status bar boundary (r = 0) must reflect waves back downward into row 10, got peakDiff=${peakReflectedDiff.toFixed(4)}, sumDiff=${reflectedDiffEnergy.toFixed(4)}`,
  );
});

test('createWaveField 4-sided wall reflection bounces waves off wall rectangles with bounce strength proportional to incident wave energy', () => {
  const cols = 80;
  const rows = 40;
  const cellWidth = 7;
  const cellHeight = 15;

  // Wall rectangle at columns 35..45, rows 10..30 in pixel coordinates
  const wallRect = {
    left: 35 * cellWidth,
    top: 10 * cellHeight,
    right: 46 * cellWidth,
    bottom: 31 * cellHeight,
  };

  const fieldOpen = createWaveField(cols, rows, { cellWidth, cellHeight, seed: 55 });
  const fieldWall = createWaveField(cols, rows, { cellWidth, cellHeight, seed: 55 });
  fieldWall.setWallRects([wallRect], { left: 0, top: 0 });

  const wallMask = fieldWall.getWallMask();
  assert.equal(wallMask[20 * cols + 35], 1, 'cell (35, 20) must be marked as wall');
  assert.equal(wallMask[20 * cols + 34], 0, 'cell (34, 20) just left of wall must be open water');

  // 1. Launch impulse at (25, 20) (10 cells = 70px left of wall) and compare reflected energy at (18, 20)
  fieldOpen.addImpulse(25, 20, 1.3, 24, { organic: false });
  fieldWall.addImpulse(25, 20, 1.3, 24, { organic: false });

  const probeIdx = 20 * cols + 18;
  const insideWallIdx = 20 * cols + 38;
  let reflectedDiffEnergy = 0;
  let peakReflectedDiff = 0;

  // Step 1.2s (72 frames at 60Hz): after t ~ 0.35s, direct leftward wave passes (18, 20) and reflected wave from wall returns to (18, 20)
  for (let frame = 0; frame < 72; frame += 1) {
    fieldOpen.step(1 / 60);
    fieldWall.step(1 / 60);
    assert.equal(fieldWall.getHeight()[insideWallIdx], 0, 'interior of wall must remain strictly zero');
    if (frame >= 22) {
      const diff = Math.abs(fieldWall.getHeight()[probeIdx] - fieldOpen.getHeight()[probeIdx]);
      reflectedDiffEnergy += diff;
      if (diff > peakReflectedDiff) peakReflectedDiff = diff;
    }
  }

  assert.ok(
    peakReflectedDiff > 0.015 && reflectedDiffEnergy > 0.25,
    `wall must produce a clear reflected wave bounce at (18, 20), got peakDiff=${peakReflectedDiff.toFixed(4)}, sumDiff=${reflectedDiffEnergy.toFixed(4)}`,
  );

  // 2. Compare strong/close wave vs weak/distant wave hitting the wall: bounce amplitude scales with remaining wave force at impact
  const fieldStrong = createWaveField(cols, rows, { cellWidth, cellHeight, seed: 55 });
  const fieldStrongRef = createWaveField(cols, rows, { cellWidth, cellHeight, seed: 55 });
  fieldStrong.setWallRects([wallRect], { left: 0, top: 0 });

  const fieldWeak = createWaveField(cols, rows, { cellWidth, cellHeight, seed: 55 });
  const fieldWeakRef = createWaveField(cols, rows, { cellWidth, cellHeight, seed: 55 });
  fieldWeak.setWallRects([wallRect], { left: 0, top: 0 });

  // Strong wave (amp = 1.4, launched 8 cells from wall at c=27) vs Weak/distant wave (amp = 0.45, launched 16 cells from wall at c=19)
  fieldStrong.addImpulse(27, 20, 1.4, 24, { organic: false });
  fieldStrongRef.addImpulse(27, 20, 1.4, 24, { organic: false });

  fieldWeak.addImpulse(19, 20, 0.45, 24, { organic: false });
  fieldWeakRef.addImpulse(19, 20, 0.45, 24, { organic: false });

  const bounceProbeIdx = 20 * cols + 32; // 3 cells in front of the wall face (c=35)
  let bounceStrong = 0;
  let bounceWeak = 0;

  for (let frame = 0; frame < 72; frame += 1) {
    fieldStrong.step(1 / 60);
    fieldStrongRef.step(1 / 60);
    fieldWeak.step(1 / 60);
    fieldWeakRef.step(1 / 60);

    const diffStrong = Math.abs(fieldStrong.getHeight()[bounceProbeIdx] - fieldStrongRef.getHeight()[bounceProbeIdx]);
    const diffWeak = Math.abs(fieldWeak.getHeight()[bounceProbeIdx] - fieldWeakRef.getHeight()[bounceProbeIdx]);
    if (diffStrong > bounceStrong) bounceStrong = diffStrong;
    if (diffWeak > bounceWeak) bounceWeak = diffWeak;
  }

  assert.ok(bounceWeak > 0.002, `weak wave should still produce a gentle measurable reflection, got ${bounceWeak.toFixed(5)}`);
  assert.ok(
    bounceStrong > bounceWeak * 1.8,
    `strong/close wave bounce (${bounceStrong.toFixed(4)}) must be > 1.8x weak/distant wave bounce (${bounceWeak.toFixed(4)})`,
  );
});

test('clicked ripple wave speed (DEFAULT_BASE_SPEED_PX = 440) and initial velocity are ~2x faster than 220px/s baseline while remaining strictly CFL-stable', () => {
  assert.equal(DEFAULT_BASE_SPEED_PX, 440, 'default wave base speed must be doubled to 440 px/s');

  const cols = 120;
  const rows = 60;
  const cellWidth = 7;
  const cellHeight = 15;
  const cx = 60;
  const cy = 30;

  const fastField = createWaveField(cols, rows, { cellWidth, cellHeight, seed: 99, turbulence: 0 });
  const legacySlowField = createWaveField(cols, rows, {
    cellWidth,
    cellHeight,
    seed: 99,
    turbulence: 0,
    baseSpeedPx: 220,
  });

  fastField.addImpulse(cx, cy, 1.35, 34, { organic: true, seed: 42 });
  legacySlowField.addImpulse(cx, cy, 1.35, 34, { organic: true, seed: 42 });

  // Verify initial velocity impulse is strong (> 0.65 peak initial velocity)
  const v0 = fastField.getVelocity();
  let peakV0 = 0;
  for (let i = 0; i < v0.length; i += 1) {
    const av = Math.abs(v0[i]);
    if (av > peakV0) peakV0 = av;
  }
  assert.ok(peakV0 >= 0.65, `expected doubled initial velocity peak >= 0.65, got ${peakV0.toFixed(4)}`);

  // Step 0.25s (15 frames at 60Hz) and compare outer wavefront radius in pixels
  for (let i = 0; i < 15; i += 1) {
    fastField.step(1 / 60);
    legacySlowField.step(1 / 60);
  }

  const hFast = fastField.getHeight();
  const hSlow = legacySlowField.getHeight();
  let maxRadiusFastPx = 0;
  let maxRadiusSlowPx = 0;

  for (let r = 0; r < rows; r += 1) {
    const dyPx = (r - cy) * cellHeight;
    for (let c = 0; c < cols; c += 1) {
      const idx = r * cols + c;
      const dxPx = (c - cx) * cellWidth;
      const distPx = Math.hypot(dxPx, dyPx);
      assert.ok(Number.isFinite(hFast[idx]), 'fast wave height must remain strictly finite');
      if (Math.abs(hFast[idx]) >= 0.025 && distPx > maxRadiusFastPx) {
        maxRadiusFastPx = distPx;
      }
      if (Math.abs(hSlow[idx]) >= 0.025 && distPx > maxRadiusSlowPx) {
        maxRadiusSlowPx = distPx;
      }
    }
  }

  assert.ok(
    maxRadiusFastPx >= maxRadiusSlowPx * 1.55,
    `440px/s wavefront must expand significantly faster than 220px/s within 0.25s (fast=${maxRadiusFastPx.toFixed(1)}px vs slow=${maxRadiusSlowPx.toFixed(1)}px)`,
  );
});

test('computeAmbientDepthField produces isotropic graduated spatial clouds covering ~10% of canvas (~90% clean void) with wide outer-to-inner gradient transition', () => {
  const cols = 120;
  const rows = 64;
  const depthField = computeAmbientDepthField(cols, rows, 7331);
  assert.ok(depthField instanceof Float32Array);
  assert.equal(depthField.length, cols * rows);

  let zeroVoidCount = 0;
  let outerFringeCount = 0;
  let midCount = 0;
  let highVisibleCount = 0;

  for (let i = 0; i < depthField.length; i += 1) {
    const d = depthField[i];
    assert.ok(Number.isFinite(d) && d >= 0 && d <= 1, `depth[${i}] must be in [0, 1], got ${d}`);
    if (d === 0) {
      zeroVoidCount += 1;
    } else if (d < 0.30) {
      outerFringeCount += 1;
    } else if (d < 0.55) {
      midCount += 1;
    } else {
      highVisibleCount += 1;
    }
  }

  const total = cols * rows;
  const zeroRatio = zeroVoidCount / total;
  const activeRatio = 1 - zeroRatio;

  assert.ok(
    zeroRatio >= 0.85 && zeroRatio <= 0.94,
    `expected ~88-90% (85%..94%) invisible void cells at rest, got ${(zeroRatio * 100).toFixed(1)}%`,
  );
  assert.ok(
    activeRatio >= 0.06 && activeRatio <= 0.15,
    `expected ~10% (6%..15%) active graduated character cluster area, got ${(activeRatio * 100).toFixed(1)}%`,
  );
  assert.ok(
    highVisibleCount >= 40,
    `expected focal inner core cells (depth >= 0.55) visible without clicking, got ${highVisibleCount}`,
  );
  assert.ok(midCount > 0, 'expected intermediate shading transition cells between outer fringe and inner core');
  assert.ok(
    outerFringeCount >= highVisibleCount * 2.5,
    `expected wide gradual outer fringe (0 < depth < 0.30: ${outerFringeCount}) to outnumber inner core (>= 0.55: ${highVisibleCount}) by >= 2.5x`,
  );

  // Verify high spatial autocorrelation (neighboring cells have correlated depth -> organic irregular patches, not white noise)
  let mean = 0;
  for (let i = 0; i < total; i += 1) mean += depthField[i];
  mean /= total;

  let covNeighbors = 0;
  let varSum = 0;
  let pairCount = 0;
  for (let r = 0; r < rows - 1; r += 1) {
    const rowOff = r * cols;
    for (let c = 0; c < cols - 1; c += 1) {
      const v = depthField[rowOff + c] - mean;
      const vRight = depthField[rowOff + c + 1] - mean;
      const vDown = depthField[rowOff + cols + c] - mean;
      varSum += v * v;
      covNeighbors += v * vRight + v * vDown;
      pairCount += 2;
    }
  }
  const autocorr = (covNeighbors / pairCount) / (varSum / ((rows - 1) * (cols - 1)));
  assert.ok(
    autocorr > 0.65,
    `expected high spatial autocorrelation (>0.65) proving contiguous irregular islands, got ${autocorr.toFixed(3)}`,
  );

  // Verify mounted 2D fallback renders graduated resting character opacities (subtle outer mist outnumbers prominent inner cores)
  const env = createMockDom({ withTargets: false });
  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });
  const ripple = mountRippleMatrix(store, { doc: env.doc, win: env.win, idleSleepMs: 1200 });
  const canvas = env.body.children.find((el) => el.getAttribute('data-dsh-prism-layer') === 'ripple-matrix');
  assert.ok(canvas);

  let prominentIdleChars = 0;
  let subtleIdleChars = 0;
  for (const call of canvas._ctx2d.fillTextCalls) {
    const m = /rgba\(\d+,\d+,\d+,([0-9.]+)\)/.exec(call.fillStyle);
    if (!m) continue;
    const alpha = parseFloat(m[1]);
    if (alpha >= 0.20) prominentIdleChars += 1;
    else if (alpha > 0.01 && alpha <= 0.14) subtleIdleChars += 1;
  }
  assert.ok(
    prominentIdleChars >= 5,
    `expected focal core characters (alpha >= 0.20) clearly visible at rest without clicking, got ${prominentIdleChars}`,
  );
  assert.ok(
    subtleIdleChars > prominentIdleChars,
    `expected gradual subtle fringe characters (${subtleIdleChars}) to outnumber prominent core characters (${prominentIdleChars})`,
  );

  ripple.dispose();
});

test('click ripple initial radius (17px) and pointer hover/wake influence radii (55px aura, 8..12px wake) are halved', () => {
  assert.equal(HOVER_AURA_RADIUS_PX, 55, 'hover aura radius must be halved to 55px');
  assert.equal(CLICK_IMPULSE_RADIUS_PX, 17, 'click impulse initial radius must be halved to 17px');

  const cols = 80;
  const rows = 40;
  const cellWidth = 7;
  const cellHeight = 15;
  const cx = 40;
  const cy = 20;

  // Compare halved wake radius (8..12px) against legacy wake radius (20px)
  const fWake = createWaveField(cols, rows, { cellWidth, cellHeight, turbulence: 0 });
  fWake.addWake(cx, cy, 0.75); // t = 0.5 -> radiusPx = 8 + 4 * 0.5 = 10px
  const hWake = fWake.getHeight();
  let wakeActiveCells = 0;
  let maxWakeDistPx = 0;
  for (let r = 0; r < rows; r += 1) {
    const dyPx = (r - cy) * cellHeight;
    for (let c = 0; c < cols; c += 1) {
      const idx = r * cols + c;
      if (Math.abs(hWake[idx]) > 1e-5) {
        wakeActiveCells += 1;
        const distPx = Math.hypot((c - cx) * cellWidth, dyPx);
        if (distPx > maxWakeDistPx) maxWakeDistPx = distPx;
      }
    }
  }
  assert.ok(wakeActiveCells >= 1 && wakeActiveCells <= 6, `halved wake (10px) should only touch 1..6 cells initially, got ${wakeActiveCells}`);
  assert.ok(maxWakeDistPx <= 12, `halved wake initial spread must stay <= 12px, got ${maxWakeDistPx.toFixed(1)}px`);

  // Compare halved click initial radius (17px) against legacy 34px radius
  const fClickHalved = createWaveField(cols, rows, { cellWidth, cellHeight, turbulence: 0 });
  const fClickLegacy = createWaveField(cols, rows, { cellWidth, cellHeight, turbulence: 0 });
  fClickHalved.addImpulse(cx, cy, 1.35, CLICK_IMPULSE_RADIUS_PX, { organic: true, seed: 77 });
  fClickLegacy.addImpulse(cx, cy, 1.35, 34, { organic: true, seed: 77 });

  let cellsHalved = 0;
  let cellsLegacy = 0;
  const hHalved = fClickHalved.getHeight();
  const hLegacy = fClickLegacy.getHeight();
  for (let i = 0; i < hHalved.length; i += 1) {
    if (Math.abs(hHalved[i]) > 1e-4) cellsHalved += 1;
    if (Math.abs(hLegacy[i]) > 1e-4) cellsLegacy += 1;
  }
  assert.ok(
    cellsHalved <= cellsLegacy * 0.4,
    `halved click radius (17px) initial area (${cellsHalved} cells) must be <= 40% of legacy 34px area (${cellsLegacy} cells)`,
  );
});

test('mountHorizonAurora masks out [data-composer-card] obstacle-avoidance zone so bottom gradient never enters composer input box', () => {
  const env = createMockDom({ withTargets: true, streaming: false });
  // Add an explicit [data-composer-card] inside the bottom 36vh aurora band (vh=800 -> aurora top is y=512)
  const composerCard = env.doc.createElement('div');
  composerCard.setAttribute('data-composer-card', 'true');
  composerCard._rect = { left: 360, top: 610, width: 680, height: 120, right: 1040, bottom: 730 };
  env.body.appendChild(composerCard);

  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });
  const aurora = mountHorizonAurora(store, { doc: env.doc, win: env.win, idleSleepMs: 1200 });
  const canvas = env.body.children.find((el) => el.getAttribute('data-dsh-prism-layer') === 'horizon-aurora');
  assert.ok(canvas, 'horizon-aurora canvas should be mounted');
  assert.equal(canvas.style.zIndex, '10', 'horizon-aurora canvas must sit at z-index 10 above active-chat z-index 9 scroll mask');

  // Verify render2D cleared the composer card interior rectangle after drawing the gradient
  // sidebarWidth = 240, vh = 800, cssHeight = round(800 * 0.36) = 288, canvasTop = 800 - 288 = 512
  // composer local rect: left = 360 - 240 = 120, top = 610 - 512 = 98, width = 680, height = 120
  const clearCalls = canvas._ctx2d.clearRectCalls;
  assert.ok(clearCalls.length >= 2, 'expected full-canvas clearRect + composer obstacle-avoidance clearRect');
  const composerClear = clearCalls[clearCalls.length - 1];
  assert.equal(composerClear.x, 120, 'composer clearRect x must match canvas-local composer left');
  assert.equal(composerClear.y, 98, 'composer clearRect y must match canvas-local composer top');
  assert.equal(composerClear.w, 680, 'composer clearRect width must match composer width');
  assert.equal(composerClear.h, 120, 'composer clearRect height must match composer height');

  aurora.dispose();
});


test('mountRippleMatrix ignores switches inside hidden overlays when deciding whether a page is dense', () => {
  const env = createMockDom({ withTargets: true, mockTimers: true });
  const baseGetComputedStyle = env.win.getComputedStyle;
  env.win.getComputedStyle = (el) => {
    const cs = baseGetComputedStyle();
    if (el && el._prismOpacity !== undefined) return { ...cs, opacity: String(el._prismOpacity) };
    return cs;
  };

  // Closed menus stay in the DOM with opacity: 0; their switches keep a
  // non-zero rect and their own computed opacity is still 1.
  const opacityMenu = env.doc.createElement('div');
  opacityMenu._rect = { left: 880, top: 480, width: 320, height: 380, right: 1200, bottom: 860 };
  opacityMenu._prismOpacity = 0;
  for (let i = 0; i < 4; i += 1) {
    const sw = env.doc.createElement('input');
    sw.type = 'checkbox';
    sw._rect = { left: 900, top: 500 + i * 40, width: 16, height: 16, right: 916, bottom: 516 + i * 40 };
    opacityMenu.appendChild(sw);
  }
  env.body.appendChild(opacityMenu);

  // The same hidden state reported by the browser's ancestor-aware checkVisibility().
  const nativeHiddenMenu = env.doc.createElement('div');
  nativeHiddenMenu._rect = { left: 880, top: 480, width: 320, height: 380, right: 1200, bottom: 860 };
  for (let i = 0; i < 4; i += 1) {
    const sw = env.doc.createElement('input');
    sw.type = 'checkbox';
    sw._rect = { left: 900, top: 500 + i * 40, width: 16, height: 16, right: 916, bottom: 516 + i * 40 };
    sw.checkVisibility = () => false;
    nativeHiddenMenu.appendChild(sw);
  }
  env.body.appendChild(nativeHiddenMenu);

  const store = createConfigStore({ storage: null, doc: env.doc, win: env.win });
  const ripple = mountRippleMatrix(store, { doc: env.doc, win: env.win, idleSleepMs: 1200 });

  assert.equal(
    env.getIntervals().length,
    1,
    'switches inside hidden overlays must not mark the hero page as dense',
  );
  ripple.dispose();
  assert.equal(env.getListenerCount(), 0);
});
