import { syncNonChatViewAttribute } from '../core/view-guard.js';

export const FIXED_DT = 1 / 60;
export const MAX_DT = 0.05;
export const MAX_SUBSTEPS = 4;
export const GRAVITY = 980;
export const RESTITUTION = 0.28;
export const STACK_OVERLAP_PX = 22;
export const REPULSION_DIST_PX = 34;
export const RAIL_RIGHT_PAD = 24;
export const MAX_STACK_HEIGHT = 4;
export const RAINBOW_DURATION = 5.0;
export const STAGE_HEIGHT = 120;
export const DEFAULT_PIXEL_SCALE = 2;

const HIT_SIZE_PX = 36;
const DRAG_THRESHOLD_PX = 5;
const SPEECH_DURATION_MS = 2200;
const DOUBLE_CLICK_MS = 340;
const IDLE_FRAME_INTERVAL_MS = 64;

const HERO_PHRASE = '探索未至之境';

const COMPOSER_CARD_SELECTORS = [
  '[data-composer-card]',
  '[data-composer-box]',
  '.dsh-composer',
].join(', ');

const RAINBOW_COLORS = Object.freeze([
  '#38BDF8',
  '#818CF8',
  '#C084FC',
  '#F472B6',
  '#FBBF24',
  '#34D399',
]);

export const COMPANION_IDS = Object.freeze([
  'whale-chan',
  'mini-whale',
  'prism-jelly',
  'coral-crab',
]);

export const COMPANION_QUOTES = Object.freeze({
  'whale-chan': Object.freeze([
    '「探索未至之境~」',
    '「气泡咕噜噜！」',
    '「棱镜充能完毕 ✦」',
  ]),
  'mini-whale': Object.freeze([
    '「呜~ 🐳」',
    '「喷水花！💦」',
    '「深海巡航中~」',
  ]),
  'prism-jelly': Object.freeze([
    '「折射率 1.54 ✨」',
    '「光晕微微闪~」',
    '「晶灵漂浮中 ◈」',
  ]),
  'coral-crab': Object.freeze([
    '「咔嚓咔嚓！」',
    '「钳子守护中 🦀」',
    '「横着走最快！」',
  ]),
  rainbow: '「极光叠叠乐 🌈」',
});

export const COMPANION_SPRITES = Object.freeze({
  'whale-chan': Object.freeze({
    id: 'whale-chan',
    name: '鲸鱼娘',
    width: 16,
    height: 16,
    palette: Object.freeze({
      o: '#172554',
      h: '#2B4C9B',
      b: '#4A74D9',
      w: '#F8FAFC',
      f: '#38BDF8',
      s: '#FFE8D6',
      e: '#1E3A8A',
      k: '#FFFFFF',
      p: '#F9A8D4',
      d: '#1E3468',
      g: '#FBBF24',
      c: '#93C5FD',
    }),
    frames: Object.freeze({
      idle: Object.freeze([
        '....wwwwwwww....',
        '..ffwbbbbbbwff..',
        '.ffohhhhhhhhoff.',
        '.ohbbhhhhhhbbho.',
        '.ohhsssssssshho.',
        '.ohhskesskeshho.',
        '.ohbpeesseepbho.',
        'ohbhhsssssshhbho',
        'ohbh.wwccww.hbho',
        'ohb.wddddddw.bho',
        'oh..dddggddd..ho',
        '.o.wddddddddw.o.',
        '...wwwwwwwwww...',
        '....dddddddd....',
        '.....ss..ss.....',
        '....ooo..ooo....',
      ]),
      blink: Object.freeze([
        '....wwwwwwww....',
        '..ffwbbbbbbwff..',
        '.ffohhhhhhhhoff.',
        '.ohbbhhhhhhbbho.',
        '.ohhsssssssshho.',
        '.ohhsssssssshho.',
        '.ohbpoossoopbho.',
        'ohbhhsssssshhbho',
        'ohbh.wwccww.hbho',
        'ohb.wddddddw.bho',
        'oh..dddggddd..ho',
        '.o.wddddddddw.o.',
        '...wwwwwwwwww...',
        '....dddddddd....',
        '.....ss..ss.....',
        '....ooo..ooo....',
      ]),
      walk1: Object.freeze([
        '....wwwwwwww....',
        '..ffwbbbbbbwff..',
        '.ffohhhhhhhhoff.',
        '.ohbbhhhhhhbbho.',
        '.ohhsssssssshho.',
        '.ohhskesskeshho.',
        '.ohbpeesseepbho.',
        'ohbhhsssssshhbho',
        'ohbh.wwccww.hbho',
        'ohb.wddddddw.bho',
        '.oh.dddggddd.oh.',
        '..owddddddddw.o.',
        '...wwwwwwwwww...',
        '....dddddddd....',
        '....ss....ss....',
        '...ooo....oo....',
      ]),
      walk2: Object.freeze([
        '....wwwwwwww....',
        '..ffwbbbbbbwff..',
        '.ffohhhhhhhhoff.',
        '.ohbbhhhhhhbbho.',
        '.ohhsssssssshho.',
        '.ohhskesskeshho.',
        '.ohbpeesseepbho.',
        'ohbhhsssssshhbho',
        'ohbh.wwccww.hbho',
        'ohb.wddddddw.bho',
        '.ho.dddggddd.ho.',
        '.o.wddddddddwo..',
        '...wwwwwwwwww...',
        '....dddddddd....',
        '....ss....ss....',
        '....oo....ooo...',
      ]),
      happy: Object.freeze([
        '..g.wwwwwwww.g..',
        '..ffwbbbbbbwff..',
        '.ffohhhhhhhhoff.',
        '.ohbbhhhhhhbbho.',
        '.ohhsssssssshho.',
        '.ohhsoksskoshho.',
        '.ohbpsssssspbho.',
        'ohbhhsssssshhbho',
        'ohb.wwwccwww.bho',
        'oh.wwddddddww.ho',
        'o...dddggddd...o',
        '...wddddddddw...',
        '...wwwwwwwwww...',
        '....dddddddd....',
        '....ss....ss....',
        '....oo....oo....',
      ]),
    }),
  }),
  'mini-whale': Object.freeze({
    id: 'mini-whale',
    name: '小幼鲸',
    width: 14,
    height: 11,
    palette: Object.freeze({
      o: '#1E3A8A',
      b: '#2563EB',
      l: '#60A5FA',
      w: '#F8FAFC',
      c: '#BAE6FD',
      e: '#0F172A',
      k: '#FFFFFF',
      p: '#F9A8D4',
      s: '#38BDF8',
    }),
    frames: Object.freeze({
      idle: Object.freeze([
        '..............',
        '..............',
        '..............',
        '.....oooooo...',
        'oo..olllllbo..',
        '.oobbbbbbbbbo.',
        '..obbbbbbkebo.',
        'ooobbbbbbbpbo.',
        '...obbbwwwwwo.',
        '....oowcwcwo..',
        '.....oooooo...',
      ]),
      bob: Object.freeze([
        '..............',
        '..............',
        '.....oooooo...',
        '.oo.olllllbo..',
        '..oobbbbbbbbo.',
        '...obbbbbkebo.',
        '.ooobbbbbbpbo.',
        'o..obbbwwwwwo.',
        '....oowcwcwo..',
        '.....oooooo...',
        '..............',
      ]),
      spout: Object.freeze([
        '.....sc..cs...',
        '......s..s....',
        '.......ss.....',
        '.....oooooo...',
        'oo..olllllbo..',
        '.oobbbbbbbbbo.',
        '..obbbbbboobo.',
        'ooobbbbbbbpbo.',
        '...obbbwwwwwo.',
        '....oowcwcwo..',
        '.....oooooo...',
      ]),
    }),
  }),
  'prism-jelly': Object.freeze({
    id: 'prism-jelly',
    name: '棱镜水母',
    width: 12,
    height: 13,
    palette: Object.freeze({
      o: '#6D28D9',
      v: '#A78BFA',
      l: '#DDD6FE',
      c: '#67E8F9',
      w: '#F0F9FF',
      p: '#F0ABFC',
      e: '#1E1B4B',
    }),
    frames: Object.freeze({
      float1: Object.freeze([
        '....oooo....',
        '..oovwwvoo..',
        '.ovwcllcvvo.',
        '.ovclllcpvo.',
        'ovclclllcpvo',
        'ovlcelleclvo',
        'ovccvvvvccvo',
        '.oocpvvpcoo.',
        '..c..vv..c..',
        '.c..v..p..c.',
        '..c..v..p...',
        '...c..p..v..',
        '....c....v..',
      ]),
      float2: Object.freeze([
        '....oooo....',
        '..oovwwvoo..',
        '.ovclwwcvvo.',
        '.ovclllcpvo.',
        'ovclllclcpvo',
        'ovlcelleclvo',
        'ovcpvvvvpcvo',
        '.oocvvvvcoo.',
        '...c.vv.c...',
        '..c..p..v...',
        '.c..p..v..c.',
        '..c..v..p...',
        '..v....c....',
      ]),
      glow: Object.freeze([
        '....oooo....',
        '..oocwwcoo..',
        '.ocwwwwwcpo.',
        '.ocwwllwwpo.',
        'ocwwcllcwwpo',
        'ovwcellecwvo',
        'ovccwwwwccvo',
        '.oocpwwpcoo.',
        '..c..ww..p..',
        '.c..w..p..c.',
        '..p..c..w...',
        '...c..p..c..',
        '....p....c..',
      ]),
    }),
  }),
  'coral-crab': Object.freeze({
    id: 'coral-crab',
    name: '小珊瑚蟹',
    width: 12,
    height: 9,
    palette: Object.freeze({
      o: '#9F1239',
      r: '#F43F5E',
      c: '#FB7185',
      p: '#FECDD3',
      e: '#0F172A',
      w: '#FFFFFF',
    }),
    frames: Object.freeze({
      idle: Object.freeze([
        'oo........oo',
        'oro.o..o.oro',
        '.o.we..ew.o.',
        '..ooccccoo..',
        '.orccccccro.',
        '.orrrpprrro.',
        '.o.rrrrrr.o.',
        'o.o.o..o.o.o',
        '.o..o..o..o.',
      ]),
      scuttle1: Object.freeze([
        'oo........oo',
        'oro.o..o.oro',
        '.o.we..ew.o.',
        '..ooccccoo..',
        '.orccccccro.',
        '.orrrpprrro.',
        '.o.rrrrrr.o.',
        '.o.o.oo.o.o.',
        'o..o....o..o',
      ]),
      scuttle2: Object.freeze([
        '.oo......oo.',
        'oro.o..o.oro',
        '.o.we..ew.o.',
        '..ooccccoo..',
        '.orccccccro.',
        '.orrrpprrro.',
        '.o.rrrrrr.o.',
        'o.o..oo..o.o',
        '..o.o..o.o..',
      ]),
      pinch: Object.freeze([
        '.oo......oo.',
        'o.o.o..o.o.o',
        'oo.we..ew.oo',
        '..ooccccoo..',
        '.orccccccro.',
        '.orrrpprrro.',
        '.o.rrrrrr.o.',
        'o.o.o..o.o.o',
        '.o..o..o..o.',
      ]),
    }),
  }),
});

