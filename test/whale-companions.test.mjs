import test from 'node:test';
import assert from 'node:assert/strict';

import { createConfigStore } from '../src/core/config.js';
import {
  FIXED_DT,
  GRAVITY,
  RESTITUTION,
  STACK_OVERLAP_PX,
  MAX_STACK_HEIGHT,
  RAINBOW_DURATION,
  COMPANION_SPRITES,
  createCompanionRig,
  mountWhaleCompanions,
} from '../src/engines/whale-companions.js';

const EXPECTED_CAST = [
  { id: 'whale-chan', width: 16, height: 16, frames: ['idle', 'blink', 'walk1', 'walk2', 'happy'] },
  { id: 'mini-whale', width: 14, height: 11, frames: ['idle', 'bob', 'spout'] },
  { id: 'prism-jelly', width: 12, height: 13, frames: ['float1', 'float2', 'glow'] },
  { id: 'coral-crab', width: 12, height: 9, frames: ['idle', 'scuttle1', 'scuttle2', 'pinch'] },
];

test('initializes all 4 pixel companions with valid sprite pixel maps and rail positions', () => {
  assert.equal(FIXED_DT, 1 / 60);
  assert.equal(GRAVITY, 980);
  assert.equal(RESTITUTION, 0.28);
  assert.equal(STACK_OVERLAP_PX, 22);
  assert.equal(MAX_STACK_HEIGHT, 4);
  assert.equal(RAINBOW_DURATION, 5.0);

  for (const spec of EXPECTED_CAST) {
    const sprite = COMPANION_SPRITES[spec.id];
    assert.ok(sprite, `missing sprite definition for ${spec.id}`);
    assert.equal(sprite.width, spec.width, `${spec.id} width mismatch`);
    assert.equal(sprite.height, spec.height, `${spec.id} height mismatch`);
    assert.ok(sprite.palette && typeof sprite.palette === 'object', `${spec.id} missing palette`);

    for (const frameName of spec.frames) {
      const grid = sprite.frames[frameName];
      assert.ok(Array.isArray(grid), `${spec.id} missing frame '${frameName}'`);
      assert.equal(
        grid.length,
        spec.height,
        `${spec.id}.${frameName} row count expected ${spec.height}, got ${grid.length}`,
      );
      for (let r = 0; r < grid.length; r += 1) {
        assert.equal(
          grid[r].length,
          spec.width,
          `${spec.id}.${frameName}[${r}] col count expected ${spec.width}, got ${grid[r].length}`,
        );
        for (const ch of grid[r]) {
          if (ch !== '.') {
            assert.ok(
              typeof sprite.palette[ch] === 'string' && sprite.palette[ch].length > 0,
              `${spec.id}.${frameName} uses unmapped palette key '${ch}'`,
            );
          }
        }
      }
    }
  }

  const rig = createCompanionRig({ railWidth: 640 });
  const list = rig.getCompanions();
  assert.equal(list.length, 4);
  assert.deepEqual(
    list.map((c) => c.id),
    EXPECTED_CAST.map((c) => c.id),
  );

  for (const c of list) {
    assert.ok(Number.isFinite(c.x) && c.x >= 0 && c.x <= 640, `${c.id} x=${c.x} out of rail bounds`);
    assert.equal(c.y, 0, `${c.id} should start grounded on rail y=0`);
    assert.equal(c.stackParentId, null);
    assert.equal(rig.getStackHeight(c.id), 1);
    assert.ok(COMPANION_SPRITES[c.id].frames[c.frame], `${c.id} initial frame '${c.frame}' must exist`);
  }
});

