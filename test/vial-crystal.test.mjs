import test from 'node:test';
import assert from 'node:assert/strict';

import { createConfigStore } from '../src/core/config.js';
import {
  FIXED_DT,
  MAX_SUBSTEPS,
  WAVE_NODES,
  createVialPhysics,
  mountContextVial,
} from '../src/engines/context-vial.js';
import {
  PROXIMITY_ATTACK_SEC,
  PROXIMITY_RELEASE_SEC,
  STAR_COUNT,
  stepAsymmetricSmooth,
  generateStarfield,
  mountCrystalSlider,
} from '../src/engines/crystal-slider.js';

test('context-vial exports expected physics constants and snapshot structure', () => {
  assert.equal(WAVE_NODES, 24);
  assert.equal(FIXED_DT, 1 / 120);
  assert.equal(MAX_SUBSTEPS, 8);

  const phys = createVialPhysics({ fill: 0.35 });
  const snap = phys.getSnapshot();

  assert.ok(snap.heights instanceof Float32Array);
  assert.ok(snap.velocities instanceof Float32Array);
  assert.ok(snap.raySlopes instanceof Float32Array);
  assert.equal(snap.heights.length, WAVE_NODES);
  assert.equal(snap.velocities.length, WAVE_NODES);
  assert.equal(snap.raySlopes.length, WAVE_NODES);
  assert.equal(snap.bubbles.length, 8);
  assert.equal(typeof snap.wetL, 'number');
  assert.equal(typeof snap.wetR, 'number');
  assert.equal(typeof snap.tilt, 'number');
  assert.equal(typeof snap.tiltVel, 'number');
  assert.ok(Math.abs(snap.fill - 0.35) < 1e-6);
  assert.equal(phys.isSettled(), false, 'must not report settled before age >= 1.1s');
});

test('createVialPhysics fixed-substep determinism matches across 60Hz and 240Hz', () => {
  const sim60 = createVialPhysics({ fill: 0.25 });
  const sim240 = createVialPhysics({ fill: 0.25 });

  for (const sim of [sim60, sim240]) {
    sim.setFill(0.68);
    sim.impulse(0.35, 1.4);
    sim.addTiltImpulse(0.9);
  }

  // Advance 0.5 seconds at 60Hz (30 frames) vs 240Hz (120 frames)
  for (let i = 0; i < 30; i += 1) {
    sim60.step(1 / 60);
  }
  for (let i = 0; i < 120; i += 1) {
    sim240.step(1 / 240);
  }

  const s60 = sim60.getSnapshot();
  const s240 = sim240.getSnapshot();

  assert.ok(
    Math.abs(s60.fill - s240.fill) < 1e-4,
    `fill diverged: 60Hz=${s60.fill}, 240Hz=${s240.fill}`,
  );
  assert.ok(
    Math.abs(s60.tilt - s240.tilt) < 1e-4,
    `tilt diverged: 60Hz=${s60.tilt}, 240Hz=${s240.tilt}`,
  );
  assert.ok(
    Math.abs(s60.wetL - s240.wetL) < 1e-4 && Math.abs(s60.wetR - s240.wetR) < 1e-4,
    'wall wetting diverged between 60Hz and 240Hz',
  );

  for (let i = 0; i < WAVE_NODES; i += 1) {
    assert.ok(
      Math.abs(s60.heights[i] - s240.heights[i]) < 1e-4,
      `height[${i}] diverged: 60Hz=${s60.heights[i]}, 240Hz=${s240.heights[i]}`,
    );
    assert.ok(
      Math.abs(s60.raySlopes[i] - s240.raySlopes[i]) < 1e-4,
      `raySlopes[${i}] diverged: 60Hz=${s60.raySlopes[i]}, 240Hz=${s240.raySlopes[i]}`,
    );
  }
});

test('createVialPhysics stays finite and bounded under large impulses and settles cleanly', () => {
  const phys = createVialPhysics({ fill: 0.5 });

  phys.impulse(0.5, 50);
  phys.impulse(0.1, -40);
  phys.addTiltImpulse(25);

  // Immediately after large impulse, advance a short duration and check energy/slopes
  for (let i = 0; i < 15; i += 1) {
    phys.step(1 / 60);
  }

  const activeSnap = phys.getSnapshot();
  assert.equal(phys.isSettled(), false);
  let maxHeight = 0;
  let maxSlope = 0;
  for (let i = 0; i < WAVE_NODES; i += 1) {
    assert.ok(Number.isFinite(activeSnap.heights[i]), `height[${i}] must be finite`);
    assert.ok(Number.isFinite(activeSnap.velocities[i]), `vel[${i}] must be finite`);
    assert.ok(Number.isFinite(activeSnap.raySlopes[i]), `raySlope[${i}] must be finite`);
    assert.ok(Math.abs(activeSnap.heights[i]) <= 0.5, `height[${i}] exploded: ${activeSnap.heights[i]}`);
    maxHeight = Math.max(maxHeight, Math.abs(activeSnap.heights[i]));
    maxSlope = Math.max(maxSlope, Math.abs(activeSnap.raySlopes[i]));
  }
  assert.ok(maxHeight > 1e-4, 'large impulse should excite visible wave motion');
  assert.ok(maxSlope > 1e-4, 'wave motion should produce non-zero ray slopes');
  assert.ok(Number.isFinite(activeSnap.tilt) && Math.abs(activeSnap.tilt) <= 1.0);

  // Run enough frames (6 seconds) for waves & pendulum to damp down and settle
  for (let i = 0; i < 360; i += 1) {
    phys.step(1 / 60);
  }

  assert.equal(phys.isSettled(), true, 'physics should converge to isSettled() === true');

  // Guard bad dt values
  phys.step(NaN);
  phys.step(-1);
  phys.step(999);
  const afterBadDt = phys.getSnapshot();
  assert.ok(Number.isFinite(afterBadDt.fill));
  assert.ok(Number.isFinite(afterBadDt.tilt));
});