const COMPANION_SPECS = Object.freeze([
  Object.freeze({
    id: 'whale-chan',
    anchorRatio: 0.12,
    walkSpeed: 28,
    jumpVel: 295,
    floatAmp: 0,
    floatBase: 0,
    stackTrim: 3,
  }),
  Object.freeze({
    id: 'mini-whale',
    anchorRatio: 0.38,
    walkSpeed: 24,
    jumpVel: 270,
    floatAmp: 1.5,
    floatBase: 0,
    stackTrim: 5,
  }),
  Object.freeze({
    id: 'prism-jelly',
    anchorRatio: 0.64,
    walkSpeed: 16,
    jumpVel: 245,
    floatAmp: 3.0,
    floatBase: 5.0,
    stackTrim: 3,
  }),
  Object.freeze({
    id: 'coral-crab',
    anchorRatio: 0.88,
    walkSpeed: 42,
    jumpVel: 265,
    floatAmp: 0,
    floatBase: 0,
    stackTrim: 2,
  }),
]);

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function createRng(seed = 0x5748414c) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickInitialFrame(id) {
  if (id === 'prism-jelly') return 'float1';
  return 'idle';
}

/**
 * Pure testable fixed-timestep physics & AI rig for the 4 pixel companions.
 */
export function createCompanionRig(opts = {}) {
  const scale = Number.isFinite(opts.scale) && opts.scale > 0 ? opts.scale : DEFAULT_PIXEL_SCALE;
  let railWidth = Number.isFinite(opts.railWidth) && opts.railWidth > 40 ? opts.railWidth : 640;
  const explicitLeftPad =
    Number.isFinite(opts.railLeftPad) && opts.railLeftPad >= 0 ? opts.railLeftPad : null;
  const rand = createRng(typeof opts.seed === 'number' ? opts.seed : 0x5748414c);

  let accumulator = 0;
  let elapsed = 0;
  let rainbowTimer = 0;
  let rainbowSparkleCooldown = 0;
  let hoveredId = null;

  /** @type {Array<object>} */
  const particles = [];

  /** @type {Array<{ left: number, right: number }>} */
  let obstacles = [];

  function getRailLeftPad() {
    if (explicitLeftPad !== null) {
      return Math.min(explicitLeftPad, Math.max(0, railWidth - RAIL_RIGHT_PAD));
    }
    return railWidth >= 460 ? Math.min(230, railWidth * 0.34) : 16;
  }

  function getPatrolBounds(comp) {
    const halfW = comp.width * 0.5;
    const maxX = Math.max(halfW, railWidth - Math.max(RAIL_RIGHT_PAD, halfW));
    const minX = Math.min(maxX, Math.max(halfW, getRailLeftPad()));
    return { minX, maxX };
  }

  function computeSpawnX(spec, width) {
    const { minX, maxX } = getPatrolBounds({ width });
    return clamp(minX + (maxX - minX) * spec.anchorRatio, minX, maxX);
  }

  const companions = COMPANION_SPECS.map((spec, idx) => {
    const sprite = COMPANION_SPRITES[spec.id];
    const width = sprite.width * scale;
    const height = sprite.height * scale;
    const x = computeSpawnX(spec, width);

    return {
      id: spec.id,
      anchorRatio: spec.anchorRatio,
      name: sprite.name,
      spriteWidth: sprite.width,
      spriteHeight: sprite.height,
      width,
      height,
      stackStepY: Math.max(10, height - spec.stackTrim * scale),
      walkSpeed: spec.walkSpeed,
      jumpVel: spec.jumpVel,
      floatBase: spec.floatBase,
      floatAmp: spec.floatAmp,
      floatPhase: idx * 1.45,
      x,
      y: 0,
      vx: 0,
      vy: 0,
      facing: idx % 2 === 0 ? 1 : -1,
      state: 'idle',
      frame: pickInitialFrame(spec.id),
      animPhase: idx * 0.7,
      scaleX: 1,
      scaleY: 1,
      scaleVx: 0,
      scaleVy: 0,
      wobbleOffset: 0,
      wobbleVel: 0,
      floatOffset: spec.floatBase,
      stackParentId: null,
      dragging: false,
      happyTimer: 0,
      blinkTimer: 1.6 + rand() * 2.8,
      blinkDuration: 0,
      hoverCooldown: 0,
      aiMode: 'rest',
      aiTimer: 1.1 + idx * 0.45 + rand() * 1.4,
      aiDir: idx % 2 === 0 ? 1 : -1,
      hopTimer: 3.5 + rand() * 4.0,
    };
  });

  const byId = new Map(companions.map((c) => [c.id, c]));

  function getChildOf(parentId) {
    for (const c of companions) {
      if (c.stackParentId === parentId) return c;
    }
    return null;
  }

  function getRootOf(comp) {
    let cur = comp;
    const seen = new Set();
    while (cur && cur.stackParentId && !seen.has(cur.id)) {
      seen.add(cur.id);
      const parent = byId.get(cur.stackParentId);
      if (!parent) break;
      cur = parent;
    }
    return cur;
  }

  function getTopOfStack(comp) {
    let cur = comp;
    const seen = new Set();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      const child = getChildOf(cur.id);
      if (!child) break;
      cur = child;
    }
    return cur;
  }

  function isDescendant(candidateId, ancestorId) {
    let cur = byId.get(candidateId);
    const seen = new Set();
    while (cur && cur.stackParentId && !seen.has(cur.id)) {
      seen.add(cur.id);
      if (cur.stackParentId === ancestorId) return true;
      cur = byId.get(cur.stackParentId);
    }
    return false;
  }

  function getStackChainFromRoot(root) {
    const chain = [];
    let cur = root;
    const seen = new Set();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      chain.push(cur);
      cur = getChildOf(cur.id);
    }
    return chain;
  }

  function getStackHeight(id) {
    if (id === undefined || id === null) {
      let maxH = 0;
      for (const c of companions) {
        if (!c.stackParentId) {
          const h = getStackChainFromRoot(c).length;
          if (h > maxH) maxH = h;
        }
      }
      return maxH;
    }
    const comp = byId.get(id);
    if (!comp) return 0;
    const root = getRootOf(comp);
    return getStackChainFromRoot(root).length;
  }

  function emitParticles(x, y, kind, count, colors) {
    for (let i = 0; i < count; i += 1) {
      if (particles.length >= 96) particles.shift();
      const angle = -Math.PI * 0.15 + (rand() - 0.5) * Math.PI * 0.9;
      const speed = kind === 'droplet' ? 95 + rand() * 85 : 55 + rand() * 85;
      const color = colors[Math.floor(rand() * colors.length) % colors.length];
      const maxLife = 0.55 + rand() * 0.5;
      particles.push({
        x: x + (rand() - 0.5) * 14,
        y: y + 6 + rand() * 10,
        vx: Math.sin(angle) * speed * (rand() < 0.5 ? -1 : 1),
        vy: Math.abs(Math.cos(angle)) * speed + (kind === 'heart' ? 35 : 55),
        kind,
        color,
        size: kind === 'heart' ? 5 : kind === 'star' ? 4 : 3,
        life: maxLife,
        maxLife,
        alpha: 1,
      });
    }
  }

  function exciteTowerWobble(root, strength = 72) {
    const chain = getStackChainFromRoot(root);
    for (let i = 1; i < chain.length; i += 1) {
      const sign = i % 2 === 1 ? 1 : -1;
      chain[i].wobbleVel += sign * strength * (0.75 + i * 0.35);
    }
  }

  function triggerRainbow() {
    rainbowTimer = RAINBOW_DURATION;
    rainbowSparkleCooldown = 0;
    for (const c of companions) {
      c.happyTimer = Math.max(c.happyTimer, 2.2);
      c.scaleX = 0.88;
      c.scaleY = 1.16;
      if (!c.stackParentId && !c.dragging && c.y <= 0.1) {
        c.vy = Math.max(c.vy, 170);
      }
      emitParticles(c.x, c.y + c.height * 0.7, 'rainbow', 4, RAINBOW_COLORS);
    }
    return rainbowTimer;
  }

  function poke(id = 'whale-chan') {
    const comp = byId.get(id);
    if (!comp || comp.dragging) return false;

    comp.happyTimer = 1.45;
    comp.scaleX = 0.82;
    comp.scaleY = 1.24;

    if (comp.stackParentId === null) {
      comp.vy = comp.jumpVel;
      exciteTowerWobble(comp, 78);
    } else {
      const root = getRootOf(comp);
      if (root && !root.dragging) {
        root.vy = Math.max(root.vy, Math.round(root.jumpVel * 0.55));
        exciteTowerWobble(root, 88);
      }
      comp.wobbleVel += (rand() < 0.5 ? -1 : 1) * 95;
    }

    if (comp.id === 'whale-chan') {
      emitParticles(comp.x, comp.y + comp.height * 0.75, 'heart', 3, ['#F472B6', '#F9A8D4']);
      emitParticles(comp.x, comp.y + comp.height * 0.85, 'star', 3, ['#FBBF24', '#38BDF8', '#A78BFA']);
    } else if (comp.id === 'mini-whale') {
      emitParticles(comp.x, comp.y + comp.height * 0.9, 'droplet', 6, ['#38BDF8', '#7DD3FC', '#E0F2FE']);
    } else if (comp.id === 'prism-jelly') {
      emitParticles(comp.x, comp.y + comp.height * 0.6, 'star', 5, ['#C084FC', '#67E8F9', '#F0ABFC']);
    } else {
      emitParticles(comp.x, comp.y + comp.height * 0.7, 'heart', 2, ['#FB7185', '#FDA4AF']);
      emitParticles(comp.x, comp.y + comp.height * 0.7, 'star', 3, ['#FBBF24', '#FB7185']);
    }

    return true;
  }

  function setHovered(id, pointerX = null) {
    const prev = hoveredId;
    hoveredId = id && byId.has(id) ? id : null;
    if (!hoveredId) return;

    const comp = byId.get(hoveredId);
    if (!comp || comp.dragging) return;

    if (typeof pointerX === 'number' && Number.isFinite(pointerX)) {
      if (pointerX > comp.x + 2) comp.facing = 1;
      else if (pointerX < comp.x - 2) comp.facing = -1;
    }

    if (prev !== hoveredId && comp.hoverCooldown <= 0) {
      comp.hoverCooldown = 0.85;
      comp.scaleX = 0.9;
      comp.scaleY = 1.14;
      if (comp.stackParentId === null && comp.y <= 0.1) {
        comp.vy = Math.max(comp.vy, 118);
        exciteTowerWobble(comp, 42);
      } else {
        comp.wobbleVel += 55 * comp.facing;
      }
    }
  }

  function clampRailX(comp, x) {
    const halfW = comp.width * 0.5;
    const minX = Math.min(halfW, railWidth * 0.5);
    const maxX = Math.max(minX, railWidth - halfW);
    return clamp(x, minX, maxX);
  }

  function resolveObstacleForCompanion(c, prevX = null) {
    if (obstacles.length === 0 || c.dragging || c.stackParentId !== null) return;
    if (c.y > 0.05 || Math.abs(c.vy) >= 1) return;

    const halfW = c.width * 0.5;
    const minX = Math.min(halfW, railWidth * 0.5);
    const maxX = Math.max(minX, railWidth - halfW);

    for (const obs of obstacles) {
      const banLeft = obs.left - halfW;
      const banRight = obs.right + halfW;
      if (c.x <= banLeft || c.x >= banRight) continue;

      const leftValid = banLeft >= minX;
      const rightValid = banRight <= maxX;

      if (typeof prevX === 'number' && prevX <= banLeft + 1 && leftValid) {
        c.x = banLeft;
        c.aiDir = -1;
        c.facing = -1;
        c.vx = -Math.max(Math.abs(c.vx) * 0.5, 8);
      } else if (typeof prevX === 'number' && prevX >= banRight - 1 && rightValid) {
        c.x = banRight;
        c.aiDir = 1;
        c.facing = 1;
        c.vx = Math.max(Math.abs(c.vx) * 0.5, 8);
      } else if (leftValid && rightValid) {
        if (Math.abs(c.x - banLeft) <= Math.abs(banRight - c.x)) {
          c.x = banLeft;
          c.aiDir = -1;
          c.facing = -1;
          c.vx = Math.min(c.vx, 0);
        } else {
          c.x = banRight;
          c.aiDir = 1;
          c.facing = 1;
          c.vx = Math.max(c.vx, 0);
        }
      } else if (leftValid) {
        c.x = banLeft;
        c.aiDir = -1;
        c.facing = -1;
        c.vx = Math.min(c.vx, 0);
      } else if (rightValid) {
        c.x = banRight;
        c.aiDir = 1;
        c.facing = 1;
        c.vx = Math.max(c.vx, 0);
      }
    }
  }

  function setObstacles(spans = []) {
    if (!Array.isArray(spans) || spans.length === 0) {
      obstacles = [];
      return;
    }
    const normalized = [];
    for (const s of spans) {
      if (!s) continue;
      const left = Number(s.left);
      const right = Number(s.right);
      if (Number.isFinite(left) && Number.isFinite(right) && right > left) {
        normalized.push({ left, right });
      }
    }
    normalized.sort((a, b) => a.left - b.left);
    obstacles = normalized;
    for (const c of companions) {
      resolveObstacleForCompanion(c, null);
    }
    syncStackedPositions();
  }

  function setRailWidth(w) {
    if (typeof w !== 'number' || !Number.isFinite(w) || w <= 0) return;
    railWidth = Math.max(40, w);
    for (const c of companions) {
      if (!c.stackParentId) {
        if (elapsed === 0 && !c.dragging) {
          c.x = computeSpawnX(c, c.width);
        } else {
          c.x = clampRailX(c, c.x);
        }
      }
    }
    syncStackedPositions();
  }

  function startDrag(id, x, y) {
    const comp = byId.get(id);
    if (!comp) return false;

    // Detach from any parent
    comp.stackParentId = null;

    // Detach any direct child riding on top so it drops cleanly under gravity
    const child = getChildOf(comp.id);
    if (child) {
      child.stackParentId = null;
      child.vy = Math.max(child.vy, 30);
    }

    comp.dragging = true;
    comp.state = 'drag';
    comp.vx = 0;
    comp.vy = 0;
    comp.wobbleOffset = 0;
    comp.wobbleVel = 0;
    comp.scaleX = 0.9;
    comp.scaleY = 1.12;
    if (typeof x === 'number' && Number.isFinite(x)) {
      comp.x = clampRailX(comp, x);
    }
    if (typeof y === 'number' && Number.isFinite(y)) {
      comp.y = clamp(y, 0, STAGE_HEIGHT + 40);
    }
    return true;
  }

  function moveDrag(id, x, y) {
    const comp = byId.get(id);
    if (!comp || !comp.dragging) return false;

    const prevX = comp.x;
    const prevY = comp.y;
    if (typeof x === 'number' && Number.isFinite(x)) {
      comp.x = clampRailX(comp, x);
    }
    if (typeof y === 'number' && Number.isFinite(y)) {
      comp.y = clamp(y, 0, STAGE_HEIGHT + 40);
    }
    const dx = comp.x - prevX;
    const dy = comp.y - prevY;
    if (Math.abs(dx) > 0.4) {
      comp.facing = dx > 0 ? 1 : -1;
    }
    comp.vx = clamp(dx * 16, -240, 240);
    comp.vy = clamp(dy * 12, -160, 220);
    return true;
  }

  function endDrag(id) {
    const comp = byId.get(id);
    if (!comp || !comp.dragging) return false;

    comp.dragging = false;

    // Find best stack target whose stack top is within horizontal overlap < STACK_OVERLAP_PX
    let bestTop = null;
    let bestDist = Infinity;

    for (const other of companions) {
      if (other.id === comp.id || other.dragging) continue;
      if (isDescendant(other.id, comp.id)) continue;

      const top = getTopOfStack(other);
      if (!top || top.id === comp.id || top.dragging) continue;
      if (isDescendant(top.id, comp.id)) continue;

      const dist = Math.abs(comp.x - top.x);
      if (dist >= STACK_OVERLAP_PX) continue;

      // Released above (or right onto the head of) the target companion
      if (comp.y < Math.max(2, top.y - 6)) continue;

      const currentHeight = getStackHeight(top.id);
      if (currentHeight >= MAX_STACK_HEIGHT) continue;

      if (dist < bestDist || (Math.abs(dist - bestDist) < 1e-6 && top.y > (bestTop?.y ?? -1))) {
        bestDist = dist;
        bestTop = top;
      }
    }

    if (bestTop) {
      comp.stackParentId = bestTop.id;
      comp.x = bestTop.x;
      comp.y = bestTop.y + bestTop.stackStepY;
      comp.vx = 0;
      comp.vy = 0;
      comp.scaleX = 1.24;
      comp.scaleY = 0.78;
      comp.happyTimer = Math.max(comp.happyTimer, 0.85);

      const root = getRootOf(comp);
      exciteTowerWobble(root, 68);
      emitParticles(comp.x, comp.y + 4, 'star', 4, ['#FBBF24', '#38BDF8', '#C084FC']);

      if (getStackHeight(comp.id) >= MAX_STACK_HEIGHT) {
        triggerRainbow();
      }
    } else {
      comp.stackParentId = null;
      comp.vx *= 0.35;
      comp.vy = clamp(comp.vy * 0.35, -80, 140);
    }

    return true;
  }

  function syncStackedPositions() {
    for (const root of companions) {
      if (root.stackParentId !== null) continue;
      const chain = getStackChainFromRoot(root);
      for (let i = 1; i < chain.length; i += 1) {
        const parent = chain[i - 1];
        const child = chain[i];
        child.x = clampRailX(child, parent.x + child.wobbleOffset * 0.45);
        child.y = parent.y + parent.stackStepY;
        child.vx = parent.vx;
        child.vy = parent.vy;
      }
    }
  }

  function selectFrame(comp) {
    const id = comp.id;
    const isHappy = comp.happyTimer > 0 || rainbowTimer > 0;
    const isHovered = hoveredId === id;
    const isWalking =
      comp.stackParentId === null &&
      !comp.dragging &&
      comp.y <= 0.1 &&
      Math.abs(comp.vx) > 2;

    if (id === 'whale-chan') {
      if (isHappy) return 'happy';
      if (comp.blinkDuration > 0) return 'blink';
      if (isWalking) return Math.floor(comp.animPhase * 6) % 2 === 0 ? 'walk1' : 'walk2';
      return 'idle';
    }
    if (id === 'mini-whale') {
      if (isHappy) return 'spout';
      if (isWalking || comp.y > 1 || Math.sin(comp.animPhase * 3.2) > 0.35) return 'bob';
      return 'idle';
    }
    if (id === 'prism-jelly') {
      if (isHappy || isHovered) return 'glow';
      return Math.floor(comp.animPhase * 2.6) % 2 === 0 ? 'float1' : 'float2';
    }
    // coral-crab
    if (isHappy || isHovered || comp.dragging) return 'pinch';
    if (isWalking) return Math.floor(comp.animPhase * 8) % 2 === 0 ? 'scuttle1' : 'scuttle2';
    return 'idle';
  }

  function stepFixed(dt) {
    elapsed += dt;

    if (rainbowTimer > 0) {
      rainbowTimer = Math.max(0, rainbowTimer - dt);
      rainbowSparkleCooldown -= dt;
      if (rainbowSparkleCooldown <= 0 && rainbowTimer > 0) {
        rainbowSparkleCooldown = 0.14;
        const target = companions[Math.floor(rand() * companions.length)];
        if (target) {
          emitParticles(target.x, target.y + target.height * 0.85, 'rainbow', 2, RAINBOW_COLORS);
        }
      }
    }

    // Update ground/root companions & springs
    for (const c of companions) {
      c.animPhase += dt;
      if (c.happyTimer > 0) c.happyTimer = Math.max(0, c.happyTimer - dt);
      if (c.hoverCooldown > 0) c.hoverCooldown = Math.max(0, c.hoverCooldown - dt);

      // Blink timer
      if (c.blinkDuration > 0) {
        c.blinkDuration = Math.max(0, c.blinkDuration - dt);
      } else {
        c.blinkTimer -= dt;
        if (c.blinkTimer <= 0) {
          c.blinkDuration = 0.14;
          c.blinkTimer = 2.4 + rand() * 3.2;
        }
      }

      // Squash & stretch harmonic spring -> (1, 1)
      const springK = 220;
      const springD = 14;
      c.scaleVx += ((1 - c.scaleX) * springK - c.scaleVx * springD) * dt;
      c.scaleVy += ((1 - c.scaleY) * springK - c.scaleVy * springD) * dt;
      c.scaleX = clamp(c.scaleX + c.scaleVx * dt, 0.65, 1.45);
      c.scaleY = clamp(c.scaleY + c.scaleVy * dt, 0.65, 1.45);

      // Tower wobble spring -> 0
      const wobbleK = 160;
      const wobbleD = 8.5;
      c.wobbleVel += (-c.wobbleOffset * wobbleK - c.wobbleVel * wobbleD) * dt;
      c.wobbleOffset = clamp(c.wobbleOffset + c.wobbleVel * dt, -14, 14);

      // Gentle float bob (prism-jelly floats slightly above the rail)
      if (c.dragging || c.stackParentId !== null) {
        c.floatOffset = 0;
      } else if (c.floatBase > 0 || c.floatAmp > 0) {
        c.floatOffset = c.floatBase + Math.sin(elapsed * 2.6 + c.floatPhase) * c.floatAmp;
      } else {
        c.floatOffset = 0;
      }

      if (c.dragging) {
        c.state = 'drag';
        c.frame = selectFrame(c);
        continue;
      }

      if (c.stackParentId !== null) {
        c.state = c.happyTimer > 0 ? 'happy' : hoveredId === c.id ? 'hover' : 'idle';
        c.frame = selectFrame(c);
        continue;
      }

      // Autonomous patrol AI (when grounded and not hovered)
      const hasTower = getChildOf(c.id) !== null;
      const patrol = getPatrolBounds(c);
      if (c.y <= 0.05 && Math.abs(c.vy) < 1) {
        c.aiTimer -= dt;
        if (c.aiTimer <= 0) {
          if (c.aiMode === 'rest') {
            c.aiMode = 'walk';
            c.aiTimer = 1.2 + rand() * 2.1;
            // Bias direction back into safe patrol zone if near/outside edges
            if (c.x <= patrol.minX + 12) c.aiDir = 1;
            else if (c.x >= patrol.maxX - 12) c.aiDir = -1;
            else c.aiDir = rand() < 0.5 ? -1 : 1;
          } else {
            c.aiMode = 'rest';
            c.aiTimer = 1.6 + rand() * 2.8;
          }
        }

        if (c.aiMode === 'walk' && hoveredId !== c.id) {
          const speedScale = hasTower ? 0.42 : 1.0;
          const targetVx = c.aiDir * c.walkSpeed * speedScale;
          const prevVx = c.vx;
          c.vx += (targetVx - c.vx) * Math.min(1, dt * 8);
          c.facing = c.aiDir;
          if (hasTower && Math.abs(c.vx - prevVx) > 2) {
            exciteTowerWobble(c, Math.sign(c.vx - prevVx) * 14);
          }
        } else {
          c.vx *= Math.max(0, 1 - dt * 10);
          if (Math.abs(c.vx) < 0.5) c.vx = 0;
        }

        // Occasional cute little autonomous hop
        c.hopTimer -= dt;
        if (c.hopTimer <= 0) {
          c.hopTimer = 4.2 + rand() * 5.2;
          if (!hasTower && hoveredId !== c.id && c.happyTimer <= 0) {
            c.vy = 130 + rand() * 45;
            c.scaleX = 0.88;
            c.scaleY = 1.15;
          }
        }
      }
    }

    // Gentle soft horizontal repulsion between non-stacked, non-dragged ground companions
    for (let i = 0; i < companions.length; i += 1) {
      const a = companions[i];
      if (a.dragging || a.stackParentId !== null || a.y > 1) continue;
      for (let j = i + 1; j < companions.length; j += 1) {
        const b = companions[j];
        if (b.dragging || b.stackParentId !== null || b.y > 1) continue;
        const dx = b.x - a.x;
        const dist = Math.abs(dx);
        if (dist >= REPULSION_DIST_PX) continue;

        const dir = dx === 0 ? (i < j ? 1 : -1) : Math.sign(dx);
        const overlap = (REPULSION_DIST_PX - dist) / REPULSION_DIST_PX;
        const push = overlap * 260 * dt;
        a.vx -= dir * push;
        b.vx += dir * push;

        if (a.aiMode === 'walk' && a.aiDir === dir) {
          a.aiDir = -dir;
          a.facing = -dir;
        }
        if (b.aiMode === 'walk' && b.aiDir === -dir) {
          b.aiDir = dir;
          b.facing = dir;
        }
      }
    }

    // Integrate positions, rail/patrol bounds, gravity & frames
    for (const c of companions) {
      if (c.dragging || c.stackParentId !== null) continue;

      const hasTower = getChildOf(c.id) !== null;
      const halfW = c.width * 0.5;
      const minX = Math.min(halfW, railWidth * 0.5);
      const maxX = Math.max(minX, railWidth - halfW);
      const patrol = getPatrolBounds(c);
      const prevX = c.x;

      c.x += c.vx * dt;

      // Keep autonomous ground strolling inside [railLeftPad, railWidth - 24]
      // while allowing manually dragged/dropped companions anywhere in [0, railWidth]
      if (c.y <= 0.05 && Math.abs(c.vy) < 1) {
        if (prevX >= patrol.minX - 0.5 && c.x < patrol.minX) {
          c.x = patrol.minX;
          c.aiDir = 1;
          c.facing = 1;
          c.vx = Math.abs(c.vx) * 0.5;
        } else if (c.x < patrol.minX && c.vx < 0 && c.aiMode === 'walk') {
          c.aiDir = 1;
          c.facing = 1;
          c.vx = Math.abs(c.vx) * 0.5;
        }

        if (prevX <= patrol.maxX + 0.5 && c.x > patrol.maxX) {
          c.x = patrol.maxX;
          c.aiDir = -1;
          c.facing = -1;
          c.vx = -Math.abs(c.vx) * 0.5;
        } else if (c.x > patrol.maxX && c.vx > 0 && c.aiMode === 'walk') {
          c.aiDir = -1;
          c.facing = -1;
          c.vx = -Math.abs(c.vx) * 0.5;
        }
      }

      if (c.x <= minX) {
        c.x = minX;
        c.aiDir = 1;
        c.facing = 1;
        c.vx = Math.abs(c.vx) * 0.5;
      } else if (c.x >= maxX) {
        c.x = maxX;
        c.aiDir = -1;
        c.facing = -1;
        c.vx = -Math.abs(c.vx) * 0.5;
      }

      resolveObstacleForCompanion(c, prevX);

      // Gravity & ground bounce with restitution
      if (c.y > 0 || c.vy > 0) {
        c.vy -= GRAVITY * dt;
        c.y += c.vy * dt;
        if (c.y <= 0) {
          c.y = 0;
          if (Math.abs(c.vy) > 55) {
            c.vy = -c.vy * RESTITUTION;
            c.scaleX = 1.22;
            c.scaleY = 0.78;
            if (hasTower) exciteTowerWobble(c, 55);
          } else {
            c.vy = 0;
            c.scaleX = 1.1;
            c.scaleY = 0.9;
          }
        }
      }

      if (c.happyTimer > 0) c.state = 'happy';
      else if (hoveredId === c.id) c.state = 'hover';
      else if (Math.abs(c.vx) > 2 && c.y <= 0.1) c.state = 'walk';
      else if (c.blinkDuration > 0) c.state = 'blink';
      else c.state = 'idle';

      c.frame = selectFrame(c);
    }

    syncStackedPositions();

    // Step particles
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      const pGravity = p.kind === 'heart' ? 90 : p.kind === 'rainbow' ? 140 : 340;
      p.vy -= pGravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y < 0) {
        p.y = 0;
        p.vy = -p.vy * 0.3;
        p.vx *= 0.6;
      }
      p.alpha = clamp(p.life / p.maxLife, 0, 1);
    }
  }

  function step(dt) {
    if (typeof dt !== 'number' || !Number.isFinite(dt) || dt <= 0) return;
    const clampedDt = Math.min(dt, MAX_DT);
    accumulator += clampedDt;
    let steps = 0;
    while (accumulator >= FIXED_DT - 1e-9 && steps < MAX_SUBSTEPS) {
      stepFixed(FIXED_DT);
      accumulator -= FIXED_DT;
      steps += 1;
    }
    if (steps === MAX_SUBSTEPS && accumulator > FIXED_DT) {
      accumulator = 0;
    }
  }

  function isActive() {
    if (rainbowTimer > 0 || particles.length > 0) return true;
    for (const c of companions) {
      if (
        c.dragging ||
        c.y > 0.1 ||
        Math.abs(c.vy) > 1 ||
        Math.abs(c.vx) > 1.5 ||
        c.happyTimer > 0 ||
        Math.abs(c.wobbleOffset) > 0.25 ||
        Math.abs(c.scaleX - 1) > 0.02 ||
        Math.abs(c.scaleY - 1) > 0.02
      ) {
        return true;
      }
    }
    return false;
  }

  function getCompanions() {
    return companions.map((c) => ({
      id: c.id,
      name: c.name,
      x: c.x,
      y: c.y,
      vx: c.vx,
      vy: c.vy,
      width: c.width,
      height: c.height,
      spriteWidth: c.spriteWidth,
      spriteHeight: c.spriteHeight,
      facing: c.facing,
      state: c.state,
      frame: c.frame,
      scaleX: c.scaleX,
      scaleY: c.scaleY,
      wobbleOffset: c.wobbleOffset,
      floatOffset: c.floatOffset,
      stackParentId: c.stackParentId,
      dragging: c.dragging,
      happyTimer: c.happyTimer,
    }));
  }

  function getParticles() {
    return particles.map((p) => ({ ...p }));
  }

  return {
    get rainbowTimer() {
      return rainbowTimer;
    },
    get railWidth() {
      return railWidth;
    },
    step,
    setRailWidth,
    setObstacles,
    getObstacles: () => obstacles.map((o) => ({ ...o })),
    poke,
    startDrag,
    moveDrag,
    endDrag,
    triggerRainbow,
    setHovered,
    isActive,
    getCompanions,
    getParticles,
    getStackHeight,
  };
}