test('poke(id) imparts upward jump velocity, emits particles, and gravity returns companion to y = 0', () => {
  const rig = createCompanionRig({ railWidth: 600, seed: 42 });

  assert.equal(rig.getParticles().length, 0);
  rig.poke('whale-chan');

  const poked = rig.getCompanions().find((c) => c.id === 'whale-chan');
  assert.ok(poked.vy > 100, `expected upward jump velocity vy > 100, got ${poked.vy}`);
  assert.ok(rig.getParticles().length > 0, 'poke should emit pixel particles');

  // Step forward briefly — companion should rise above rail
  for (let i = 0; i < 6; i += 1) {
    rig.step(1 / 60);
  }
  const midAir = rig.getCompanions().find((c) => c.id === 'whale-chan');
  assert.ok(midAir.y > 5, `expected companion airborne y > 5, got ${midAir.y}`);

  // Step forward enough for jump + restitution bounce to settle back on ground
  for (let i = 0; i < 180; i += 1) {
    rig.step(1 / 60);
  }
  const landed = rig.getCompanions().find((c) => c.id === 'whale-chan');
  assert.equal(landed.y, 0, `expected companion settled on rail y=0, got ${landed.y}`);
  assert.equal(landed.vy, 0, `expected vy=0 after settling, got ${landed.vy}`);

  // Guard invalid/huge dt values
  rig.step(Number.NaN);
  rig.step(-0.5);
  rig.step(10);
  const afterGuard = rig.getCompanions().find((c) => c.id === 'whale-chan');
  assert.ok(Number.isFinite(afterGuard.x) && Number.isFinite(afterGuard.y));
});

test('drag-and-drop stacking builds towers up to 4 high and triggers Rainbow Prism Easter Egg', () => {
  const rig = createCompanionRig({ railWidth: 640, seed: 7 });
  const base = rig.getCompanions().find((c) => c.id === 'whale-chan');
  const baseX = base.x;

  // Dropping far away (> 22px) does NOT stack
  rig.startDrag('mini-whale', baseX + 120, 40);
  rig.moveDrag('mini-whale', baseX + 100, 45);
  rig.endDrag('mini-whale');
  let mini = rig.getCompanions().find((c) => c.id === 'mini-whale');
  assert.equal(mini.stackParentId, null, 'drop outside 22px overlap should not stack');
  assert.equal(rig.getStackHeight('whale-chan'), 1);

  // Stack 2nd: mini-whale onto whale-chan (within 22px overlap)
  rig.startDrag('mini-whale', mini.x, 10);
  rig.moveDrag('mini-whale', baseX + 8, 42);
  rig.endDrag('mini-whale');

  mini = rig.getCompanions().find((c) => c.id === 'mini-whale');
  assert.equal(mini.stackParentId, 'whale-chan');
  assert.equal(rig.getStackHeight('whale-chan'), 2);
  assert.equal(rig.getStackHeight('mini-whale'), 2);
  assert.ok(mini.y > 0, 'stacked companion should sit above base companion head');
  assert.equal(rig.rainbowTimer, 0, '2-stack should not trigger 4-stack rainbow egg');

  // Poking bottom companion wobbles tower while keeping stack intact
  rig.poke('whale-chan');
  rig.step(1 / 60);
  rig.step(1 / 60);
  const wobblingMini = rig.getCompanions().find((c) => c.id === 'mini-whale');
  assert.equal(wobblingMini.stackParentId, 'whale-chan', 'poking base should preserve stack');
  assert.ok(Math.abs(wobblingMini.wobbleOffset) > 0, 'tower should wobble when bottom is poked');

  // Let tower settle before stacking remaining companions
  for (let i = 0; i < 120; i += 1) {
    rig.step(1 / 60);
  }
  const settledBase = rig.getCompanions().find((c) => c.id === 'whale-chan');

  // Stack 3rd: prism-jelly onto tower
  rig.startDrag('prism-jelly', settledBase.x, 20);
  rig.moveDrag('prism-jelly', settledBase.x - 5, 72);
  rig.endDrag('prism-jelly');
  assert.equal(rig.getStackHeight('whale-chan'), 3);
  assert.equal(rig.getStackHeight('prism-jelly'), 3);
  assert.equal(rig.rainbowTimer, 0, '3-stack should not trigger 4-stack rainbow egg');

  // Stack 4th: coral-crab onto tower -> triggers Rainbow Prism Easter Egg!
  rig.startDrag('coral-crab', settledBase.x, 20);
  rig.moveDrag('coral-crab', settledBase.x + 4, 96);
  rig.endDrag('coral-crab');

  assert.equal(rig.getStackHeight('whale-chan'), 4);
  assert.equal(rig.getStackHeight('coral-crab'), 4);
  assert.equal(rig.getStackHeight(), 4);
  assert.ok(rig.rainbowTimer > 0, `4-stack must trigger rainbowTimer > 0, got ${rig.rainbowTimer}`);
  assert.ok(
    Math.abs(rig.rainbowTimer - RAINBOW_DURATION) < 1e-6,
    `expected rainbowTimer=${RAINBOW_DURATION}, got ${rig.rainbowTimer}`,
  );
  assert.ok(
    rig.getParticles().some((p) => p.kind === 'rainbow' || p.kind === 'star'),
    'rainbow easter egg should emit rainbow/prism sparkles',
  );

  // Rainbow timer counts down cleanly
  for (let i = 0; i < 60; i += 1) {
    rig.step(1 / 60);
  }
  assert.ok(rig.rainbowTimer < RAINBOW_DURATION && rig.rainbowTimer > 3.5);
});