test('createVialPhysics setFill clamps to [0.06, 0.95] and smoothly converges', () => {
  const phys = createVialPhysics({ fill: 0.4 });

  phys.setFill(-0.5);
  assert.equal(phys.getSnapshot().targetFill, 0.06);

  phys.setFill(1.8);
  assert.equal(phys.getSnapshot().targetFill, 0.95);

  const beforeBad = phys.getSnapshot().targetFill;
  phys.setFill(Number.NaN);
  assert.equal(phys.getSnapshot().targetFill, beforeBad);

  // Smooth convergence toward 0.95 (should not teleport in a single 1/60s frame)
  phys.step(1 / 60);
  const afterOneFrame = phys.getSnapshot().fill;
  assert.ok(afterOneFrame > 0.4 && afterOneFrame < 0.95, `expected smooth fill progression, got ${afterOneFrame}`);

  for (let i = 0; i < 240; i += 1) {
    phys.step(1 / 60);
  }
  const converged = phys.getSnapshot().fill;
  assert.ok(Math.abs(converged - 0.95) < 1e-3, `expected convergence to 0.95, got ${converged}`);
});

test('stepAsymmetricSmooth attacks faster than it releases and converges monotonically without overshoot', () => {
  assert.equal(PROXIMITY_ATTACK_SEC, 0.045);
  assert.equal(PROXIMITY_RELEASE_SEC, 0.28);

  const attackAfter50ms = stepAsymmetricSmooth(0, 1, 0.05);
  const releaseAfter50ms = stepAsymmetricSmooth(1, 0, 0.05);

  const attackDelta = attackAfter50ms - 0;
  const releaseDelta = 1 - releaseAfter50ms;

  assert.ok(
    attackDelta > releaseDelta * 2.5,
    `expected attack (${attackDelta}) to be substantially faster than release (${releaseDelta})`,
  );

  // Monotonic attack without overshoot
  let cur = 0;
  for (let i = 0; i < 60; i += 1) {
    const next = stepAsymmetricSmooth(cur, 1, 1 / 60);
    assert.ok(next >= cur, `attack must be monotonic: ${cur} -> ${next}`);
    assert.ok(next <= 1, `attack must not overshoot 1: ${next}`);
    cur = next;
  }
  assert.ok(cur > 0.999, `attack should converge near 1, got ${cur}`);

  // Monotonic release without overshoot
  cur = 1;
  for (let i = 0; i < 180; i += 1) {
    const next = stepAsymmetricSmooth(cur, 0, 1 / 60);
    assert.ok(next <= cur, `release must be monotonic: ${cur} -> ${next}`);
    assert.ok(next >= 0, `release must not undershoot 0: ${next}`);
    cur = next;
  }
  assert.ok(cur < 0.002, `release should converge near 0, got ${cur}`);

  // Edge cases
  assert.equal(stepAsymmetricSmooth(0.4, 1, 0), 0.4);
  assert.equal(stepAsymmetricSmooth(0.4, 1, -0.1), 0.4);
  assert.equal(stepAsymmetricSmooth(0.4, 1, Number.NaN), 0.4);
});

test('generateStarfield returns 22 deterministic finite stars within expected ranges', () => {
  assert.equal(STAR_COUNT, 22);

  const starsA = generateStarfield(22);
  const starsB = generateStarfield();

  assert.equal(starsA.length, 22);
  assert.deepEqual(starsA, starsB, 'starfield must be 100% deterministic');

  const uniqueCoords = new Set();
  for (const star of starsA) {
    for (const key of ['u', 'v', 'size', 'brightness', 'twinklePhase', 'twinkleSpeed']) {
      assert.equal(typeof star[key], 'number', `${key} must be a number`);
      assert.ok(Number.isFinite(star[key]), `${key} must be finite`);
      assert.ok(star[key] >= 0 && star[key] <= 1, `${key}=${star[key]} must be in [0, 1]`);
    }
    assert.ok(star.size > 0, 'size must be > 0');
    assert.ok(star.brightness > 0, 'brightness must be > 0');
    assert.ok(star.twinkleSpeed > 0, 'twinkleSpeed must be > 0');
    uniqueCoords.add(`${star.u.toFixed(4)},${star.v.toFixed(4)}`);
  }

  assert.equal(uniqueCoords.size, 22, 'stars should have distinct coordinates');
  assert.equal(generateStarfield(0).length, 0);
  assert.equal(generateStarfield(5).length, 5);
});