function parseRadiusPx(style) {
  if (!style) return 0;
  const raw = style.borderTopLeftRadius || style.borderRadius || '';
  const num = parseFloat(raw);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function containsHeroPhrase(el) {
  if (!el) return false;
  return String(el.textContent || '').includes(HERO_PHRASE);
}

function findDescendantComposerCard(el) {
  if (!el) return null;
  if (typeof el.querySelector === 'function') {
    try {
      const hit = el.querySelector(COMPOSER_CARD_SELECTORS);
      if (hit && hit.isConnected !== false && !containsHeroPhrase(hit)) return hit;
    } catch {
      // Fallback to child walk
    }
  }
  const stack = Array.isArray(el.children) ? [...el.children] : Array.from(el.children || []);
  while (stack.length > 0) {
    const cur = stack.shift();
    if (!cur) continue;
    if (
      (cur.hasAttribute?.('data-composer-card') ||
        cur.hasAttribute?.('data-composer-box') ||
        cur.classList?.contains?.('dsh-composer')) &&
      !containsHeroPhrase(cur)
    ) {
      return cur;
    }
    if (cur.children) {
      for (const child of Array.from(cur.children)) stack.push(child);
    }
  }
  return null;
}

function findComposerElement(doc, win, explicitTarget = null) {
  if (explicitTarget && explicitTarget.isConnected !== false) {
    if (!containsHeroPhrase(explicitTarget)) {
      const inner = findDescendantComposerCard(explicitTarget);
      return inner || explicitTarget;
    }
    const inner = findDescendantComposerCard(explicitTarget);
    if (inner) return inner;
  }
  if (!doc) return null;

  // 1. Always prefer [data-composer-card], [data-composer-box], .dsh-composer (without 探索未至之境)
  if (typeof doc.querySelectorAll === 'function') {
    try {
      for (const el of doc.querySelectorAll(COMPOSER_CARD_SELECTORS)) {
        if (el && el.isConnected !== false && !containsHeroPhrase(el)) {
          return el;
        }
      }
    } catch {
      // Ignore selector errors in minimal mock DOMs
    }
  }
  if (typeof doc.querySelector === 'function') {
    try {
      const directCard = doc.querySelector(COMPOSER_CARD_SELECTORS);
      if (directCard && directCard.isConnected !== false && !containsHeroPhrase(directCard)) {
        return directCard;
      }
    } catch {
      // Ignore
    }
  }

  // 2. Check [data-composer-seat] ONLY if it does NOT contain [data-composer-card] and does NOT contain 探索未至之境
  const seatCandidates = [];
  if (typeof doc.querySelectorAll === 'function') {
    try {
      for (const s of doc.querySelectorAll('[data-composer-seat]')) {
        if (s && s.isConnected !== false) seatCandidates.push(s);
      }
    } catch {
      // Ignore
    }
  }
  if (seatCandidates.length === 0 && typeof doc.querySelector === 'function') {
    try {
      const s = doc.querySelector('[data-composer-seat]');
      if (s && s.isConnected !== false) seatCandidates.push(s);
    } catch {
      // Ignore
    }
  }
  for (const seat of seatCandidates) {
    const innerCard = findDescendantComposerCard(seat);
    if (innerCard) return innerCard;
    if (!containsHeroPhrase(seat)) return seat;
  }

  // 3. Fallback: walk up from textarea / [contenteditable="true"] / [role="textbox"] (stopping before 探索未至之境)
  if (typeof doc.querySelectorAll !== 'function') return null;
  const inputs = doc.querySelectorAll('textarea, [contenteditable="true"], [role="textbox"]');
  let fallback = null;

  for (const input of inputs) {
    if (!input || input.isConnected === false) continue;
    let cur = input.parentNode;
    for (let depth = 0; depth < 5 && cur && cur !== doc.body && cur !== doc.documentElement; depth += 1) {
      if (containsHeroPhrase(cur)) break;
      if (
        cur.hasAttribute?.('data-composer-card') ||
        cur.hasAttribute?.('data-composer-box') ||
        cur.classList?.contains?.('dsh-composer')
      ) {
        return cur;
      }
      if (cur.hasAttribute?.('data-composer-seat') && !findDescendantComposerCard(cur)) {
        return cur;
      }
      const style = win?.getComputedStyle?.(cur);
      const radius = parseRadiusPx(style);
      const rect = cur.getBoundingClientRect?.();
      if (rect && rect.width >= 180 && rect.height >= 36 && rect.height < 480 && radius >= 6) {
        return cur;
      }
      cur = cur.parentNode;
    }
    if (!fallback) {
      const parent = input.parentNode;
      fallback = parent && !containsHeroPhrase(parent) ? parent : input;
    }
  }

  return fallback;
}

const DOCK_BADGE_SELECTORS = '[data-plugin], [class*="dock"]';
const META_ROW_SELECTORS = '[class*="heroWorkspaceRow"], .composer-meta-row, [data-dsh-prism-composer-meta]';

function isNodeVisibleForDock(el, win) {
  if (!el || el.isConnected === false || el.hasAttribute?.('hidden')) return false;
  if (el.style?.display === 'none' || el.style?.visibility === 'hidden' || el.style?.opacity === '0') {
    return false;
  }
  if (typeof win?.getComputedStyle === 'function') {
    try {
      const cs = win.getComputedStyle(el);
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0)) {
        return false;
      }
    } catch {
      // Ignore mock style errors
    }
  }
  return true;
}