test('autonomous patrol and setRailWidth keep companions strictly within rail bounds', () => {
  const rig = createCompanionRig({ railWidth: 500, seed: 123 });
  const initialX = rig.getCompanions().map((c) => c.x);

  // Run 8 seconds of autonomous AI patrol
  for (let i = 0; i < 480; i += 1) {
    rig.step(1 / 60);
  }
  const afterPatrol = rig.getCompanions();
  let movedCount = 0;
  for (let i = 0; i < afterPatrol.length; i += 1) {
    assert.ok(afterPatrol[i].x >= 0 && afterPatrol[i].x <= 500);
    if (Math.abs(afterPatrol[i].x - initialX[i]) > 1) movedCount += 1;
  }
  assert.ok(movedCount >= 1, 'expected at least one companion to autonomously patrol along rail');

  // Shrink rail width -> all companions clamped within new rail bounds
  rig.setRailWidth(200);
  for (const c of rig.getCompanions()) {
    assert.ok(c.x >= 0 && c.x <= 200, `${c.id} x=${c.x} exceeded shrunken railWidth 200`);
  }
});

test('autonomous patrol respects [railLeftPad, railWidth - 24], allows manual drag anywhere, and softly repels close ground companions', () => {
  const railWidth = 720;
  const expectedLeftPad = Math.min(230, railWidth * 0.34); // 230
  const expectedRightBound = railWidth - 24; // 696
  const rig = createCompanionRig({ railWidth, seed: 99 });

  // Run 15 seconds of autonomous strolling — no companion should enter the top-left pill zone
  for (let i = 0; i < 900; i += 1) {
    rig.step(1 / 60);
    for (const c of rig.getCompanions()) {
      assert.ok(
        c.x >= expectedLeftPad - 1e-6 && c.x <= expectedRightBound + 1e-6,
        `${c.id} drifted to x=${c.x}, expected within [${expectedLeftPad}, ${expectedRightBound}]`,
      );
    }
  }

  // User can still manually drag a companion anywhere across [0, railWidth] (including left of railLeftPad)
  rig.startDrag('whale-chan', 60, 0);
  rig.moveDrag('whale-chan', 55, 0);
  rig.endDrag('whale-chan');
  const dragged = rig.getCompanions().find((c) => c.id === 'whale-chan');
  assert.ok(dragged.x < expectedLeftPad && dragged.x >= 0, `expected manual drag x=55 preserved, got ${dragged.x}`);

  // Gentle soft horizontal repulsion pushes two close non-stacked ground companions apart
  const rig2 = createCompanionRig({ railWidth: 640, seed: 55 });
  const whale = rig2.getCompanions().find((c) => c.id === 'whale-chan');
  // Place mini-whale on ground (y = 0) right next to whale-chan (24px away, < 34px repulsion, not stacked)
  rig2.startDrag('mini-whale', whale.x + 24, 0);
  rig2.moveDrag('mini-whale', whale.x + 24, 0);
  rig2.endDrag('mini-whale');

  const beforeA = rig2.getCompanions().find((c) => c.id === 'whale-chan');
  const beforeB = rig2.getCompanions().find((c) => c.id === 'mini-whale');
  assert.equal(beforeB.stackParentId, null, 'ground drop at y=0 should not stack');
  const distBefore = Math.abs(beforeB.x - beforeA.x);
  assert.ok(distBefore < 34);

  for (let i = 0; i < 20; i += 1) {
    rig2.step(1 / 60);
  }
  const afterA = rig2.getCompanions().find((c) => c.id === 'whale-chan');
  const afterB = rig2.getCompanions().find((c) => c.id === 'mini-whale');
  const distAfter = Math.abs(afterB.x - afterA.x);
  assert.ok(
    distAfter > distBefore + 1,
    `expected soft repulsion to increase separation (${distBefore} -> ${distAfter})`,
  );
});