test('mountContextVial and mountCrystalSlider expose full API and safely dispose in headless env', () => {
  const store = createConfigStore({ doc: null, win: null, storage: null });

  const vial = mountContextVial(store, { doc: null, win: null });
  assert.equal(typeof vial.update, 'function');
  assert.equal(typeof vial.setUsage, 'function');
  assert.equal(typeof vial.impulse, 'function');
  assert.equal(typeof vial.dispose, 'function');
  assert.equal(typeof vial.getStats, 'function');

  vial.setUsage(256000, 512000);
  vial.impulse(0.5, 0.8);
  vial.update();
  const vialStats = vial.getStats();
  assert.equal(vialStats.usedTokens, 256000);
  assert.equal(vialStats.maxTokens, 512000);
  vial.dispose();

  const slider = mountCrystalSlider(store, { doc: null, win: null });
  assert.equal(typeof slider.update, 'function');
  assert.equal(typeof slider.refreshTargets, 'function');
  assert.equal(typeof slider.dispose, 'function');
  assert.equal(typeof slider.getStats, 'function');

  slider.refreshTargets();
  slider.update();
  const sliderStats = slider.getStats();
  assert.equal(sliderStats.crystalCount, 0);
  assert.equal(sliderStats.effortCount, 0);
  slider.dispose();
});