function isTransparentBg(el, win) {
  const inlineBg = String(el.style?.backgroundColor || '').trim().toLowerCase();
  if (inlineBg === 'transparent' || inlineBg === 'rgba(0, 0, 0, 0)') return true;
  if (typeof win?.getComputedStyle === 'function') {
    try {
      const cs = win.getComputedStyle(el);
      const bg = String(cs?.backgroundColor || '').trim().toLowerCase();
      if (!bg || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)') return true;
      return false;
    } catch {
      return !inlineBg;
    }
  }
  return !inlineBg;
}

function unwrapTightDockElement(el, composerRect, win) {
  let cur = el;
  for (let depth = 0; depth < 3 && cur; depth += 1) {
    if (typeof cur.getBoundingClientRect !== 'function') break;
    const r = cur.getBoundingClientRect();
    if (!r || r.width < composerRect.width * 0.75) break;
    if (!isTransparentBg(cur, win)) break;
    const visibleChildren = Array.from(cur.children || []).filter((ch) => isNodeVisibleForDock(ch, win));
    if (visibleChildren.length !== 1) break;
    cur = visibleChildren[0];
  }
  return cur;
}

function detectDockItemsAboveComposer(targetEl, rect, win, stageEl) {
  if (!targetEl || !rect) return { wideDock: null, narrowDocks: [] };

  const candidates = new Set();
  const seat = targetEl.closest?.('[data-composer-seat]') || targetEl.parentNode;

  if (seat && seat.tagName !== 'BODY' && seat.tagName !== 'HTML') {
    if (typeof seat.querySelectorAll === 'function') {
      try {
        for (const el of seat.querySelectorAll(DOCK_BADGE_SELECTORS)) {
          candidates.add(el);
        }
      } catch {
        // Ignore selector errors in minimal mock DOMs
      }
    }
    for (const ch of Array.from(seat.children || [])) {
      candidates.add(ch);
    }
  }

  // Also check previous siblings of targetEl and its immediate parent inside seat
  const addPrevSiblings = (node) => {
    if (!node?.parentNode?.children) return;
    const siblings = Array.from(node.parentNode.children);
    const idx = siblings.indexOf(node);
    for (let i = Math.max(0, idx - 3); i < idx; i += 1) {
      candidates.add(siblings[i]);
    }
  };
  addPrevSiblings(targetEl);
  if (targetEl.parentNode && targetEl.parentNode !== seat) {
    addPrevSiblings(targetEl.parentNode);
  }

  const resolvedSet = new Set();
  let wideDock = null;
  const narrowDocks = [];

  for (const raw of candidates) {
    if (!raw || raw === targetEl || raw === stageEl) continue;
    if (raw.contains?.(targetEl) || targetEl.contains?.(raw)) continue;
    if (raw.hasAttribute?.('data-dsh-whale-companions') || raw.closest?.('[data-dsh-whale-companions]')) continue;
    if (raw.matches?.(META_ROW_SELECTORS) || raw.closest?.(META_ROW_SELECTORS)) continue;
    if (!isNodeVisibleForDock(raw, win)) continue;

    const tight = unwrapTightDockElement(raw, rect, win);
    if (!tight || tight === targetEl || tight === stageEl || resolvedSet.has(tight)) continue;
    if (tight.contains?.(targetEl) || targetEl.contains?.(tight)) continue;
    if (!isNodeVisibleForDock(tight, win)) continue;
    if (typeof tight.getBoundingClientRect !== 'function') continue;

    const r = tight.getBoundingClientRect();
    if (!r || !Number.isFinite(r.left) || !Number.isFinite(r.top)) continue;
    const right = Number.isFinite(r.right) ? r.right : r.left + r.width;
    const bottom = Number.isFinite(r.bottom) ? r.bottom : r.top + r.height;
    const width = right - r.left;
    const height = bottom - r.top;

    if (height < 12 || height > 56 || width < 40) continue;
    if (bottom < rect.top - 16 || bottom > rect.top + 18) continue;
    if (right <= rect.left - 8 || r.left >= rect.right + 8) continue;

    resolvedSet.add(tight);
    const norm = { left: r.left, top: r.top, right, bottom, width, height };
    if (width >= rect.width * 0.58) {
      if (!wideDock || norm.top < wideDock.top) {
        wideDock = norm;
      }
    } else {
      narrowDocks.push(norm);
    }
  }

  return { wideDock, narrowDocks };
}