function createFakeEnvironment() {
  const winListeners = new Map();
  const docListeners = new Map();
  let rafSeq = 1;
  const rafQueue = new Map();
  let timerSeq = 1;
  const timers = new Map();
  const resizeObservers = [];
  const mutationObservers = [];
  const ctxCalls = { imageSmoothingEnabled: null, fillRectCount: 0, clearRectCount: 0 };
  let rectReads = 0;

  function makeEl(tag = 'div') {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    let rect = { left: 120, top: 480, width: 640, height: 110, right: 760, bottom: 590 };

    const el = {
      tagName: tag.toUpperCase(),
      textContent: '',
      width: 0,
      height: 0,
      parentNode: null,
      children,
      isConnected: true,
      style: {},
      getAttribute(k) {
        return attrs.has(k) ? attrs.get(k) : null;
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
      },
      removeAttribute(k) {
        attrs.delete(k);
      },
      hasAttribute(k) {
        return attrs.has(k);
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
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn);
      },
      dispatchEvent(ev) {
        const set = listeners.get(ev.type);
        if (!set) return;
        for (const fn of [...set]) fn(ev);
      },
      setPointerCapture() {},
      releasePointerCapture() {},
      getBoundingClientRect() {
        rectReads += 1;
        return { ...rect };
      },
      _setRect(next) {
        rect = { ...rect, ...next };
      },
      _listenerCount() {
        let total = 0;
        for (const s of listeners.values()) total += s.size;
        return total;
      },
      getContext(type) {
        if (type !== '2d') return null;
        return {
          set imageSmoothingEnabled(v) {
            ctxCalls.imageSmoothingEnabled = v;
          },
          get imageSmoothingEnabled() {
            return ctxCalls.imageSmoothingEnabled;
          },
          save() {},
          restore() {},
          translate() {},
          scale() {},
          beginPath() {},
          ellipse() {},
          arc() {},
          fill() {},
          stroke() {},
          createRadialGradient() {
            return { addColorStop() {} };
          },
          clearRect() {
            ctxCalls.clearRectCount += 1;
          },
          fillRect() {
            ctxCalls.fillRectCount += 1;
          },
          fillStyle: '',
          strokeStyle: '',
          globalAlpha: 1,
          lineWidth: 1,
        };
      },
    };
    return el;
  }

  const body = makeEl('body');
  const documentElement = makeEl('html');
  documentElement.appendChild(body);

  const composer = makeEl('div');
  composer.setAttribute('data-composer-seat', 'true');
  body.appendChild(composer);

  const doc = {
    hidden: false,
    body,
    documentElement,
    createElement(tag) {
      return makeEl(tag);
    },
    querySelector(sel) {
      if (sel.includes('data-composer-seat')) return composer.isConnected ? composer : null;
      return null;
    },
    querySelectorAll(sel) {
      if (sel.includes('data-composer-seat')) return composer.isConnected ? [composer] : [];
      return [];
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev) {
      const set = docListeners.get(ev.type);
      if (!set) return;
      for (const fn of [...set]) fn(ev);
    },
  };

  class FakeResizeObserver {
    constructor(cb) {
      this.cb = cb;
      this.observed = new Set();
      this.disconnected = false;
      resizeObservers.push(this);
    }
    observe(target) {
      this.observed.add(target);
    }
    disconnect() {
      this.disconnected = true;
      this.observed.clear();
    }
  }

  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.disconnected = false;
      mutationObservers.push(this);
    }
    observe() {}
    disconnect() {
      this.disconnected = true;
    }
  }

  const win = {
    devicePixelRatio: 2,
    innerWidth: 1280,
    innerHeight: 800,
    ResizeObserver: FakeResizeObserver,
    MutationObserver: FakeMutationObserver,
    performance: { now: () => 1000 },
    getComputedStyle() {
      return { display: 'block', visibility: 'visible', opacity: '1', borderTopLeftRadius: '16px' };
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
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev) {
      const set = winListeners.get(ev.type);
      if (!set) return;
      for (const fn of [...set]) fn(ev);
    },
  };

  function flushRaf(nowMs = 1016) {
    const entries = [...rafQueue.entries()];
    rafQueue.clear();
    for (const [, cb] of entries) cb(nowMs);
  }

  function countListeners(map) {
    let total = 0;
    for (const s of map.values()) total += s.size;
    return total;
  }

  return {
    doc,
    win,
    body,
    composer,
    ctxCalls,
    rafQueue,
    timers,
    resizeObservers,
    mutationObservers,
    flushRaf,
    getWinListenerCount: () => countListeners(winListeners),
    getDocListenerCount: () => countListeners(docListeners),
    getRectReadCount: () => rectReads,
  };
}