function createFakeDom() {
  const allElements = [];

  function makeEl(tag = 'div') {
    const attrs = new Map();
    const classes = new Set();
    const listeners = new Map();
    const styleProps = new Map();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      textContent: '',
      hidden: false,
      width: 0,
      height: 0,
      parentNode: null,
      children,
      isConnected: true,
      style: {
        position: '',
        display: '',
        left: '',
        top: '',
        right: '',
        bottom: '',
        width: '',
        background: '',
        setProperty(k, v) {
          styleProps.set(k, String(v));
        },
        getPropertyValue(k) {
          return styleProps.get(k) ?? '';
        },
      },
      classList: {
        add(...names) {
          names.forEach((n) => classes.add(n));
        },
        remove(...names) {
          names.forEach((n) => classes.delete(n));
        },
        contains(n) {
          return classes.has(n);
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
      get firstChild() {
        return children[0] ?? null;
      },
      getAttribute(k) {
        return attrs.has(k) ? attrs.get(k) : null;
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'hidden') el.hidden = true;
      },
      removeAttribute(k) {
        attrs.delete(k);
        if (k === 'hidden') el.hidden = false;
      },
      hasAttribute(k) {
        if (k === 'hidden' && el.hidden === true) return true;
        return attrs.has(k);
      },
      appendChild(child) {
        child.parentNode = el;
        children.push(child);
        return child;
      },
      insertBefore(child, ref) {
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
        if (el.parentNode) el.parentNode.removeChild(el);
      },
      contains(target) {
        if (target === el) return true;
        return children.some((c) => c.contains(target));
      },
      closest(sel) {
        let cur = el;
        while (cur) {
          if (matchesSimpleSelector(cur, sel)) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      getBoundingClientRect() {
        return { left: 100, top: 200, right: 300, bottom: 240, width: 200, height: 40 };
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
        if (set) {
          for (const fn of [...set]) fn(evt);
        }
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (node) => {
          for (const child of node.children) {
            if (matchesSimpleSelector(child, sel)) out.push(child);
            walk(child);
          }
        };
        walk(el);
        return out;
      },
      getContext(kind) {
        if (kind === 'webgl2') return null; // Exercise 2D Canvas fallback
        if (kind === '2d') {
          const grad = { addColorStop() {} };
          return {
            save() {},
            restore() {},
            clearRect() {},
            scale() {},
            beginPath() {},
            moveTo() {},
            lineTo() {},
            quadraticCurveTo() {},
            closePath() {},
            clip() {},
            fill() {},
            stroke() {},
            arc() {},
            fillRect() {},
            createLinearGradient: () => grad,
            createRadialGradient: () => grad,
          };
        }
        return null;
      },
    };
    allElements.push(el);
    return el;
  }

  function matchesSingleToken(el, token) {
    if (!el || !token) return false;
    if (token.startsWith('[') && token.endsWith(']')) {
      const inner = token.slice(1, -1);
      const starIdx = inner.indexOf('*=');
      const eqIdx = inner.indexOf('=');
      if (starIdx !== -1) {
        const attr = inner.slice(0, starIdx).trim();
        const substr = inner.slice(starIdx + 2).trim().replace(/^["']|["']$/g, '');
        const actual = attr === 'class' ? el.className : el.getAttribute?.(attr);
        return typeof actual === 'string' && actual.includes(substr);
      }
      if (eqIdx === -1) {
        return Boolean(el.hasAttribute?.(inner.trim()));
      }
      const attr = inner.slice(0, eqIdx).trim();
      const expected = inner.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
      return el.getAttribute?.(attr) === expected;
    }
    if (token.startsWith('.')) {
      const clsParts = token.slice(1).split('.').filter(Boolean);
      return clsParts.every((c) => el.classList?.contains(c));
    }
    if (token === 'button' || token === 'aside' || token === 'nav' || token === 'div' || token === 'span') {
      return el.tagName === token.toUpperCase();
    }
    return false;
  }

  function matchesSimpleSelector(el, selectorList) {
    const parts = selectorList.split(',').map((s) => s.trim()).filter(Boolean);
    for (const sel of parts) {
      if (sel.includes(' ')) {
        const tokens = sel.split(/\s+/).filter(Boolean);
        const leafToken = tokens[tokens.length - 1];
        if (!matchesSingleToken(el, leafToken)) continue;
        let cur = el.parentNode;
        let idx = tokens.length - 2;
        while (cur && idx >= 0) {
          if (matchesSingleToken(cur, tokens[idx])) {
            idx -= 1;
          }
          cur = cur.parentNode;
        }
        if (idx < 0) return true;
        continue;
      }
      if (matchesSingleToken(el, sel)) return true;
    }
    return false;
  }

  const head = makeEl('head');
  const body = makeEl('body');
  const docListeners = new Map();
  const doc = {
    head,
    body,
    title: '',
    hidden: false,
    createElement: makeEl,
    getElementById(id) {
      return allElements.find((e) => e.id === id && e.parentNode !== null) ?? null;
    },
    querySelectorAll(sel) {
      return body.querySelectorAll(sel);
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    dispatchEvent(evt) {
      const set = docListeners.get(evt.type);
      if (set) {
        for (const fn of [...set]) fn(evt);
      }
    },
  };

  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 2,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    setInterval: () => 1,
    clearInterval() {},
    setTimeout: (fn) => {
      fn();
      return 1;
    },
    clearTimeout() {},
    getComputedStyle: () => ({ position: 'static', borderTopLeftRadius: '12px' }),
    addEventListener() {},
    removeEventListener() {},
  };

  return { doc, win, head, body };
}

test('mountContextVial and mountCrystalSlider fall back to 2D Canvas, handle interaction, and cleanly dispose', () => {
  const { doc, win, head, body } = createFakeDom();
  const store = createConfigStore({ doc, win, storage: null });

  const crystalHost = doc.createElement('div');
  crystalHost.setAttribute('data-prism-crystal', 'true');
  body.appendChild(crystalHost);

  const effortHost = doc.createElement('div');
  effortHost.setAttribute('data-prism-effort', 'true');
  body.appendChild(effortHost);

  const vial = mountContextVial(store, { doc, win });
  assert.equal(vial.getStats().renderer, '2d');
  assert.equal(vial.getStats().mounted, true);

  let effortSelected = null;
  const slider = mountCrystalSlider(store, {
    doc,
    win,
    onEffortChange(level, idx) {
      effortSelected = { level, idx };
    },
  });

  assert.equal(slider.getStats().crystalCount, 1);
  assert.equal(slider.getStats().effortCount, 1);
  assert.equal(slider.getStats().renderer, '2d');

  // Click the "High" stop button injected inside effortHost
  const stopButtons = effortHost.querySelectorAll('button');
  assert.equal(stopButtons.length, 5);
  stopButtons[3].dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.deepEqual(effortSelected, { level: 'High', idx: 3 });

  // Clean teardown removes every injected DOM node and style
  vial.dispose();
  slider.dispose();

  assert.equal(head.children.length, 0, 'all injected <style> elements must be removed on dispose()');
  assert.equal(crystalHost.children.length, 0, 'crystal overlay canvas must be removed on dispose()');
  assert.equal(effortHost.children.length, 0, 'effort overlay and stops must be removed on dispose()');
  assert.equal(body.children.length, 2, 'only original host elements should remain in body');
});

function collectAllText(node, out = []) {
  if (!node) return out;
  if (node.textContent) out.push(node.textContent);
  for (const c of node.children ?? []) {
    collectAllText(c, out);
  }
  return out;
}

function findElements(root, pred, out = []) {
  if (!root) return out;
  if (pred(root)) out.push(root);
  for (const c of root.children ?? []) {
    findElements(c, pred, out);
  }
  return out;
}

test('mountContextVial real-API mode hides simulation buttons and renders real DSH 1M window & tokens', async () => {
  const { doc, win, body } = createFakeDom();
  doc.baseURI = 'http://127.0.0.1:4152/';
  win.location = {
    href: 'http://127.0.0.1:4152/sessions/session-ba22db74-4336-403e-8441-586698637c7c',
    pathname: '/sessions/session-ba22db74-4336-403e-8441-586698637c7c',
    hash: '',
    search: '',
  };

  const fetchedUrls = [];
  const activeSession = {
    sessionId: 'session-ba22db74-4336-403e-8441-586698637c7c',
    title: '请求权限后安装插件',
    turns: 1,
    steps: 12,
    decodeTokens: 4153,
    decodeMs: 21583,
    decodeTokPerSec: 192.4,
    contextWindow: 1048576,
    usedTokens: 36958,
    surfaceTokens: 23964,
    breakdown: { systemTokens: 1583, toolsTokens: 8202, messageTokens: 22381 },
    totals: {
      uncachedInputTokens: 34164,
      outputTokens: 4153,
      cacheReadTokens: 245888,
      cacheWriteTokens: 0,
    },
    cacheHitRate: 245888 / (245888 + 34164),
    model: { provider: 'deepseek-account', model: 'deepseek-flash', reasoningEffort: 'low' },
    updatedAt: 1700000100000,
  };

  win.fetch = async (url) => {
    fetchedUrls.push(String(url));
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          ok: true,
          source: 'dsh-db',
          fetchedAt: Date.now(),
          activeSession,
          latestUsedSession: activeSession,
          workspaceTotals: {
            sessionCount: 2,
            totalTurns: 1,
            uncachedInputTokens: 34164,
            outputTokens: 4153,
            cacheReadTokens: 245888,
            cacheWriteTokens: 0,
            cacheHitRate: 245888 / (245888 + 34164),
          },
          sessions: [activeSession],
        };
      },
    };
  };

  const store = createConfigStore({ doc, win, storage: null });
  const vial = mountContextVial(store, { doc, win, allowSimulation: false });

  // Wait for initial async fetch microtasks
  await new Promise((r) => setTimeout(r, 10));

  assert.ok(fetchedUrls.length >= 1, 'must poll /dsh-obsidian-prism/usage on mount');
  assert.ok(
    fetchedUrls[0].startsWith('/dsh-obsidian-prism/usage'),
    `unexpected usage URL: ${fetchedUrls[0]}`,
  );
  assert.ok(
    fetchedUrls[0].includes('sessionId=session-ba22db74-4336-403e-8441-586698637c7c'),
    `must pass detected sessionId in query: ${fetchedUrls[0]}`,
  );

  const stats = vial.getStats();
  assert.equal(stats.usedTokens, 36958);
  assert.equal(stats.maxTokens, 1048576);
  assert.equal(stats.dataSource, 'dsh-db');

  const buttons = findElements(body, (n) => n.tagName === 'BUTTON');
  const buttonLabels = buttons.map((b) => b.textContent);
  assert.equal(
    buttonLabels.some((lbl) => lbl.startsWith('模拟')),
    false,
    `real DSH mode must NOT render simulation buttons, got: ${JSON.stringify(buttonLabels)}`,
  );
  assert.ok(buttonLabels.includes('刷新数据'), 'must render real 刷新数据 button');
  assert.ok(buttonLabels.includes('轻晃试管'), 'must render 轻晃试管 button');

  const allText = collectAllText(body).join(' | ');
  assert.ok(allText.includes('DSH 实测'), `badge must read DSH 实测, got: ${allText}`);
  assert.ok(allText.includes('1M'), `must format 1048576 contextWindow as 1M, got: ${allText}`);
  assert.ok(allText.includes('37.0K / 1M'), `must show 37.0K / 1M, got: ${allText}`);
  assert.ok(allText.includes('deepseek-flash'), `must display model info, got: ${allText}`);
  assert.ok(allText.includes('192.4 tok/s'), `must display decode speed, got: ${allText}`);

  vial.dispose();
});

test('mountContextVial handles empty current session with latestUsedSession chip and unreachable DSH state honestly', async () => {
  const { doc, win, body } = createFakeDom();
  doc.baseURI = 'http://127.0.0.1:4152/subpath/';

  const emptySession = {
    sessionId: 'session-4dd5426d-abf2-4b9b-b376-dbdb7948e65d',
    title: null,
    turns: 0,
    steps: 0,
    decodeTokens: 0,
    decodeMs: 0,
    decodeTokPerSec: 0,
    contextWindow: 1048576,
    usedTokens: 0,
    surfaceTokens: 0,
    breakdown: { systemTokens: 0, toolsTokens: 0, messageTokens: 0 },
    totals: { uncachedInputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
    cacheHitRate: null,
    model: null,
    updatedAt: 1700000200000,
  };
  const usedSession = {
    sessionId: 'session-ba22db74-4336-403e-8441-586698637c7c',
    title: '请求权限后安装插件',
    turns: 1,
    steps: 12,
    decodeTokens: 4153,
    decodeMs: 21583,
    decodeTokPerSec: 192.4,
    contextWindow: 1048576,
    usedTokens: 36958,
    surfaceTokens: 23964,
    breakdown: { systemTokens: 1583, toolsTokens: 8202, messageTokens: 22381 },
    totals: {
      uncachedInputTokens: 34164,
      outputTokens: 4153,
      cacheReadTokens: 245888,
      cacheWriteTokens: 0,
    },
    cacheHitRate: 245888 / (245888 + 34164),
    model: { provider: 'deepseek-account', model: 'deepseek-flash', reasoningEffort: 'low' },
    updatedAt: 1700000100000,
  };

  let fetchedUrl = '';
  win.fetch = async (url) => {
    fetchedUrl = String(url);
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          ok: true,
          source: 'dsh-db',
          fetchedAt: Date.now(),
          activeSession: emptySession,
          latestUsedSession: usedSession,
          workspaceTotals: {
            sessionCount: 2,
            totalTurns: 1,
            uncachedInputTokens: 34164,
            outputTokens: 4153,
            cacheReadTokens: 245888,
            cacheWriteTokens: 0,
            cacheHitRate: 245888 / (245888 + 34164),
          },
          sessions: [emptySession, usedSession],
        };
      },
    };
  };

  const store = createConfigStore({ doc, win, storage: null });
  const vial = mountContextVial(store, { doc, win, allowSimulation: false });
  await new Promise((r) => setTimeout(r, 10));

  assert.ok(
    fetchedUrl.startsWith('/subpath/dsh-obsidian-prism/usage'),
    `must normalize document.baseURI mount prefix, got: ${fetchedUrl}`,
  );
  assert.equal(vial.getStats().usedTokens, 0);
  assert.equal(vial.getStats().maxTokens, 1048576);

  const allText = collectAllText(body).join(' | ');
  assert.ok(allText.includes('0 / 1M'), `must show 0 / 1M on empty session, got: ${allText}`);
  assert.ok(
    allText.includes('请求权限后安装插件'),
    `must surface latestUsedSession chip on empty session, got: ${allText}`,
  );
  assert.ok(allText.includes('工作区累计'), `must show workspace totals, got: ${allText}`);

  // Clicking the latest-session chip switches the view to latestUsedSession
  const chipBtn = findElements(
    body,
    (n) => n.tagName === 'BUTTON' && n.textContent.includes('请求权限后安装插件'),
  )[0];
  assert.ok(chipBtn, 'must render clickable latestUsedSession chip button');
  chipBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.equal(vial.getStats().usedTokens, 36958);

  vial.dispose();

  // Unreachable API in real DSH mode (allowSimulation: false)
  const dom2 = createFakeDom();
  dom2.win.fetch = async () => {
    throw new Error('ECONNREFUSED');
  };
  const store2 = createConfigStore({ doc: dom2.doc, win: dom2.win, storage: null });
  const vial2 = mountContextVial(store2, { doc: dom2.doc, win: dom2.win, allowSimulation: false });
  await new Promise((r) => setTimeout(r, 10));

  const btns2 = findElements(dom2.body, (n) => n.tagName === 'BUTTON').map((b) => b.textContent);
  assert.equal(btns2.some((lbl) => lbl.startsWith('模拟')), false);
  assert.ok(btns2.includes('重试'), `unreachable mode must show 重试 button, got: ${JSON.stringify(btns2)}`);
  const text2 = collectAllText(dom2.body).join(' | ');
  assert.ok(text2.includes('未连接 DSH 用量接口'), `must display honest disconnected notice, got: ${text2}`);
  vial2.dispose();

  // Standalone preview mode (allowSimulation: true, no DSH API) renders simulation buttons
  const dom3 = createFakeDom();
  const store3 = createConfigStore({ doc: dom3.doc, win: dom3.win, storage: null });
  const vial3 = mountContextVial(store3, { doc: dom3.doc, win: dom3.win, allowSimulation: true });
  const btns3 = findElements(dom3.body, (n) => n.tagName === 'BUTTON').map((b) => b.textContent);
  assert.ok(btns3.includes('模拟 25%'));
  assert.ok(btns3.includes('模拟 65%'));
  assert.ok(btns3.includes('模拟 90%'));
  vial3.dispose();
});