function drawPixelSprite(ctx, sprite, frameName, scale) {
  const grid = sprite.frames[frameName] || sprite.frames.idle || Object.values(sprite.frames)[0];
  if (!grid) return;

  const w = sprite.width * scale;
  const h = sprite.height * scale;
  const startX = -Math.round(w * 0.5);
  const startY = -Math.round(h);

  for (let row = 0; row < grid.length; row += 1) {
    const line = grid[row];
    for (let col = 0; col < line.length; col += 1) {
      const key = line[col];
      if (key === '.') continue;
      const color = sprite.palette[key];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(startX + col * scale, startY + row * scale, scale, scale);
    }
  }
}

function drawParticle(ctx, p, stageHeight) {
  const px = Math.round(p.x);
  const py = Math.round(stageHeight - 4 - p.y);
  ctx.save();
  ctx.globalAlpha = p.alpha;
  ctx.fillStyle = p.color;

  if (p.kind === 'heart') {
    // Tiny 5x4 crisp pixel heart
    ctx.fillRect(px - 2, py - 2, 2, 2);
    ctx.fillRect(px + 1, py - 2, 2, 2);
    ctx.fillRect(px - 2, py, 5, 1);
    ctx.fillRect(px - 1, py + 1, 3, 1);
    ctx.fillRect(px, py + 2, 1, 1);
  } else if (p.kind === 'star' || p.kind === 'rainbow') {
    // Crisp 5x5 pixel prism sparkle
    ctx.fillRect(px, py - 2, 1, 5);
    ctx.fillRect(px - 2, py, 5, 1);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(px, py, 1, 1);
  } else {
    // Water droplet pixel
    ctx.fillRect(px, py - 1, 2, 3);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(px, py - 1, 1, 1);
  }
  ctx.restore();
}

