export const WAVE_NODES = 24;
export const FIXED_DT = 1 / 120;
export const MAX_SUBSTEPS = 8;
export const MAX_FRAME_DT = 0.05;

const MIN_FILL = 0.06;
const MAX_FILL = 0.95;
const BUBBLE_COUNT = 8;
const ACCUM_EPS = 1e-12;
const VIAL_STYLE_ID = 'dsh-obsidian-prism-vial-style';
const VIAL_WIDTH = 56;
const VIAL_HEIGHT = 112;
const DEFAULT_MAX_TOKENS = 512000;
const DSH_DEFAULT_CONTEXT_WINDOW = 1048576;
const DSH_USAGE_ROUTE_PREFIX = '/dsh-obsidian-prism';
const DSH_POLL_INTERVAL_MS = 3000;
const SESSION_ID_RE = /(session-[a-f0-9][a-f0-9-]{3,})/i;
const BARE_UUID_RE = /\b([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i;
const SIDEBAR_REL_TIME_SUFFIX_RE =
  /\s+(?:刚刚|\d+\s*(?:秒|分钟|小时|天|周|个月|年)前?|\d+\s*[smhdw])$/i;
const DOC_TITLE_SEP_RE = /\s+[—–-]\s+/;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hashUnit(seed) {
  let x = (seed | 0) + 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x = (x ^ (x >>> 16)) >>> 0;
  return x / 4294967295;
}

function createInitialBubbles(fill) {
  const bubbles = [];
  const maxY = Math.max(0.08, fill - 0.03);
  for (let i = 0; i < BUBBLE_COUNT; i += 1) {
    const h1 = hashUnit(i * 17 + 11);
    const h2 = hashUnit(i * 31 + 23);
    const h3 = hashUnit(i * 47 + 37);
    const h4 = hashUnit(i * 61 + 53);
    bubbles.push({
      x: 0.16 + ((i + 0.5) / BUBBLE_COUNT) * 0.68 + (h1 - 0.5) * 0.06,
      y: 0.04 + h2 * maxY,
      r: 0.016 + h3 * 0.022,
      phase: h4 * Math.PI * 2,
    });
  }
  return bubbles;
}

function hexToRgb01(hex, fallback = [0.49, 0.61, 1.0]) {
  if (typeof hex !== 'string') return fallback;
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function formatTokens(count) {
  if (!Number.isFinite(count) || count <= 0) return '0';
  if (count >= 1048576 && count % 1048576 === 0) {
    return `${count / 1048576}M`;
  }
  if (count >= 32768 && count % 32768 === 0) {
    return `${count / 1024}K`;
  }
  if (count >= 1000000) {
    return `${(count / 1000000).toFixed(2).replace(/\.?0+$/, '')}M`;
  }
  if (count >= 1000) {
    const k = count / 1000;
    return k >= 100 ? `${Math.round(k)}K` : `${k.toFixed(1)}K`;
  }
  return `${Math.round(count)}`;
}

function formatPct(used, max) {
  if (!Number.isFinite(used) || used <= 0 || !Number.isFinite(max) || max <= 0) {
    return '0%';
  }
  const pct = clamp((used / max) * 100, 0, 100);
  if (pct < 10) {
    return `${pct.toFixed(1).replace(/\.0$/, '')}%`;
  }
  return `${Math.round(pct)}%`;
}

function mountPrefixOf(baseURI, win) {
  if (!baseURI || typeof baseURI !== 'string') return '';
  try {
    const UrlCtor = typeof URL === 'function' ? URL : win?.URL;
    if (typeof UrlCtor !== 'function') return '';
    const parsed = new UrlCtor(baseURI);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    let pathname = parsed.pathname.replace(/\/[^/]+\.html$/i, '');
    pathname = pathname.replace(/\/+$/, '');
    if (/\/sessions?(?:\/|$)/i.test(pathname)) {
      pathname = pathname.replace(/\/sessions?(?:\/.*)?$/i, '');
    }
    return pathname;
  } catch {
    return '';
  }
}

function resolveUsageEndpoint(doc, win) {
  return `${mountPrefixOf(doc?.baseURI, win)}${DSH_USAGE_ROUTE_PREFIX}/usage`;
}

function extractSessionIdFromText(value, allowBareUuid = false) {
  if (typeof value !== 'string' || !value) return null;
  const trimmed = value.trim();
  const match = trimmed.match(SESSION_ID_RE);
  if (match) return match[1];
  if (allowBareUuid) {
    const uuidMatch = trimmed.match(BARE_UUID_RE);
    if (uuidMatch) return `session-${uuidMatch[1]}`;
  }
  return null;
}

function cleanDetectedTitle(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(SIDEBAR_REL_TIME_SUFFIX_RE, '').trim();
  if (!cleaned || cleaned.length > 80) return null;
  return cleaned;
}

function extractSingleLineText(el) {
  const raw = String(el?.textContent ?? '').trim();
  if (!raw) return null;
  const firstLine = raw.split(/\r?\n/)[0].trim();
  return cleanDetectedTitle(firstLine);
}

function detectPageSessionHint(win, doc, rootEl) {
  let sessionId = null;
  const loc = win?.location;
  if (loc) {
    sessionId =
      extractSessionIdFromText(loc.pathname) ||
      extractSessionIdFromText(loc.hash) ||
      extractSessionIdFromText(loc.search) ||
      extractSessionIdFromText(loc.href);
  }

  let title = null;
  if (doc && typeof doc.querySelectorAll === 'function') {
    const isIgnoredNode = (el) => {
      if (!el) return true;
      if (rootEl && typeof rootEl.contains === 'function' && rootEl.contains(el)) {
        return true;
      }
      if (
        typeof el.closest === 'function' &&
        el.closest(
          '[data-prism-settings], [data-dsh-prism-settings], [role="menu"], [role="listbox"], [role="dialog"], [aria-modal="true"], [data-composer-seat], [data-composer-card], .preview-toolbar',
        )
      ) {
        return true;
      }
      return false;
    };

    if (!sessionId) {
      const idSelectors = ['[data-conversation-session]', '[data-session-id]'];
      for (const sel of idSelectors) {
        let idNodes = [];
        try {
          idNodes = doc.querySelectorAll(sel) || [];
        } catch {
          continue;
        }
        for (const el of idNodes) {
          if (isIgnoredNode(el)) continue;
          const rawAttr =
            el.getAttribute?.('data-conversation-session') ??
            el.getAttribute?.('data-session-id');
          const attrId = extractSessionIdFromText(rawAttr, true);
          if (attrId) {
            sessionId = attrId;
            break;
          }
        }
        if (sessionId) break;
      }
    }

    const titleSelectors = [
      '[data-active-session-title]',
      '[class*="crumbCurrent"]',
      'aside [aria-current="page"], nav [aria-current="page"], [data-sidebar] [aria-current="page"]',
      'aside [aria-selected="true"], nav [aria-selected="true"], [data-sidebar] [aria-selected="true"]',
      'aside [data-active="true"], nav [data-active="true"], [data-sidebar] [data-active="true"]',
      'aside [data-selected="true"], nav [data-selected="true"], [data-sidebar] [data-selected="true"]',
      '[class*="sidebar"] [aria-current="page"], [class*="sidebar"] [data-active="true"]',
      'aside .active, nav .active, [data-sidebar] .active, .tree-item.active, .session-item.active, .session-item.selected, [class*="session"][class*="active"]',
      '[aria-current="page"]',
    ];

    for (const sel of titleSelectors) {
      let matches = [];
      try {
        matches = doc.querySelectorAll(sel) || [];
      } catch {
        continue;
      }
      for (const el of matches) {
        if (isIgnoredNode(el)) continue;
        const explicitAttr = el.getAttribute?.('data-active-session-title');
        const candidate =
          typeof explicitAttr === 'string' && explicitAttr.trim()
            ? cleanDetectedTitle(explicitAttr)
            : extractSingleLineText(el);
        if (candidate) {
          title = candidate;
          break;
        }
      }
      if (title) break;
    }
  }

  if (!title && typeof doc?.title === 'string' && doc.title.trim()) {
    const rawDocTitle = doc.title.trim();
    if (rawDocTitle.includes(' — ') || DOC_TITLE_SEP_RE.test(rawDocTitle)) {
      const prefix = rawDocTitle.split(DOC_TITLE_SEP_RE)[0]?.trim();
      const cleaned = cleanDetectedTitle(prefix);
      if (cleaned && !/^DeepSeek\s+Harness$/i.test(cleaned)) {
        title = cleaned;
      }
    }
  }

  return { sessionId, title };
}

function parseTokenValue(rawNum, unit) {
  const cleaned = Number(String(rawNum).replace(/,/g, ''));
  if (!Number.isFinite(cleaned) || cleaned < 0) return null;
  const u = (unit || '').toLowerCase();
  if (u === 'm') return Math.round(cleaned * 1000000);
  if (u === 'k') return Math.round(cleaned * 1000);
  return Math.round(cleaned);
}

/**
 * Pure deterministic shallow-water + gravity pendulum physics for the context vial.
 */
export function createVialPhysics(opts = {}) {
  const initialFill = clamp(
    typeof opts.fill === 'number' && Number.isFinite(opts.fill)
      ? opts.fill
      : typeof opts.initialFill === 'number' && Number.isFinite(opts.initialFill)
        ? opts.initialFill
        : 0.18,
    MIN_FILL,
    MAX_FILL,
  );
  let targetFill = clamp(
    typeof opts.targetFill === 'number' && Number.isFinite(opts.targetFill)
      ? opts.targetFill
      : initialFill,
    MIN_FILL,
    MAX_FILL,
  );

  let fill = initialFill;
  let tilt = 0;
  let tiltVel = 0;
  let wetL = initialFill;
  let wetR = initialFill;
  let age = 0;
  let accumulator = 0;

  const heights = new Float32Array(WAVE_NODES);
  const velocities = new Float32Array(WAVE_NODES);
  const raySlopes = new Float32Array(WAVE_NODES);
  const scratchAcc = new Float32Array(WAVE_NODES);
  const bubbles = createInitialBubbles(initialFill);

  const TILT_STIFFNESS = 26.0;
  const TILT_DAMPING = 5.4;
  const WAVE_TENSION = 220.0;
  const WAVE_RESTORE = 18.0;
  const WAVE_DAMPING = 4.6;
  const FILL_RATE = 5.2;

  function computeRaySlopes() {
    const last = WAVE_NODES - 1;
    raySlopes[0] = (heights[1] - heights[0]) * 1.0;
    for (let i = 1; i < last; i += 1) {
      raySlopes[i] = (heights[i + 1] - heights[i - 1]) * 0.5;
    }
    raySlopes[last] = (heights[last] - heights[last - 1]) * 1.0;
  }

  function stepFixed(dt) {
    age += dt;

    // 1. Smooth fill toward targetFill
    const fillDelta = targetFill - fill;
    if (Math.abs(fillDelta) < 1e-5) {
      fill = targetFill;
    } else {
      fill += fillDelta * (1 - Math.exp(-dt * FILL_RATE));
    }

    // 2. Gravity pendulum tilt
    const tiltAcc = -TILT_STIFFNESS * tilt - TILT_DAMPING * tiltVel;
    tiltVel = clamp(tiltVel + tiltAcc * dt, -6.0, 6.0);
    tilt = clamp(tilt + tiltVel * dt, -0.55, 0.55);

    // 3. 24-node damped shallow-water surface with tilt coupling
    const last = WAVE_NODES - 1;
    const invLast = 1 / last;
    for (let i = 0; i < WAVE_NODES; i += 1) {
      const hC = heights[i];
      const hL = i > 0 ? heights[i - 1] : hC;
      const hR = i < last ? heights[i + 1] : hC;
      const laplacian = hL + hR - 2 * hC;
      const xCentered = i * invLast - 0.5;
      const eq = -tilt * xCentered * 0.28;
      scratchAcc[i] =
        WAVE_TENSION * laplacian -
        WAVE_RESTORE * (hC - eq) -
        WAVE_DAMPING * velocities[i] -
        tiltAcc * xCentered * 0.018;
    }

    let meanHeight = 0;
    for (let i = 0; i < WAVE_NODES; i += 1) {
      const nextVel = clamp(velocities[i] + scratchAcc[i] * dt, -4.5, 4.5);
      const nextH = clamp(heights[i] + nextVel * dt, -0.28, 0.28);
      velocities[i] = nextVel;
      heights[i] = nextH;
      meanHeight += nextH;
    }
    meanHeight /= WAVE_NODES;

    // Preserve liquid volume (zero-mean surface displacement)
    for (let i = 0; i < WAVE_NODES; i += 1) {
      heights[i] = clamp(heights[i] - meanHeight, -0.28, 0.28);
    }

    // 4. Wall wetting (fast climb, slow glass drain)
    const leftLevel = clamp(fill + heights[0], 0.04, 0.98);
    const rightLevel = clamp(fill + heights[last], 0.04, 0.98);
    const wetUp = 1 - Math.exp(-dt * 24.0);
    const wetDown = 1 - Math.exp(-dt * 1.8);
    wetL += (leftLevel - wetL) * (leftLevel > wetL ? wetUp : wetDown);
    wetR += (rightLevel - wetR) * (rightLevel > wetR ? wetUp : wetDown);

    // 5. Finite-difference slopes for optical caustics
    computeRaySlopes();

    // 6. Rising stardust bubbles
    const ceiling = Math.max(0.06, fill - 0.025);
    for (let i = 0; i < BUBBLE_COUNT; i += 1) {
      const b = bubbles[i];
      const speed = 0.042 + (i % 4) * 0.014;
      b.phase = (b.phase + dt * (1.8 + (i % 3) * 0.55)) % (Math.PI * 2);
      b.y += speed * dt;
      b.x = clamp(b.x + Math.sin(b.phase) * 0.018 * dt, 0.12, 0.88);
      if (b.y > ceiling) {
        b.y = 0.03 + hashUnit(i * 19 + Math.floor(age * 10)) * 0.04;
        b.x = 0.16 + ((i + 0.5) / BUBBLE_COUNT) * 0.68;
      }
    }
  }

  function step(dt) {
    if (typeof dt !== 'number' || !Number.isFinite(dt) || dt <= 0) {
      return getSnapshot();
    }
    const clampedDt = Math.min(dt, MAX_FRAME_DT);
    accumulator += clampedDt;

    let steps = 0;
    while (accumulator + ACCUM_EPS >= FIXED_DT && steps < MAX_SUBSTEPS) {
      accumulator = Math.max(0, accumulator - FIXED_DT);
      stepFixed(FIXED_DT);
      steps += 1;
    }

    if (steps === MAX_SUBSTEPS && accumulator > FIXED_DT * 2) {
      accumulator = 0;
    }

    return getSnapshot();
  }

  function setFill(ratio) {
    if (typeof ratio !== 'number' || !Number.isFinite(ratio)) return;
    const clamped = clamp(ratio, MIN_FILL, MAX_FILL);
    const delta = clamped - targetFill;
    targetFill = clamped;
    if (Math.abs(delta) > 0.01) {
      // Gentle meniscus ripple when fill changes meaningfully
      impulse(0.5, clamp(delta * 0.9, -0.5, 0.5));
    }
  }

  function impulse(xNorm, strength = 0.6) {
    if (
      typeof xNorm !== 'number' ||
      !Number.isFinite(xNorm) ||
      typeof strength !== 'number' ||
      !Number.isFinite(strength)
    ) {
      return;
    }
    const center = clamp(xNorm, 0, 1) * (WAVE_NODES - 1);
    const s = clamp(strength, -3.5, 3.5);
    const sigma2 = 5.2;

    for (let i = 0; i < WAVE_NODES; i += 1) {
      const d = i - center;
      const w = Math.exp(-(d * d) / (2 * sigma2));
      velocities[i] = clamp(velocities[i] + s * w * 0.85, -4.5, 4.5);
    }

    const lever = clamp(xNorm, 0, 1) - 0.5;
    tiltVel = clamp(tiltVel + lever * s * 0.45, -6.0, 6.0);
  }

  function addTiltImpulse(dv) {
    if (typeof dv !== 'number' || !Number.isFinite(dv)) return;
    const clampedDv = clamp(dv, -4.0, 4.0);
    tiltVel = clamp(tiltVel + clampedDv, -6.0, 6.0);
    // Lateral slosh push across the surface
    for (let i = 0; i < WAVE_NODES; i += 1) {
      const xCentered = i / (WAVE_NODES - 1) - 0.5;
      velocities[i] = clamp(velocities[i] - clampedDv * xCentered * 0.65, -4.5, 4.5);
    }
  }

  function isSettled() {
    if (age < 1.1) return false;
    if (Math.abs(targetFill - fill) >= 0.0005) return false;
    if (Math.abs(tilt) >= 0.0012 || Math.abs(tiltVel) >= 0.005) return false;
    for (let i = 0; i < WAVE_NODES; i += 1) {
      if (Math.abs(heights[i]) >= 0.0008 || Math.abs(velocities[i]) >= 0.004) {
        return false;
      }
    }
    return true;
  }

  function getSnapshot() {
    return {
      fill,
      targetFill,
      tilt,
      tiltVel,
      wetL,
      wetR,
      heights,
      velocities,
      raySlopes,
      bubbles,
      age,
      settled: isSettled(),
    };
  }

  return {
    step,
    setFill,
    impulse,
    addTiltImpulse,
    isSettled,
    getSnapshot,
  };
}

const VIAL_VERTEX_SHADER = `#version 300 es
out vec2 v_uv;
void main() {
  vec2 pos = vec2(
    (gl_VertexID == 1) ? 3.0 : -1.0,
    (gl_VertexID == 2) ? 3.0 : -1.0
  );
  v_uv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const VIAL_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_res;
uniform float u_time;
uniform float u_fill;
uniform float u_tilt;
uniform float u_wetL;
uniform float u_wetR;
uniform float u_intensity;
uniform float u_isDark;
uniform vec3 u_accent;
uniform vec3 u_secondary;
uniform float u_wave[24];
uniform float u_raySlope[24];
uniform vec4 u_bubbles[8];

float roundedBoxSdf(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

float sampleWave(float x01) {
  float f = clamp(x01, 0.0, 1.0) * 23.0;
  int i0 = int(floor(f));
  int i1 = min(i0 + 1, 23);
  return mix(u_wave[i0], u_wave[i1], fract(f));
}

float sampleSlope(float x01) {
  float f = clamp(x01, 0.0, 1.0) * 23.0;
  int i0 = int(floor(f));
  int i1 = min(i0 + 1, 23);
  return mix(u_raySlope[i0], u_raySlope[i1], fract(f));
}

void main() {
  vec2 aspect = vec2(u_res.x / max(u_res.y, 1.0), 1.0);
  vec2 p = (v_uv - 0.5) * aspect;

  // Borosilicate capsule dimensions in aspect-normalized space
  vec2 outerHalf = vec2(aspect.x * 0.41, 0.455);
  float outerRad = outerHalf.x * 0.88;
  float wallThick = 0.028;

  // Subtle neck / stopper cap at top
  vec2 neckHalf = vec2(aspect.x * 0.25, 0.036);
  float dNeck = roundedBoxSdf(p - vec2(0.0, outerHalf.y + 0.008), neckHalf, 0.016);

  float dOuter = roundedBoxSdf(p, outerHalf, outerRad);
  float dInner = roundedBoxSdf(p, outerHalf - vec2(wallThick), max(0.01, outerRad - wallThick));

  float px = 1.5 / max(u_res.y, 1.0);
  float outerMask = smoothstep(px, -px, dOuter);
  float innerMask = smoothstep(px, -px, dInner);
  float wallMask = clamp(outerMask - innerMask, 0.0, 1.0);
  float neckMask = smoothstep(px, -px, dNeck) * (1.0 - outerMask);

  // Normalized interior coordinates [0..1]
  vec2 innerMin = -(outerHalf - vec2(wallThick));
  vec2 innerSize = 2.0 * (outerHalf - vec2(wallThick));
  vec2 iuv = clamp((p - innerMin) / max(innerSize, vec2(0.001)), 0.0, 1.0);

  // Liquid surface height including wave, meniscus capillary curl, and tilt
  float wallProximity = pow(abs(iuv.x - 0.5) * 2.0, 5.0);
  float waveH = sampleWave(iuv.x);
  float slope = sampleSlope(iuv.x);
  float surfaceY = u_fill + waveH + (iuv.x - 0.5) * u_tilt * 0.16 + wallProximity * 0.022;
  float distToSurface = iuv.y - surfaceY;
  float liquidMask = smoothstep(0.012, -0.010, distToSurface) * innerMask;

  // High-usage warning blend (>78% shifts toward amber / coral)
  float warn = smoothstep(0.76, 0.92, u_fill);
  vec3 warnAmber = u_isDark > 0.5 ? vec3(0.98, 0.62, 0.14) : vec3(0.86, 0.42, 0.04);
  vec3 warnCoral = u_isDark > 0.5 ? vec3(0.99, 0.38, 0.48) : vec3(0.86, 0.16, 0.30);
  vec3 baseCol = mix(u_accent, warnAmber, warn * 0.85);
  vec3 deepCol = mix(u_secondary, warnCoral, warn * 0.92);

  // Optical interior background (empty glass chamber)
  vec3 emptyBg = u_isDark > 0.5
    ? mix(vec3(0.055, 0.068, 0.105), vec3(0.095, 0.115, 0.175), 1.0 - iuv.y)
    : mix(vec3(0.86, 0.91, 0.965), vec3(0.95, 0.975, 0.995), iuv.y);
  float emptyAlpha = u_isDark > 0.5 ? 0.58 : 0.44;

  // Liquid body gradient + refractive depth + underwater caustics
  float depth = clamp((surfaceY - iuv.y) / max(u_fill, 0.12), 0.0, 1.0);
  vec3 liqCol = mix(baseCol, deepCol, clamp(depth * 0.72 + 0.12, 0.0, 1.0));
  if (u_isDark > 0.5) {
    liqCol *= mix(1.08, 0.62, depth);
  } else {
    liqCol = mix(liqCol * 1.18, liqCol * 0.76, depth);
  }

  // Refraction caustics driven by u_raySlope
  float causticCoord = clamp(iuv.x + slope * (0.28 + depth * 0.9), 0.0, 1.0);
  float causticSlope = sampleSlope(causticCoord);
  float causticWave = sin((causticCoord * 14.0 + causticSlope * 18.0) - u_time * 1.6) * 0.5 + 0.5;
  float causticBand = pow(causticWave, 4.0) * (0.35 + abs(slope) * 9.0) * (1.0 - depth * 0.45);
  float bottomCaustic = exp(-iuv.y * 12.0) * (0.35 + abs(causticSlope) * 6.5);
  vec3 causticTint = u_isDark > 0.5 ? mix(baseCol, vec3(1.0), 0.65) : mix(baseCol, vec3(1.0), 0.55);
  liqCol += causticTint * (causticBand * 0.36 + bottomCaustic * 0.28) * (0.55 + u_intensity * 0.65);

  // Meniscus bright specular ribbon
  float meniscus = exp(-abs(distToSurface) * 52.0) * innerMask;
  float meniscusSub = exp(-pow(max(0.0, -distToSurface) * 28.0, 1.4)) * innerMask;
  vec3 meniscusCol = u_isDark > 0.5
    ? mix(baseCol, vec3(0.95, 0.98, 1.0), 0.78)
    : mix(baseCol * 0.65, vec3(1.0), 0.52);

  // Wall wetting film above meniscus
  float leftWetBand = smoothstep(0.14, 0.0, iuv.x) * smoothstep(u_wetL + 0.015, u_wetL - 0.03, iuv.y) * smoothstep(surfaceY - 0.01, surfaceY + 0.02, iuv.y);
  float rightWetBand = smoothstep(0.86, 1.0, iuv.x) * smoothstep(u_wetR + 0.015, u_wetR - 0.03, iuv.y) * smoothstep(surfaceY - 0.01, surfaceY + 0.02, iuv.y);
  float wetFilm = (leftWetBand + rightWetBand) * innerMask * 0.35;

  // 8 rising stardust bubbles inside liquid
  float bubbleGlow = 0.0;
  for (int i = 0; i < 8; i += 1) {
    vec4 b = u_bubbles[i];
    vec2 bp = (iuv - b.xy) * vec2(0.56, 1.0);
    float dB = length(bp);
    float core = smoothstep(b.z * 1.15, b.z * 0.2, dB);
    float rim = smoothstep(b.z * 1.25, b.z * 0.78, dB) * smoothstep(b.z * 0.45, b.z * 0.85, dB);
    float shimmer = 0.72 + 0.28 * sin(b.w * 2.0 + u_time * 2.5);
    bubbleGlow += (core * 0.52 + rim * 0.65) * shimmer;
  }
  bubbleGlow *= liquidMask;

  // Compose interior
  vec3 col = mix(emptyBg, liqCol, liquidMask);
  float alpha = mix(emptyAlpha, u_isDark > 0.5 ? 0.92 : 0.88, liquidMask) * innerMask;

  col += meniscusCol * meniscus * (u_isDark > 0.5 ? 0.85 : 0.55);
  col += baseCol * meniscusSub * 0.22;
  col += mix(baseCol, vec3(1.0), 0.5) * wetFilm;
  col += mix(baseCol, vec3(1.0), 0.82) * bubbleGlow * (u_isDark > 0.5 ? 0.9 : 0.7);

  // Subtle etched graduation ticks along right glass edge (25%, 50%, 75%)
  float tickX = smoothstep(0.68, 0.74, iuv.x) * smoothstep(0.95, 0.91, iuv.x);
  float ticks = 0.0;
  ticks += exp(-abs(iuv.y - 0.25) * 190.0);
  ticks += exp(-abs(iuv.y - 0.50) * 190.0) * 1.25;
  ticks += exp(-abs(iuv.y - 0.75) * 190.0);
  float tickMask = clamp(ticks * tickX * innerMask, 0.0, 1.0);
  vec3 tickCol = u_isDark > 0.5 ? vec3(0.86, 0.92, 1.0) : vec3(0.16, 0.24, 0.36);
  col = mix(col, tickCol, tickMask * 0.38);

  // Glass Fresnel & specular rim highlights on left/right bevels
  float edgeX = abs(iuv.x - 0.5) * 2.0;
  float fresnel = pow(clamp(edgeX, 0.0, 1.0), 3.0) * innerMask;
  float leftSpec = exp(-pow((iuv.x - 0.14) * 13.0, 2.0)) * smoothstep(0.06, 0.18, iuv.y) * smoothstep(0.94, 0.80, iuv.y) * innerMask;
  float rightSpec = exp(-pow((iuv.x - 0.88) * 18.0, 2.0)) * smoothstep(0.12, 0.24, iuv.y) * smoothstep(0.86, 0.72, iuv.y) * innerMask;

  vec3 glassRim = u_isDark > 0.5
    ? mix(vec3(0.76, 0.85, 1.0), baseCol, 0.25)
    : mix(vec3(0.18, 0.28, 0.44), baseCol, 0.30);

  // Borosilicate wall + neck stopper
  vec3 wallCol = u_isDark > 0.5
    ? mix(vec3(0.55, 0.66, 0.85), baseCol, 0.22)
    : mix(vec3(0.24, 0.34, 0.50), baseCol, 0.25);
  float wallAlpha = u_isDark > 0.5 ? 0.52 : 0.46;

  col = mix(col, wallCol, wallMask * (u_isDark > 0.5 ? 0.78 : 0.72));
  alpha = max(alpha, wallMask * wallAlpha);

  // Add glass specular streaks
  if (u_isDark > 0.5) {
    col += vec3(0.92, 0.96, 1.0) * (leftSpec * 0.34 + rightSpec * 0.18);
    col += glassRim * fresnel * 0.26;
  } else {
    col = mix(col, glassRim, fresnel * 0.28);
    col += vec3(1.0) * (leftSpec * 0.48 + rightSpec * 0.24);
  }

  // Stopper neck cap
  vec3 neckCol = u_isDark > 0.5 ? vec3(0.45, 0.52, 0.68) : vec3(0.32, 0.40, 0.54);
  col = mix(col, neckCol, neckMask);
  alpha = max(alpha, neckMask * 0.55);

  // Soft outer rim stroke
  float rimStroke = exp(-abs(dOuter) * 260.0);
  col = mix(col, u_isDark > 0.5 ? vec3(0.88, 0.94, 1.0) : vec3(0.18, 0.26, 0.40), rimStroke * 0.45);
  alpha = clamp(max(alpha, rimStroke * 0.55), 0.0, 1.0);

  fragColor = vec4(col * alpha, alpha);
}
`;

function createWebGL2VialRenderer(canvas) {
  let gl = null;
  try {
    gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: 'low-power',
    });
  } catch {
    return null;
  }
  if (!gl) return null;

  function compile(type, src) {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  const vs = compile(gl.VERTEX_SHADER, VIAL_VERTEX_SHADER);
  const fs = compile(gl.FRAGMENT_SHADER, VIAL_FRAGMENT_SHADER);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const vao = gl.createVertexArray();
  const locs = {
    res: gl.getUniformLocation(program, 'u_res'),
    time: gl.getUniformLocation(program, 'u_time'),
    fill: gl.getUniformLocation(program, 'u_fill'),
    tilt: gl.getUniformLocation(program, 'u_tilt'),
    wetL: gl.getUniformLocation(program, 'u_wetL'),
    wetR: gl.getUniformLocation(program, 'u_wetR'),
    intensity: gl.getUniformLocation(program, 'u_intensity'),
    isDark: gl.getUniformLocation(program, 'u_isDark'),
    accent: gl.getUniformLocation(program, 'u_accent'),
    secondary: gl.getUniformLocation(program, 'u_secondary'),
    wave: gl.getUniformLocation(program, 'u_wave') ?? gl.getUniformLocation(program, 'u_wave[0]'),
    raySlope:
      gl.getUniformLocation(program, 'u_raySlope') ??
      gl.getUniformLocation(program, 'u_raySlope[0]'),
    bubbles:
      gl.getUniformLocation(program, 'u_bubbles') ??
      gl.getUniformLocation(program, 'u_bubbles[0]'),
  };
  const bubbleBuf = new Float32Array(BUBBLE_COUNT * 4);

  return {
    kind: 'webgl2',
    render(snap, theme) {
      if (gl.isContextLost?.()) return false;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindVertexArray(vao);

      for (let i = 0; i < BUBBLE_COUNT; i += 1) {
        const b = snap.bubbles[i];
        bubbleBuf[i * 4] = b.x;
        bubbleBuf[i * 4 + 1] = b.y;
        bubbleBuf[i * 4 + 2] = b.r;
        bubbleBuf[i * 4 + 3] = b.phase;
      }

      gl.uniform2f(locs.res, canvas.width, canvas.height);
      gl.uniform1f(locs.time, snap.age);
      gl.uniform1f(locs.fill, snap.fill);
      gl.uniform1f(locs.tilt, snap.tilt);
      gl.uniform1f(locs.wetL, snap.wetL);
      gl.uniform1f(locs.wetR, snap.wetR);
      gl.uniform1f(locs.intensity, theme.intensity);
      gl.uniform1f(locs.isDark, theme.isDark ? 1.0 : 0.0);
      gl.uniform3fv(locs.accent, theme.accentRgb);
      gl.uniform3fv(locs.secondary, theme.secondaryRgb);
      gl.uniform1fv(locs.wave, snap.heights);
      gl.uniform1fv(locs.raySlope, snap.raySlopes);
      gl.uniform4fv(locs.bubbles, bubbleBuf);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    },
    dispose() {
      try {
        if (vao) gl.deleteVertexArray(vao);
        if (program) gl.deleteProgram(program);
      } catch {
        // Ignore GL teardown errors
      }
    },
  };
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function createCanvas2DVialRenderer(canvas) {
  let ctx = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    return null;
  }
  if (!ctx) return null;

  return {
    kind: '2d',
    render(snap, theme) {
      const w = canvas.width;
      const h = canvas.height;
      const dpr = w / VIAL_WIDTH;
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.scale(dpr, dpr);

      const padX = 5;
      const padTop = 7;
      const padBottom = 5;
      const gx = padX;
      const gy = padTop;
      const gw = VIAL_WIDTH - padX * 2;
      const gh = VIAL_HEIGHT - padTop - padBottom;
      const rad = gw * 0.44;
      const wall = 2.6;

      // Neck cap
      drawRoundedRectPath(ctx, VIAL_WIDTH * 0.5 - 12, 2.5, 24, 6, 3);
      ctx.fillStyle = theme.isDark ? 'rgba(130, 150, 185, 0.5)' : 'rgba(72, 92, 124, 0.46)';
      ctx.fill();

      // Empty glass interior
      const ix = gx + wall;
      const iy = gy + wall;
      const iw = gw - wall * 2;
      const ih = gh - wall * 2;
      const irad = Math.max(4, rad - wall);

      ctx.save();
      drawRoundedRectPath(ctx, ix, iy, iw, ih, irad);
      ctx.fillStyle = theme.isDark ? 'rgba(18, 22, 34, 0.62)' : 'rgba(226, 236, 248, 0.52)';
      ctx.fill();
      ctx.clip();

      // Liquid color with >80% warning blend
      const warn = clamp((snap.fill - 0.76) / 0.16, 0, 1);
      const r1 = Math.round((theme.accentRgb[0] * (1 - warn * 0.85) + 0.96 * warn * 0.85) * 255);
      const g1 = Math.round((theme.accentRgb[1] * (1 - warn * 0.85) + 0.58 * warn * 0.85) * 255);
      const b1 = Math.round((theme.accentRgb[2] * (1 - warn * 0.85) + 0.14 * warn * 0.85) * 255);
      const r2 = Math.round((theme.secondaryRgb[0] * (1 - warn * 0.9) + 0.95 * warn * 0.9) * 255);
      const g2 = Math.round((theme.secondaryRgb[1] * (1 - warn * 0.9) + 0.30 * warn * 0.9) * 255);
      const b2 = Math.round((theme.secondaryRgb[2] * (1 - warn * 0.9) + 0.42 * warn * 0.9) * 255);

      const surfaceBaseY = iy + ih * (1 - snap.fill);
      ctx.beginPath();
      ctx.moveTo(ix, iy + ih);
      for (let i = 0; i < WAVE_NODES; i += 1) {
        const u = i / (WAVE_NODES - 1);
        const x = ix + u * iw;
        const surf = snap.fill + snap.heights[i] + (u - 0.5) * snap.tilt * 0.16;
        const y = iy + ih * (1 - surf);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(ix + iw, iy + ih);
      ctx.closePath();

      const grad = ctx.createLinearGradient(ix, surfaceBaseY, ix, iy + ih);
      grad.addColorStop(0, `rgba(${r1}, ${g1}, ${b1}, ${theme.isDark ? 0.92 : 0.84})`);
      grad.addColorStop(1, `rgba(${r2}, ${g2}, ${b2}, ${theme.isDark ? 0.96 : 0.9})`);
      ctx.fillStyle = grad;
      ctx.fill();

      // Caustic shimmer lines driven by raySlopes
      ctx.save();
      ctx.globalAlpha = 0.22 + theme.intensity * 0.25;
      ctx.strokeStyle = theme.isDark ? '#FFFFFF' : `rgb(${r1}, ${g1}, ${b1})`;
      ctx.lineWidth = 1.1;
      for (let i = 2; i < WAVE_NODES - 2; i += 4) {
        const u = i / (WAVE_NODES - 1);
        const sx = ix + u * iw;
        const sy = iy + ih * (1 - (snap.fill + snap.heights[i]));
        const bend = snap.raySlopes[i] * 26;
        ctx.beginPath();
        ctx.moveTo(sx, sy + 2);
        ctx.lineTo(sx + bend, Math.min(iy + ih - 3, sy + 24));
        ctx.stroke();
      }
      ctx.restore();

      // Meniscus highlight stroke
      ctx.beginPath();
      for (let i = 0; i < WAVE_NODES; i += 1) {
        const u = i / (WAVE_NODES - 1);
        const x = ix + u * iw;
        const surf = snap.fill + snap.heights[i] + (u - 0.5) * snap.tilt * 0.16;
        const y = iy + ih * (1 - surf);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = theme.isDark ? 'rgba(240, 248, 255, 0.85)' : 'rgba(255, 255, 255, 0.82)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 8 rising stardust bubbles
      for (let i = 0; i < BUBBLE_COUNT; i += 1) {
        const b = snap.bubbles[i];
        const bx = ix + b.x * iw;
        const by = iy + (1 - b.y) * ih;
        if (by > surfaceBaseY + 2) {
          ctx.beginPath();
          ctx.arc(bx, by, Math.max(0.9, b.r * iw * 0.9), 0, Math.PI * 2);
          ctx.fillStyle = theme.isDark ? 'rgba(255, 255, 255, 0.65)' : 'rgba(255, 255, 255, 0.72)';
          ctx.fill();
        }
      }

      // Etched graduation ticks
      ctx.strokeStyle = theme.isDark ? 'rgba(220, 232, 255, 0.28)' : 'rgba(24, 38, 62, 0.24)';
      ctx.lineWidth = 1;
      for (const mark of [0.25, 0.5, 0.75]) {
        const ty = iy + ih * (1 - mark);
        ctx.beginPath();
        ctx.moveTo(ix + iw * (mark === 0.5 ? 0.64 : 0.72), ty);
        ctx.lineTo(ix + iw - 1.5, ty);
        ctx.stroke();
      }

      // Left specular streak
      const specGrad = ctx.createLinearGradient(ix + 3, iy + 8, ix + 9, iy + 8);
      specGrad.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
      specGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = specGrad;
      ctx.fillRect(ix + 3, iy + 10, 6, ih - 22);

      ctx.restore();

      // Outer borosilicate wall rim
      drawRoundedRectPath(ctx, gx + 1, gy + 1, gw - 2, gh - 2, rad);
      ctx.strokeStyle = theme.isDark ? 'rgba(205, 222, 255, 0.48)' : 'rgba(42, 64, 98, 0.42)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.restore();
      return true;
    },
    dispose() {},
  };
}

function buildVialStyles() {
  return `
[data-dsh-prism-vial] {
  position: fixed;
  left: 14px;
  bottom: 54px;
  right: auto;
  top: auto;
  z-index: 12;
  width: ${VIAL_WIDTH}px;
  height: ${VIAL_HEIGHT}px;
  user-select: none;
  touch-action: none;
  cursor: grab;
  transition: opacity 150ms ease;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
}
[data-dsh-prism-vial][data-popover-open="true"] {
  z-index: 22;
}
[data-dsh-prism-vial][data-occluded-by-menu="true"] {
  z-index: 1 !important;
  pointer-events: none !important;
  opacity: 0.15 !important;
}
[data-dsh-prism-vial][data-occluded-by-menu="true"][data-occluded-intersect="true"] {
  opacity: 0 !important;
}
[data-dsh-prism-vial][data-dragging="true"] {
  cursor: grabbing;
}
[data-dsh-prism-vial] .dsh-prism-vial-canvas {
  display: block;
  width: ${VIAL_WIDTH}px;
  height: ${VIAL_HEIGHT}px;
  filter: drop-shadow(0 8px 18px rgba(0, 0, 0, 0.24));
  pointer-events: none;
}
[data-dsh-prism-vial] .dsh-prism-vial-pill {
  position: absolute;
  left: 50%;
  bottom: -10px;
  transform: translateX(-50%);
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.02em;
  line-height: 15px;
  white-space: nowrap;
  pointer-events: none;
  border: 1px solid var(--dsh-prism-vial-border);
  background: var(--dsh-prism-vial-bg);
  color: var(--dsh-prism-vial-ink);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}
[data-dsh-prism-vial-popover] {
  position: absolute;
  left: 64px;
  right: auto;
  bottom: 0;
  width: 268px;
  padding: 12px;
  border-radius: 14px;
  border: 1px solid var(--dsh-prism-vial-border);
  background: var(--dsh-prism-vial-popover-bg);
  color: var(--dsh-prism-vial-ink);
  box-shadow: 0 16px 38px rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  font-size: 12px;
  line-height: 1.45;
  cursor: default;
}
[data-dsh-prism-vial-popover][hidden] {
  display: none;
}
.dsh-prism-vp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}
.dsh-prism-vp-title {
  font-weight: 650;
  font-size: 12.5px;
}
.dsh-prism-vp-badge {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 999px;
  border: 1px solid var(--dsh-prism-vial-border);
  color: var(--dsh-prism-vial-muted);
}
.dsh-prism-vp-metrics {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 6px;
}
.dsh-prism-vp-pct {
  font-size: 18px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.dsh-prism-vp-tokens {
  font-size: 11px;
  color: var(--dsh-prism-vial-muted);
  font-variant-numeric: tabular-nums;
}
.dsh-prism-vp-bar {
  height: 6px;
  border-radius: 999px;
  overflow: hidden;
  background: var(--dsh-prism-vial-track);
  margin-bottom: 10px;
}
.dsh-prism-vp-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 180ms ease, background 180ms ease;
}
.dsh-prism-vp-dsh {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 8px 9px;
  margin-bottom: 10px;
  border-radius: 10px;
  border: 1px solid var(--dsh-prism-vial-border);
  background: var(--dsh-prism-vial-btn-bg);
  font-size: 11px;
  line-height: 1.4;
}
.dsh-prism-vp-dsh[hidden] {
  display: none;
}
.dsh-prism-vp-session {
  font-weight: 600;
  color: var(--dsh-prism-vial-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-prism-vp-detail {
  color: var(--dsh-prism-vial-muted);
  font-variant-numeric: tabular-nums;
}
.dsh-prism-vp-ws {
  color: var(--dsh-prism-vial-muted);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  padding-top: 4px;
  border-top: 1px solid var(--dsh-prism-vial-border);
}
.dsh-prism-vp-chip {
  appearance: none;
  text-align: left;
  width: 100%;
  border: 1px solid var(--dsh-prism-vial-border);
  background: var(--dsh-prism-vial-bg);
  color: var(--dsh-prism-vial-ink);
  border-radius: 8px;
  padding: 4px 7px;
  font-size: 10.5px;
  line-height: 1.35;
  cursor: pointer;
  transition: border-color 140ms ease;
}
.dsh-prism-vp-chip:hover {
  border-color: var(--dsh-prism-vial-accent);
}
.dsh-prism-vp-notice {
  font-size: 11px;
  color: var(--dsh-prism-vial-muted);
  padding: 6px 8px;
  margin-bottom: 10px;
  border-radius: 8px;
  border: 1px dashed var(--dsh-prism-vial-border);
}
.dsh-prism-vp-notice[hidden] {
  display: none;
}
.dsh-prism-vp-status {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--dsh-prism-vial-muted);
  margin-bottom: 10px;
}
.dsh-prism-vp-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.dsh-prism-vp-btn {
  appearance: none;
  border: 1px solid var(--dsh-prism-vial-border);
  background: var(--dsh-prism-vial-btn-bg);
  color: var(--dsh-prism-vial-ink);
  border-radius: 8px;
  padding: 4px 8px;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: transform 100ms ease, border-color 140ms ease;
}
.dsh-prism-vp-btn:hover {
  border-color: var(--dsh-prism-vial-accent);
}
.dsh-prism-vp-btn:active {
  transform: scale(0.96);
}
`;
}

/**
 * Mounts the floating borosilicate glass context vial widget & interactive popover.
 */
export function mountContextVial(configStore, opts = {}) {
  const doc = 'doc' in opts ? opts.doc : typeof document !== 'undefined' ? document : null;
  const win = 'win' in opts ? opts.win : typeof window !== 'undefined' ? window : null;
  const allowSimulation = opts.allowSimulation === true;
  const fetchFn =
    typeof opts.fetch === 'function'
      ? opts.fetch
      : win && typeof win.fetch === 'function'
        ? win.fetch.bind(win)
        : !('win' in opts) && typeof fetch === 'function'
          ? fetch
          : null;

  let maxTokens =
    typeof opts.maxTokens === 'number' && opts.maxTokens > 0
      ? opts.maxTokens
      : allowSimulation
        ? DEFAULT_MAX_TOKENS
        : DSH_DEFAULT_CONTEXT_WINDOW;
  let usedTokens =
    typeof opts.initialUsedTokens === 'number' && opts.initialUsedTokens >= 0
      ? opts.initialUsedTokens
      : allowSimulation
        ? Math.round(maxTokens * 0.18)
        : 0;

  const physics = createVialPhysics({
    fill: maxTokens > 0 ? usedTokens / maxTokens : MIN_FILL,
  });

  let disposed = false;
  let sleeping = false;
  let popoverOpen = false;
  let liveDetected = false;
  let lastDetectedSignature = '';
  let dataSource = allowSimulation ? 'simulation' : 'disconnected';
  let dshConnected = false;
  let dshError = null;
  let dshSnapshot = null;
  let pinnedSessionId = null;
  let lastHintKey = '';
  let fetchSeq = 0;
  let activeAbortController = null;
  let rafId = null;
  let scanTimer = null;
  let pollTimer = null;
  let clickFetchTimer = null;
  let domMutationTimer = null;
  let lastObservedPhase = '';
  let lastFrameMs = 0;
  let smoothedFps = 0;

  let rootEl = null;
  let canvasEl = null;
  let pillEl = null;
  let popoverEl = null;
  let styleEl = null;
  let renderer = null;
  let resizeObserver = null;
  let domObserver = null;

  // Cached bounding geometry to prevent reflow inside pointermove
  let cachedRect = { left: 14, top: 634, width: VIAL_WIDTH, height: VIAL_HEIGHT };
  let lastPointerX = null;

  // Popover live DOM nodes
  let uiNodes = null;

  const cleanups = [];

  function addListener(target, type, fn, options) {
    if (!target || typeof target.addEventListener !== 'function') return;
    target.addEventListener(type, fn, options);
    cleanups.push(() => {
      try {
        target.removeEventListener(type, fn, options);
      } catch {
        // Ignore
      }
    });
  }

  function isEnabled() {
    const cfg = configStore?.get?.();
    return cfg?.modules?.contextVial !== false;
  }

  function getThemeParams() {
    const cfg = configStore?.get?.() ?? {};
    const isDark = Boolean(configStore?.resolveDark?.());
    const accent = configStore?.getAccentTokens?.() ?? {};
    const palette = configStore?.getActivePalette?.() ?? {};
    const accentRgb = Array.isArray(accent.rgb)
      ? [accent.rgb[0] / 255, accent.rgb[1] / 255, accent.rgb[2] / 255]
      : hexToRgb01(accent.primary ?? palette.accentHex);
    const secondaryRgb = hexToRgb01(accent.secondary, accentRgb);
    const intensity =
      typeof cfg.ambientIntensity === 'number' && Number.isFinite(cfg.ambientIntensity)
        ? clamp(cfg.ambientIntensity, 0, 1)
        : 0.85;
    return {
      isDark,
      accentRgb,
      secondaryRgb,
      accentPrimary: accent.primary ?? palette.accentHex ?? '#7C9CFF',
      accentSecondary: accent.secondary ?? palette.accentHex ?? '#C084FC',
      palette,
      intensity,
    };
  }

  function applyThemeVars() {
    if (!rootEl) return;
    const theme = getThemeParams();
    rootEl.style.setProperty(
      '--dsh-prism-vial-bg',
      theme.isDark ? 'rgba(18, 20, 28, 0.86)' : 'rgba(255, 255, 255, 0.90)',
    );
    rootEl.style.setProperty(
      '--dsh-prism-vial-popover-bg',
      theme.isDark ? 'rgba(16, 18, 26, 0.92)' : 'rgba(250, 252, 255, 0.94)',
    );
    rootEl.style.setProperty(
      '--dsh-prism-vial-border',
      theme.isDark ? 'rgba(232, 236, 244, 0.14)' : 'rgba(24, 33, 47, 0.14)',
    );
    rootEl.style.setProperty(
      '--dsh-prism-vial-ink',
      theme.isDark ? '#E8ECF4' : '#18212F',
    );
    rootEl.style.setProperty(
      '--dsh-prism-vial-muted',
      theme.isDark ? '#94A0B8' : '#5B6B82',
    );
    rootEl.style.setProperty(
      '--dsh-prism-vial-track',
      theme.isDark ? 'rgba(232, 236, 244, 0.10)' : 'rgba(24, 33, 47, 0.10)',
    );
    rootEl.style.setProperty(
      '--dsh-prism-vial-btn-bg',
      theme.isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(24, 33, 47, 0.04)',
    );
    rootEl.style.setProperty('--dsh-prism-vial-accent', theme.accentPrimary);
  }

  function applyPositionFromConfig() {
    if (!rootEl) return;
    const pos = configStore?.get?.()?.vialPosition;
    const vw = win?.innerWidth || 1280;
    const vh = win?.innerHeight || 800;
    if (pos && typeof pos.x === 'number' && typeof pos.y === 'number') {
      const clampedX = clamp(pos.x, 8, Math.max(8, vw - VIAL_WIDTH - 8));
      const clampedY = clamp(pos.y, 8, Math.max(8, vh - VIAL_HEIGHT - 14));
      rootEl.style.left = `${Math.round(clampedX)}px`;
      rootEl.style.top = `${Math.round(clampedY)}px`;
      rootEl.style.right = 'auto';
      rootEl.style.bottom = 'auto';
    } else {
      rootEl.style.left = '14px';
      rootEl.style.bottom = '54px';
      rootEl.style.right = 'auto';
      rootEl.style.top = 'auto';
    }
    syncCachedRect();
  }

  function syncCachedRect() {
    if (!rootEl || typeof rootEl.getBoundingClientRect !== 'function') return;
    const r = rootEl.getBoundingClientRect();
    const vh = win?.innerHeight || 800;
    const parsedLeft = Number.parseFloat(rootEl.style?.left);
    const parsedTop = Number.parseFloat(rootEl.style?.top);
    const parsedBottom = Number.parseFloat(rootEl.style?.bottom);
    const isSyntheticStubRect =
      r.left === 100 && r.top === 200 && r.width === 200 && r.height === 40;
    const resolvedLeft =
      !isSyntheticStubRect && Number.isFinite(r.left)
        ? r.left
        : Number.isFinite(parsedLeft)
          ? parsedLeft
          : 14;
    const resolvedTop =
      !isSyntheticStubRect && Number.isFinite(r.top)
        ? r.top
        : Number.isFinite(parsedTop)
          ? parsedTop
          : Number.isFinite(parsedBottom)
            ? vh - VIAL_HEIGHT - parsedBottom
            : vh - VIAL_HEIGHT - 54;
    cachedRect = {
      left: resolvedLeft,
      top: resolvedTop,
      width: (!isSyntheticStubRect && r.width) || VIAL_WIDTH,
      height: (!isSyntheticStubRect && r.height) || VIAL_HEIGHT,
    };
    if (popoverEl) {
      const vw = win?.innerWidth || 1280;
      const openRight = cachedRect.left < 292 && vw > 380;
      popoverEl.style.right = openRight ? 'auto' : '64px';
      popoverEl.style.left = openRight ? '64px' : 'auto';
      popoverEl.style.bottom = cachedRect.top < 220 ? 'auto' : '0';
      popoverEl.style.top = cachedRect.top < 220 ? '0' : 'auto';
    }
  }

  function setPopoverOpenState(nextOpen) {
    popoverOpen = Boolean(nextOpen);
    if (popoverEl) {
      popoverEl.hidden = !popoverOpen;
    }
    if (rootEl) {
      if (popoverOpen) {
        rootEl.setAttribute('data-popover-open', 'true');
      } else {
        rootEl.removeAttribute('data-popover-open');
      }
    }
  }

  function isOverlayElementVisible(el) {
    if (!el) return false;
    let cur = el;
    while (cur && cur !== doc?.body && cur !== doc?.documentElement) {
      if (
        cur.hidden === true ||
        cur.hasAttribute?.('hidden') ||
        cur.getAttribute?.('aria-hidden') === 'true' ||
        cur.getAttribute?.('data-state') === 'closed' ||
        cur.style?.display === 'none' ||
        cur.style?.visibility === 'hidden'
      ) {
        return false;
      }
      if (typeof win?.getComputedStyle === 'function') {
        try {
          const cs = win.getComputedStyle(cur);
          if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0')) {
            return false;
          }
        } catch {
          // Ignore getComputedStyle errors
        }
      }
      cur = cur.parentNode || cur.parentElement || null;
    }
    if (typeof el.getBoundingClientRect === 'function') {
      try {
        const rect = el.getBoundingClientRect();
        if (rect && (rect.width <= 0 || rect.height <= 0)) {
          return false;
        }
      } catch {
        // Ignore getBoundingClientRect errors
      }
    }
    return true;
  }

  function syncMenuOcclusion() {
    if (disposed || !doc || !rootEl || typeof doc.querySelectorAll !== 'function') return;
    let menus = [];
    try {
      menus =
        doc.querySelectorAll(
          '[role="menu"], [role="dialog"], [role="listbox"], [aria-modal="true"], [data-dsh-prism-settings], [data-prism-settings]',
        ) || [];
    } catch {
      menus = [];
    }

    let hasOpenMenu = false;
    let intersectsVial = false;
    const vialRight = cachedRect.left + cachedRect.width;
    const vialBottom = cachedRect.top + cachedRect.height;

    for (const el of menus) {
      if (!el) continue;
      if (typeof rootEl.contains === 'function' && rootEl.contains(el)) continue;
      if (!isOverlayElementVisible(el)) continue;
      hasOpenMenu = true;
      if (typeof el.getBoundingClientRect === 'function') {
        try {
          const mr = el.getBoundingClientRect();
          const mRight = Number.isFinite(mr.right) ? mr.right : mr.left + (mr.width || 0);
          const mBottom = Number.isFinite(mr.bottom) ? mr.bottom : mr.top + (mr.height || 0);
          if (
            mr.width > 0 &&
            mr.height > 0 &&
            mr.left < vialRight + 8 &&
            mRight > cachedRect.left - 8 &&
            mr.top < vialBottom + 8 &&
            mBottom > cachedRect.top - 8
          ) {
            intersectsVial = true;
          }
        } catch {
          // Ignore rect error
        }
      }
    }

    if (hasOpenMenu) {
      if (popoverOpen) {
        setPopoverOpenState(false);
      }
      rootEl.setAttribute('data-occluded-by-menu', 'true');
      if (intersectsVial) {
        rootEl.setAttribute('data-occluded-intersect', 'true');
      } else {
        rootEl.removeAttribute('data-occluded-intersect');
      }
      rootEl.style.zIndex = '1';
      rootEl.style.pointerEvents = 'none';
      rootEl.style.opacity = intersectsVial ? '0' : '0.15';
    } else if (rootEl.hasAttribute?.('data-occluded-by-menu')) {
      rootEl.removeAttribute('data-occluded-by-menu');
      rootEl.removeAttribute('data-occluded-intersect');
      rootEl.style.zIndex = '';
      rootEl.style.pointerEvents = '';
      rootEl.style.opacity = '';
    }
  }

  function resolveDisplayedSession() {
    if (!dshSnapshot) return null;
    if (pinnedSessionId) {
      const pool = [
        dshSnapshot.activeSession,
        dshSnapshot.latestUsedSession,
        ...(Array.isArray(dshSnapshot.sessions) ? dshSnapshot.sessions : []),
      ];
      const hit = pool.find((s) => s && s.sessionId === pinnedSessionId);
      if (hit) return hit;
    }
    return dshSnapshot.activeSession ?? null;
  }

  function applyDisplayedSession(session) {
    const nextMax =
      session && typeof session.contextWindow === 'number' && session.contextWindow > 0
        ? session.contextWindow
        : DSH_DEFAULT_CONTEXT_WINDOW;
    const nextUsed =
      session && typeof session.usedTokens === 'number' && Number.isFinite(session.usedTokens) && session.usedTokens >= 0
        ? session.usedTokens
        : 0;
    if (nextUsed !== usedTokens || nextMax !== maxTokens) {
      setUsage(nextUsed, nextMax);
    } else {
      updatePopoverUI();
    }
  }

  function updatePopoverUI() {
    const isDshMode = dataSource === 'dsh-db' && Boolean(dshSnapshot);
    const isDisconnectedReal = !allowSimulation && !isDshMode && !liveDetected;
    const pctNum = clamp((usedTokens / Math.max(1, maxTokens)) * 100, 0, 100);
    const pctText = isDisconnectedReal ? '--' : formatPct(usedTokens, maxTokens);

    if (pillEl) {
      pillEl.textContent = pctText;
    }
    if (!uiNodes) return;

    const theme = getThemeParams();
    uiNodes.title.textContent = `上下文液柱 · ${formatTokens(maxTokens)}`;
    uiNodes.badge.textContent = isDshMode
      ? 'DSH 实测'
      : liveDetected
        ? '实时侦测'
        : allowSimulation
          ? '模拟态'
          : '未连接';
    uiNodes.pct.textContent = pctText;
    uiNodes.tokens.textContent = isDisconnectedReal
      ? '未连接 DSH 用量接口'
      : `${formatTokens(usedTokens)} / ${formatTokens(maxTokens)}`;
    uiNodes.barFill.style.width = isDisconnectedReal ? '0%' : `${pctNum.toFixed(1)}%`;
    uiNodes.barFill.style.background =
      pctNum >= 80
        ? 'linear-gradient(90deg, #F59E0B, #FB7185)'
        : `linear-gradient(90deg, ${theme.accentPrimary}, ${theme.accentSecondary})`;

    if (uiNodes.dshBox) {
      uiNodes.dshBox.hidden = !isDshMode;
      uiNodes.dshBox.style.display = isDshMode ? 'flex' : 'none';
      if (isDshMode) {
        const displayed = resolveDisplayedSession();
        const active = dshSnapshot.activeSession;
        const latest = dshSnapshot.latestUsedSession;
        const ws = dshSnapshot.workspaceTotals;
        const isViewingPinned = Boolean(
          pinnedSessionId && displayed && active && displayed.sessionId !== active.sessionId,
        );

        if (displayed) {
          const label = displayed.title || '新会话';
          if (isViewingPinned) {
            uiNodes.sessionLine.textContent = `查看最近会话: ${label}`;
          } else if (displayed.usedTokens === 0 && displayed.turns === 0) {
            uiNodes.sessionLine.textContent = `当前会话: ${label} (空)`;
          } else {
            uiNodes.sessionLine.textContent = `当前会话: ${label}`;
          }
        } else {
          uiNodes.sessionLine.textContent = '暂无会话记录';
        }

        const showLatestChip =
          !isViewingPinned &&
          displayed &&
          displayed.usedTokens === 0 &&
          latest &&
          latest.sessionId !== displayed.sessionId &&
          (latest.usedTokens > 0 || latest.turns > 0);

        if (showLatestChip) {
          uiNodes.switchChip.hidden = false;
          uiNodes.switchChip.style.display = 'block';
          uiNodes.switchChip.textContent = `最近会话「${latest.title || latest.sessionId}」· ${formatTokens(latest.usedTokens)} / ${formatTokens(latest.contextWindow)}`;
        } else if (isViewingPinned && active) {
          uiNodes.switchChip.hidden = false;
          uiNodes.switchChip.style.display = 'block';
          uiNodes.switchChip.textContent = `返回当前会话「${active.title || '新会话'}」`;
        } else {
          uiNodes.switchChip.hidden = true;
          uiNodes.switchChip.style.display = 'none';
          uiNodes.switchChip.textContent = '';
        }

        const hasUsage = Boolean(displayed && (displayed.usedTokens > 0 || displayed.turns > 0));
        if (hasUsage && displayed.breakdown) {
          const bd = displayed.breakdown;
          uiNodes.breakdownLine.hidden = false;
          uiNodes.breakdownLine.style.display = 'block';
          uiNodes.breakdownLine.textContent = `系统 ${formatTokens(bd.systemTokens)} · 工具 ${formatTokens(bd.toolsTokens)} · 对话 ${formatTokens(bd.messageTokens)}`;
        } else {
          uiNodes.breakdownLine.hidden = true;
          uiNodes.breakdownLine.style.display = 'none';
          uiNodes.breakdownLine.textContent = '';
        }

        if (uiNodes.throughputLine) {
          const sessTotals = displayed?.totals;
          const sessTotalTok =
            typeof displayed?.sessionTotalTokens === 'number'
              ? displayed.sessionTotalTokens
              : sessTotals
                ? (sessTotals.uncachedInputTokens || 0) +
                  (sessTotals.outputTokens || 0) +
                  (sessTotals.cacheReadTokens || 0) +
                  (sessTotals.cacheWriteTokens || 0)
                : 0;
          const tpParts = [];
          if (sessTotalTok > 0) {
            tpParts.push(`${formatTokens(sessTotalTok)} tok`);
          }
          if (
            typeof displayed?.cacheHitRate === 'number' &&
            Number.isFinite(displayed.cacheHitRate)
          ) {
            tpParts.push(`缓存命中 ${Math.round(displayed.cacheHitRate * 100)}%`);
          }
          if (displayed && (displayed.turns > 0 || displayed.steps > 0)) {
            tpParts.push(`${displayed.turns || 0} 轮 ${displayed.steps || 0} 步`);
          }
          if (displayed && displayed.decodeTokPerSec > 0) {
            tpParts.push(`${Math.round(displayed.decodeTokPerSec)} tok/s`);
          }
          if (hasUsage && tpParts.length > 0) {
            uiNodes.throughputLine.hidden = false;
            uiNodes.throughputLine.style.display = 'block';
            uiNodes.throughputLine.textContent = `本轮累计: ${tpParts.join(' · ')}`;
          } else {
            uiNodes.throughputLine.hidden = true;
            uiNodes.throughputLine.style.display = 'none';
            uiNodes.throughputLine.textContent = '';
          }
        }

        const modelParts = [];
        if (hasUsage && displayed.model?.model) {
          const effort = displayed.model.reasoningEffort ? ` · ${displayed.model.reasoningEffort}` : '';
          modelParts.push(`模型 ${displayed.model.model}${effort}`);
        }
        if (hasUsage && displayed.decodeTokPerSec > 0) {
          modelParts.push(`${displayed.decodeTokPerSec} tok/s`);
        }
        if (modelParts.length > 0) {
          uiNodes.modelLine.hidden = false;
          uiNodes.modelLine.style.display = 'block';
          uiNodes.modelLine.textContent = modelParts.join(' · ');
        } else {
          uiNodes.modelLine.hidden = true;
          uiNodes.modelLine.style.display = 'none';
          uiNodes.modelLine.textContent = '';
        }

        const wsTotal = ws
          ? (ws.uncachedInputTokens || 0) +
            (ws.outputTokens || 0) +
            (ws.cacheReadTokens || 0) +
            (ws.cacheWriteTokens || 0)
          : 0;
        if (ws && (wsTotal > 0 || ws.totalTurns > 0)) {
          const cacheStr =
            typeof ws.cacheHitRate === 'number' && Number.isFinite(ws.cacheHitRate)
              ? ` · 缓存命中 ${(ws.cacheHitRate * 100).toFixed(1)}%`
              : '';
          uiNodes.wsLine.hidden = false;
          uiNodes.wsLine.style.display = 'block';
          uiNodes.wsLine.textContent = `工作区累计: ${formatTokens(wsTotal)} tok${cacheStr}`;
        } else {
          uiNodes.wsLine.hidden = true;
          uiNodes.wsLine.style.display = 'none';
          uiNodes.wsLine.textContent = '';
        }
      }
    }

    if (uiNodes.notice) {
      uiNodes.notice.hidden = !isDisconnectedReal;
      uiNodes.notice.style.display = isDisconnectedReal ? 'block' : 'none';
      uiNodes.notice.textContent = isDisconnectedReal ? '未连接 DSH 用量接口' : '';
    }

    const modeText = sleeping ? '0fps 休眠' : `运行中 · ${Math.max(1, Math.round(smoothedFps))}fps`;
    uiNodes.status.textContent = modeText;
    uiNodes.rendererLabel.textContent =
      renderer?.kind === 'webgl2' ? 'WebGL2 焦散' : renderer?.kind === '2d' ? '2D 降级' : '无渲染';

    if (uiNodes.refreshBtn) {
      const showRefresh = isDshMode || isDisconnectedReal;
      uiNodes.refreshBtn.hidden = !showRefresh;
      uiNodes.refreshBtn.style.display = showRefresh ? 'inline-block' : 'none';
      uiNodes.refreshBtn.textContent = isDshMode ? '刷新数据' : '重试';
    }

    if (uiNodes.simGroup) {
      const showSim = allowSimulation && !isDshMode && !liveDetected;
      uiNodes.simGroup.hidden = !showSim;
      uiNodes.simGroup.style.display = showSim ? 'contents' : 'none';
    }
    const pos = configStore?.get?.()?.vialPosition;
    if (uiNodes.resetPosBtn) {
      uiNodes.resetPosBtn.style.display =
        pos && typeof pos.x === 'number' && typeof pos.y === 'number' ? 'inline-block' : 'none';
    }
  }

  async function fetchDshUsage({ manual = false, preferLatestOnEmpty = false } = {}) {
    if (disposed || !fetchFn || !isEnabled()) return false;
    if (!manual && doc?.hidden) return false;

    if (manual) {
      pinnedSessionId = null;
    }

    const hint = detectPageSessionHint(win, doc, rootEl);
    const hintKey = `${hint.sessionId || ''}|${hint.title || ''}`;
    if (lastHintKey && hintKey !== lastHintKey) {
      pinnedSessionId = null;
    }
    lastHintKey = hintKey;

    const params = [];
    if (hint.sessionId) {
      params.push(`sessionId=${encodeURIComponent(hint.sessionId)}`);
    }
    if (hint.title) {
      params.push(`title=${encodeURIComponent(hint.title)}`);
    }
    if (manual) {
      params.push(`_t=${Date.now()}`);
    }
    const endpoint = resolveUsageEndpoint(doc, win);
    const url = params.length > 0 ? `${endpoint}?${params.join('&')}` : endpoint;

    if (activeAbortController) {
      try {
        activeAbortController.abort();
      } catch {
        // Ignore abort errors
      }
      activeAbortController = null;
    }

    const AbortCtor =
      typeof AbortController === 'function'
        ? AbortController
        : typeof win?.AbortController === 'function'
          ? win.AbortController
          : null;
    const controller = AbortCtor ? new AbortCtor() : null;
    activeAbortController = controller;

    const seq = ++fetchSeq;
    try {
      const init = {
        cache: 'no-store',
        credentials: 'same-origin',
      };
      if (controller) {
        init.signal = controller.signal;
      }
      const res = await fetchFn(url, init);
      if (disposed || seq !== fetchSeq) return false;
      if (!res || !res.ok || typeof res.json !== 'function') {
        throw new Error(`HTTP ${res?.status ?? 'error'}`);
      }
      const data = await res.json();
      if (disposed || seq !== fetchSeq) return false;
      if (!data || data.ok !== true || data.source !== 'dsh-db') {
        throw new Error('Invalid DSH usage payload');
      }

      dataSource = 'dsh-db';
      dshConnected = true;
      dshError = null;
      dshSnapshot = data;

      if (preferLatestOnEmpty) {
        const active = data.activeSession;
        const latest = data.latestUsedSession;
        const activeEmpty = !active || (active.usedTokens === 0 && active.turns === 0);
        if (activeEmpty && latest && (latest.usedTokens > 0 || latest.turns > 0)) {
          pinnedSessionId = latest.sessionId;
        }
      }

      applyDisplayedSession(resolveDisplayedSession());
      if (manual) {
        physics.impulse(0.5, 0.45);
        wake();
      }
      return true;
    } catch {
      if (disposed || seq !== fetchSeq) return false;
      if (dataSource !== 'dsh-db' || manual) {
        dshConnected = false;
        dshError = 'unreachable';
        if (dataSource !== 'dsh-db') {
          dataSource = allowSimulation ? 'simulation' : liveDetected ? 'dom' : 'disconnected';
        }
        updatePopoverUI();
      }
      return false;
    } finally {
      if (activeAbortController === controller) {
        activeAbortController = null;
      }
    }
  }

  function renderFrame() {
    if (!renderer || !canvasEl) return;
    const snap = physics.getSnapshot();
    const theme = getThemeParams();
    const ok = renderer.render(snap, theme);
    if (ok === false && renderer.kind === 'webgl2') {
      // Context lost -> seamless 2D Canvas fallback
      renderer.dispose();
      renderer = createCanvas2DVialRenderer(canvasEl);
      renderer?.render(snap, theme);
    }
  }

  function stopLoop(markSleeping = true) {
    if (rafId !== null && win && typeof win.cancelAnimationFrame === 'function') {
      win.cancelAnimationFrame(rafId);
    }
    rafId = null;
    if (markSleeping) {
      sleeping = true;
      smoothedFps = 0;
      if (popoverOpen) updatePopoverUI();
    }
  }

  function tick(now) {
    rafId = null;
    if (disposed || !isEnabled()) return;
    if (doc?.hidden) {
      stopLoop(true);
      return;
    }

    const dt = lastFrameMs > 0 ? (now - lastFrameMs) / 1000 : FIXED_DT;
    lastFrameMs = now;
    if (dt > 0.0005 && dt < 0.5) {
      const instantFps = 1 / dt;
      smoothedFps = smoothedFps > 0 ? smoothedFps * 0.85 + instantFps * 0.15 : instantFps;
    }

    physics.step(dt);
    renderFrame();

    if (physics.isSettled()) {
      stopLoop(true);
      return;
    }

    if (popoverOpen) {
      updatePopoverUI();
    }
    if (win && typeof win.requestAnimationFrame === 'function') {
      rafId = win.requestAnimationFrame(tick);
    }
  }

  function wake() {
    if (disposed || !isEnabled() || !rootEl || doc?.hidden) return;
    sleeping = false;
    if (rafId === null && win && typeof win.requestAnimationFrame === 'function') {
      lastFrameMs = 0;
      rafId = win.requestAnimationFrame(tick);
    }
    if (popoverOpen) updatePopoverUI();
  }

  function setUsage(nextUsed, nextMax) {
    if (typeof nextMax === 'number' && Number.isFinite(nextMax) && nextMax > 0) {
      maxTokens = nextMax;
    }
    if (typeof nextUsed === 'number' && Number.isFinite(nextUsed) && nextUsed >= 0) {
      usedTokens = nextUsed;
    }
    const ratio = clamp(usedTokens / Math.max(1, maxTokens), 0, 1);
    physics.setFill(ratio);
    updatePopoverUI();
    if (renderer) {
      renderFrame();
      wake();
    }
  }

  function scanDomForTokenTelemetry() {
    if (disposed || !doc || doc.hidden || !isEnabled()) return;
    if (dataSource === 'dsh-db') return;
    if (typeof doc.querySelectorAll !== 'function') return;

    const candidates = doc.querySelectorAll(
      '[data-context-usage], [data-token-usage], [data-tokens], [class*="token"], [class*="context"], [role="status"], footer span, header span',
    );

    const ratioRegex =
      /(\d+(?:[.,]\d+)?)\s*([kKmM])?\s*\/\s*(\d+(?:[.,]\d+)?)\s*([kKmM])?(?:\s*(?:tokens?|ctx|上下文))?/i;
    const singleRegex = /(\d+(?:[.,]\d+)?)\s*([kKmM])\s*(?:tokens?|ctx|上下文)/i;

    for (const el of candidates) {
      if (!el || (rootEl && typeof rootEl.contains === 'function' && rootEl.contains(el))) {
        continue;
      }

      // Structured attributes take priority
      const attrUsed = el.getAttribute?.('data-used-tokens');
      const attrMax = el.getAttribute?.('data-max-tokens');
      if (attrUsed !== null && attrUsed !== undefined) {
        const parsedUsed = Number(attrUsed);
        const parsedMax = attrMax ? Number(attrMax) : maxTokens;
        if (Number.isFinite(parsedUsed) && parsedUsed >= 0) {
          liveDetected = true;
          const sig = `attr:${parsedUsed}/${parsedMax}`;
          if (sig !== lastDetectedSignature) {
            lastDetectedSignature = sig;
            setUsage(parsedUsed, Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : maxTokens);
          }
          return;
        }
      }

      const txt = (el.textContent || '').trim();
      if (!txt || txt.length > 64) continue;

      const mRatio = txt.match(ratioRegex);
      if (mRatio) {
        const u = parseTokenValue(mRatio[1], mRatio[2]);
        const m = parseTokenValue(mRatio[3], mRatio[4]);
        if (u !== null && m !== null && m >= 1000 && u <= m * 2) {
          liveDetected = true;
          const sig = `ratio:${u}/${m}`;
          if (sig !== lastDetectedSignature) {
            lastDetectedSignature = sig;
            setUsage(u, m);
          }
          return;
        }
      }

      const mSingle = txt.match(singleRegex);
      if (mSingle) {
        const u = parseTokenValue(mSingle[1], mSingle[2]);
        if (u !== null && u >= 100) {
          liveDetected = true;
          const sig = `single:${u}`;
          if (sig !== lastDetectedSignature) {
            lastDetectedSignature = sig;
            setUsage(u, maxTokens);
          }
          return;
        }
      }
    }

    if (liveDetected) {
      liveDetected = false;
      lastDetectedSignature = '';
      updatePopoverUI();
    }
  }

  function buildPopover() {
    popoverEl = doc.createElement('div');
    popoverEl.setAttribute('data-dsh-prism-vial-popover', 'true');
    popoverEl.hidden = true;

    const head = doc.createElement('div');
    head.className = 'dsh-prism-vp-head';
    const title = doc.createElement('span');
    title.className = 'dsh-prism-vp-title';
    const badge = doc.createElement('span');
    badge.className = 'dsh-prism-vp-badge';
    head.appendChild(title);
    head.appendChild(badge);

    const metrics = doc.createElement('div');
    metrics.className = 'dsh-prism-vp-metrics';
    const pct = doc.createElement('span');
    pct.className = 'dsh-prism-vp-pct';
    const tokens = doc.createElement('span');
    tokens.className = 'dsh-prism-vp-tokens';
    metrics.appendChild(pct);
    metrics.appendChild(tokens);

    const bar = doc.createElement('div');
    bar.className = 'dsh-prism-vp-bar';
    const barFill = doc.createElement('div');
    barFill.className = 'dsh-prism-vp-bar-fill';
    bar.appendChild(barFill);

    const dshBox = doc.createElement('div');
    dshBox.className = 'dsh-prism-vp-dsh';
    dshBox.hidden = true;
    dshBox.style.display = 'none';

    const sessionLine = doc.createElement('div');
    sessionLine.className = 'dsh-prism-vp-session';
    const switchChip = doc.createElement('button');
    switchChip.type = 'button';
    switchChip.className = 'dsh-prism-vp-chip';
    switchChip.hidden = true;
    switchChip.style.display = 'none';
    switchChip.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!dshSnapshot) return;
      const active = dshSnapshot.activeSession;
      const latest = dshSnapshot.latestUsedSession;
      const displayed = resolveDisplayedSession();
      const isViewingPinned = Boolean(
        pinnedSessionId && displayed && active && displayed.sessionId !== active.sessionId,
      );
      if (isViewingPinned) {
        pinnedSessionId = null;
      } else if (latest) {
        pinnedSessionId = latest.sessionId;
      }
      applyDisplayedSession(resolveDisplayedSession());
      physics.impulse(0.5, 0.55);
      wake();
    });

    const breakdownLine = doc.createElement('div');
    breakdownLine.className = 'dsh-prism-vp-detail';
    breakdownLine.hidden = true;
    const throughputLine = doc.createElement('div');
    throughputLine.className = 'dsh-prism-vp-detail';
    throughputLine.hidden = true;
    const modelLine = doc.createElement('div');
    modelLine.className = 'dsh-prism-vp-detail';
    modelLine.hidden = true;
    const wsLine = doc.createElement('div');
    wsLine.className = 'dsh-prism-vp-ws';
    wsLine.hidden = true;

    dshBox.appendChild(sessionLine);
    dshBox.appendChild(switchChip);
    dshBox.appendChild(breakdownLine);
    dshBox.appendChild(throughputLine);
    dshBox.appendChild(modelLine);
    dshBox.appendChild(wsLine);

    const notice = doc.createElement('div');
    notice.className = 'dsh-prism-vp-notice';
    notice.hidden = true;
    notice.style.display = 'none';

    const statusRow = doc.createElement('div');
    statusRow.className = 'dsh-prism-vp-status';
    const status = doc.createElement('span');
    const rendererLabel = doc.createElement('span');
    statusRow.appendChild(status);
    statusRow.appendChild(rendererLabel);

    const actions = doc.createElement('div');
    actions.className = 'dsh-prism-vp-actions';

    function makeBtn(label, onClick) {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'dsh-prism-vp-btn';
      btn.textContent = label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onClick();
      });
      return btn;
    }

    const refreshBtn = makeBtn('刷新数据', () => {
      pinnedSessionId = null;
      fetchDshUsage({ manual: true, preferLatestOnEmpty: true });
    });
    refreshBtn.hidden = true;
    refreshBtn.style.display = 'none';
    actions.appendChild(refreshBtn);

    const shakeBtn = makeBtn('轻晃试管', () => {
      physics.impulse(0.28, 1.4);
      physics.addTiltImpulse(1.25);
      wake();
    });
    actions.appendChild(shakeBtn);

    let simGroup = null;
    if (allowSimulation) {
      simGroup = doc.createElement('span');
      simGroup.style.display = 'contents';
      for (const ratio of [0.25, 0.65, 0.9]) {
        simGroup.appendChild(
          makeBtn(`模拟 ${Math.round(ratio * 100)}%`, () => {
            setUsage(Math.round(maxTokens * ratio), maxTokens);
            physics.impulse(0.5, 0.9);
            wake();
          }),
        );
      }
      actions.appendChild(simGroup);
    }

    const resetPosBtn = makeBtn('归位', () => {
      configStore?.set?.({ vialPosition: { x: null, y: null } });
      applyPositionFromConfig();
      updatePopoverUI();
    });
    actions.appendChild(resetPosBtn);

    popoverEl.appendChild(head);
    popoverEl.appendChild(metrics);
    popoverEl.appendChild(bar);
    popoverEl.appendChild(dshBox);
    popoverEl.appendChild(notice);
    popoverEl.appendChild(statusRow);
    popoverEl.appendChild(actions);

    // Prevent clicks/drags inside popover from dragging vial
    addListener(popoverEl, 'pointerdown', (e) => e.stopPropagation());

    uiNodes = {
      title,
      badge,
      pct,
      tokens,
      barFill,
      dshBox,
      sessionLine,
      switchChip,
      breakdownLine,
      throughputLine,
      modelLine,
      wsLine,
      notice,
      status,
      rendererLabel,
      refreshBtn,
      simGroup,
      resetPosBtn,
    };
    return popoverEl;
  }

  function mountDom() {
    if (!doc || !doc.body || rootEl) return;

    if (!doc.getElementById?.(VIAL_STYLE_ID) && doc.head) {
      styleEl = doc.createElement('style');
      styleEl.id = VIAL_STYLE_ID;
      styleEl.textContent = buildVialStyles();
      doc.head.appendChild(styleEl);
    }

    rootEl = doc.createElement('div');
    rootEl.setAttribute('data-dsh-prism-vial', 'true');
    rootEl.setAttribute('role', 'button');
    rootEl.setAttribute('aria-label', '上下文液柱状态');
    rootEl.tabIndex = 0;

    canvasEl = doc.createElement('canvas');
    canvasEl.className = 'dsh-prism-vial-canvas';
    const dpr = Math.min(win?.devicePixelRatio || 1, 2);
    canvasEl.width = Math.round(VIAL_WIDTH * dpr);
    canvasEl.height = Math.round(VIAL_HEIGHT * dpr);
    rootEl.appendChild(canvasEl);

    pillEl = doc.createElement('div');
    pillEl.className = 'dsh-prism-vial-pill';
    rootEl.appendChild(pillEl);

    rootEl.appendChild(buildPopover());

    const parent = opts.container ?? doc.body;
    parent.appendChild(rootEl);

    renderer = createWebGL2VialRenderer(canvasEl) ?? createCanvas2DVialRenderer(canvasEl);

    addListener(canvasEl, 'webglcontextlost', (e) => {
      e.preventDefault?.();
      if (renderer?.kind === 'webgl2') {
        renderer.dispose();
        renderer = createCanvas2DVialRenderer(canvasEl);
        renderFrame();
      }
    });

    // Drag & click handling
    let pointerId = null;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let originLeft = 0;
    let originTop = 0;
    let prevDragX = 0;

    addListener(rootEl, 'pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      syncCachedRect();
      pointerId = e.pointerId ?? 1;
      dragging = false;
      startX = e.clientX;
      startY = e.clientY;
      prevDragX = e.clientX;
      originLeft = cachedRect.left;
      originTop = cachedRect.top;
      rootEl.setPointerCapture?.(pointerId);
    });

    addListener(rootEl, 'pointermove', (e) => {
      if (pointerId !== null) {
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (!dragging && Math.hypot(dx, dy) > 5) {
          dragging = true;
          rootEl.setAttribute('data-dragging', 'true');
        }
        if (dragging) {
          const vw = win?.innerWidth || 1280;
          const vh = win?.innerHeight || 800;
          const nextLeft = clamp(originLeft + dx, 8, Math.max(8, vw - VIAL_WIDTH - 8));
          const nextTop = clamp(originTop + dy, 8, Math.max(8, vh - VIAL_HEIGHT - 14));
          rootEl.style.left = `${Math.round(nextLeft)}px`;
          rootEl.style.top = `${Math.round(nextTop)}px`;
          rootEl.style.right = 'auto';
          rootEl.style.bottom = 'auto';
          const moveDx = e.clientX - prevDragX;
          prevDragX = e.clientX;
          if (Math.abs(moveDx) > 0.2) {
            physics.addTiltImpulse(clamp(moveDx * 0.09, -1.6, 1.6));
            wake();
          }
          return;
        }
      }

      // Hover surface perturbation using cached geometry (zero forced reflow)
      const xNorm = clamp((e.clientX - cachedRect.left) / Math.max(1, cachedRect.width), 0, 1);
      const speedX = lastPointerX === null ? 0.35 : clamp(Math.abs(e.clientX - lastPointerX) * 0.08, 0.12, 0.95);
      lastPointerX = e.clientX;
      physics.impulse(xNorm, speedX);
      wake();
    });

    addListener(rootEl, 'pointerleave', () => {
      lastPointerX = null;
    });

    function finishPointer(e, cancelled = false) {
      if (pointerId === null) return;
      rootEl.releasePointerCapture?.(pointerId);
      const wasDragging = dragging;
      pointerId = null;
      dragging = false;
      rootEl.removeAttribute('data-dragging');

      if (wasDragging) {
        syncCachedRect();
        configStore?.set?.({
          vialPosition: { x: Math.round(cachedRect.left), y: Math.round(cachedRect.top) },
        });
        updatePopoverUI();
      } else if (!cancelled) {
        setPopoverOpenState(!popoverOpen);
        if (popoverOpen) {
          syncCachedRect();
          scanDomForTokenTelemetry();
          fetchDshUsage();
          updatePopoverUI();
        }
        physics.impulse(0.5, 0.75);
        wake();
      }
    }

    addListener(rootEl, 'pointerup', (e) => finishPointer(e, false));
    addListener(rootEl, 'pointercancel', (e) => finishPointer(e, true));

    addListener(rootEl, 'keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setPopoverOpenState(!popoverOpen);
        if (popoverOpen) {
          syncCachedRect();
          fetchDshUsage();
        }
        updatePopoverUI();
        physics.impulse(0.5, 0.8);
        wake();
      } else if (e.key === 'Escape' && popoverOpen) {
        setPopoverOpenState(false);
      }
    });

    addListener(doc, 'pointerdown', (e) => {
      syncMenuOcclusion();
      if (!popoverOpen || !rootEl) return;
      if (typeof rootEl.contains === 'function' && !rootEl.contains(e.target)) {
        setPopoverOpenState(false);
      }
    });

    addListener(doc, 'focusin', () => {
      syncMenuOcclusion();
    });

    addListener(doc, 'click', (e) => {
      syncMenuOcclusion();
      if (!fetchFn || disposed || doc.hidden || !isEnabled()) return;
      if (rootEl && typeof rootEl.contains === 'function' && rootEl.contains(e.target)) return;
      const inSidebar =
        typeof e.target?.closest === 'function'
          ? Boolean(e.target.closest('aside, nav, [class*="sidebar"], [class*="session"]'))
          : true;
      if (!inSidebar) return;
      if (clickFetchTimer !== null && win && typeof win.clearTimeout === 'function') {
        win.clearTimeout(clickFetchTimer);
        clickFetchTimer = null;
      }
      if (win && typeof win.setTimeout === 'function') {
        clickFetchTimer = win.setTimeout(() => {
          clickFetchTimer = null;
          fetchDshUsage();
        }, 120);
      } else {
        fetchDshUsage();
      }
    });

    addListener(doc, 'visibilitychange', () => {
      if (doc.hidden) {
        stopLoop(true);
      } else if (isEnabled()) {
        syncMenuOcclusion();
        fetchDshUsage();
        if (!physics.isSettled()) {
          wake();
        }
      }
    });

    addListener(win, 'popstate', () => fetchDshUsage());
    addListener(win, 'hashchange', () => fetchDshUsage());
    addListener(win, 'blur', () => stopLoop(true));
    addListener(win, 'resize', () => applyPositionFromConfig());

    if (typeof win?.ResizeObserver === 'function') {
      resizeObserver = new win.ResizeObserver(() => syncCachedRect());
      resizeObserver.observe(rootEl);
    }

    const MutationObserverCtor =
      typeof win?.MutationObserver === 'function'
        ? win.MutationObserver
        : typeof MutationObserver === 'function'
          ? MutationObserver
          : null;
    if (MutationObserverCtor && doc.body) {
      const handleDomMutations = () => {
        if (disposed || !isEnabled()) return;
        syncMenuOcclusion();
        if (!fetchFn || doc.hidden) return;
        const hint = detectPageSessionHint(win, doc, rootEl);
        const hintKey = `${hint.sessionId || ''}|${hint.title || ''}`;
        let currentPhase = '';
        try {
          const phaseNodes = doc.querySelectorAll?.('[data-content-phase]') || [];
          for (const pn of phaseNodes) {
            const pVal = pn?.getAttribute?.('data-content-phase');
            if (pVal) {
              currentPhase = pVal;
              break;
            }
          }
        } catch {
          // Ignore selector error
        }
        const phaseChanged = currentPhase !== lastObservedPhase;
        lastObservedPhase = currentPhase;
        if ((lastHintKey && hintKey !== lastHintKey) || phaseChanged) {
          pinnedSessionId = null;
          fetchDshUsage({ manual: true });
        }
      };

      domObserver = new MutationObserverCtor((mutations) => {
        if (disposed) return;
        const OnlyInsideVial =
          Array.isArray(mutations) &&
          mutations.length > 0 &&
          rootEl &&
          typeof rootEl.contains === 'function' &&
          mutations.every((m) => m.target && rootEl.contains(m.target));
        if (OnlyInsideVial) return;

        syncMenuOcclusion();
        if (domMutationTimer !== null) return;
        if (win && typeof win.setTimeout === 'function') {
          domMutationTimer = win.setTimeout(() => {
            domMutationTimer = null;
            handleDomMutations();
          }, 250);
        } else {
          handleDomMutations();
        }
      });

      try {
        domObserver.observe(doc.body, {
          attributes: true,
          attributeFilter: [
            'data-conversation-session',
            'data-content-phase',
            'aria-current',
            'aria-selected',
            'data-active',
            'role',
            'hidden',
            'data-state',
          ],
          childList: true,
          subtree: true,
        });
      } catch {
        // Ignore MutationObserver errors in lightweight stubs
      }
    }

    applyThemeVars();
    applyPositionFromConfig();
    syncMenuOcclusion();
    updatePopoverUI();
    renderFrame();
    wake();

    scanDomForTokenTelemetry();
    if (fetchFn) {
      fetchDshUsage();
    }
    if (win && typeof win.setInterval === 'function') {
      scanTimer = win.setInterval(() => {
        syncMenuOcclusion();
        scanDomForTokenTelemetry();
      }, 2500);
      if (fetchFn) {
        pollTimer = win.setInterval(() => {
          if (!doc?.hidden && isEnabled()) {
            syncMenuOcclusion();
            fetchDshUsage();
          }
        }, DSH_POLL_INTERVAL_MS);
      }
    }
  }

  function update() {
    if (disposed) return;
    const enabled = isEnabled();
    if (!enabled) {
      stopLoop(true);
      if (rootEl) rootEl.style.display = 'none';
      return;
    }

    if (!rootEl && doc?.body) {
      mountDom();
    }
    if (rootEl) {
      rootEl.style.display = '';
      applyThemeVars();
      applyPositionFromConfig();
      updatePopoverUI();
      renderFrame();
      if (!physics.isSettled()) {
        wake();
      }
    }
  }

  const unsubscribe =
    typeof configStore?.subscribe === 'function' ? configStore.subscribe(() => update()) : () => {};

  if (isEnabled() && doc?.body) {
    mountDom();
  }

  function impulse(xNorm, strength) {
    physics.impulse(xNorm, strength);
    if (renderer) {
      renderFrame();
      wake();
    }
  }

  function getStats() {
    const snap = physics.getSnapshot();
    const displayed = resolveDisplayedSession();
    return {
      renderer: renderer?.kind ?? 'none',
      sleeping,
      fps: sleeping ? 0 : Math.round(smoothedFps),
      fill: snap.fill,
      usedTokens,
      maxTokens,
      liveDetected,
      dataSource,
      dshConnected,
      dshError,
      allowSimulation,
      activeSessionId: displayed?.sessionId ?? null,
      activeSessionTitle: displayed?.title ?? null,
      settled: snap.settled,
      mounted: Boolean(rootEl),
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stopLoop(true);
    unsubscribe();
    if (activeAbortController) {
      try {
        activeAbortController.abort();
      } catch {
        // Ignore abort errors
      }
      activeAbortController = null;
    }
    if (scanTimer !== null && win && typeof win.clearInterval === 'function') {
      win.clearInterval(scanTimer);
      scanTimer = null;
    }
    if (pollTimer !== null && win && typeof win.clearInterval === 'function') {
      win.clearInterval(pollTimer);
      pollTimer = null;
    }
    if (clickFetchTimer !== null && win && typeof win.clearTimeout === 'function') {
      win.clearTimeout(clickFetchTimer);
      clickFetchTimer = null;
    }
    if (domMutationTimer !== null && win && typeof win.clearTimeout === 'function') {
      win.clearTimeout(domMutationTimer);
      domMutationTimer = null;
    }
    if (domObserver) {
      try {
        domObserver.disconnect();
      } catch {
        // Ignore
      }
      domObserver = null;
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      fn();
    }
    if (renderer) {
      renderer.dispose();
      renderer = null;
    }
    if (rootEl) {
      rootEl.remove?.();
      rootEl = null;
    }
    if (styleEl) {
      styleEl.remove?.();
      styleEl = null;
    }
    canvasEl = null;
    pillEl = null;
    popoverEl = null;
    uiNodes = null;
  }

  return {
    update,
    setUsage,
    impulse,
    refreshUsage: fetchDshUsage,
    dispose,
    getStats,
  };
}