test('Upgrade 3: default vial position is bottom-left (left: 14px, bottom: 54px) and popover opens to the right', () => {
  const { doc, win, body } = createFakeDom();
  const store = createConfigStore({ doc, win, storage: null });
  const vial = mountContextVial(store, { doc, win, allowSimulation: true });

  const rootEl = findElements(body, (n) => n.hasAttribute?.('data-dsh-prism-vial'))[0];
  assert.ok(rootEl, 'vial root element must be mounted');
  assert.equal(rootEl.style.left, '14px');
  assert.equal(rootEl.style.bottom, '54px');
  assert.equal(rootEl.style.right, 'auto');
  assert.equal(rootEl.style.top, 'auto');

  const popoverEl = findElements(rootEl, (n) => n.hasAttribute?.('data-dsh-prism-vial-popover'))[0];
  assert.ok(popoverEl, 'popover element must exist');
  assert.equal(popoverEl.style.left, '64px', 'popover must open to the right when docked on left');
  assert.equal(popoverEl.style.right, 'auto');

  // Move to custom position and click 归位 (resetPosBtn)
  store.set({ vialPosition: { x: 400, y: 300 } });
  assert.equal(rootEl.style.left, '400px');
  assert.equal(rootEl.style.top, '300px');

  const resetBtn = findElements(
    rootEl,
    (n) => n.tagName === 'BUTTON' && n.textContent === '归位',
  )[0];
  assert.ok(resetBtn, 'must find 归位 button');
  resetBtn.dispatchEvent({ type: 'click', stopPropagation() {} });

  assert.equal(rootEl.style.left, '14px');
  assert.equal(rootEl.style.bottom, '54px');
  assert.equal(rootEl.style.right, 'auto');
  assert.equal(rootEl.style.top, 'auto');

  vial.dispose();
});