/**
 * Mounts the interactive Whale-chan pixel companion overlay perched directly
 * along the top border rail of the composer box.
 */
export function mountWhaleCompanions(configStore, opts = {}) {
  const doc = 'doc' in opts ? opts.doc : typeof document !== 'undefined' ? document : null;
  const win = 'win' in opts ? opts.win : typeof window !== 'undefined' ? window : null;
  const scale = Number.isFinite(opts.scale) && opts.scale > 0 ? opts.scale : DEFAULT_PIXEL_SCALE;
  const rig = createCompanionRig({ railWidth: opts.railWidth ?? 640, scale, seed: opts.seed });

  if (!doc || !win) {
    return {
      update() {},
      refreshTarget() {},
      poke(id = 'whale-chan') {
        rig.poke(id);
      },
      triggerRainbow() {
        rig.triggerRainbow();
      },
      dispose() {},
      getStats() {
        return {
          active: false,
          sleeping: true,
          enabled: false,
          companionCount: rig.getCompanions().length,
          maxStackHeight: rig.getStackHeight(),
          rainbowTimer: rig.rainbowTimer,
          particleCount: rig.getParticles().length,
          hasTarget: false,
          railWidth: rig.railWidth,
          backend: 'none',
          hiddenByPluginView: false,
        };
      },
    };
  }

  const reqRaf = (cb) =>
    typeof win.requestAnimationFrame === 'function' ? win.requestAnimationFrame(cb) : 0;
  const cancelRaf = (id) => {
    if (id && typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(id);
  };
  const setTimer = (cb, ms) =>
    typeof win.setTimeout === 'function' ? win.setTimeout(cb, ms) : 0;
  const clearTimer = (id) => {
    if (id && typeof win.clearTimeout === 'function') win.clearTimeout(id);
  };
  const getNow = () => (typeof win.performance?.now === 'function' ? win.performance.now() : Date.now());

  let disposed = false;
  let rafId = 0;
  let sleeping = true;
  let lastFrameMs = 0;
  let lastPaintMs = 0;
  let windowBlurred = false;
  let hiddenByVisibility = Boolean(doc.hidden);
  let hiddenByPluginView = syncNonChatViewAttribute(doc, win);

  let targetEl = null;
  let stageLeft = 0;
  let stageTop = 0;
  let stageBottom = 0;
  let stageWidth = 0;
  let rawTargetLeft = 0;
  let rawTargetTop = 0;
  let rawTargetWidth = 0;
  let hasTarget = false;
  let canvasDpr = 1;

  let bubbleTimerId = 0;
  let rescanTimerId = 0;
  let inputRafId = 0;
  let bubbleOwnerId = null;
  let lastWhaleClickMs = -Infinity;
  let lastRainbowBubbleMs = -Infinity;
  const quoteIndices = new Map(COMPANION_IDS.map((id) => [id, 0]));

  // Active pointer drag state (uses cached stage coords -> zero forced reflow in pointermove!)
  let pointerSession = null;

  // Stage host container — strictly pointer-events: none!
  const stage = doc.createElement('div');
  stage.setAttribute('data-dsh-whale-companions', 'stage');
  stage.style.position = 'fixed';
  stage.style.left = '0px';
  stage.style.top = '0px';
  stage.style.width = '0px';
  stage.style.height = `${STAGE_HEIGHT}px`;
  stage.style.pointerEvents = 'none';
  stage.style.zIndex = '24';
  stage.style.overflow = 'visible';
  stage.style.display = 'none';
  stage.style.userSelect = 'none';

  const canvas = doc.createElement('canvas');
  canvas.setAttribute('data-whale-companion-canvas', 'true');
  canvas.style.position = 'absolute';
  canvas.style.left = '0px';
  canvas.style.top = '0px';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.pointerEvents = 'none';
  canvas.style.imageRendering = 'pixelated';
  stage.appendChild(canvas);

  const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  const backend = ctx ? '2d' : 'none';

  const bubble = doc.createElement('div');
  bubble.setAttribute('data-whale-companion-bubble', 'true');
  bubble.style.position = 'absolute';
  bubble.style.left = '0px';
  bubble.style.top = '0px';
  bubble.style.pointerEvents = 'none';
  bubble.style.opacity = '0';
  bubble.style.transform = 'translate(-50%, -100%) translateY(4px)';
  bubble.style.transition = 'opacity 160ms ease, transform 160ms ease';
  bubble.style.padding = '3px 8px';
  bubble.style.borderRadius = '8px';
  bubble.style.fontSize = '11px';
  bubble.style.lineHeight = '1.35';
  bubble.style.fontWeight = '600';
  bubble.style.whiteSpace = 'nowrap';
  bubble.style.backdropFilter = 'blur(8px)';
  bubble.style.zIndex = '2';
  stage.appendChild(bubble);

  /** @type {Map<string, { btn: HTMLElement, cleanup: Array<() => void> }>} */
  const hitButtons = new Map();

  function isEnabled() {
    const cfg = configStore?.get?.();
    if (!cfg) return true;
    if (cfg.preset === 'silent') return false;
    if (cfg.modules?.whaleCompanions === false) return false;
    return true;
  }

  function applyBubbleTheme() {
    const isDark = configStore?.resolveDark ? Boolean(configStore.resolveDark()) : true;
    const accent = configStore?.getAccentTokens?.();
    const borderColor = accent?.primary || (isDark ? '#7C9CFF' : '#2563EB');

    if (isDark) {
      bubble.style.background = 'rgba(15, 23, 42, 0.86)';
      bubble.style.color = '#F8FAFC';
      bubble.style.border = `1px solid ${borderColor}`;
      bubble.style.boxShadow = '0 4px 14px rgba(2, 6, 23, 0.45)';
    } else {
      bubble.style.background = 'rgba(255, 255, 255, 0.92)';
      bubble.style.color = '#0F172A';
      bubble.style.border = `1px solid ${borderColor}`;
      bubble.style.boxShadow = '0 4px 12px rgba(15, 23, 42, 0.14)';
    }
  }

  function positionBubble() {
    if (!bubbleOwnerId) return;
    const comp = rig.getCompanions().find((c) => c.id === bubbleOwnerId);
    if (!comp) return;
    const bx = clamp(comp.x, 48, Math.max(48, stageWidth - 48));
    const by = STAGE_HEIGHT - comp.y - comp.height - comp.floatOffset - 8;
    bubble.style.left = `${Math.round(bx)}px`;
    bubble.style.top = `${Math.round(by)}px`;
  }

  function showBubble(id, text) {
    if (disposed) return;
    bubbleOwnerId = id;
    bubble.textContent = text;
    applyBubbleTheme();
    positionBubble();
    bubble.style.opacity = '1';
    bubble.style.transform = 'translate(-50%, -100%) translateY(0px)';

    if (bubbleTimerId) clearTimer(bubbleTimerId);
    bubbleTimerId = setTimer(() => {
      bubbleTimerId = 0;
      if (disposed) return;
      bubble.style.opacity = '0';
      bubble.style.transform = 'translate(-50%, -100%) translateY(4px)';
    }, SPEECH_DURATION_MS);
  }

  function nextQuoteFor(id) {
    const list = COMPANION_QUOTES[id];
    if (!Array.isArray(list) || list.length === 0) return '「✦」';
    const idx = quoteIndices.get(id) ?? 0;
    quoteIndices.set(id, (idx + 1) % list.length);
    return list[idx];
  }

  function syncHitButtons() {
    const list = rig.getCompanions();
    for (const c of list) {
      const entry = hitButtons.get(c.id);
      if (!entry) continue;
      const left = Math.round(c.x - HIT_SIZE_PX * 0.5);
      const top = Math.round(STAGE_HEIGHT - 2 - c.y - c.floatOffset - Math.max(c.height, HIT_SIZE_PX));
      entry.btn.style.left = `${left}px`;
      entry.btn.style.top = `${top}px`;
      entry.btn.style.cursor = c.dragging ? 'grabbing' : 'grab';
      entry.btn.style.zIndex = String(c.dragging ? 200 : 1 + Math.round(c.y));
    }
    if (bubble.style.opacity === '1') {
      positionBubble();
    }
  }

  function renderFrame() {
    if (!ctx || !hasTarget || stageWidth <= 0) return;

    const targetCanvasW = Math.max(1, Math.round(stageWidth * canvasDpr));
    const targetCanvasH = Math.max(1, Math.round(STAGE_HEIGHT * canvasDpr));
    if (canvas.width !== targetCanvasW || canvas.height !== targetCanvasH) {
      canvas.width = targetCanvasW;
      canvas.height = targetCanvasH;
    }

    ctx.save();
    ctx.scale(canvasDpr, canvasDpr);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, stageWidth, STAGE_HEIGHT);

    const list = rig.getCompanions();
    const isDark = configStore?.resolveDark ? Boolean(configStore.resolveDark()) : true;

    // Rainbow Prism Aura behind companions when easter egg is active
    if (rig.rainbowTimer > 0) {
      const fade = clamp(rig.rainbowTimer / 0.8, 0, 1);
      const t = getNow() * 0.004;
      const focus = list.find((c) => c.id === 'whale-chan') || list[0];
      if (focus) {
        const cx = focus.x;
        const cy = STAGE_HEIGHT - 2 - focus.y - focus.height * 0.7;
        for (let i = 0; i < RAINBOW_COLORS.length; i += 1) {
          const radius = 26 + i * 7 + Math.sin(t + i) * 2;
          ctx.save();
          ctx.globalAlpha = 0.22 * fade;
          ctx.strokeStyle = RAINBOW_COLORS[(i + Math.floor(t * 2)) % RAINBOW_COLORS.length];
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, Math.PI, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Sort by y ascending so lower companions draw before stacked ones on top
    const ordered = [...list].sort((a, b) => a.y - b.y);

    for (const c of ordered) {
      const sprite = COMPANION_SPRITES[c.id];
      if (!sprite) continue;
      const footX = Math.round(c.x);
      const footY = Math.round(STAGE_HEIGHT - 2 - c.y - c.floatOffset);

      // Soft contact shadow on the composer rail for base companions
      if (c.stackParentId === null) {
        const heightFade = clamp(1 - c.y / 90, 0.15, 1);
        ctx.save();
        ctx.globalAlpha = (isDark ? 0.34 : 0.18) * heightFade;
        ctx.fillStyle = isDark ? '#020617' : '#334155';
        ctx.beginPath();
        ctx.ellipse?.(footX, STAGE_HEIGHT - 2, Math.max(6, c.width * 0.36 * heightFade), 2.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Soft bioluminescent shimmer behind prism-jelly
      if (c.id === 'prism-jelly' && typeof ctx.createRadialGradient === 'function') {
        const glowY = footY - c.height * 0.55;
        const grad = ctx.createRadialGradient(footX, glowY, 2, footX, glowY, c.width * 0.9);
        grad.addColorStop(0, c.happyTimer > 0 ? 'rgba(103, 232, 249, 0.38)' : 'rgba(167, 139, 250, 0.24)');
        grad.addColorStop(1, 'rgba(167, 139, 250, 0)');
        ctx.save();
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(footX, glowY, c.width * 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(footX, footY);
      ctx.scale(c.facing * c.scaleX, c.scaleY);
      drawPixelSprite(ctx, sprite, c.frame, scale);
      ctx.restore();
    }

    // Crisp pixel particles
    for (const p of rig.getParticles()) {
      drawParticle(ctx, p, STAGE_HEIGHT);
    }

    ctx.restore();
  }

  function shouldSleep() {
    if (disposed) return true;
    if (!isEnabled()) return true;
    if (hiddenByPluginView) return true;
    if (!hasTarget || stageWidth < 40) return true;
    if (hiddenByVisibility || windowBlurred) return true;
    return false;
  }

  function stopLoop() {
    if (rafId) {
      cancelRaf(rafId);
      rafId = 0;
    }
    sleeping = true;
  }

  function tick(nowMs) {
    rafId = 0;
    if (shouldSleep()) {
      sleeping = true;
      return;
    }

    if (targetEl && targetEl.isConnected !== false && typeof targetEl.getBoundingClientRect === 'function') {
      const rect = targetEl.getBoundingClientRect();
      if (
        rect &&
        (Math.abs(rect.top - rawTargetTop) > 0.5 ||
          Math.abs(rect.left - rawTargetLeft) > 0.5 ||
          Math.abs(rect.width - rawTargetWidth) > 0.5)
      ) {
        measureTarget();
        if (shouldSleep()) {
          sleeping = true;
          return;
        }
      }
    }

    const now = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : getNow();
    const dt = lastFrameMs > 0 ? Math.min(MAX_DT, Math.max(0, (now - lastFrameMs) / 1000)) : FIXED_DT;
    lastFrameMs = now;

    rig.step(dt);

    const active = rig.isActive();
    if (active || now - lastPaintMs >= IDLE_FRAME_INTERVAL_MS || lastPaintMs === 0) {
      lastPaintMs = now;
      syncHitButtons();
      renderFrame();
    }

    rafId = reqRaf(tick);
  }

  function ensureRunning() {
    if (shouldSleep()) {
      stopLoop();
      return;
    }
    sleeping = false;
    if (!rafId) {
      lastFrameMs = getNow();
      rafId = reqRaf(tick);
    }
  }

  function measureTarget() {
    if (disposed) return;
    hiddenByPluginView = syncNonChatViewAttribute(doc, win);
    if (hiddenByPluginView) {
      stage.style.display = 'none';
      stopLoop();
      return;
    }
    if (!targetEl || targetEl.isConnected === false || typeof targetEl.getBoundingClientRect !== 'function') {
      hasTarget = false;
      stage.style.display = 'none';
      stopLoop();
      return;
    }

    const rect = targetEl.getBoundingClientRect();
    const style = win.getComputedStyle?.(targetEl);
    const hiddenStyle =
      style && (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0);

    if (hiddenStyle || !rect || rect.width < 60 || rect.height < 20) {
      hasTarget = false;
      stage.style.display = 'none';
      stopLoop();
      return;
    }

    const inset = Math.min(18, Math.max(8, parseRadiusPx(style) * 0.65));
    rawTargetLeft = rect.left;
    rawTargetTop = rect.top;
    rawTargetWidth = rect.width;
    stageLeft = rect.left + inset;
    stageWidth = Math.max(60, rect.width - inset * 2);

    const { wideDock, narrowDocks } = detectDockItemsAboveComposer(targetEl, rect, win, stage);
    if (wideDock) {
      stageBottom = Math.min(rect.top, wideDock.top);
      rig.setObstacles([]);
    } else {
      stageBottom = rect.top;
      if (narrowDocks.length > 0) {
        rig.setObstacles(
          narrowDocks.map((d) => ({
            left: d.left - stageLeft - 8,
            right: d.right - stageLeft + 8,
          })),
        );
      } else {
        rig.setObstacles([]);
      }
    }

    stageTop = stageBottom - STAGE_HEIGHT;
    canvasDpr = clamp(Number(win.devicePixelRatio) || 1, 1, 2);
    hasTarget = true;

    stage.style.left = `${Math.round(stageLeft)}px`;
    stage.style.top = `${Math.round(stageTop)}px`;
    stage.style.width = `${Math.round(stageWidth)}px`;
    stage.style.display = isEnabled() && !hiddenByPluginView ? 'block' : 'none';

    rig.setRailWidth(stageWidth);
    syncHitButtons();
    if (isEnabled() && !hiddenByPluginView) {
      renderFrame();
      ensureRunning();
    } else {
      stopLoop();
    }
  }

  function triggerRainbowWithBubble() {
    const now = getNow();
    rig.triggerRainbow();
    lastRainbowBubbleMs = now;
    showBubble('whale-chan', COMPANION_QUOTES.rainbow);
    ensureRunning();
    syncHitButtons();
    renderFrame();
  }

  function pokeWithBubble(id = 'whale-chan') {
    const targetId = COMPANION_SPRITES[id] ? id : 'whale-chan';
    rig.poke(targetId);
    showBubble(targetId, nextQuoteFor(targetId));
    ensureRunning();
    syncHitButtons();
    renderFrame();
  }

  // Create individual pointer-events: auto hit buttons for the 4 companions
  for (const id of COMPANION_IDS) {
    const sprite = COMPANION_SPRITES[id];
    const btn = doc.createElement('button');
    btn.setAttribute('type', 'button');
    btn.setAttribute('data-whale-companion-hit', id);
    btn.setAttribute('aria-label', sprite.name);
    btn.style.position = 'absolute';
    btn.style.left = '0px';
    btn.style.top = '0px';
    btn.style.width = `${HIT_SIZE_PX}px`;
    btn.style.height = `${HIT_SIZE_PX}px`;
    btn.style.padding = '0';
    btn.style.margin = '0';
    btn.style.border = '0';
    btn.style.background = 'transparent';
    btn.style.pointerEvents = 'auto';
    btn.style.cursor = 'grab';
    btn.style.touchAction = 'none';
    btn.style.outline = 'none';

    const onEnter = (ev) => {
      if (disposed || pointerSession) return;
      const localX = typeof ev?.clientX === 'number' ? ev.clientX - stageLeft : null;
      rig.setHovered(id, localX);
      ensureRunning();
    };

    const onLeave = () => {
      if (disposed || pointerSession) return;
      rig.setHovered(null);
    };

    const onPointerDown = (ev) => {
      if (disposed) return;
      if (typeof ev?.button === 'number' && ev.button !== 0) return;
      ev?.preventDefault?.();
      try {
        btn.setPointerCapture?.(ev.pointerId);
      } catch {
        // Ignore synthetic events without active pointer id
      }
      pointerSession = {
        id,
        pointerId: ev?.pointerId ?? 0,
        downX: Number(ev?.clientX) || 0,
        downY: Number(ev?.clientY) || 0,
        startedDrag: false,
      };
      ensureRunning();
    };

    const onDblClick = (ev) => {
      if (disposed || id !== 'whale-chan') return;
      ev?.preventDefault?.();
      if (getNow() - lastRainbowBubbleMs < 150) return;
      triggerRainbowWithBubble();
    };

    btn.addEventListener('pointerenter', onEnter);
    btn.addEventListener('pointerleave', onLeave);
    btn.addEventListener('pointerdown', onPointerDown);
    btn.addEventListener('dblclick', onDblClick);

    stage.appendChild(btn);
    hitButtons.set(id, {
      btn,
      cleanup: [
        () => btn.removeEventListener('pointerenter', onEnter),
        () => btn.removeEventListener('pointerleave', onLeave),
        () => btn.removeEventListener('pointerdown', onPointerDown),
        () => btn.removeEventListener('dblclick', onDblClick),
      ],
    });
  }

  const onWindowPointerMove = (ev) => {
    if (disposed || !pointerSession) return;
    if (typeof ev?.pointerId === 'number' && ev.pointerId !== pointerSession.pointerId) return;
    const cx = Number(ev?.clientX) || 0;
    const cy = Number(ev?.clientY) || 0;
    const dx = cx - pointerSession.downX;
    const dy = cy - pointerSession.downY;

    const comp = rig.getCompanions().find((c) => c.id === pointerSession.id);
    const localX = cx - stageLeft;
    const localY = Math.max(0, stageBottom - cy - (comp ? comp.height * 0.4 : 12));

    if (!pointerSession.startedDrag) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      pointerSession.startedDrag = true;
      rig.startDrag(pointerSession.id, localX, localY);
    } else {
      rig.moveDrag(pointerSession.id, localX, localY);
    }

    syncHitButtons();
    renderFrame();
    ensureRunning();
  };

  const onWindowPointerUp = (ev) => {
    if (disposed || !pointerSession) return;
    if (typeof ev?.pointerId === 'number' && ev.pointerId !== pointerSession.pointerId) return;
    const session = pointerSession;
    pointerSession = null;

    if (session.startedDrag) {
      const prevRainbow = rig.rainbowTimer;
      rig.endDrag(session.id);
      if (rig.rainbowTimer > prevRainbow) {
        lastRainbowBubbleMs = getNow();
        showBubble('whale-chan', COMPANION_QUOTES.rainbow);
      }
      syncHitButtons();
      renderFrame();
      ensureRunning();
      return;
    }

    // Treated as click
    const now = getNow();
    if (session.id === 'whale-chan') {
      if (now - lastWhaleClickMs <= DOUBLE_CLICK_MS) {
        lastWhaleClickMs = 0;
        triggerRainbowWithBubble();
        return;
      }
      lastWhaleClickMs = now;
    }
    pokeWithBubble(session.id);
  };

  const onVisibilityChange = () => {
    if (disposed) return;
    hiddenByVisibility = Boolean(doc.hidden);
    if (hiddenByVisibility) stopLoop();
    else ensureRunning();
  };

  const onWindowBlur = () => {
    if (disposed) return;
    windowBlurred = true;
    stopLoop();
  };

  const onWindowFocus = () => {
    if (disposed) return;
    windowBlurred = false;
    ensureRunning();
  };

  const onViewportChange = () => {
    if (disposed) return;
    measureTarget();
  };

  const onDocInput = (ev) => {
    if (disposed || !targetEl) return;
    const src = ev?.target;
    if (src) {
      const seatEl = targetEl.closest?.('[data-composer-seat]');
      const inComposer =
        src === targetEl ||
        targetEl.contains?.(src) ||
        (seatEl && (src === seatEl || seatEl.contains?.(src)));
      if (!inComposer) return;
    }
    if (!inputRafId) {
      inputRafId = reqRaf(() => {
        inputRafId = 0;
        if (!disposed) measureTarget();
      });
    }
  };

  let resizeObserver = null;
  let mutationObserver = null;

  function attachTarget(el) {
    if (el === targetEl) {
      measureTarget();
      return;
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
    }
    targetEl = el;
    if (targetEl && typeof win.ResizeObserver === 'function') {
      try {
        resizeObserver = resizeObserver || new win.ResizeObserver(() => {
          if (!disposed) measureTarget();
        });
        resizeObserver.observe(targetEl);
        const seatEl = targetEl.closest?.('[data-composer-seat]');
        if (seatEl && seatEl !== targetEl) {
          resizeObserver.observe(seatEl);
        }
      } catch {
        resizeObserver = null;
      }
    }
    measureTarget();
  }

  function refreshTarget() {
    if (disposed) return;
    const found = findComposerElement(doc, win, opts.target ?? null);
    attachTarget(found);
  }

  function scheduleRescan() {
    if (disposed || rescanTimerId) return;
    rescanTimerId = setTimer(() => {
      rescanTimerId = 0;
      if (!disposed) refreshTarget();
    }, 180);
  }

  if (typeof win.MutationObserver === 'function' && (doc.body || doc.documentElement)) {
    try {
      mutationObserver = new win.MutationObserver(() => {
        if (disposed) return;
        const nextHidden = syncNonChatViewAttribute(doc, win);
        if (nextHidden !== hiddenByPluginView) {
          hiddenByPluginView = nextHidden;
          if (hiddenByPluginView) {
            stage.style.display = 'none';
            stopLoop();
          } else {
            refreshTarget();
          }
          return;
        }
        if (!hiddenByPluginView && (!targetEl || targetEl.isConnected === false)) {
          scheduleRescan();
        }
      });
      mutationObserver.observe(doc.body || doc.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['aria-selected', 'hidden'],
      });
    } catch {
      mutationObserver = null;
    }
  }

  const host = opts.container || doc.body || doc.documentElement;
  host?.appendChild?.(stage);

  win.addEventListener('pointermove', onWindowPointerMove);
  win.addEventListener('pointerup', onWindowPointerUp);
  win.addEventListener('pointercancel', onWindowPointerUp);
  win.addEventListener('resize', onViewportChange, { passive: true });
  win.addEventListener('scroll', onViewportChange, { capture: true, passive: true });
  win.addEventListener('blur', onWindowBlur);
  win.addEventListener('focus', onWindowFocus);
  doc.addEventListener('visibilitychange', onVisibilityChange);
  doc.addEventListener('input', onDocInput, { capture: true, passive: true });

  const unsubscribeConfig =
    typeof configStore?.subscribe === 'function'
      ? configStore.subscribe(() => {
          update();
        })
      : () => {};

  function update() {
    if (disposed) return;
    applyBubbleTheme();
    hiddenByPluginView = syncNonChatViewAttribute(doc, win);
    const enabled = isEnabled();
    stage.style.display = enabled && !hiddenByPluginView && hasTarget ? 'block' : 'none';
    if (!enabled || hiddenByPluginView) {
      stopLoop();
      return;
    }
    renderFrame();
    ensureRunning();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    pointerSession = null;

    stopLoop();
    if (bubbleTimerId) {
      clearTimer(bubbleTimerId);
      bubbleTimerId = 0;
    }
    if (rescanTimerId) {
      clearTimer(rescanTimerId);
      rescanTimerId = 0;
    }
    if (inputRafId) {
      cancelRaf(inputRafId);
      inputRafId = 0;
    }

    resizeObserver?.disconnect?.();
    resizeObserver = null;
    mutationObserver?.disconnect?.();
    mutationObserver = null;

    win.removeEventListener('pointermove', onWindowPointerMove);
    win.removeEventListener('pointerup', onWindowPointerUp);
    win.removeEventListener('pointercancel', onWindowPointerUp);
    win.removeEventListener('resize', onViewportChange, { passive: true });
    win.removeEventListener('scroll', onViewportChange, { capture: true, passive: true });
    win.removeEventListener('blur', onWindowBlur);
    win.removeEventListener('focus', onWindowFocus);
    doc.removeEventListener('visibilitychange', onVisibilityChange);
    doc.removeEventListener('input', onDocInput, { capture: true, passive: true });

    for (const entry of hitButtons.values()) {
      for (const fn of entry.cleanup) fn();
    }
    hitButtons.clear();

    unsubscribeConfig();
    stage.remove?.();
  }

  function getStats() {
    const enabled = !disposed && isEnabled();
    return {
      active: !disposed && enabled && !hiddenByPluginView && hasTarget && !sleeping,
      sleeping: disposed || sleeping,
      enabled,
      companionCount: rig.getCompanions().length,
      maxStackHeight: rig.getStackHeight(),
      rainbowTimer: rig.rainbowTimer,
      particleCount: rig.getParticles().length,
      hasTarget: !disposed && hasTarget,
      railWidth: rig.railWidth,
      backend,
      hiddenByPluginView,
    };
  }

  applyBubbleTheme();
  refreshTarget();

  return {
    update,
    refreshTarget,
    poke: pokeWithBubble,
    triggerRainbow: triggerRainbowWithBubble,
    dispose,
    getStats,
  };
}