test('mountWhaleCompanions degrades cleanly in headless/no-DOM environment', () => {
  const store = createConfigStore({ doc: null, win: null, storage: null });
  const handle = mountWhaleCompanions(store, { doc: null, win: null });

  assert.equal(typeof handle.update, 'function');
  assert.equal(typeof handle.refreshTarget, 'function');
  assert.equal(typeof handle.poke, 'function');
  assert.equal(typeof handle.triggerRainbow, 'function');
  assert.equal(typeof handle.dispose, 'function');
  assert.equal(typeof handle.getStats, 'function');

  handle.update();
  handle.refreshTarget();
  handle.poke('whale-chan');
  handle.triggerRainbow();

  const stats = handle.getStats();
  assert.equal(stats.active, false);
  assert.equal(stats.sleeping, true);
  assert.equal(stats.backend, 'none');
  assert.equal(stats.companionCount, 4);

  handle.dispose();
  // Second dispose is a safe no-op
  handle.dispose();
});

test('mountWhaleCompanions mounts crisp pointer-safe overlay, supports interactions, sleep/wake, and 100% cleanup on dispose', () => {
  const env = createFakeEnvironment();
  const store = createConfigStore({ doc: env.doc, win: env.win, storage: null });
  const handle = mountWhaleCompanions(store, { doc: env.doc, win: env.win });

  // Stage should be mounted on body right above composer with pointer-events: none
  const stage = env.body.children.find(
    (el) => el.getAttribute('data-dsh-whale-companions') === 'stage',
  );
  assert.ok(stage, 'companion stage element should be appended to document body');
  assert.equal(stage.style.pointerEvents, 'none', 'stage container MUST be pointer-events: none');
  assert.equal(stage.style.height, '120px');

  // Canvas & 4 hit buttons with pointer-events: auto
  const canvas = stage.children.find((el) => el.tagName === 'CANVAS');
  assert.ok(canvas, 'stage must include a canvas');
  assert.equal(canvas.style.pointerEvents, 'none');

  const hitButtons = stage.children.filter((el) => el.hasAttribute('data-whale-companion-hit'));
  assert.equal(hitButtons.length, 4, 'must render 4 individual hit buttons');
  for (const btn of hitButtons) {
    assert.equal(btn.style.pointerEvents, 'auto');
    assert.equal(btn.style.cursor, 'grab');
  }

  // Render a frame and confirm crisp pixel rendering (imageSmoothingEnabled === false)
  env.flushRaf(1016);
  assert.equal(env.ctxCalls.imageSmoothingEnabled, false);
  assert.ok(env.ctxCalls.fillRectCount > 0, 'canvas should render pixel rects');

  // Click whale-chan button -> pokes & shows speech bubble
  const whaleBtn = hitButtons.find(
    (b) => b.getAttribute('data-whale-companion-hit') === 'whale-chan',
  );
  whaleBtn.dispatchEvent({ type: 'pointerdown', pointerId: 1, clientX: 200, clientY: 460, button: 0 });
  env.win.dispatchEvent({ type: 'pointerup', pointerId: 1, clientX: 200, clientY: 460 });

  const bubble = stage.children.find((el) => el.hasAttribute('data-whale-companion-bubble'));
  assert.ok(bubble, 'speech bubble element should exist');
  assert.ok(bubble.textContent.length > 0, 'clicking companion should show speech bubble text');

  // Double-click whale-chan -> triggers Rainbow Prism Easter Egg
  whaleBtn.dispatchEvent({ type: 'dblclick' });
  assert.ok(handle.getStats().rainbowTimer > 0, 'double-clicking whale-chan should trigger rainbow');
  assert.ok(bubble.textContent.includes('极光叠叠乐'), `expected rainbow bubble, got ${bubble.textContent}`);

  // Pointer drag via DOM performs zero getBoundingClientRect calls in pointermove
  const miniBtn = hitButtons.find(
    (b) => b.getAttribute('data-whale-companion-hit') === 'mini-whale',
  );
  const rectReadsBeforeDrag = env.getRectReadCount();
  miniBtn.dispatchEvent({ type: 'pointerdown', pointerId: 7, clientX: 380, clientY: 465, button: 0 });
  env.win.dispatchEvent({ type: 'pointermove', pointerId: 7, clientX: 268, clientY: 420 });
  env.win.dispatchEvent({ type: 'pointermove', pointerId: 7, clientX: 266, clientY: 418 });
  assert.equal(
    env.getRectReadCount(),
    rectReadsBeforeDrag,
    'pointermove MUST NOT trigger forced layout reflow via getBoundingClientRect',
  );
  env.win.dispatchEvent({ type: 'pointerup', pointerId: 7, clientX: 266, clientY: 418 });

  // Sleeps when document.hidden, window blurred, modules.whaleCompanions === false, or preset === 'silent'
  env.doc.hidden = true;
  env.doc.dispatchEvent({ type: 'visibilitychange' });
  assert.equal(handle.getStats().sleeping, true, 'must sleep when document.hidden');

  env.doc.hidden = false;
  env.doc.dispatchEvent({ type: 'visibilitychange' });
  assert.equal(handle.getStats().sleeping, false, 'must wake when document becomes visible');

  env.win.dispatchEvent({ type: 'blur' });
  assert.equal(handle.getStats().sleeping, true, 'must sleep when window is blurred');

  env.win.dispatchEvent({ type: 'focus' });
  assert.equal(handle.getStats().sleeping, false, 'must wake when window regains focus');

  store.applyPreset('silent');
  handle.update();
  assert.equal(handle.getStats().sleeping, true, 'must sleep in silent preset');
  assert.equal(stage.style.display, 'none', 'stage should hide in silent preset');

  store.applyPreset('full');
  handle.update();
  assert.equal(handle.getStats().sleeping, false);

  // Explicit modules.whaleCompanions === false disables companions cleanly
  const disabledStore = {
    get: () => ({ preset: 'full', modules: { whaleCompanions: false } }),
    resolveDark: () => true,
    getAccentTokens: () => ({ primary: '#7C9CFF' }),
    subscribe: () => () => {},
  };
  const disabledHandle = mountWhaleCompanions(disabledStore, { doc: env.doc, win: env.win });
  assert.equal(disabledHandle.getStats().enabled, false);
  assert.equal(disabledHandle.getStats().sleeping, true);
  disabledHandle.dispose();

  // Dispose cleans up 100% of DOM, rAF, timers, observers, and listeners
  handle.dispose();
  assert.equal(
    env.body.children.find((el) => el.getAttribute('data-dsh-whale-companions') === 'stage'),
    undefined,
    'stage DOM must be removed on dispose',
  );
  assert.equal(env.rafQueue.size, 0, 'all pending rAF handles must be cancelled on dispose');
  assert.equal(env.timers.size, 0, 'all pending timers must be cleared on dispose');
  assert.equal(env.getWinListenerCount(), 0, 'all window listeners must be removed on dispose');
  assert.equal(env.getDocListenerCount(), 0, 'all document listeners must be removed on dispose');
  for (const ro of env.resizeObservers) {
    assert.equal(ro.disconnected, true, 'ResizeObserver must be disconnected on dispose');
  }
  for (const mo of env.mutationObservers) {
    assert.equal(mo.disconnected, true, 'MutationObserver must be disconnected on dispose');
  }
  assert.equal(handle.getStats().active, false);
  assert.equal(handle.getStats().sleeping, true);
});