test('Upgrade 4: detectPageSessionHint extracts [data-conversation-session] (full & bare UUID), [class*="crumbCurrent"], and doc.title, and 刷新数据 switches from empty to latestUsedSession', async () => {
  const { doc, win, body } = createFakeDom();
  doc.baseURI = 'http://127.0.0.1:4152/';

  // 1. Mount conversation node with bare UUID on data-conversation-session and breadcrumb title
  const convNode = doc.createElement('div');
  convNode.setAttribute('data-conversation-session', '4dfba678-5a9f-4547-90e2-178bc41e1736');
  body.appendChild(convNode);

  const crumbNode = doc.createElement('span');
  crumbNode.className = 'mP3x_crumbCurrent_9a1';
  crumbNode.textContent = '当前最强模型是什么';
  body.appendChild(crumbNode);

  const newestSession = {
    sessionId: 'session-4dfba678-5a9f-4547-90e2-178bc41e1736',
    title: '当前最强模型是什么',
    turns: 1,
    steps: 4,
    decodeTokens: 1143,
    decodeMs: 6723,
    decodeTokPerSec: 170.0,
    contextWindow: 1048576,
    usedTokens: 21450,
    surfaceTokens: 15100,
    sessionTotalTokens: 58868,
    breakdown: { systemTokens: 1583, toolsTokens: 8202, messageTokens: 11665 },
    totals: {
      uncachedInputTokens: 3197,
      outputTokens: 1143,
      cacheReadTokens: 54528,
      cacheWriteTokens: 0,
    },
    cacheHitRate: 54528 / (54528 + 3197),
    model: { provider: 'deepseek-account', model: 'deepseek-chat', reasoningEffort: null },
    updatedAt: 1795510306000,
  };

  const emptySession = {
    sessionId: 'session-00000000-0000-0000-0000-000000000000',
    title: null,
    turns: 0,
    steps: 0,
    decodeTokens: 0,
    decodeMs: 0,
    decodeTokPerSec: 0,
    contextWindow: 1048576,
    usedTokens: 0,
    surfaceTokens: 0,
    sessionTotalTokens: 0,
    breakdown: { systemTokens: 0, toolsTokens: 0, messageTokens: 0 },
    totals: { uncachedInputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
    cacheHitRate: null,
    model: null,
    updatedAt: 1795510400000,
  };

  const fetchedUrls = [];
  let returnEmptyActive = false;

  win.fetch = async (url) => {
    fetchedUrls.push(String(url));
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          ok: true,
          source: 'dsh-db',
          fetchedAt: Date.now(),
          activeSession: returnEmptyActive ? emptySession : newestSession,
          latestUsedSession: newestSession,
          workspaceTotals: {
            sessionCount: 2,
            totalTurns: 1,
            uncachedInputTokens: 3197,
            outputTokens: 1143,
            cacheReadTokens: 54528,
            cacheWriteTokens: 0,
            cacheHitRate: 54528 / (54528 + 3197),
          },
          sessions: [newestSession, emptySession],
        };
      },
    };
  };

  const store = createConfigStore({ doc, win, storage: null });
  const vial = mountContextVial(store, { doc, win, allowSimulation: false });
  await new Promise((r) => setTimeout(r, 10));

  assert.ok(
    fetchedUrls[0].includes('sessionId=session-4dfba678-5a9f-4547-90e2-178bc41e1736'),
    `bare UUID on [data-conversation-session] must normalize to session-<uuid>, got: ${fetchedUrls[0]}`,
  );
  assert.ok(
    fetchedUrls[0].includes(`title=${encodeURIComponent('当前最强模型是什么')}`),
    `must extract title from [class*="crumbCurrent"], got: ${fetchedUrls[0]}`,
  );

  // Verify popover renders complete matching metrics (本轮累计: 58.9K tok · 缓存命中 95% · 1 轮 4 步 · 170 tok/s)
  const text1 = collectAllText(body).join(' | ');
  assert.ok(text1.includes('当前最强模型是什么'), `must show active conversation title, got: ${text1}`);
  assert.ok(text1.includes('本轮累计: 58.9K tok'), `must show session throughput 58.9K tok, got: ${text1}`);
  assert.ok(text1.includes('1 轮 4 步'), `must show 1 轮 4 步, got: ${text1}`);

  // 2. Test doc.title fallback when crumbCurrent is removed
  crumbNode.remove();
  convNode.remove();
  doc.title = '当前最强模型是什么 — DeepSeek Harness';

  // Simulate being on an empty session and clicking 刷新数据: should reset pinnedSessionId, pass _t=, and switch to latestUsedSession
  returnEmptyActive = true;
  const refreshBtn = findElements(
    body,
    (n) => n.tagName === 'BUTTON' && n.textContent === '刷新数据',
  )[0];
  assert.ok(refreshBtn, 'must find 刷新数据 button');
  refreshBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  await new Promise((r) => setTimeout(r, 10));

  const lastUrl = fetchedUrls[fetchedUrls.length - 1];
  assert.ok(
    lastUrl.includes(`title=${encodeURIComponent('当前最强模型是什么')}`),
    `must extract title from doc.title before " — ", got: ${lastUrl}`,
  );
  assert.ok(lastUrl.includes('_t='), `manual refresh must append cache-buster _t=, got: ${lastUrl}`);
  assert.equal(
    vial.getStats().activeSessionId,
    newestSession.sessionId,
    'clicking 刷新数据 on an empty session must switch to latestUsedSession',
  );
  assert.equal(vial.getStats().usedTokens, 21450);

  vial.dispose();
});

test('Upgrade 5: settings menu & dialog occlusion yields context vial z-index and pointer-events', () => {
  const { doc, win, body } = createFakeDom();
  const store = createConfigStore({ doc, win, storage: null });
  const vial = mountContextVial(store, { doc, win, allowSimulation: true });

  const rootEl = findElements(body, (n) => n.hasAttribute?.('data-dsh-prism-vial'))[0];
  assert.ok(rootEl);
  assert.equal(rootEl.hasAttribute('data-occluded-by-menu'), false);

  // Open vial popover first
  rootEl.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 20, clientY: 700, pointerId: 1 });
  rootEl.dispatchEvent({ type: 'pointerup', button: 0, clientX: 20, clientY: 700, pointerId: 1 });
  assert.equal(rootEl.getAttribute('data-popover-open'), 'true');

  // Now simulate DSH opening bottom-left user profile settings menu ([role="menu"]) overlapping the vial
  const menuEl = doc.createElement('div');
  menuEl.setAttribute('role', 'menu');
  menuEl.getBoundingClientRect = () => ({
    left: 10,
    top: 580,
    right: 220,
    bottom: 760,
    width: 210,
    height: 180,
  });
  body.appendChild(menuEl);

  doc.dispatchEvent({ type: 'pointerdown', target: menuEl });

  assert.equal(rootEl.getAttribute('data-occluded-by-menu'), 'true');
  assert.equal(rootEl.getAttribute('data-occluded-intersect'), 'true');
  assert.equal(rootEl.style.zIndex, '1');
  assert.equal(rootEl.style.pointerEvents, 'none');
  assert.equal(rootEl.style.opacity, '0');
  assert.equal(rootEl.hasAttribute('data-popover-open'), false, 'popover must close when menu opens');

  // Close the menu and verify vial restores interactivity and opacity
  menuEl.remove();
  doc.dispatchEvent({ type: 'pointerdown', target: body });

  assert.equal(rootEl.hasAttribute('data-occluded-by-menu'), false);
  assert.equal(rootEl.style.zIndex, '');
  assert.equal(rootEl.style.pointerEvents, '');
  assert.equal(rootEl.style.opacity, '');

  // A [role="dialog"] inside a <div hidden> ancestor must NOT trigger data-occluded-by-menu
  const hiddenBackdrop = doc.createElement('div');
  hiddenBackdrop.hidden = true;
  const dialogInHidden = doc.createElement('div');
  dialogInHidden.setAttribute('role', 'dialog');
  dialogInHidden.setAttribute('aria-modal', 'true');
  hiddenBackdrop.appendChild(dialogInHidden);
  body.appendChild(hiddenBackdrop);

  doc.dispatchEvent({ type: 'pointerdown', target: body });
  assert.equal(
    rootEl.hasAttribute('data-occluded-by-menu'),
    false,
    'dialog inside [hidden] ancestor must NOT occlude vial',
  );

  // Removing hidden from the ancestor MUST trigger data-occluded-by-menu="true"
  hiddenBackdrop.hidden = false;
  doc.dispatchEvent({ type: 'pointerdown', target: dialogInHidden });
  assert.equal(
    rootEl.getAttribute('data-occluded-by-menu'),
    'true',
    'removing hidden from ancestor must trigger data-occluded-by-menu',
  );

  hiddenBackdrop.hidden = true;
  doc.dispatchEvent({ type: 'pointerdown', target: body });
  assert.equal(rootEl.hasAttribute('data-occluded-by-menu'), false);

  vial.dispose();
});

test('detectPageSessionHint ignores .model-option[data-selected="true"] inside [role="menu"] or [data-composer-seat] and matches .tree-item.active', async () => {
  const { doc, win, body } = createFakeDom();
  doc.baseURI = 'http://127.0.0.1:4152/';

  // Mount composer seat with a selected model option inside [role="menu"]
  const composerSeat = doc.createElement('div');
  composerSeat.setAttribute('data-composer-seat', '');
  const modelMenu = doc.createElement('div');
  modelMenu.setAttribute('role', 'menu');
  modelMenu.hidden = true;
  const modelOpt = doc.createElement('button');
  modelOpt.className = 'model-option';
  modelOpt.setAttribute('data-model', 'DeepSeek-V4.1-Flash');
  modelOpt.setAttribute('data-selected', 'true');
  modelOpt.textContent = 'DeepSeek-V4.1-Flash';
  modelMenu.appendChild(modelOpt);
  composerSeat.appendChild(modelMenu);
  body.appendChild(composerSeat);

  // Mount sidebar with .tree-item.active
  const sidebar = doc.createElement('aside');
  sidebar.setAttribute('data-sidebar', '');
  const treeItem = doc.createElement('button');
  treeItem.className = 'tree-item active';
  treeItem.textContent = '新会话';
  sidebar.appendChild(treeItem);
  body.appendChild(sidebar);

  const fetchedUrls = [];
  win.fetch = async (url) => {
    fetchedUrls.push(String(url));
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          ok: true,
          source: 'dsh-db',
          fetchedAt: Date.now(),
          activeSession: null,
          latestUsedSession: null,
          workspaceTotals: {
            sessionCount: 0,
            totalTurns: 0,
            uncachedInputTokens: 0,
            outputTokens: 0,
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
            cacheHitRate: null,
          },
          sessions: [],
        };
      },
    };
  };

  const store = createConfigStore({ doc, win, storage: null });
  const vial = mountContextVial(store, { doc, win, allowSimulation: false });
  await new Promise((r) => setTimeout(r, 10));

  assert.ok(fetchedUrls.length >= 1);
  assert.equal(
    fetchedUrls[0].includes('DeepSeek-V4.1-Flash'),
    false,
    `must NOT match model-option as session title: ${fetchedUrls[0]}`,
  );
  assert.ok(
    fetchedUrls[0].includes(`title=${encodeURIComponent('新会话')}`),
    `must match sidebar .tree-item.active title: ${fetchedUrls[0]}`,
  );

  vial.dispose();
});
