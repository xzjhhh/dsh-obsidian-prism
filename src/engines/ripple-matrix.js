import { syncNonChatViewAttribute } from '../core/view-guard.js';

const WAVE_STEP = 1 / 180;
const MAX_DT = 0.05;
const MAX_SUBSTEPS = 12;
const DEFAULT_CELL_WIDTH = 7;
const DEFAULT_CELL_HEIGHT = 15;
export const DEFAULT_BASE_SPEED_PX = 440;
const CALM_FEATHER_PX = 10;
const WALL_RESTITUTION = 0.90;
const CALM_SCAN_INTERVAL_MS = 450;
const HOVER_AURA_CAP = 0.3;
export const HOVER_AURA_RADIUS_PX = 55;
export const CLICK_IMPULSE_RADIUS_PX = 17;
export const COMPOSER_PULSE_INTERVAL_MS = 3000;
export const COMPOSER_SQUARE_INNER_PX = 18;
export const COMPOSER_SQUARE_OUTER_PX = 165;
const GLYPHS = '·.:+-=*#@0123456789ABCDEF/\\<>|';
const SIDEBAR_SELECTOR =
  'aside, nav, [data-sidebar], .dsh-sidebar, [class*="sidebarCol"], [class*="SidebarCol"], [data-sidebar-drawer]';
const TOPBAR_SELECTOR =
  'header, .dsh-topbar, [data-topbar], [data-titlebar], [class*="titlebar"], [class*="Titlebar"], [class*="topbar"], [class*="Topbar"]';
const MAIN_WORKSPACE_SELECTOR =
  '[data-conversation-content], [data-conversation-region="chat"], [class*="centerCol"], [class*="mainPanel"], [data-conversation-scroll], main[data-workspace], main[data-chat-canvas], main';
const HERO_PHRASE = '探索未至之境';
const DENSE_HEADING_RE = /插件|自动化|设置|扩展|技能|Plugins?|Settings?|Automations?|Extensions?|Skills/i;

function hash2D(x, y, seed) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2D(x, y, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = x - x0;
  const ty = y - y0;
  const ux = tx * tx * (3 - 2 * tx);
  const uy = ty * ty * (3 - 2 * ty);
  const n00 = hash2D(x0, y0, seed);
  const n10 = hash2D(x0 + 1, y0, seed);
  const n01 = hash2D(x0, y0 + 1, seed);
  const n11 = hash2D(x0 + 1, y0 + 1, seed);
  const nx0 = n00 + (n10 - n00) * ux;
  const nx1 = n01 + (n11 - n01) * ux;
  return nx0 + (nx1 - nx0) * uy;
}

function softClamp(value, knee, cap) {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);
  if (abs <= knee) return value;
  const excess = abs - knee;
  const span = Math.max(1e-6, cap - knee);
  return sign * (knee + span * (excess / (excess + span)));
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const span = Math.max(1e-6, edge1 - edge0);
  const t = clamp((x - edge0) / span, 0, 1);
  return t * t * (3 - 2 * t);
}

function hexToRgb01(hex, fallback = [0.5, 0.65, 1.0]) {
  if (typeof hex !== 'string') return fallback;
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if ([r, g, b].every(Number.isFinite)) return [r / 255, g / 255, b / 255];
  } else if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if ([r, g, b].every(Number.isFinite)) return [r / 255, g / 255, b / 255];
  }
  return fallback;
}

function rgb255To01(rgb, fallback = [0.5, 0.65, 1.0]) {
  if (!Array.isArray(rgb) || rgb.length < 3) return fallback;
  return [
    clamp(Number(rgb[0]) / 255, 0, 1),
    clamp(Number(rgb[1]) / 255, 0, 1),
    clamp(Number(rgb[2]) / 255, 0, 1),
  ];
}

function hsvToRgb255(h, s, v) {
  const hh = ((h % 1) + 1) % 1;
  const i = Math.floor(hh * 6);
  const f = hh * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  let r = 0;
  let g = 0;
  let b = 0;
  switch (i % 6) {
    case 0: r = v; g = t; b = p; break;
    case 1: r = q; g = v; b = p; break;
    case 2: r = p; g = v; b = t; break;
    case 3: r = p; g = q; b = v; break;
    case 4: r = t; g = p; b = v; break;
    default: r = v; g = p; b = q; break;
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

/**
 * Pure 2D damped wave field with physical-pixel-isotropic Laplacian, coarse
 * 2x-downsampled bilinear fractal noise turbulence, active bounding box
 * tracking, fixed-timestep integration, and soft-knee clamping for
 * unconditional numerical stability.
 */
export function createWaveField(colsInput, rowsInput, opts = {}) {
  const cols = Math.max(4, Math.floor(colsInput || 0));
  const rows = Math.max(4, Math.floor(rowsInput || 0));
  const cellWidth = Number.isFinite(opts.cellWidth) && opts.cellWidth > 0 ? opts.cellWidth : DEFAULT_CELL_WIDTH;
  const cellHeight = Number.isFinite(opts.cellHeight) && opts.cellHeight > 0 ? opts.cellHeight : DEFAULT_CELL_HEIGHT;
  const invW2 = 1 / (cellWidth * cellWidth);
  const invH2 = 1 / (cellHeight * cellHeight);
  const cflInvSum = invW2 + invH2;

  const turbulence = clamp(Number.isFinite(opts.turbulence) ? opts.turbulence : 0.44, 0, 0.65);
  const baseSpeedPx = clamp(
    Number.isFinite(opts.baseSpeedPx) ? opts.baseSpeedPx : DEFAULT_BASE_SPEED_PX,
    40,
    680,
  );
  const baseStepSpeedSq = (baseSpeedPx * WAVE_STEP) * (baseSpeedPx * WAVE_STEP);
  // Keep c * dt * sqrt(1/cellWidth^2 + 1/cellHeight^2) <= 0.67 (< 0.7) for unconditional CFL safety
  const maxSafeStepSpeedSq = 0.45 / cflInvSum;
  const minSafeStepSpeedSq = 0.015 / cflInvSum;
  const baseDamping = clamp(Number.isFinite(opts.damping) ? opts.damping : 0.010, 0.005, 0.4);
  const decay = clamp(Number.isFinite(opts.decay) ? opts.decay : 0.9968, 0.9, 0.9995);
  const heightKnee = Number.isFinite(opts.heightKnee) ? opts.heightKnee : 1.15;
  const heightCap = Number.isFinite(opts.heightCap) ? opts.heightCap : 1.85;
  const restThreshold = Number.isFinite(opts.restThreshold) ? opts.restThreshold : 0.0025;
  const seed = Number.isFinite(opts.seed) ? Math.floor(opts.seed) : 1337;
  const reflectTop = opts.reflectTop !== false;

  const size = cols * rows;
  const height = new Float32Array(size);
  const nextHeight = new Float32Array(size);
  const velocity = new Float32Array(size);
  const speedSquared = new Float32Array(size);
  const damping = new Float32Array(size);
  const wallMask = new Uint8Array(size);
  const activeSources = [];

  // Smooth 3-octave interpolated 2D value-noise fBm field (wavelengths ~16, ~9, and ~5 cells)
  for (let r = 0; r < rows; r += 1) {
    // Top boundary (r = 0) acts as a solid reflection wall along the top status bar line when reflectTop is enabled
    const edgeY = reflectTop ? (rows - 1 - r) : Math.min(r, rows - 1 - r);
    for (let c = 0; c < cols; c += 1) {
      const oct1 = valueNoise2D(c / 16, r / 16, seed);
      const oct2 = valueNoise2D(c / 9, r / 9, seed + 7919);
      const oct3 = valueNoise2D(c / 5, r / 5, seed + 15485863);
      const n = oct1 * 0.52 + oct2 * 0.31 + oct3 * 0.17;

      const idx = r * cols + c;
      // Modulate physical wave speed squared across [0.55 * baseStepSpeedSq, 1.45 * baseStepSpeedSq]
      const modFactor = clamp(1 + (n - 0.5) * 2.25 * turbulence, 0.55, 1.45);
      const localC2 = baseStepSpeedSq * modFactor;
      speedSquared[idx] = clamp(localC2, minSafeStepSpeedSq, maxSafeStepSpeedSq);

      // Soft absorbing boundary layer around the outer 2 cells prevents harsh reflections
      const edgeDist = Math.min(edgeY, c, cols - 1 - c);
      const edgeBoost = edgeDist < 2 ? (2 - edgeDist) * 0.045 : 0;
      damping[idx] = clamp(baseDamping * (0.9 + n * 0.2) + edgeBoost, 0.005, 0.45);
    }
  }

  let actC0 = cols;
  let actC1 = -1;
  let actR0 = rows;
  let actR1 = -1;
  let dirtyC0 = cols;
  let dirtyC1 = -1;
  let dirtyR0 = rows;
  let dirtyR1 = -1;
  let moving = false;
  let accumulator = 0;

  function markRegionActive(c0, c1, r0, r1) {
    const cc0 = clamp(Math.floor(c0), 0, cols - 1);
    const cc1 = clamp(Math.ceil(c1), 0, cols - 1);
    const rr0 = clamp(Math.floor(r0), 0, rows - 1);
    const rr1 = clamp(Math.ceil(r1), 0, rows - 1);
    if (cc0 > cc1 || rr0 > rr1) return;
    if (!moving) {
      actC0 = cc0;
      actC1 = cc1;
      actR0 = rr0;
      actR1 = rr1;
    } else {
      if (cc0 < actC0) actC0 = cc0;
      if (cc1 > actC1) actC1 = cc1;
      if (rr0 < actR0) actR0 = rr0;
      if (rr1 > actR1) actR1 = rr1;
    }
    if (cc0 < dirtyC0) dirtyC0 = cc0;
    if (cc1 > dirtyC1) dirtyC1 = cc1;
    if (rr0 < dirtyR0) dirtyR0 = rr0;
    if (rr1 > dirtyR1) dirtyR1 = rr1;
    moving = true;
  }

  function setWallRects(wallRects = [], canvasRect = { left: 0, top: 0 }) {
    wallMask.fill(0);
    if (!Array.isArray(wallRects) || wallRects.length === 0) return;

    const cLeft = Number.isFinite(canvasRect?.left) ? canvasRect.left : 0;
    const cTop = Number.isFinite(canvasRect?.top) ? canvasRect.top : 0;

    for (let i = 0; i < wallRects.length; i += 1) {
      const rect = wallRects[i];
      if (!rect) continue;
      if (
        Number.isFinite(rect.c0) &&
        Number.isFinite(rect.c1) &&
        Number.isFinite(rect.r0) &&
        Number.isFinite(rect.r1)
      ) {
        const wc0 = clamp(Math.floor(rect.c0), 0, cols - 1);
        const wc1 = clamp(Math.floor(rect.c1), 0, cols - 1);
        const wr0 = clamp(Math.floor(rect.r0), 0, rows - 1);
        const wr1 = clamp(Math.floor(rect.r1), 0, rows - 1);
        for (let r = wr0; r <= wr1; r += 1) {
          const rowOff = r * cols;
          for (let c = wc0; c <= wc1; c += 1) {
            const idx = rowOff + c;
            wallMask[idx] = 1;
            height[idx] = 0;
            velocity[idx] = 0;
            nextHeight[idx] = 0;
          }
        }
        continue;
      }

      const rl = Number(rect.left) - cLeft;
      const rt = Number(rect.top) - cTop;
      const rr =
        (Number.isFinite(rect.right) ? Number(rect.right) : Number(rect.left) + Number(rect.width)) -
        cLeft;
      const rb =
        (Number.isFinite(rect.bottom) ? Number(rect.bottom) : Number(rect.top) + Number(rect.height)) -
        cTop;
      if (!Number.isFinite(rl) || !Number.isFinite(rt) || !Number.isFinite(rr) || !Number.isFinite(rb)) {
        continue;
      }
      if (rr <= rl || rb <= rt) continue;

      const wc0 = clamp(Math.floor(rl / cellWidth), 0, cols - 1);
      const wc1 = clamp(Math.ceil(rr / cellWidth), 0, cols - 1);
      const wr0 = clamp(Math.floor(rt / cellHeight), 0, rows - 1);
      const wr1 = clamp(Math.ceil(rb / cellHeight), 0, rows - 1);
      for (let r = wr0; r <= wr1; r += 1) {
        const py = (r + 0.5) * cellHeight;
        if (py < rt || py > rb) continue;
        const rowOff = r * cols;
        for (let c = wc0; c <= wc1; c += 1) {
          const px = (c + 0.5) * cellWidth;
          if (px >= rl && px <= rr) {
            const idx = rowOff + c;
            wallMask[idx] = 1;
            height[idx] = 0;
            velocity[idx] = 0;
            nextHeight[idx] = 0;
          }
        }
      }
    }
  }

  function addImpulse(col, row, amplitude = 1.0, radiusPx = 17, impulseOpts = {}) {
    if (!Number.isFinite(col) || !Number.isFinite(row) || !Number.isFinite(amplitude)) return;
    const minRadPx = Math.max(5, Math.min(cellWidth, cellHeight) * 0.75);
    const radPx = clamp(Number.isFinite(radiusPx) ? radiusPx : 17, minRadPx, 240);
    const safeAmp = softClamp(amplitude, 1.5, 2.4);
    if (Math.abs(safeAmp) < 1e-5) return;

    const organic = Boolean(impulseOpts?.organic);
    let p1 = 0;
    let p2 = 0;
    let p3 = 0;
    if (organic) {
      const pSeed = Number.isFinite(impulseOpts?.seed)
        ? Math.floor(impulseOpts.seed)
        : Math.floor(Math.random() * 1000000000);
      p1 = hash2D(17, 31, pSeed) * Math.PI * 2;
      p2 = hash2D(53, 89, pSeed) * Math.PI * 2;
      p3 = hash2D(101, 149, pSeed) * Math.PI * 2;
    }

    const maxRadPx = organic ? radPx * 1.34 : radPx;
    const cSpan = Math.ceil(maxRadPx / cellWidth);
    const rSpan = Math.ceil(maxRadPx / cellHeight);
    const c0 = clamp(Math.floor(col - cSpan), 0, cols - 1);
    const c1 = clamp(Math.ceil(col + cSpan), 0, cols - 1);
    const r0 = clamp(Math.floor(row - rSpan), 0, rows - 1);
    const r1 = clamp(Math.ceil(row + rSpan), 0, rows - 1);
    if (c0 > c1 || r0 > r1) return;

    for (let r = r0; r <= r1; r += 1) {
      const dyPx = (r - row) * cellHeight;
      for (let c = c0; c <= c1; c += 1) {
        const idx = r * cols + c;
        if (wallMask[idx] === 1) continue;
        const dxPx = (c - col) * cellWidth;
        const distPx = Math.hypot(dxPx, dyPx);
        let effRad = radPx;
        if (organic) {
          const theta = Math.atan2(dyPx, dxPx);
          const jitter =
            1 +
            0.14 * Math.sin(2 * theta + p1) +
            0.10 * Math.sin(3 * theta + p2) +
            0.07 * Math.sin(5 * theta + p3);
          effRad = radPx * jitter;
        }
        const u = distPx / effRad;
        if (u >= 1) continue;

        if (organic) {
          // Crisp ring-like water-drop disturbance: positive outer crest + slight central trough, with 2x initial outward velocity
          const ring = Math.exp(-Math.pow((u - 0.62) / 0.24, 2));
          const core = -0.42 * Math.exp(-(u * u) / (0.28 * 0.28));
          const edgeFade = Math.min(1, (1 - u) * 4.5);
          const hDelta = safeAmp * (ring + core) * edgeFade;
          const vDelta = safeAmp * (ring * 0.72 - core * 0.36) * edgeFade;
          height[idx] = softClamp(height[idx] + hDelta, heightKnee, heightCap);
          velocity[idx] = softClamp(velocity[idx] + vDelta, heightKnee, heightCap);
        } else {
          const w = (1 - u * u) * (1 - u * u);
          height[idx] = softClamp(height[idx] + safeAmp * w, heightKnee, heightCap);
          velocity[idx] = softClamp(velocity[idx] + safeAmp * w * 0.45, heightKnee, heightCap);
        }
      }
    }

    if (organic && impulseOpts?.driven !== false) {
      activeSources.push({
        col,
        row,
        amp: safeAmp,
        radiusPx: radPx,
        age: 0,
        duration: 0.24,
        freq: 8.2,
        p1,
        p2,
        p3,
      });
    }

    markRegionActive(c0 - 1, c1 + 1, r0 - 1, r1 + 1);
  }

  function addWake(col, row, speedNorm = 0.5) {
    const s = clamp(Number.isFinite(speedNorm) ? speedNorm : 0.5, 0, 1.5);
    if (s <= 0.01) return;
    const t = clamp(s / 1.5, 0, 1);
    const amp = 0.05 + 0.09 * t; // subtle 0.05..0.14
    const radiusPx = 8 + 4 * t; // isotropic 8..12px (halved from 16..24px)
    addImpulse(col, row, amp, radiusPx, { organic: false });
  }

  function clearActiveRegion() {
    if (dirtyC1 >= dirtyC0 && dirtyR1 >= dirtyR0) {
      const c0 = clamp(dirtyC0, 0, cols - 1);
      const c1 = clamp(dirtyC1, 0, cols - 1);
      const r0 = clamp(dirtyR0, 0, rows - 1);
      const r1 = clamp(dirtyR1, 0, rows - 1);
      for (let r = r0; r <= r1; r += 1) {
        const rowOff = r * cols;
        for (let c = c0; c <= c1; c += 1) {
          height[rowOff + c] = 0;
          velocity[rowOff + c] = 0;
          nextHeight[rowOff + c] = 0;
        }
      }
    }
    activeSources.length = 0;
    actC0 = cols;
    actC1 = -1;
    actR0 = rows;
    actR1 = -1;
    dirtyC0 = cols;
    dirtyC1 = -1;
    dirtyR0 = rows;
    dirtyR1 = -1;
    moving = false;
    accumulator = 0;
  }

  function substep() {
    if (!moving && activeSources.length === 0) return;

    // Drive active outward radial wave packet sources (0.32s multi-crest water wave push)
    for (let s = activeSources.length - 1; s >= 0; s -= 1) {
      const src = activeSources[s];
      src.age += WAVE_STEP;
      if (src.age > src.duration) {
        activeSources.splice(s, 1);
        continue;
      }
      const progress = clamp(src.age / src.duration, 0, 1);
      const env = Math.sin(progress * Math.PI) * (1 - progress * 0.3);
      const phase = src.age * src.freq * Math.PI * 2;
      const maxRadPx = src.radiusPx * 1.45;
      const cSpan = Math.ceil(maxRadPx / cellWidth);
      const rSpan = Math.ceil(maxRadPx / cellHeight);
      const sc0 = clamp(Math.floor(src.col - cSpan), 0, cols - 1);
      const sc1 = clamp(Math.ceil(src.col + cSpan), 0, cols - 1);
      const sr0 = clamp(Math.floor(src.row - rSpan), 0, rows - 1);
      const sr1 = clamp(Math.ceil(src.row + rSpan), 0, rows - 1);

      for (let r = sr0; r <= sr1; r += 1) {
        const dyPx = (r - src.row) * cellHeight;
        const rowOff = r * cols;
        for (let c = sc0; c <= sc1; c += 1) {
          const idx = rowOff + c;
          if (wallMask[idx] === 1) continue;
          const dxPx = (c - src.col) * cellWidth;
          const distPx = Math.hypot(dxPx, dyPx);
          const theta = Math.atan2(dyPx, dxPx);
          const jitter =
            1 +
            0.16 * Math.sin(2 * theta + src.p1) +
            0.12 * Math.sin(3 * theta + src.p2) +
            0.08 * Math.sin(5 * theta + src.p3);
          const effRad = src.radiusPx * jitter;
          const u = distPx / effRad;
          if (u >= 1.15) continue;

          const travelingWave = Math.sin(u * Math.PI * 2.2 - phase);
          const radialWindow =
            Math.exp(-Math.pow((u - 0.58) / 0.36, 2)) * Math.min(1, (1.15 - u) * 3.5);
          const drive = src.amp * 0.088 * env * travelingWave * radialWindow;
          velocity[idx] = softClamp(velocity[idx] + drive, heightKnee, heightCap);
          height[idx] = softClamp(height[idx] + drive * 0.42, heightKnee, heightCap);
        }
      }
      markRegionActive(sc0 - 1, sc1 + 1, sr0 - 1, sr1 + 1);
    }

    const scanC0 = clamp(actC0 - 1, 0, cols - 1);
    const scanC1 = clamp(actC1 + 1, 0, cols - 1);
    const scanR0 = clamp(actR0 - 1, 0, rows - 1);
    const scanR1 = clamp(actR1 + 1, 0, rows - 1);
    if (scanC0 < dirtyC0) dirtyC0 = scanC0;
    if (scanC1 > dirtyC1) dirtyC1 = scanC1;
    if (scanR0 < dirtyR0) dirtyR0 = scanR0;
    if (scanR1 > dirtyR1) dirtyR1 = scanR1;

    let nextC0 = cols;
    let nextC1 = -1;
    let nextR0 = rows;
    let nextR1 = -1;
    let peakEnergy = 0;
    const zeroFloor = restThreshold * 0.25;

    for (let r = scanR0; r <= scanR1; r += 1) {
      const rowOff = r * cols;
      const rUp = r > 0 ? (r - 1) * cols : rowOff;
      const rDn = r < rows - 1 ? (r + 1) * cols : rowOff;

      for (let c = scanC0; c <= scanC1; c += 1) {
        const idx = rowOff + c;
        if (wallMask[idx] === 1) {
          velocity[idx] = 0;
          nextHeight[idx] = 0;
          continue;
        }

        const hC = height[idx];

        let hL = 0;
        if (c > 0) {
          if (wallMask[idx - 1] === 1) {
            const hOpp = c < cols - 1 && wallMask[idx + 1] === 0 ? height[idx + 1] : hC;
            hL = softClamp(
              hC * WALL_RESTITUTION + (hC - hOpp) * (0.48 * WALL_RESTITUTION),
              heightKnee,
              heightCap,
            );
          } else {
            hL = height[idx - 1];
          }
        }

        let hR = 0;
        if (c < cols - 1) {
          if (wallMask[idx + 1] === 1) {
            const hOpp = c > 0 && wallMask[idx - 1] === 0 ? height[idx - 1] : hC;
            hR = softClamp(
              hC * WALL_RESTITUTION + (hC - hOpp) * (0.48 * WALL_RESTITUTION),
              heightKnee,
              heightCap,
            );
          } else {
            hR = height[idx + 1];
          }
        }

        let hU = 0;
        if (r > 0) {
          if (wallMask[rUp + c] === 1) {
            const hOpp = r < rows - 1 && wallMask[rDn + c] === 0 ? height[rDn + c] : hC;
            hU = softClamp(
              hC * WALL_RESTITUTION + (hC - hOpp) * (0.48 * WALL_RESTITUTION),
              heightKnee,
              heightCap,
            );
          } else {
            hU = height[rUp + c];
          }
        } else if (reflectTop) {
          const hOpp = rows > 1 && wallMask[rDn + c] === 0 ? height[rDn + c] : hC;
          hU = softClamp(
            hC * WALL_RESTITUTION + (hC - hOpp) * (0.48 * WALL_RESTITUTION),
            heightKnee,
            heightCap,
          );
        }

        let hD = 0;
        if (r < rows - 1) {
          if (wallMask[rDn + c] === 1) {
            const hOpp = r > 0 && wallMask[rUp + c] === 0 ? height[rUp + c] : hC;
            hD = softClamp(
              hC * WALL_RESTITUTION + (hC - hOpp) * (0.48 * WALL_RESTITUTION),
              heightKnee,
              heightCap,
            );
          } else {
            hD = height[rDn + c];
          }
        }

        // Physical-pixel-isotropic 2D Laplacian
        const lap = (hL + hR - 2 * hC) * invW2 + (hU + hD - 2 * hC) * invH2;
        let v = (velocity[idx] + speedSquared[idx] * lap) * (1 - damping[idx]);
        let h = (hC + v) * decay;

        // Gentle sub-visual tail settling once wave energy falls below visible threshold
        if (Math.abs(h) < 0.018 && Math.abs(v) < 0.018) {
          h *= 0.972;
          v *= 0.972;
        }

        h = softClamp(h, heightKnee, heightCap);
        v = softClamp(v, heightKnee, heightCap);

        const absH = Math.abs(h);
        const absV = Math.abs(v);
        if (absH < zeroFloor && absV < zeroFloor) {
          h = 0;
          v = 0;
        } else {
          const e = absH > absV ? absH : absV;
          if (e > peakEnergy) peakEnergy = e;
          if (e >= restThreshold) {
            if (c < nextC0) nextC0 = c;
            if (c > nextC1) nextC1 = c;
            if (r < nextR0) nextR0 = r;
            if (r > nextR1) nextR1 = r;
          }
        }

        velocity[idx] = v;
        nextHeight[idx] = h;
      }
    }

    for (let r = scanR0; r <= scanR1; r += 1) {
      const rowOff = r * cols;
      for (let c = scanC0; c <= scanC1; c += 1) {
        height[rowOff + c] = nextHeight[rowOff + c];
      }
    }

    if (activeSources.length > 0) {
      for (let s = 0; s < activeSources.length; s += 1) {
        const src = activeSources[s];
        const sc = clamp(Math.round(src.col), 0, cols - 1);
        const sr = clamp(Math.round(src.row), 0, rows - 1);
        if (sc < nextC0) nextC0 = sc;
        if (sc > nextC1) nextC1 = sc;
        if (sr < nextR0) nextR0 = sr;
        if (sr > nextR1) nextR1 = sr;
      }
      actC0 = nextC0;
      actC1 = nextC1;
      actR0 = nextR0;
      actR1 = nextR1;
      moving = true;
    } else if (peakEnergy < restThreshold || nextC1 < nextC0 || nextR1 < nextR0) {
      actC0 = scanC0;
      actC1 = scanC1;
      actR0 = scanR0;
      actR1 = scanR1;
      clearActiveRegion();
    } else {
      actC0 = nextC0;
      actC1 = nextC1;
      actR0 = nextR0;
      actR1 = nextR1;
    }
  }

  function step(dt) {
    if (!moving) return;
    if (!Number.isFinite(dt) || dt <= 0) return;
    accumulator += Math.min(dt, MAX_DT);
    let count = 0;
    while (accumulator >= WAVE_STEP - 1e-9 && count < MAX_SUBSTEPS && moving) {
      substep();
      accumulator = Math.max(0, accumulator - WAVE_STEP);
      count += 1;
    }
  }

  function reset() {
    height.fill(0);
    nextHeight.fill(0);
    velocity.fill(0);
    activeSources.length = 0;
    actC0 = cols;
    actC1 = -1;
    actR0 = rows;
    actR1 = -1;
    dirtyC0 = cols;
    dirtyC1 = -1;
    dirtyR0 = rows;
    dirtyR1 = -1;
    moving = false;
    accumulator = 0;
  }

  function getActiveBounds() {
    return {
      c0: actC0,
      c1: actC1,
      r0: actR0,
      r1: actR1,
      empty: (!moving && activeSources.length === 0) || actC1 < actC0 || actR1 < actR0,
    };
  }

  return {
    cols,
    rows,
    cellWidth,
    cellHeight,
    addImpulse,
    addWake,
    setWallRects,
    getWallMask: () => wallMask,
    step,
    getActiveBounds,
    isMoving: () => moving || activeSources.length > 0,
    getHeight: () => height,
    getVelocity: () => velocity,
    getSpeedSquared: () => speedSquared,
    getDamping: () => damping,
    reset,
  };
}

/**
 * Pure calm-zone mask generator:
 * - Inside any protected rect (distance <= 0): 0.0 (strictly zero alpha)
 * - Within (0, featherPx): cubic smoothstep(0, featherPx, dist)
 * - Beyond featherPx: 1.0
 */
export function computeCalmMask(
  colsInput,
  rowsInput,
  cellWidth,
  cellHeight,
  canvasRect,
  protectedRects,
  featherPx = CALM_FEATHER_PX,
) {
  const cols = Math.max(1, Math.floor(colsInput || 1));
  const rows = Math.max(1, Math.floor(rowsInput || 1));
  const cw = Number.isFinite(cellWidth) && cellWidth > 0 ? cellWidth : DEFAULT_CELL_WIDTH;
  const ch = Number.isFinite(cellHeight) && cellHeight > 0 ? cellHeight : DEFAULT_CELL_HEIGHT;
  const feather = Number.isFinite(featherPx) ? Math.max(0, featherPx) : CALM_FEATHER_PX;
  const mask = new Float32Array(cols * rows);

  if (!Array.isArray(protectedRects) || protectedRects.length === 0) {
    mask.fill(1);
    return mask;
  }

  const cLeft = Number.isFinite(canvasRect?.left) ? canvasRect.left : 0;
  const cTop = Number.isFinite(canvasRect?.top) ? canvasRect.top : 0;
  const gridW = cols * cw;
  const gridH = rows * ch;

  // Normalize protected rectangles into canvas-local coordinates
  const localRects = [];
  for (let i = 0; i < protectedRects.length; i += 1) {
    const rect = protectedRects[i];
    if (!rect) continue;
    const rl = Number(rect.left) - cLeft;
    const rt = Number(rect.top) - cTop;
    const rr = (Number.isFinite(rect.right) ? Number(rect.right) : Number(rect.left) + Number(rect.width)) - cLeft;
    const rb = (Number.isFinite(rect.bottom) ? Number(rect.bottom) : Number(rect.top) + Number(rect.height)) - cTop;
    if (!Number.isFinite(rl) || !Number.isFinite(rt) || !Number.isFinite(rr) || !Number.isFinite(rb)) continue;
    if (rr <= rl || rb <= rt) continue;
    if (rr + feather < 0 || rl - feather > gridW || rb + feather < 0 || rt - feather > gridH) continue;
    localRects.push(rl, rt, rr, rb);
  }

  const rectStride = localRects.length;
  if (rectStride === 0) {
    mask.fill(1);
    return mask;
  }

  for (let r = 0; r < rows; r += 1) {
    const py = (r + 0.5) * ch;
    const rowOff = r * cols;
    for (let c = 0; c < cols; c += 1) {
      const px = (c + 0.5) * cw;
      let minDist = Infinity;

      for (let i = 0; i < rectStride; i += 4) {
        const rl = localRects[i];
        const rt = localRects[i + 1];
        const rr = localRects[i + 2];
        const rb = localRects[i + 3];
        const dx = px < rl ? rl - px : px > rr ? px - rr : 0;
        const dy = py < rt ? rt - py : py > rb ? py - rb : 0;
        if (dx === 0 && dy === 0) {
          minDist = 0;
          break;
        }
        const dist = Math.hypot(dx, dy);
        if (dist < minDist) minDist = dist;
      }

      if (minDist <= 0) {
        mask[rowOff + c] = 0;
      } else if (feather <= 0 || minDist >= feather) {
        mask[rowOff + c] = 1;
      } else {
        const t = minDist / feather;
        mask[rowOff + c] = t * t * (3 - 2 * t);
      }
    }
  }

  return mask;
}

/**
 * Pure composer-proximity mask generator:
 * - If !composerRect or invalid rect: all zeros
 * - Inside composerRect (dist <= 0): 0.0 (kept clean by calmMask)
 * - Closest band outside composerRect (0 < dist <= innerPx): 1.0 (pure solid square)
 * - Transition band (innerPx < dist < outerPx): 1 - smoothstep(innerPx, outerPx, dist)
 * - Beyond outerPx (dist >= outerPx): 0.0 (normal crisp ASCII glyphs)
 */
export function computeComposerProximityMask(
  colsInput,
  rowsInput,
  cellWidth,
  cellHeight,
  canvasRect,
  composerRect,
  innerPx = COMPOSER_SQUARE_INNER_PX,
  outerPx = COMPOSER_SQUARE_OUTER_PX,
) {
  const cols = Math.max(1, Math.floor(colsInput || 1));
  const rows = Math.max(1, Math.floor(rowsInput || 1));
  const cw = Number.isFinite(cellWidth) && cellWidth > 0 ? cellWidth : DEFAULT_CELL_WIDTH;
  const ch = Number.isFinite(cellHeight) && cellHeight > 0 ? cellHeight : DEFAULT_CELL_HEIGHT;
  const mask = new Float32Array(cols * rows);

  if (!composerRect) return mask;

  const cLeft = Number.isFinite(canvasRect?.left) ? canvasRect.left : 0;
  const cTop = Number.isFinite(canvasRect?.top) ? canvasRect.top : 0;
  const rl = Number(composerRect.left) - cLeft;
  const rt = Number(composerRect.top) - cTop;
  const rr = (Number.isFinite(composerRect.right) ? Number(composerRect.right) : Number(composerRect.left) + Number(composerRect.width)) - cLeft;
  const rb = (Number.isFinite(composerRect.bottom) ? Number(composerRect.bottom) : Number(composerRect.top) + Number(composerRect.height)) - cTop;
  if (!Number.isFinite(rl) || !Number.isFinite(rt) || !Number.isFinite(rr) || !Number.isFinite(rb)) {
    return mask;
  }
  if (rr <= rl || rb <= rt) return mask;

  const inner = Number.isFinite(innerPx) ? Math.max(0, innerPx) : COMPOSER_SQUARE_INNER_PX;
  const outer = Number.isFinite(outerPx) ? Math.max(inner, outerPx) : Math.max(inner, COMPOSER_SQUARE_OUTER_PX);
  const span = outer - inner;

  for (let r = 0; r < rows; r += 1) {
    const py = (r + 0.5) * ch;
    const rowOff = r * cols;
    for (let c = 0; c < cols; c += 1) {
      const px = (c + 0.5) * cw;
      const dx = px < rl ? rl - px : px > rr ? px - rr : 0;
      const dy = py < rt ? rt - py : py > rb ? py - rb : 0;
      if (dx === 0 && dy === 0) {
        mask[rowOff + c] = 0;
        continue;
      }
      const dist = Math.hypot(dx, dy);
      if (dist <= inner) {
        mask[rowOff + c] = 1;
      } else if (span <= 0 || dist >= outer) {
        mask[rowOff + c] = 0;
      } else {
        const t = (dist - inner) / span;
        mask[rowOff + c] = 1 - t * t * (3 - 2 * t);
      }
    }
  }

  return mask;
}

/**
 * Pure organic domain-warped 2D fBm depth/shading field for ambient characters at rest:
 * - Uses physical-aspect isotropic coordinates (7x15 cell ratio) so clusters form natural clouds
 *   rather than vertically stretched columns, with a soft center-stage clearance vignette.
 * - ~86-92% of cells fall in dead-zone voids (`0.0`, completely invisible at rest).
 * - Remaining ~8-14% cells transition with a wide cubic-Hermite + ease-in gradient from ultra-faint
 *   outer mist (`0.01..0.15`) through mid-tones (`0.20..0.50`) to compact focal cores (`> 0.55`).
 */
export function computeAmbientDepthField(colsInput, rowsInput, seed = 7331) {
  const cols = Math.max(1, Math.floor(colsInput || 1));
  const rows = Math.max(1, Math.floor(rowsInput || 1));
  const s = Number.isFinite(seed) ? Math.floor(seed) : 7331;
  const field = new Float32Array(cols * rows);

  for (let r = 0; r < rows; r += 1) {
    const rowOff = r * cols;
    const v = (r + 0.5) / Math.max(1, rows);
    const isoY = r * 1.0;
    for (let c = 0; c < cols; c += 1) {
      const u = (c + 0.5) / Math.max(1, cols);
      // Physical-aspect isotropic X coordinate (7px width / 15px height ≈ 0.47)
      const isoX = c * 0.47;

      // 2-stage isotropic domain warp
      const wx =
        isoX +
        (valueNoise2D(isoX / 12.5, isoY / 12.5, s + 101) - 0.5) * 9.0 +
        (valueNoise2D(isoX / 6.2, isoY / 6.2, s + 211) - 0.5) * 4.0;
      const wy =
        isoY +
        (valueNoise2D(isoX / 12.5, isoY / 12.5, s + 307) - 0.5) * 9.0 +
        (valueNoise2D(isoX / 6.2, isoY / 6.2, s + 409) - 0.5) * 4.0;

      const n1 = valueNoise2D(wx / 13.5, wy / 13.5, s + 503);
      const n2 = valueNoise2D(wx / 6.8, wy / 6.8, s + 607);
      const n3 = valueNoise2D(wx / 3.4, wy / 3.4, s + 709);
      let raw = n1 * 0.55 + n2 * 0.30 + n3 * 0.15;

      // Gentle upper-center hero stage vignette so a heavy blob never sits directly on the hero title
      const dHeroSq = Math.pow((u - 0.5) / 0.25, 2) + Math.pow((v - 0.27) / 0.18, 2);
      const heroClearance = 1 - 0.10 * Math.exp(-dHeroSq);
      raw *= heroClearance;

      // Dead-zone void threshold: ~88-90% of canvas is 0 (clean void), ~10-12% forms graduated organic clouds
      if (raw < 0.592) {
        field[rowOff + c] = 0;
      } else {
        const lin = clamp((raw - 0.592) / 0.115, 0, 1);
        const smooth = lin * lin * (3 - 2 * lin);
        const graded = Math.pow(smooth, 1.48);
        const micro = 0.92 + 0.08 * hash2D(c, r, s + 911);
        field[rowOff + c] = clamp(graded * micro, 0, 1);
      }
    }
  }

  return field;
}

// ============================================================================
// WebGL2 Shaders
// ============================================================================

const RIPPLE_VS = `#version 300 es
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = vec2(pos.x * 0.5 + 0.5, 0.5 - pos.y * 0.5);
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const RIPPLE_FS = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uAtlas;
uniform sampler2D uCells;
uniform sampler2D uCalm;
uniform vec2 uGrid;
uniform vec2 uRes;
uniform float uGlyphCount;
uniform vec3 uInkColor;
uniform vec3 uWaveColor;
uniform vec3 uAccentA;
uniform vec3 uAccentB;
uniform vec4 uNeb0;
uniform vec4 uNeb1;
uniform vec4 uNeb2;
uniform vec4 uAura;
uniform float uTime;
uniform float uIntensity;
uniform float uIsDark;

vec3 spectrumColor(float h) {
  vec3 c = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return mix(c, vec3(1.0), 0.12);
}

float nebLobe(vec2 uv, vec4 lobe, float aspect) {
  vec2 d = (uv - lobe.xy) * vec2(aspect, 1.0);
  float r = max(0.05, lobe.z);
  return exp(-dot(d, d) / (r * r)) * lobe.w;
}

void main() {
  if (uIntensity <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }

  // Sample grid cell state & packed (calm, nearComposer) mask from uCalm
  vec2 cellCoord = vUv * uGrid;
  vec2 cellId = clamp(floor(cellCoord), vec2(0.0), max(vec2(0.0), uGrid - vec2(1.0)));
  vec2 localUv = fract(cellCoord);

  vec2 maskData = texelFetch(uCalm, ivec2(cellId), 0).rg;
  float calm = maskData.r;
  float nearComposer = maskData.g;
  if (calm <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }

  float aspect = uRes.x / max(1.0, uRes.y);

  vec2 cellSampleUv = (cellId + 0.5) / uGrid;
  vec4 cell = texture(uCells, cellSampleUv);

  float glyphIdx = floor(cell.r * 255.0 + 0.5);
  float cellAlpha = cell.g;
  float crest = cell.b;
  float packedA = floor(cell.a * 255.0 + 0.5);
  float prismInt = floor(packedA / 32.0) / 7.0;
  float hue = mod(packedA, 32.0) / 31.0;

  // Sample crisp glyph mask from atlas
  vec2 atlasUv = vec2((glyphIdx + clamp(localUv.x, 0.02, 0.98)) / max(1.0, uGlyphCount), clamp(localUv.y, 0.02, 0.98));
  float glyphMask = texture(uAtlas, atlasUv).a;

  // Crisp slightly-rounded square SDF in physical CSS pixels (~5.5x5.8px centered in 7x15 cell)
  vec2 cellPxSize = uRes / max(vec2(1.0), uGrid);
  vec2 cellOffsetPx = (localUv - 0.5) * cellPxSize;
  vec2 halfBox = vec2(min(cellPxSize.x * 0.39, 2.8), min(cellPxSize.y * 0.20, 3.0));
  float cornerR = min(1.1, min(halfBox.x, halfBox.y) * 0.45);
  vec2 q = abs(cellOffsetPx) - (halfBox - vec2(cornerR));
  float boxSdf = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - cornerR;
  float squareMask = 1.0 - smoothstep(-0.4, 0.45, boxSdf);

  // Gradually morph ASCII glyphs into solid colored squares near the composer
  float morph = smoothstep(0.12, 0.82, nearComposer);
  float shapeMask = mix(glyphMask, squareMask, morph);

  // Only existing sparse ambient glyphs or active wave crests light up (zero forced rectangular block wall!)
  float effectiveCellAlpha = cellAlpha > 0.001 ? cellAlpha * (1.0 + morph * 0.15) : 0.0;

  // Three gently drifting nebula lobes
  float n0 = nebLobe(vUv, uNeb0, aspect);
  float n1 = nebLobe(vUv, uNeb1, aspect);
  float n2 = nebLobe(vUv, uNeb2, aspect);

  // Near-field polar cursor spectrum aura in true CSS pixel space (100% circular on every viewport)
  vec2 fragPx = vec2(vUv.x * uRes.x, vUv.y * uRes.y);
  vec2 cursorPx = uAura.xy * uRes;
  vec2 cursorDeltaPx = fragPx - cursorPx;
  float auraRadiusPx = max(12.0, uAura.z);
  float cursorDist = length(cursorDeltaPx) / auraRadiusPx;
  float auraFalloff = exp(-(cursorDist * cursorDist)) * uAura.w;
  float polarAngle = atan(cursorDeltaPx.y, cursorDeltaPx.x) / 6.2831853 + 0.5;
  vec3 polarPrism = mix(
    mix(uAccentA, uAccentB, 0.5 + 0.5 * sin(polarAngle * 6.2831853 + uTime * 0.4)),
    spectrumColor(fract(polarAngle + uTime * 0.03)),
    0.42
  );

  // Cell glyph color
  vec3 prismTint = mix(uAccentA, spectrumColor(hue), 0.58);
  vec3 glyphRgb = mix(uInkColor, uWaveColor, clamp(crest * 1.15, 0.0, 1.0));
  glyphRgb = mix(glyphRgb, prismTint, clamp(prismInt * 0.72 + auraFalloff * 0.35, 0.0, 0.85));

  // Harmonious solid square color from palette/accent spectrum
  float blockHue = fract(cellId.x * 0.018 + cellId.y * 0.029 + hue * 0.35 + uTime * 0.02);
  vec3 prismBase = mix(uAccentA, uAccentB, 0.5 + 0.5 * sin(cellId.x * 0.09 + cellId.y * 0.13 + uTime * 0.25));
  vec3 prismSpec = mix(prismBase, spectrumColor(blockHue), 0.28 + crest * 0.32);

  vec3 nebColor = (uWaveColor * n0 + uAccentA * n1 + uAccentB * n2) / max(0.0001, n0 + n1 + n2);
  float nebStrength = clamp(n0 + n1 + n2, 0.0, 1.0);

  vec3 outRgb;
  float outAlpha;
  float calmSmooth = min(calm, texture(uCalm, vUv).r);

  if (uIsDark > 0.5) {
    // Dark mode: luminous ambient nebula + crisp glowing ripple glyphs / obsidian-prism blocks, strictly masked by calm zone
    float gAlpha = shapeMask * effectiveCellAlpha * (0.85 + crest * 0.55 + auraFalloff * 0.25) * uIntensity;
    float bgAlpha = (nebStrength * 0.085 + auraFalloff * 0.065) * uIntensity * calmSmooth;
    vec3 bgRgb = mix(nebColor, polarPrism, clamp(auraFalloff * 0.85, 0.0, 1.0));
    outAlpha = clamp(bgAlpha + gAlpha * (1.0 - bgAlpha * 0.5), 0.0, 0.92);
    vec3 boostedGlyph = glyphRgb * (1.0 + crest * 0.35 + prismInt * 0.25);
    vec3 squareColor = mix(uWaveColor, prismSpec, 0.68) * (1.02 + crest * 0.32);
    vec3 cellRgb = mix(boostedGlyph, squareColor, morph * 0.85);
    outRgb = (bgRgb * bgAlpha + cellRgb * gAlpha) / max(0.0001, outAlpha);
  } else {
    // Light mode: crisp ink darkening/tinting + soft pastel-prism blocks, strictly masked by calm zone
    float gAlpha = shapeMask * effectiveCellAlpha * (0.78 + crest * 0.42 + auraFalloff * 0.18) * uIntensity;
    float bgAlpha = (nebStrength * 0.042 + auraFalloff * 0.028) * uIntensity * calmSmooth;
    vec3 deepGlyph = mix(uInkColor * 0.88, glyphRgb * 0.78, clamp(crest * 0.85 + prismInt * 0.55, 0.0, 0.85));
    vec3 squareColor = mix(mix(uWaveColor, prismSpec, 0.62), vec3(0.45, 0.54, 0.72), 0.18);
    vec3 cellRgb = mix(deepGlyph, squareColor, morph * 0.85);
    vec3 softWash = mix(nebColor * 0.75, polarPrism * 0.72, clamp(auraFalloff * 0.75, 0.0, 1.0));
    outAlpha = clamp(bgAlpha + gAlpha, 0.0, 0.68);
    outRgb = (softWash * bgAlpha + cellRgb * gAlpha) / max(0.0001, outAlpha);
  }

  outAlpha *= step(0.001, calm);
  fragColor = vec4(outRgb * outAlpha, outAlpha);
}
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function buildGlyphAtlas(doc) {
  const tileW = 16;
  const tileH = 32;
  const atlas = doc.createElement('canvas');
  atlas.width = GLYPHS.length * tileW;
  atlas.height = tileH;
  const ctx = atlas.getContext?.('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, atlas.width, atlas.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 18px "JetBrains Mono", "Cascadia Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < GLYPHS.length; i += 1) {
    ctx.fillText(GLYPHS[i], i * tileW + tileW * 0.5, tileH * 0.54);
  }
  return atlas;
}

function detectSidebarLayout(doc, win) {
  const vw = Math.max(1, win?.innerWidth || 1280);
  const vh = Math.max(1, win?.innerHeight || 800);
  let sidebarEl = null;
  let sidebarWidth = 0;
  let topBarHeight = 0;

  if (doc && typeof doc.querySelectorAll === 'function') {
    const candidates = doc.querySelectorAll(SIDEBAR_SELECTOR);
    for (const el of candidates) {
      if (!el || typeof el.getBoundingClientRect !== 'function') continue;
      const rect = el.getBoundingClientRect();
      if (rect && rect.left <= 12 && rect.width >= 48 && rect.width < vw * 0.55 && rect.height >= vh * 0.4) {
        if (rect.width > sidebarWidth) {
          sidebarWidth = rect.width;
          sidebarEl = el;
        }
        if (Number.isFinite(rect.top) && rect.top > 0 && rect.top <= 72 && rect.top > topBarHeight) {
          topBarHeight = rect.top;
        }
      }
    }

    const topbars = doc.querySelectorAll(TOPBAR_SELECTOR);
    for (const el of topbars) {
      if (!el || typeof el.getBoundingClientRect !== 'function') continue;
      const rect = el.getBoundingClientRect();
      if (rect && rect.top <= 8 && rect.height >= 16 && rect.height <= 72 && rect.width >= vw * 0.45) {
        const bottom = Number.isFinite(rect.bottom) ? rect.bottom : rect.top + rect.height;
        if (bottom > topBarHeight) {
          topBarHeight = bottom;
        }
      }
    }
  }

  if (doc && typeof doc.querySelector === 'function') {
    const mainEl = doc.querySelector(MAIN_WORKSPACE_SELECTOR);
    if (mainEl && typeof mainEl.getBoundingClientRect === 'function') {
      const mainRect = mainEl.getBoundingClientRect();
      if (mainRect) {
        if (Number.isFinite(mainRect.left) && mainRect.left > 0 && mainRect.left < vw * 0.65) {
          if (mainRect.left > sidebarWidth) {
            sidebarWidth = mainRect.left;
            if (!sidebarEl) sidebarEl = mainEl;
          }
        }
        if (
          Number.isFinite(mainRect.top) &&
          mainRect.top > 0 &&
          mainRect.top <= 72 &&
          mainRect.height >= vh * 0.4 &&
          mainRect.top > topBarHeight
        ) {
          topBarHeight = mainRect.top;
        }
      }
    }
  }

  return {
    sidebarEl,
    sidebarWidth: Math.round(sidebarWidth),
    topBarHeight: Math.round(topBarHeight),
    vw,
    vh,
  };
}

/**
 * Mounts the Character Ripple Matrix + Drifting Nebula engine behind the main workspace.
 */
export function mountRippleMatrix(configStore, opts = {}) {
  const doc = 'doc' in opts ? opts.doc : (typeof document !== 'undefined' ? document : null);
  const win = 'win' in opts ? opts.win : (typeof window !== 'undefined' ? window : null);
  const container = opts.container ?? null;
  const cellWidth = Number.isFinite(opts.cellWidth) ? opts.cellWidth : DEFAULT_CELL_WIDTH;
  const cellHeight = Number.isFinite(opts.cellHeight) ? opts.cellHeight : DEFAULT_CELL_HEIGHT;
  const idleSleepMs = Number.isFinite(opts.idleSleepMs) ? opts.idleSleepMs : 1200;

  if (!doc || !win) {
    return {
      update() {},
      triggerBurst() {},
      dispose() {},
      getStats() {
        return { active: false, sleeping: true, backend: 'none', fps: 0, hiddenByPluginView: false };
      },
    };
  }

  const getNow = () => (win.performance?.now ? win.performance.now() : Date.now());
  const reqRaf = (cb) => (typeof win.requestAnimationFrame === 'function' ? win.requestAnimationFrame(cb) : 0);
  const cancelRaf = (id) => {
    if (id && typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(id);
  };
  const setTimer = (cb, ms) => (typeof win.setInterval === 'function' ? win.setInterval(cb, ms) : setInterval(cb, ms));
  const clearTimer = (id) => {
    if (id === null || id === undefined) return;
    if (typeof win.clearInterval === 'function') {
      win.clearInterval(id);
    } else {
      clearInterval(id);
    }
  };

  let disposed = false;
  let sleeping = true;
  let rafId = 0;
  let lastFrameMs = getNow();
  let lastActivityMs = getNow();
  let smoothedFps = 0;
  let elapsedSec = 0;
  let backend = 'none';
  let pausedByVisibility = Boolean(doc.hidden);
  let hiddenByPluginView = syncNonChatViewAttribute(doc, win);

  let canvasLeft = 0;
  let canvasTop = 0;
  let cssWidth = 1;
  let cssHeight = 1;
  let dpr = 1;

  function initCalmTexData(count) {
    const buf = new Uint8Array(count * 4);
    for (let i = 0; i < count; i += 1) {
      const o = i * 4;
      buf[o] = 255;
      buf[o + 1] = 0;
      buf[o + 2] = 0;
      buf[o + 3] = 255;
    }
    return buf;
  }

  let field = createWaveField(16, 12, { cellWidth, cellHeight });
  let cellData = new Uint8Array(field.cols * field.rows * 4);
  let ambientGlyphSeeds = new Uint8Array(field.cols * field.rows);
  let ambientDepthMap = computeAmbientDepthField(field.cols, field.rows, 7331);
  let calmMask = new Float32Array(field.cols * field.rows);
  calmMask.fill(1);
  let composerProximityMask = new Float32Array(field.cols * field.rows);
  let calmTexData = initCalmTexData(field.cols * field.rows);
  let calmTexDirty = true;
  let protectedRects = [];
  let composerRect = null;
  let densePage = false;
  let calmDirty = true;
  let lastCalmScanMs = -Infinity;
  let composerPulseTimer = null;
  let composerPulseSeq = 0;

  // Pointer state in canvas-local pixels
  let cursorX = -9999;
  let cursorY = -9999;
  let cursorInside = false;
  let cursorInProtected = false;
  let hoverAura = 0;
  let clickGlow = 0;
  let prevPointerX = null;
  let prevPointerY = null;
  let prevPointerMs = 0;

  // Create canvas
  function createLayerCanvas() {
    const el = doc.createElement('canvas');
    el.setAttribute?.('data-dsh-prism-layer', 'ripple-matrix');
    el.style.pointerEvents = 'none';
    el.style.zIndex = '0';
    if (container) {
      el.style.position = 'absolute';
      el.style.top = '0';
      el.style.left = '0';
      el.style.width = '100%';
      el.style.height = '100%';
      container.appendChild(el);
    } else {
      el.style.position = 'fixed';
      el.style.top = '0';
      el.style.left = '0px';
      el.style.width = '100vw';
      el.style.height = '100vh';
      (doc.body || doc.documentElement).appendChild(el);
    }
    return el;
  }

  let canvas = createLayerCanvas();

  // WebGL2 & 2D state
  let gl = null;
  let glProgram = null;
  let glVao = null;
  let glAtlasTex = null;
  let glCellsTex = null;
  let glCalmTex = null;
  let glUniforms = null;
  let ctx2d = null;

  function initWebGL2() {
    try {
      const ctx = canvas.getContext?.('webgl2', {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        powerPreference: 'low-power',
      });
      if (!ctx) return false;
      const prog = createProgram(ctx, RIPPLE_VS, RIPPLE_FS);
      if (!prog) return false;

      const atlasCanvas = buildGlyphAtlas(doc);
      if (!atlasCanvas) {
        ctx.deleteProgram(prog);
        return false;
      }

      const vao = ctx.createVertexArray();
      const atlasTex = ctx.createTexture();
      ctx.bindTexture(ctx.TEXTURE_2D, atlasTex);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
      ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, ctx.RGBA, ctx.UNSIGNED_BYTE, atlasCanvas);

      const cellsTex = ctx.createTexture();
      ctx.bindTexture(ctx.TEXTURE_2D, cellsTex);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.NEAREST);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.NEAREST);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);

      const calmTex = ctx.createTexture();
      ctx.bindTexture(ctx.TEXTURE_2D, calmTex);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);

      gl = ctx;
      glProgram = prog;
      glVao = vao;
      glAtlasTex = atlasTex;
      glCellsTex = cellsTex;
      glCalmTex = calmTex;
      calmTexDirty = true;
      glUniforms = {
        uAtlas: ctx.getUniformLocation(prog, 'uAtlas'),
        uCells: ctx.getUniformLocation(prog, 'uCells'),
        uCalm: ctx.getUniformLocation(prog, 'uCalm'),
        uGrid: ctx.getUniformLocation(prog, 'uGrid'),
        uRes: ctx.getUniformLocation(prog, 'uRes'),
        uGlyphCount: ctx.getUniformLocation(prog, 'uGlyphCount'),
        uInkColor: ctx.getUniformLocation(prog, 'uInkColor'),
        uWaveColor: ctx.getUniformLocation(prog, 'uWaveColor'),
        uAccentA: ctx.getUniformLocation(prog, 'uAccentA'),
        uAccentB: ctx.getUniformLocation(prog, 'uAccentB'),
        uNeb0: ctx.getUniformLocation(prog, 'uNeb0'),
        uNeb1: ctx.getUniformLocation(prog, 'uNeb1'),
        uNeb2: ctx.getUniformLocation(prog, 'uNeb2'),
        uAura: ctx.getUniformLocation(prog, 'uAura'),
        uTime: ctx.getUniformLocation(prog, 'uTime'),
        uIntensity: ctx.getUniformLocation(prog, 'uIntensity'),
        uIsDark: ctx.getUniformLocation(prog, 'uIsDark'),
      };
      backend = 'webgl2';
      return true;
    } catch {
      return false;
    }
  }

  function init2D() {
    try {
      const ctx = canvas.getContext?.('2d');
      if (!ctx) return false;
      ctx2d = ctx;
      backend = '2d';
      return true;
    } catch {
      return false;
    }
  }

  function destroyWebGL2() {
    if (!gl) return;
    try {
      if (glAtlasTex) gl.deleteTexture(glAtlasTex);
      if (glCellsTex) gl.deleteTexture(glCellsTex);
      if (glCalmTex) gl.deleteTexture(glCalmTex);
      if (glVao) gl.deleteVertexArray(glVao);
      if (glProgram) gl.deleteProgram(glProgram);
    } catch {
      // Ignore context loss teardown errors
    }
    gl = null;
    glProgram = null;
    glVao = null;
    glAtlasTex = null;
    glCellsTex = null;
    glCalmTex = null;
    glUniforms = null;
  }

  if (!initWebGL2()) {
    init2D();
  }

  function rebuildGrid(width, heightPx) {
    const cols = clamp(Math.floor(width / cellWidth), 12, 320);
    const rows = clamp(Math.floor(heightPx / cellHeight), 8, 180);
    if (field.cols === cols && field.rows === rows) return;

    field = createWaveField(cols, rows, { cellWidth, cellHeight });
    cellData = new Uint8Array(cols * rows * 4);
    ambientGlyphSeeds = new Uint8Array(cols * rows);
    ambientDepthMap = computeAmbientDepthField(cols, rows, 7331);
    calmMask = new Float32Array(cols * rows);
    calmMask.fill(1);
    composerProximityMask = new Float32Array(cols * rows);
    calmTexData = initCalmTexData(cols * rows);
    calmTexDirty = true;
    calmDirty = true;

    for (let r = 0; r < rows; r += 1) {
      const rowOff = r * cols;
      for (let c = 0; c < cols; c += 1) {
        const idx = rowOff + c;
        const depth = ambientDepthMap[idx];
        const h = hash2D(c, r, 9137);
        // Graduated depth-modulated character distribution:
        // - Void regions (depth <= 0.012): 255 (completely invisible)
        // - Outer gradient mist (depth < 0.22): sparse, ultra-light dot glyphs ('·', '.')
        // - Mid transition zone (0.22 <= depth < 0.48): moderate density, light punctuation ('·', '.', ':', '+', '-')
        // - Inner focal core (depth >= 0.48): cohesive structured characters
        if (depth <= 0.012 || h > 0.34 + depth * 0.64) {
          ambientGlyphSeeds[idx] = 255;
        } else if (depth < 0.22) {
          ambientGlyphSeeds[idx] = Math.floor(hash2D(c, r, 5471) * 2);
        } else if (depth < 0.48) {
          ambientGlyphSeeds[idx] = Math.floor(hash2D(c, r, 5471) * 5);
        } else {
          const maxPool = Math.min(14, Math.max(5, Math.floor(4 + depth * 10)));
          ambientGlyphSeeds[idx] = Math.floor(hash2D(c, r, 5471) * maxPool);
        }
      }
    }
    if (gl && glCellsTex) {
      gl.bindTexture(gl.TEXTURE_2D, glCellsTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, cellData);
    }
  }

  function isElementVisibleInCanvas(el) {
    if (!el || el === canvas || typeof el.getBoundingClientRect !== 'function') return null;
    const tag = el.tagName ? el.tagName.toUpperCase() : '';
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEMPLATE' || tag === 'CANVAS') {
      return null;
    }
    if (el.hasAttribute?.('data-dsh-prism-layer') || el.closest?.('[data-dsh-prism-layer]')) {
      return null;
    }
    if (typeof win.getComputedStyle === 'function') {
      const cs = win.getComputedStyle(el);
      if (cs) {
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return null;
        const op = parseFloat(cs.opacity);
        if (Number.isFinite(op) && op <= 0.01) return null;
      }
    }
    // Opacity is not inherited through getComputedStyle: descendants of a
    // closed opacity:0 overlay (e.g. another plugin's hidden menu containing
    // switches) still report opacity: 1 and keep a non-zero rect. Use the
    // browser's ancestor-aware check so hidden nodes do not make the hero
    // page look dense and carve a huge calm-zone hull out of the ripple field.
    let nativeVisibilityChecked = false;
    if (typeof el.checkVisibility === 'function') {
      try {
        nativeVisibilityChecked = true;
        if (
          !el.checkVisibility({
            checkOpacity: true,
            checkVisibilityCSS: true,
            opacityProperty: true,
            visibilityProperty: true,
          })
        ) {
          return null;
        }
      } catch {
        nativeVisibilityChecked = false;
      }
    }
    if (!nativeVisibilityChecked) {
      let ancestor = el.parentNode;
      while (ancestor && ancestor !== doc.body && ancestor !== doc.documentElement) {
        if (typeof win.getComputedStyle === 'function') {
          const acs = win.getComputedStyle(ancestor);
          if (acs) {
            if (acs.display === 'none' || acs.visibility === 'hidden' || acs.visibility === 'collapse') {
              return null;
            }
            const aop = parseFloat(acs.opacity);
            if (Number.isFinite(aop) && aop <= 0.01) return null;
          }
        }
        ancestor = ancestor.parentNode;
      }
    }
    const rect = el.getBoundingClientRect();
    if (!rect || rect.width < 2 || rect.height < 2) return null;
    const right = Number.isFinite(rect.right) ? rect.right : rect.left + rect.width;
    const bottom = Number.isFinite(rect.bottom) ? rect.bottom : rect.top + rect.height;
    if (
      right <= canvasLeft ||
      rect.left >= canvasLeft + cssWidth ||
      bottom <= canvasTop ||
      rect.top >= canvasTop + cssHeight
    ) {
      return null;
    }
    return {
      left: rect.left,
      top: rect.top,
      right,
      bottom,
      width: right - rect.left,
      height: bottom - rect.top,
    };
  }

  function isFullCanvasWrapper(rect) {
    return rect.width > cssWidth * 0.92 && rect.height > cssHeight * 0.85;
  }

  function isInsideSidebar(el, rect) {
    return Boolean(el.closest?.(SIDEBAR_SELECTOR)) && rect.right <= canvasLeft + 6;
  }

  function pushPaddedRect(list, rect, pad) {
    list.push({
      left: rect.left - pad,
      top: rect.top - pad,
      right: rect.right + pad,
      bottom: rect.bottom + pad,
    });
  }

  function containsHeroPhrase(el) {
    if (!el) return false;
    return String(el.textContent || '').includes(HERO_PHRASE);
  }

  function hasDescendantComposerCard(el) {
    if (!el) return false;
    if (typeof el.querySelector === 'function') {
      try {
        if (el.querySelector('[data-composer-card], [data-composer-box], .dsh-composer')) {
          return true;
        }
      } catch {
        // Fallback to manual walk
      }
    }
    const stack = Array.isArray(el.children) ? [...el.children] : Array.from(el.children || []);
    while (stack.length > 0) {
      const cur = stack.pop();
      if (!cur) continue;
      if (
        cur.hasAttribute?.('data-composer-card') ||
        cur.hasAttribute?.('data-composer-box') ||
        cur.classList?.contains?.('dsh-composer')
      ) {
        return true;
      }
      if (cur.children) {
        for (const child of Array.from(cur.children)) stack.push(child);
      }
    }
    return false;
  }

  function findComposerCardRect(inputEl, inputRect) {
    let best = inputRect;
    let cur = inputEl.parentNode;
    for (let depth = 0; depth < 4 && cur; depth += 1) {
      if (cur === doc.body || cur === doc.documentElement) break;
      if (containsHeroPhrase(cur)) break;
      if (typeof cur.getBoundingClientRect !== 'function') break;
      const r = cur.getBoundingClientRect();
      if (!r || r.width < 2 || r.height < 2) break;
      const right = Number.isFinite(r.right) ? r.right : r.left + r.width;
      const bottom = Number.isFinite(r.bottom) ? r.bottom : r.top + r.height;
      const w = right - r.left;
      const h = bottom - r.top;
      if (w > cssWidth * 0.92 || h > cssHeight * 0.55) break;
      const norm = { left: r.left, top: r.top, right, bottom, width: w, height: h };
      if (
        cur.hasAttribute?.('data-composer-card') ||
        cur.hasAttribute?.('data-composer-box') ||
        cur.classList?.contains?.('dsh-composer')
      ) {
        best = norm;
        break;
      }
      if (
        cur.matches?.('[data-composer-seat], [data-dsh-prism-composer-dock], form') &&
        !hasDescendantComposerCard(cur)
      ) {
        best = norm;
        break;
      }
      if (h >= 40 && typeof win.getComputedStyle === 'function') {
        const cs = win.getComputedStyle(cur);
        const radius = parseFloat(cs?.borderTopLeftRadius || '0');
        const bg = cs?.backgroundColor || '';
        const hasBg = bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)';
        if (radius >= 6 || hasBg) {
          best = norm;
        }
      }
      cur = cur.parentNode;
    }
    return best;
  }

  function findCompactBlockRect(el, elRect) {
    const tag = el.tagName ? el.tagName.toUpperCase() : '';
    if (tag !== 'SPAN' && tag !== 'LABEL' && tag !== 'A') return elRect;
    let best = elRect;
    let cur = el.parentNode;
    for (let depth = 0; depth < 2 && cur; depth += 1) {
      if (cur === doc.body || cur === doc.documentElement) break;
      if (typeof cur.getBoundingClientRect !== 'function') break;
      const r = cur.getBoundingClientRect();
      if (!r || r.width < 2 || r.height < 2) break;
      const right = Number.isFinite(r.right) ? r.right : r.left + r.width;
      const bottom = Number.isFinite(r.bottom) ? r.bottom : r.top + r.height;
      const w = right - r.left;
      const h = bottom - r.top;
      if (w <= cssWidth * 0.78 && h <= 140) {
        best = { left: r.left, top: r.top, right, bottom, width: w, height: h };
        if (cur.matches?.('button, a, h1, h2, h3, h4, p, li, [data-hero]')) break;
      }
      cur = cur.parentNode;
    }
    return best;
  }

  function pruneContainedRects(rects) {
    if (rects.length <= 1) return rects;
    const kept = [];
    for (let i = 0; i < rects.length; i += 1) {
      const a = rects[i];
      let contained = false;
      for (let j = 0; j < rects.length; j += 1) {
        if (i === j) continue;
        const b = rects[j];
        if (b.left <= a.left && b.top <= a.top && b.right >= a.right && b.bottom >= a.bottom) {
          if (
            b.left < a.left ||
            b.top < a.top ||
            b.right > a.right ||
            b.bottom > a.bottom ||
            j < i
          ) {
            contained = true;
            break;
          }
        }
      }
      if (!contained) kept.push(a);
    }
    return kept;
  }

  function collectProtectedZones() {
    if (!doc || typeof doc.querySelectorAll !== 'function') {
      return { rects: [], composerRect: null, composerEl: null, heroRect: null, isDensePage: false };
    }
    const rects = [];
    let detectedComposerRect = null;
    let detectedComposerEl = null;
    let detectedComposerPriority = 0;
    let detectedHeroRect = null;

    function considerComposerCandidate(rect, priority, el = null) {
      if (!rect || isFullCanvasWrapper(rect)) return;
      if (rect.width < 40 || rect.height < 16 || rect.height > cssHeight * 0.65) return;
      if (
        priority > detectedComposerPriority ||
        (priority === detectedComposerPriority &&
          detectedComposerRect &&
          rect.width * rect.height > detectedComposerRect.width * detectedComposerRect.height)
      ) {
        detectedComposerRect = rect;
        detectedComposerEl = el;
        detectedComposerPriority = priority;
      }
    }

    // 0. Always protect any visible sidebar, sidebar drawer, or top status/titlebar overlapping the canvas
    const sidebarNodes = doc.querySelectorAll(SIDEBAR_SELECTOR);
    for (const el of sidebarNodes) {
      const rect = isElementVisibleInCanvas(el);
      if (!rect) continue;
      pushPaddedRect(rects, rect, 16);
    }

    const topbarNodes = doc.querySelectorAll(TOPBAR_SELECTOR);
    for (const el of topbarNodes) {
      const rect = isElementVisibleInCanvas(el);
      if (!rect || rect.top > canvasTop + 16 || rect.height > 80) continue;
      pushPaddedRect(rects, rect, 2);
    }

    // 1. Always protect inner composer cards, seats, docks, forms, textareas, and contenteditable cards (pad = -1 strictly interior)
    const composerNodes = doc.querySelectorAll(
      '[data-composer-card], [data-composer-box], .dsh-composer, [data-composer-seat], [data-dsh-prism-composer-dock], form, textarea, [contenteditable="true"]',
    );
    for (const el of composerNodes) {
      const rect = isElementVisibleInCanvas(el);
      if (!rect || isInsideSidebar(el, rect)) continue;
      const tag = el.tagName ? el.tagName.toUpperCase() : '';
      const hasHero = containsHeroPhrase(el);
      const hasInnerCard = hasDescendantComposerCard(el);
      if (
        el.hasAttribute?.('data-composer-card') ||
        el.hasAttribute?.('data-composer-box') ||
        el.classList?.contains?.('dsh-composer')
      ) {
        if (!hasHero) {
          pushPaddedRect(rects, rect, -1);
          considerComposerCandidate(rect, 4, el);
        }
      } else if (tag === 'TEXTAREA' || el.getAttribute?.('contenteditable') === 'true') {
        const cardRect = findComposerCardRect(el, rect);
        pushPaddedRect(rects, cardRect, -1);
        const cardEl = el.closest?.('[data-composer-card], [data-composer-box], .dsh-composer') || el;
        considerComposerCandidate(cardRect, 2, cardEl);
      } else if (
        el.hasAttribute?.('data-composer-seat') ||
        el.hasAttribute?.('data-dsh-prism-composer-dock')
      ) {
        if (!hasHero && !hasInnerCard) {
          pushPaddedRect(rects, rect, -1);
          considerComposerCandidate(rect, 3, el);
        }
      } else if (tag === 'FORM' && rect.height <= cssHeight * 0.65 && !hasHero) {
        pushPaddedRect(rects, rect, -1);
        if (el.querySelector?.('textarea, [contenteditable="true"]')) {
          considerComposerCandidate(rect, 1, el);
        }
      }
    }

    // 2. Floating popovers, menus, dialogs, and Prism's own widgets (+18px / +22px for modals)
    const floatingNodes = doc.querySelectorAll(
      '[role="menu"], [role="listbox"], [role="dialog"], [aria-modal="true"], [data-prism-popover], [data-dsh-prism-vial], [data-dsh-prism-settings]',
    );
    for (const el of floatingNodes) {
      const rect = isElementVisibleInCanvas(el);
      if (!rect) continue;
      const isModal = el.getAttribute?.('role') === 'dialog' || el.getAttribute?.('aria-modal') === 'true';
      pushPaddedRect(rects, rect, isModal ? 22 : 18);
    }

    // 3. Detect dense content pages (Plugins, Settings, Automations, Active Conversation Transcript)
    let hasTablist = false;
    const tablists = doc.querySelectorAll('[role="tablist"]');
    for (const el of tablists) {
      const rect = isElementVisibleInCanvas(el);
      if (rect && !isInsideSidebar(el, rect)) {
        hasTablist = true;
        pushPaddedRect(rects, rect, 22);
      }
    }

    let switchCount = 0;
    const switchParents = new Set();
    const switches = doc.querySelectorAll('input[type="checkbox"], [role="switch"]');
    for (const el of switches) {
      const rect = isElementVisibleInCanvas(el);
      if (!rect || isInsideSidebar(el, rect)) continue;
      if (el.closest?.('[data-composer-seat], [data-dsh-prism-vial]')) continue;
      switchCount += 1;
      pushPaddedRect(rects, rect, 22);
      if (el.parentNode && el.parentNode !== doc.body && el.parentNode !== doc.documentElement) {
        switchParents.add(el.parentNode);
      }
    }

    let hasDenseHeading = false;
    const headings = doc.querySelectorAll('h1, h2, h3, [role="heading"]');
    for (const el of headings) {
      const rect = isElementVisibleInCanvas(el);
      if (!rect || isInsideSidebar(el, rect)) continue;
      const txt = (el.textContent || '').trim();
      if (txt && DENSE_HEADING_RE.test(txt)) {
        hasDenseHeading = true;
      }
    }

    let hasActiveConversation = false;
    const convBlocks = doc.querySelectorAll('article, [data-message-id], [data-message-role], .prose, .markdown, pre');
    for (const el of convBlocks) {
      const rect = isElementVisibleInCanvas(el);
      if (!rect || isInsideSidebar(el, rect)) continue;
      if (el.closest?.('[data-composer-seat]')) continue;
      hasActiveConversation = true;
      pushPaddedRect(rects, rect, 22);
    }

    const proseNodes = doc.querySelectorAll('p, li, blockquote');
    let proseChars = 0;
    for (const el of proseNodes) {
      const rect = isElementVisibleInCanvas(el);
      if (!rect || isInsideSidebar(el, rect)) continue;
      if (el.closest?.('[data-composer-seat]')) continue;
      proseChars += (el.textContent || '').trim().length;
      if (proseChars > 120) {
        hasActiveConversation = true;
        break;
      }
    }

    const convScrolls = doc.querySelectorAll('[data-conversation-scroll]');
    for (const el of convScrolls) {
      const rect = isElementVisibleInCanvas(el);
      if (!rect || isInsideSidebar(el, rect)) continue;
      const isHeroPhase =
        el.getAttribute?.('data-content-phase') === 'hero' ||
        Boolean(el.closest?.('[data-content-phase="hero"]')) ||
        Boolean(el.querySelector?.('[data-dsh-prism-home-stage="true"]')) ||
        containsHeroPhrase(el);
      if (isHeroPhase && !hasActiveConversation) continue;
      const textLen = (el.textContent || '').trim().length;
      if (hasActiveConversation || textLen > 120) {
        hasActiveConversation = true;
        pushPaddedRect(rects, rect, 22);
      }
    }

    const isDensePage = hasTablist || switchCount >= 2 || hasDenseHeading || hasActiveConversation;

    if (isDensePage) {
      const mainContainers = doc.querySelectorAll('main, [role="main"], section');
      for (const el of mainContainers) {
        const rect = isElementVisibleInCanvas(el);
        if (rect && !isInsideSidebar(el, rect)) {
          pushPaddedRect(rects, rect, 22);
        }
      }
      for (const parent of switchParents) {
        let cur = parent;
        for (let depth = 0; depth < 3 && cur && cur !== doc.body && cur !== doc.documentElement; depth += 1) {
          const pr = isElementVisibleInCanvas(cur);
          if (pr && !isInsideSidebar(cur, pr)) {
            pushPaddedRect(rects, pr, 22);
          }
          cur = cur.parentNode;
        }
      }

      // Compute unified bounding hull over all visible content elements in the dense page
      let hullL = Infinity;
      let hullT = Infinity;
      let hullR = -Infinity;
      let hullB = -Infinity;
      const contentNodes = doc.querySelectorAll(
        'h1, h2, h3, h4, p, li, button, a, label, input, select, article, pre, [role="switch"], [role="tablist"], [role="listitem"], [data-message-id]',
      );
      for (const el of contentNodes) {
        const rect = isElementVisibleInCanvas(el);
        if (!rect || isInsideSidebar(el, rect)) continue;
        if (isFullCanvasWrapper(rect)) continue;
        if (el.closest?.('[data-dsh-prism-vial]')) continue;
        if (rect.left < hullL) hullL = rect.left;
        if (rect.top < hullT) hullT = rect.top;
        if (rect.right > hullR) hullR = rect.right;
        if (rect.bottom > hullB) hullB = rect.bottom;
        pushPaddedRect(rects, rect, 22);
      }
      if (hullR > hullL && hullB > hullT) {
        pushPaddedRect(rects, { left: hullL, top: hullT, right: hullR, bottom: hullB }, 24);
      }
    } else {
      // 4. Home page (!isDensePage):
      // Detect hero headline rect ONLY for 4-sided wave reflection (do NOT push heroRect into protectedRects
      // so no rectangular box/hole is carved out around "探索未至之境" — only text & whale strokes have contour halo).
      const heroCandidates = doc.querySelectorAll(
        '[data-dsh-prism-hero="true"], [data-dsh-prism-hero], [data-hero], [class*="headline"], .hero-title-row, .hero-block, h1, h2, h3',
      );
      for (const el of heroCandidates) {
        const rect = isElementVisibleInCanvas(el);
        if (!rect || isInsideSidebar(el, rect)) continue;
        if (rect.width > 340 || rect.height > 64) continue;
        const text = String(el.textContent || '').trim();
        const isExplicitHero =
          el.getAttribute?.('data-dsh-prism-hero') === 'true' ||
          el.hasAttribute?.('data-dsh-prism-hero') ||
          el.hasAttribute?.('data-hero');
        if (!isExplicitHero && !text.includes(HERO_PHRASE)) continue;
        if (
          !detectedHeroRect ||
          isExplicitHero ||
          rect.width * rect.height < detectedHeroRect.width * detectedHeroRect.height
        ) {
          detectedHeroRect = rect;
        }
      }
    }

    return {
      rects: pruneContainedRects(rects),
      composerRect: detectedComposerRect,
      composerEl: detectedComposerEl,
      heroRect: detectedHeroRect,
      isDensePage,
    };
  }

  function isPointInProtectedZone(localX, localY) {
    if (protectedRects.length === 0) return false;
    const vx = canvasLeft + localX;
    const vy = canvasTop + localY;
    for (let i = 0; i < protectedRects.length; i += 1) {
      const r = protectedRects[i];
      if (vx >= r.left && vx <= r.right && vy >= r.top && vy <= r.bottom) {
        return true;
      }
    }
    return false;
  }

  function shouldRunComposerPulse() {
    if (disposed || pausedByVisibility || hiddenByPluginView) return false;
    if (!composerRect || densePage) return false;
    const cfg = configStore?.get?.();
    if (cfg) {
      if (cfg.modules?.rippleMatrix === false) return false;
      const intensity = Number.isFinite(cfg.ambientIntensity) ? cfg.ambientIntensity : 0.85;
      if (intensity <= 0.01) return false;
    }
    return true;
  }

  function stopComposerPulseTimer() {
    if (composerPulseTimer !== null) {
      clearTimer(composerPulseTimer);
      composerPulseTimer = null;
    }
  }

  function pickComposerPerimeterPoint() {
    if (!composerRect) return null;
    const cl = composerRect.left - canvasLeft;
    const ct = composerRect.top - canvasTop;
    const cr = composerRect.right - canvasLeft;
    const cb = composerRect.bottom - canvasTop;
    const boxW = Math.max(1, cr - cl);
    const boxH = Math.max(1, cb - ct);
    const cols = field.cols;
    const rows = field.rows;

    // Cycle across outer perimeter halo zones (top, upper-left, upper-right, left, right)
    const zones = ['top', 'upper-left', 'top', 'upper-right', 'left', 'right'];
    const baseZoneIdx = composerPulseSeq % zones.length;
    composerPulseSeq += 1;

    const tryBand = (minOff, maxOff, attempts) => {
      for (let attempt = 0; attempt < attempts; attempt += 1) {
        const zone = zones[(baseZoneIdx + attempt) % zones.length];
        const u = Math.random();
        const offset = minOff + Math.random() * (maxOff - minOff);
        let lx = 0;
        let ly = 0;
        if (zone === 'top') {
          lx = cl + boxW * (0.1 + u * 0.8);
          ly = ct - offset;
        } else if (zone === 'upper-left') {
          lx = cl - offset * 0.86;
          ly = ct - offset * 0.5 + u * Math.min(28, boxH * 0.35);
        } else if (zone === 'upper-right') {
          lx = cr + offset * 0.86;
          ly = ct - offset * 0.5 + u * Math.min(28, boxH * 0.35);
        } else if (zone === 'left') {
          lx = cl - offset;
          ly = ct + boxH * (0.15 + u * 0.7);
        } else {
          lx = cr + offset;
          ly = ct + boxH * (0.15 + u * 0.7);
        }

        if (lx < 4 || lx > cssWidth - 4 || ly < 4 || ly > cssHeight - 4) continue;
        const col = (lx / Math.max(1, cssWidth)) * cols;
        const row = (ly / Math.max(1, cssHeight)) * rows;
        const ci = clamp(Math.floor(col), 0, cols - 1);
        const ri = clamp(Math.floor(row), 0, rows - 1);
        if (calmMask[ri * cols + ci] > 0.15) {
          const seed = Math.floor(Math.random() * 1000000000);
          return { col, row, seed };
        }
      }
      return null;
    };

    return tryBand(24, 36, 10) || tryBand(18, 36, 6) || tryBand(36, 48, 6);
  }

  function emitComposerMicroRipple() {
    if (calmDirty && !disposed && !pausedByVisibility) {
      refreshCalmZones(getNow());
    }
    if (!shouldRunComposerPulse()) {
      stopComposerPulseTimer();
      return;
    }
    const pt = pickComposerPerimeterPoint();
    if (!pt) return;
    field.addImpulse(pt.col, pt.row, 0.48, 13, { organic: true, seed: pt.seed });
    wake();
  }

  function syncComposerPulseTimer() {
    if (shouldRunComposerPulse()) {
      if (composerPulseTimer === null) {
        composerPulseTimer = setTimer(emitComposerMicroRipple, COMPOSER_PULSE_INTERVAL_MS);
      }
    } else {
      stopComposerPulseTimer();
    }
  }

  let syncingLayout = false;

  function refreshCalmZones(nowMs) {
    if (!container && !syncingLayout) {
      const { sidebarWidth, topBarHeight, vw, vh } = detectSidebarLayout(doc, win);
      if (
        sidebarWidth !== canvasLeft ||
        topBarHeight !== canvasTop ||
        Math.max(1, vw - sidebarWidth) !== cssWidth ||
        Math.max(1, vh - topBarHeight) !== cssHeight
      ) {
        syncLayout();
        return;
      }
    }
    lastCalmScanMs = Number.isFinite(nowMs) ? nowMs : getNow();
    calmDirty = false;
    const collected = collectProtectedZones();
    protectedRects = collected.rects;
    composerRect = collected.composerRect;
    const nextComposerEl = collected.composerEl ?? null;
    if (resizeObserver && nextComposerEl !== observedComposer) {
      if (observedComposer && observedComposer !== observedSidebar) {
        resizeObserver.unobserve(observedComposer);
      }
      if (nextComposerEl && nextComposerEl !== observedSidebar) {
        resizeObserver.observe(nextComposerEl);
      }
      observedComposer = nextComposerEl;
    }
    const heroWallRect = collected.heroRect;
    densePage = collected.isDensePage;

    const cw = cssWidth / field.cols;
    const ch = cssHeight / field.rows;
    const canvasRect = { left: canvasLeft, top: canvasTop, width: cssWidth, height: cssHeight };
    // Option 2: Only composerRect acts as a solid 4-sided reflection wall; hero text has no rectangular wall cutout
    field.setWallRects([composerRect].filter(Boolean), canvasRect);
    calmMask = computeCalmMask(
      field.cols,
      field.rows,
      cw,
      ch,
      canvasRect,
      protectedRects,
      CALM_FEATHER_PX,
    );
    composerProximityMask = computeComposerProximityMask(
      field.cols,
      field.rows,
      cw,
      ch,
      canvasRect,
      composerRect,
      COMPOSER_SQUARE_INNER_PX,
      COMPOSER_SQUARE_OUTER_PX,
    );
    // Apply organic per-cell dither (±18px) along outer proximity boundary so the solid-square zone fades without a geometric rectangle
    if (composerRect) {
      const cols = field.cols;
      const rows = field.rows;
      for (let r = 0; r < rows; r += 1) {
        const rowOff = r * cols;
        for (let c = 0; c < cols; c += 1) {
          const base = composerProximityMask[rowOff + c];
          if (base > 0 && base < 0.999) {
            const jitter = (hash2D(c, r, 4099) - 0.5) * 0.24;
            composerProximityMask[rowOff + c] = clamp(base + jitter * (1 - base), 0, 1);
          }
        }
      }
    }

    const expectedLen = calmMask.length * 4;
    if (calmTexData.length !== expectedLen) {
      calmTexData = new Uint8Array(expectedLen);
    }
    for (let i = 0; i < calmMask.length; i += 1) {
      const o = i * 4;
      calmTexData[o] = Math.round(calmMask[i] * 255);
      calmTexData[o + 1] = Math.round(composerProximityMask[i] * 255);
      calmTexData[o + 2] = 0;
      calmTexData[o + 3] = 255;
    }
    calmTexDirty = true;
    cursorInProtected = cursorInside ? isPointInProtectedZone(cursorX, cursorY) : false;
    syncComposerPulseTimer();
  }

  let observedSidebar = null;
  let observedComposer = null;
  const ResizeObs = win.ResizeObserver ?? globalThis.ResizeObserver;
  const resizeObserver = typeof ResizeObs === 'function'
    ? new ResizeObs((entries) => {
        if (!disposed) {
          const composerOnly =
            Array.isArray(entries) &&
            entries.length > 0 &&
            observedComposer &&
            entries.every((e) => e?.target === observedComposer);
          if (composerOnly) {
            refreshCalmZones(getNow());
            if (!hiddenByPluginView && isEnabled()) {
              renderFrame();
            }
          } else {
            syncLayout();
            renderFrame();
            wake();
          }
        }
      })
    : null;

  function syncPluginViewVisibility() {
    const next = syncNonChatViewAttribute(doc, win);
    if (next === hiddenByPluginView) return next;
    hiddenByPluginView = next;
    if (hiddenByPluginView) {
      canvas.style.display = 'none';
      stopComposerPulseTimer();
      enterSleep();
    } else if (isEnabled()) {
      canvas.style.display = 'block';
      syncLayout();
      renderFrame();
    }
    return hiddenByPluginView;
  }

  const MutationObs = win.MutationObserver ?? globalThis.MutationObserver;
  const mutationObserver = typeof MutationObs === 'function' && doc.body
    ? new MutationObs(() => {
        if (disposed || pausedByVisibility) return;
        if (syncPluginViewVisibility()) return;
        calmDirty = true;
        const now = getNow();
        if (now - lastCalmScanMs >= 160) {
          refreshCalmZones(now);
          if (sleeping && isEnabled()) {
            renderFrame();
          }
        }
      })
    : null;

  if (mutationObserver && doc.body) {
    try {
      mutationObserver.observe(doc.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'data-state', 'aria-selected'],
      });
    } catch {
      // Ignore observer setup errors in restricted DOMs
    }
  }

  function syncLayout() {
    syncingLayout = true;
    try {
      dpr = clamp(Number(win.devicePixelRatio) || 1, 1, 2);
      if (container && typeof container.getBoundingClientRect === 'function') {
        const rect = container.getBoundingClientRect();
        canvasLeft = rect.left || 0;
        canvasTop = rect.top || 0;
        cssWidth = Math.max(1, Math.round(rect.width || win.innerWidth || 1280));
        cssHeight = Math.max(1, Math.round(rect.height || win.innerHeight || 800));
      } else {
        const { sidebarEl, sidebarWidth, topBarHeight, vw, vh } = detectSidebarLayout(doc, win);
        if (resizeObserver && sidebarEl !== observedSidebar) {
          if (observedSidebar && observedSidebar !== observedComposer) {
            resizeObserver.unobserve(observedSidebar);
          }
          if (sidebarEl && sidebarEl !== observedComposer) {
            resizeObserver.observe(sidebarEl);
          }
          observedSidebar = sidebarEl;
        }
        canvasLeft = sidebarWidth;
        canvasTop = topBarHeight;
        cssWidth = Math.max(1, vw - sidebarWidth);
        cssHeight = Math.max(1, vh - canvasTop);
        canvas.style.left = `${canvasLeft}px`;
        canvas.style.top = `${canvasTop}px`;
        canvas.style.width = `${cssWidth}px`;
        canvas.style.height = `${cssHeight}px`;
      }

      const physW = Math.max(1, Math.round(cssWidth * dpr));
      const physH = Math.max(1, Math.round(cssHeight * dpr));
      if (canvas.width !== physW || canvas.height !== physH) {
        canvas.width = physW;
        canvas.height = physH;
      }
      rebuildGrid(cssWidth, cssHeight);
      refreshCalmZones(getNow());
    } finally {
      syncingLayout = false;
    }
  }

  function getEffectiveAura() {
    return clamp(hoverAura + clickGlow * 0.68, 0, 1);
  }

  function getAuraRadiusPx() {
    return HOVER_AURA_RADIUS_PX + clickGlow * 27;
  }

  function isEnabled() {
    const cfg = configStore?.get?.();
    if (!cfg) return true;
    return cfg.modules?.rippleMatrix !== false && (cfg.ambientIntensity ?? 0.85) > 0.001;
  }

  function getRenderConfig() {
    const cfg = configStore?.get?.() ?? {};
    const isDark = Boolean(configStore?.resolveDark?.());
    const palette = configStore?.getActivePalette?.() ?? {};
    const accent = configStore?.getAccentTokens?.() ?? {};
    const intensity = clamp(Number.isFinite(cfg.ambientIntensity) ? cfg.ambientIntensity : 0.85, 0, 1);
    return { cfg, isDark, palette, accent, intensity };
  }

  function packCells(isDark) {
    const cols = field.cols;
    const rows = field.rows;
    const heights = field.getHeight();
    const glyphMax = GLYPHS.length - 1;
    const baseMinIdleAlpha = isDark ? 0.12 : 0.10;
    const cw = cssWidth / cols;
    const ch = cssHeight / rows;
    const effectiveAura = getEffectiveAura();
    const auraRadiusPx = getAuraRadiusPx();

    for (let r = 0; r < rows; r += 1) {
      const rowOff = r * cols;
      const py = (r + 0.5) * ch;
      for (let c = 0; c < cols; c += 1) {
        const idx = rowOff + c;
        const out = idx * 4;
        const calm = calmMask[idx];
        if (calm <= 0.005) {
          cellData[out] = 0;
          cellData[out + 1] = 0;
          cellData[out + 2] = 0;
          cellData[out + 3] = 0;
          continue;
        }

        const depth = ambientDepthMap[idx] || 0;
        const localIdleAlpha =
          depth <= 0.012
            ? 0
            : isDark
              ? 0.022 + 0.46 * Math.pow(depth, 1.35)
              : 0.018 + 0.40 * Math.pow(depth, 1.35);

        const h = heights[idx];
        const absH = Math.abs(h);
        const px = (c + 0.5) * cw;
        const dxPx = px - cursorX;
        const dyPx = py - cursorY;

        let nearBoost = 0;
        if (effectiveAura > 0.01) {
          const distPx = Math.hypot(dxPx, dyPx);
          if (distPx < auraRadiusPx) {
            nearBoost = (1 - distPx / auraRadiusPx) * effectiveAura;
          }
        }

        if (absH < 0.0025 && nearBoost < 0.02) {
          const seedGlyph = ambientGlyphSeeds[idx];
          if (seedGlyph === 255 || localIdleAlpha <= 0.003) {
            cellData[out] = 0;
            cellData[out + 1] = 0;
            cellData[out + 2] = 0;
            cellData[out + 3] = 0;
          } else {
            const restAlpha = clamp(localIdleAlpha * calm, 0, 0.92);
            const restPrism = depth > 0.38 ? clamp(Math.round((depth - 0.38) * 6.5), 0, 4) : 0;
            const restHue5 = clamp(Math.round((((c * 0.03 + r * 0.05) % 1 + 1) % 1) * 31), 0, 31);
            cellData[out] = seedGlyph;
            cellData[out + 1] = Math.round(restAlpha * 255);
            cellData[out + 2] = Math.round(depth * 96);
            cellData[out + 3] = ((restPrism & 0x7) << 5) | (restHue5 & 0x1f);
          }
          continue;
        }

        const crest = clamp(Math.pow(clamp(absH * 3.2, 0, 1), 0.74), 0, 1);
        const energy = clamp(crest + nearBoost * 0.16, 0, 1);
        const glyphIdx = clamp(
          Math.floor(energy * glyphMax + (h < 0 ? 2 : 0)) % GLYPHS.length,
          0,
          glyphMax,
        );
        const activeBaseAlpha = Math.max(baseMinIdleAlpha, localIdleAlpha);
        const alpha = clamp(
          activeBaseAlpha + crest * (isDark ? 0.80 : 0.68) + nearBoost * (isDark ? 0.14 : 0.10),
          0,
          0.95,
        ) * calm;

        const prismLevel = clamp(Math.round((crest * 0.78 + nearBoost * 0.35) * 7), 0, 7);
        const angle = effectiveAura > 0.01 ? Math.atan2(dyPx, dxPx) : (c * 0.07 + r * 0.11);
        const hueNorm = (((angle / (Math.PI * 2)) + 0.5 + h * 0.22 + elapsedSec * 0.04) % 1 + 1) % 1;
        const hue5 = clamp(Math.round(hueNorm * 31), 0, 31);

        cellData[out] = glyphIdx;
        cellData[out + 1] = Math.round(alpha * 255);
        cellData[out + 2] = Math.round(crest * 255);
        cellData[out + 3] = ((prismLevel & 0x7) << 5) | (hue5 & 0x1f);
      }
    }
  }

  function renderWebGL2(rc) {
    if (!gl || !glProgram) return;
    packCells(rc.isDark);

    const cols = field.cols;
    const rows = field.rows;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(glProgram);
    gl.bindVertexArray(glVao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, glAtlasTex);
    gl.uniform1i(glUniforms.uAtlas, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, glCellsTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, cellData);
    gl.uniform1i(glUniforms.uCells, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, glCalmTex);
    if (calmTexDirty) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, calmTexData);
      calmTexDirty = false;
    }
    gl.uniform1i(glUniforms.uCalm, 2);

    const ink = rgb255To01(rc.palette.inkRgb, rc.isDark ? [0.91, 0.93, 0.96] : [0.1, 0.14, 0.2]);
    const wave = rgb255To01(rc.palette.waveRgb, rc.isDark ? [0.51, 0.67, 1.0] : [0.23, 0.45, 0.88]);
    const accA = hexToRgb01(rc.accent.primary, wave);
    const accB = hexToRgb01(rc.accent.secondary, wave);

    const t = elapsedSec;
    gl.uniform2f(glUniforms.uGrid, cols, rows);
    gl.uniform2f(glUniforms.uRes, cssWidth, cssHeight);
    gl.uniform1f(glUniforms.uGlyphCount, GLYPHS.length);
    gl.uniform3f(glUniforms.uInkColor, ink[0], ink[1], ink[2]);
    gl.uniform3f(glUniforms.uWaveColor, wave[0], wave[1], wave[2]);
    gl.uniform3f(glUniforms.uAccentA, accA[0], accA[1], accA[2]);
    gl.uniform3f(glUniforms.uAccentB, accB[0], accB[1], accB[2]);
    gl.uniform4f(glUniforms.uNeb0, 0.28 + Math.sin(t * 0.17) * 0.08, 0.34 + Math.cos(t * 0.13) * 0.07, 0.44, 0.55);
    gl.uniform4f(glUniforms.uNeb1, 0.72 + Math.cos(t * 0.14) * 0.09, 0.26 + Math.sin(t * 0.19) * 0.06, 0.38, 0.48);
    gl.uniform4f(glUniforms.uNeb2, 0.54 + Math.sin(t * 0.11 + 1.4) * 0.1, 0.72 + Math.cos(t * 0.16) * 0.06, 0.46, 0.42);
    gl.uniform4f(
      glUniforms.uAura,
      cursorX / Math.max(1, cssWidth),
      cursorY / Math.max(1, cssHeight),
      getAuraRadiusPx(),
      getEffectiveAura(),
    );
    gl.uniform1f(glUniforms.uTime, t);
    gl.uniform1f(glUniforms.uIntensity, rc.intensity);
    gl.uniform1f(glUniforms.uIsDark, rc.isDark ? 1.0 : 0.0);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function render2D(rc) {
    if (!ctx2d) return;
    ctx2d.save();
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, cssWidth, cssHeight);

    if (rc.intensity <= 0.001) {
      ctx2d.restore();
      return;
    }

    const ink = rc.palette.inkRgb ?? (rc.isDark ? [232, 236, 244] : [24, 33, 47]);
    const wave = rc.palette.waveRgb ?? (rc.isDark ? [130, 170, 255] : [59, 116, 226]);
    const accRgb = rc.accent.rgb ?? wave;
    const accB01 = hexToRgb01(rc.accent.secondary, null);
    const accBRgb = accB01
      ? [Math.round(accB01[0] * 255), Math.round(accB01[1] * 255), Math.round(accB01[2] * 255)]
      : wave;
    const t = elapsedSec;
    const effectiveAura = getEffectiveAura();

    // 3 gently drifting nebula lobes
    const lobes = [
      { x: cssWidth * (0.28 + Math.sin(t * 0.17) * 0.08), y: cssHeight * (0.34 + Math.cos(t * 0.13) * 0.07), r: Math.max(cssWidth, cssHeight) * 0.35, rgb: wave, a: rc.isDark ? 0.065 : 0.032 },
      { x: cssWidth * (0.72 + Math.cos(t * 0.14) * 0.09), y: cssHeight * (0.26 + Math.sin(t * 0.19) * 0.06), r: Math.max(cssWidth, cssHeight) * 0.3, rgb: accRgb, a: rc.isDark ? 0.055 : 0.028 },
      { x: cssWidth * (0.54 + Math.sin(t * 0.11 + 1.4) * 0.1), y: cssHeight * (0.72 + Math.cos(t * 0.16) * 0.06), r: Math.max(cssWidth, cssHeight) * 0.36, rgb: wave, a: rc.isDark ? 0.05 : 0.024 },
    ];
    for (const lobe of lobes) {
      const g = ctx2d.createRadialGradient(lobe.x, lobe.y, 0, lobe.x, lobe.y, Math.max(1, lobe.r));
      g.addColorStop(0, `rgba(${lobe.rgb[0]},${lobe.rgb[1]},${lobe.rgb[2]},${(lobe.a * rc.intensity).toFixed(4)})`);
      g.addColorStop(1, `rgba(${lobe.rgb[0]},${lobe.rgb[1]},${lobe.rgb[2]},0)`);
      ctx2d.fillStyle = g;
      ctx2d.fillRect(0, 0, cssWidth, cssHeight);
    }

    // Circular cursor polar aura (true CSS pixels)
    if (effectiveAura > 0.01) {
      const auraR = getAuraRadiusPx();
      const ag = ctx2d.createRadialGradient(cursorX, cursorY, 0, cursorX, cursorY, auraR);
      const auraA = (rc.isDark ? 0.065 : 0.028) * effectiveAura * rc.intensity;
      ag.addColorStop(0, `rgba(${accRgb[0]},${accRgb[1]},${accRgb[2]},${auraA.toFixed(4)})`);
      ag.addColorStop(1, `rgba(${accRgb[0]},${accRgb[1]},${accRgb[2]},0)`);
      ctx2d.fillStyle = ag;
      ctx2d.fillRect(cursorX - auraR, cursorY - auraR, auraR * 2, auraR * 2);
    }

    // Clear protected calm-zone interiors before drawing glyphs
    for (let i = 0; i < protectedRects.length; i += 1) {
      const r = protectedRects[i];
      const lx = r.left - canvasLeft;
      const ly = r.top - canvasTop;
      const rw = r.right - r.left;
      const rh = r.bottom - r.top;
      if (rw > 0 && rh > 0) {
        ctx2d.clearRect(lx, ly, rw, rh);
      }
    }

    // Render ambient & wave glyphs (smoothly morphing into solid colored micro-squares near composer), strictly masked by calmMask
    const cols = field.cols;
    const rows = field.rows;
    const cw = cssWidth / cols;
    const ch = cssHeight / rows;
    const heights = field.getHeight();
    const idleAlpha = (rc.isDark ? 0.14 : 0.12) * rc.intensity;
    const useRoundRect = typeof ctx2d.roundRect === 'function' && typeof ctx2d.beginPath === 'function' && typeof ctx2d.fill === 'function';

    function drawMicroSquare(cx, cy, w, h, fillStyle) {
      const x = cx - w * 0.5;
      const y = cy - h * 0.5;
      ctx2d.fillStyle = fillStyle;
      if (useRoundRect) {
        ctx2d.beginPath();
        ctx2d.roundRect(x, y, w, h, Math.min(1.1, Math.min(w, h) * 0.22));
        ctx2d.fill();
      } else {
        ctx2d.fillRect(x, y, w, h);
      }
    }

    function computeSquareRgb(c, r, crest, hueShift) {
      const mixAB = 0.5 + 0.5 * Math.sin(c * 0.09 + r * 0.13 + t * 0.25);
      const baseR = accRgb[0] * (1 - mixAB) + accBRgb[0] * mixAB;
      const baseG = accRgb[1] * (1 - mixAB) + accBRgb[1] * mixAB;
      const baseB = accRgb[2] * (1 - mixAB) + accBRgb[2] * mixAB;
      const blockHue = (((c * 0.018 + r * 0.029 + hueShift * 0.35 + t * 0.02) % 1) + 1) % 1;
      const spec = hsvToRgb255(blockHue, rc.isDark ? 0.7 : 0.52, rc.isDark ? 0.96 : 0.72);
      const specW = 0.28 + crest * 0.32;
      const pR = baseR * (1 - specW) + spec[0] * specW;
      const pG = baseG * (1 - specW) + spec[1] * specW;
      const pB = baseB * (1 - specW) + spec[2] * specW;
      if (rc.isDark) {
        const boost = 1.02 + crest * 0.32;
        return [
          clamp(Math.round((wave[0] * 0.32 + pR * 0.68) * boost), 0, 255),
          clamp(Math.round((wave[1] * 0.32 + pG * 0.68) * boost), 0, 255),
          clamp(Math.round((wave[2] * 0.32 + pB * 0.68) * boost), 0, 255),
        ];
      }
      // Soft pastel-prism blocks in light mode
      const mixW = 0.62;
      const mR = wave[0] * (1 - mixW) + pR * mixW;
      const mG = wave[1] * (1 - mixW) + pG * mixW;
      const mB = wave[2] * (1 - mixW) + pB * mixW;
      return [
        clamp(Math.round(mR * 0.82 + 115 * 0.18), 0, 255),
        clamp(Math.round(mG * 0.82 + 138 * 0.18), 0, 255),
        clamp(Math.round(mB * 0.82 + 184 * 0.18), 0, 255),
      ];
    }

    ctx2d.font = '600 11px "JetBrains Mono", "Cascadia Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx2d.textAlign = 'center';
    ctx2d.textBaseline = 'middle';

    for (let r = 0; r < rows; r += 1) {
      const rowOff = r * cols;
      const py = (r + 0.5) * ch;
      for (let c = 0; c < cols; c += 1) {
        const idx = rowOff + c;
        const calm = calmMask[idx];
        if (calm <= 0.005) continue;

        const depth = ambientDepthMap[idx] || 0;
        const localIdleAlpha =
          depth <= 0.012
            ? 0
            : (rc.isDark
                ? 0.022 + 0.46 * Math.pow(depth, 1.35)
                : 0.018 + 0.40 * Math.pow(depth, 1.35)) * rc.intensity;

        const nearComposer = composerProximityMask[idx] || 0;
        const morph = smoothstep(0.12, 0.82, nearComposer);
        const h = heights[idx];
        const absH = Math.abs(h);
        const px = (c + 0.5) * cw;
        const sqW = Math.min(cw * 0.78, 5.6) * (0.65 + 0.35 * morph);
        const sqH = Math.min(ch * 0.4, 5.8) * (0.65 + 0.35 * morph);
        const cellHash = morph > 0.01 ? hash2D(c, r, 4129) : 0;

        if (absH < 0.0025) {
          const seedGlyph = ambientGlyphSeeds[idx];
          if (seedGlyph === 255 || localIdleAlpha <= 0.003) continue;
          const liftedIdle = localIdleAlpha * calm * (1 + morph * 0.15);
          if (morph < 0.99) {
            const aIdleGlyph = liftedIdle * (1 - morph);
            if (aIdleGlyph > 0.003) {
              const tintW = depth > 0.35 ? (depth - 0.35) * 0.45 : 0;
              const ir = Math.round(ink[0] * (1 - tintW) + wave[0] * tintW);
              const ig = Math.round(ink[1] * (1 - tintW) + wave[1] * tintW);
              const ib = Math.round(ink[2] * (1 - tintW) + wave[2] * tintW);
              ctx2d.fillStyle = `rgba(${ir},${ig},${ib},${aIdleGlyph.toFixed(3)})`;
              ctx2d.fillText(GLYPHS[seedGlyph], px, py);
            }
          }
          if (morph > 0.01) {
            const sAlpha = liftedIdle * morph;
            if (sAlpha > 0.003) {
              const sq = computeSquareRgb(c, r, depth * 0.35, cellHash);
              drawMicroSquare(px, py, sqW, sqH, `rgba(${sq[0]},${sq[1]},${sq[2]},${sAlpha.toFixed(3)})`);
            }
          }
          continue;
        }

        const crest = clamp(Math.pow(clamp(absH * 3.2, 0, 1), 0.74), 0, 1);
        const gIdx = clamp(Math.floor(crest * (GLYPHS.length - 1)), 0, GLYPHS.length - 1);
        const hue = (((c * 0.02 + r * 0.03 + h * 0.25 + t * 0.05) % 1) + 1) % 1;
        const spec = hsvToRgb255(hue, rc.isDark ? 0.72 : 0.65, rc.isDark ? 0.95 : 0.52);
        const rr = Math.round(wave[0] * (1 - crest * 0.45) + spec[0] * crest * 0.45);
        const gg = Math.round(wave[1] * (1 - crest * 0.45) + spec[1] * crest * 0.45);
        const bb = Math.round(wave[2] * (1 - crest * 0.45) + spec[2] * crest * 0.45);
        const activeBaseIdle = Math.max(idleAlpha, localIdleAlpha);
        const a = clamp(activeBaseIdle + crest * (rc.isDark ? 0.80 : 0.68) * rc.intensity, 0, 0.95) * calm * (1 + morph * 0.15);
        if (a > 0.003) {
          if (morph < 0.99) {
            const gA = a * (1 - morph);
            if (gA > 0.003) {
              ctx2d.fillStyle = `rgba(${rr},${gg},${bb},${gA.toFixed(3)})`;
              ctx2d.fillText(GLYPHS[gIdx], px, py);
            }
          }
          if (morph > 0.01) {
            const sA = a * morph;
            if (sA > 0.003) {
              const sq = computeSquareRgb(c, r, crest, hue);
              const blend = morph * 0.85;
              const sr = Math.round(rr * (1 - blend) + sq[0] * blend);
              const sg = Math.round(gg * (1 - blend) + sq[1] * blend);
              const sb = Math.round(bb * (1 - blend) + sq[2] * blend);
              drawMicroSquare(px, py, sqW, sqH, `rgba(${sr},${sg},${sb},${sA.toFixed(3)})`);
            }
          }
        }
      }
    }

    ctx2d.restore();
  }

  function renderFrame() {
    const rc = getRenderConfig();
    if (!isEnabled() || hiddenByPluginView) {
      canvas.style.display = 'none';
      return;
    }
    canvas.style.display = 'block';
    if (backend === 'webgl2') {
      renderWebGL2(rc);
    } else if (backend === '2d') {
      render2D(rc);
    }
  }

  function enterSleep() {
    if (rafId) {
      cancelRaf(rafId);
      rafId = 0;
    }
    sleeping = true;
    smoothedFps = 0;
  }

  function tick(now) {
    rafId = 0;
    if (disposed || pausedByVisibility || hiddenByPluginView || !isEnabled()) {
      enterSleep();
      return;
    }

    const dtMs = Math.max(0, now - lastFrameMs);
    lastFrameMs = now;
    const dtSec = Math.min(dtMs / 1000, MAX_DT);
    if (dtMs > 0.5) {
      const instFps = 1000 / dtMs;
      smoothedFps = smoothedFps === 0 ? instFps : smoothedFps * 0.82 + instFps * 0.18;
    }

    elapsedSec += dtSec;

    // Periodic throttled calm-zone refresh only when awake (~450ms) or dirty
    if ((calmDirty && now - lastCalmScanMs >= 160) || now - lastCalmScanMs >= CALM_SCAN_INTERVAL_MS) {
      refreshCalmZones(now);
    }

    // Subtle pre-click hover aura (capped at HOVER_AURA_CAP = 0.30) + decaying post-click glow
    const targetHoverAura = cursorInside && !cursorInProtected ? HOVER_AURA_CAP : 0;
    hoverAura += (targetHoverAura - hoverAura) * Math.min(1, dtSec * 8);
    if (hoverAura < 0.004 && targetHoverAura === 0) hoverAura = 0;

    if (clickGlow > 0) {
      clickGlow *= Math.exp(-dtSec * 2.6);
      if (clickGlow < 0.005) clickGlow = 0;
    }

    field.step(dtSec);
    if (field.isMoving()) {
      lastActivityMs = now;
    }

    renderFrame();

    const idleElapsed = now - lastActivityMs;
    if (!field.isMoving() && clickGlow === 0 && idleElapsed >= idleSleepMs) {
      // Settled cleanly -> enter true 0fps sleep while keeping static ambient frame visible
      enterSleep();
      return;
    }

    rafId = reqRaf(tick);
  }

  function wake() {
    if (disposed || pausedByVisibility || hiddenByPluginView || !isEnabled()) return;
    const now = getNow();
    lastActivityMs = now;
    if (sleeping) {
      sleeping = false;
      lastFrameMs = now;
      if (!rafId) rafId = reqRaf(tick);
    }
  }

  function clientToGrid(clientX, clientY) {
    const lx = clientX - canvasLeft;
    const ly = clientY - canvasTop;
    const col = (lx / Math.max(1, cssWidth)) * field.cols;
    const row = (ly / Math.max(1, cssHeight)) * field.rows;
    return { lx, ly, col, row, inside: lx >= 0 && lx <= cssWidth && ly >= 0 && ly <= cssHeight };
  }

  function triggerBurst(clientX, clientY, burstOpts = {}) {
    if (disposed || hiddenByPluginView || !isEnabled()) return;
    const { lx, ly, col, row } = clientToGrid(clientX, clientY);
    if (burstOpts?.respectCalm && isPointInProtectedZone(lx, ly)) return;
    cursorX = lx;
    cursorY = ly;
    clickGlow = 1.0;
    const clickSeed = Number.isFinite(burstOpts?.seed)
      ? Math.floor(burstOpts.seed)
      : Math.floor(Math.random() * 1000000000);
    field.addImpulse(col, row, 1.35, CLICK_IMPULSE_RADIUS_PX, { organic: true, seed: clickSeed });
    wake();
  }

  function onPointerMove(e) {
    if (disposed || pausedByVisibility || hiddenByPluginView || !isEnabled()) return;
    const cx = Number(e?.clientX);
    const cy = Number(e?.clientY);
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;

    const { lx, ly, col, row, inside } = clientToGrid(cx, cy);
    cursorX = lx;
    cursorY = ly;
    cursorInside = inside;
    if (!inside) {
      cursorInProtected = false;
      return;
    }
    // Check cached protected rects only (never triggers DOM reflow)
    cursorInProtected = isPointInProtectedZone(lx, ly);

    const now = getNow();
    let speedNorm = 0.35;
    if (prevPointerX !== null && prevPointerY !== null) {
      const dist = Math.hypot(cx - prevPointerX, cy - prevPointerY);
      if (dist < 1.2) return;
      const dt = Math.max(8, now - prevPointerMs);
      speedNorm = clamp((dist / dt) * 0.9, 0.15, 1.35);
    }
    prevPointerX = cx;
    prevPointerY = cy;
    prevPointerMs = now;

    if (cursorInProtected) return;
    field.addWake(col, row, speedNorm);
    wake();
  }

  function onPointerDown(e) {
    if (disposed || pausedByVisibility || hiddenByPluginView || !isEnabled()) return;
    const cx = Number(e?.clientX);
    const cy = Number(e?.clientY);
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;
    const { lx, ly, inside } = clientToGrid(cx, cy);
    if (!inside) return;
    if (isPointInProtectedZone(lx, ly)) return;
    triggerBurst(cx, cy, { respectCalm: true });
  }

  function onPointerLeave() {
    cursorInside = false;
    cursorInProtected = false;
    prevPointerX = null;
    prevPointerY = null;
  }

  function onScroll() {
    if (disposed || pausedByVisibility) return;
    calmDirty = true;
    const now = getNow();
    if (now - lastCalmScanMs >= 160) {
      refreshCalmZones(now);
      if (sleeping && isEnabled()) {
        renderFrame();
      }
    }
  }

  function onResize() {
    if (disposed) return;
    syncLayout();
    renderFrame();
    wake();
  }

  function onVisibilityChange() {
    pausedByVisibility = Boolean(doc.hidden);
    if (pausedByVisibility) {
      stopComposerPulseTimer();
      enterSleep();
    } else if (isEnabled()) {
      refreshCalmZones(getNow());
      renderFrame();
      if (field.isMoving()) wake();
    }
  }

  function onBlur() {
    cursorInside = false;
    cursorInProtected = false;
    prevPointerX = null;
    prevPointerY = null;
    pausedByVisibility = true;
    stopComposerPulseTimer();
    enterSleep();
  }

  function onFocus() {
    pausedByVisibility = Boolean(doc.hidden);
    if (!pausedByVisibility && isEnabled()) {
      refreshCalmZones(getNow());
      renderFrame();
    }
  }

  function onContextLost(e) {
    e?.preventDefault?.();
    destroyWebGL2();
    const oldCanvas = canvas;
    oldCanvas.removeEventListener?.('webglcontextlost', onContextLost);
    oldCanvas.remove?.();
    canvas = createLayerCanvas();
    syncLayout();
    init2D();
    renderFrame();
  }

  win.addEventListener?.('pointermove', onPointerMove, { passive: true });
  win.addEventListener?.('pointerdown', onPointerDown, { passive: true });
  win.addEventListener?.('resize', onResize, { passive: true });
  win.addEventListener?.('scroll', onScroll, { passive: true, capture: true });
  win.addEventListener?.('blur', onBlur);
  win.addEventListener?.('focus', onFocus);
  doc.addEventListener?.('visibilitychange', onVisibilityChange);
  doc.documentElement?.addEventListener?.('pointerleave', onPointerLeave, { passive: true });
  canvas.addEventListener?.('webglcontextlost', onContextLost);

  function update() {
    if (disposed) return;
    hiddenByPluginView = syncNonChatViewAttribute(doc, win);
    if (!isEnabled() || hiddenByPluginView) {
      canvas.style.display = 'none';
      field.reset();
      stopComposerPulseTimer();
      enterSleep();
      return;
    }
    canvas.style.display = 'block';
    syncLayout();
    renderFrame();
    wake();
  }

  const unsubscribe = typeof configStore?.subscribe === 'function'
    ? configStore.subscribe(() => update())
    : () => {};

  syncLayout();
  renderFrame();
  if (isEnabled() && !pausedByVisibility && !hiddenByPluginView) {
    wake();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stopComposerPulseTimer();
    enterSleep();
    unsubscribe();
    resizeObserver?.disconnect?.();
    observedSidebar = null;
    observedComposer = null;
    mutationObserver?.disconnect?.();
    win.removeEventListener?.('pointermove', onPointerMove);
    win.removeEventListener?.('pointerdown', onPointerDown);
    win.removeEventListener?.('resize', onResize);
    win.removeEventListener?.('scroll', onScroll, { capture: true });
    win.removeEventListener?.('blur', onBlur);
    win.removeEventListener?.('focus', onFocus);
    doc.removeEventListener?.('visibilitychange', onVisibilityChange);
    doc.documentElement?.removeEventListener?.('pointerleave', onPointerLeave);
    canvas.removeEventListener?.('webglcontextlost', onContextLost);
    destroyWebGL2();
    ctx2d = null;
    backend = 'none';
    canvas.remove?.();
  }

  function getStats() {
    return {
      active: !disposed && isEnabled() && !pausedByVisibility && !hiddenByPluginView && field.isMoving(),
      sleeping,
      backend,
      fps: sleeping ? 0 : Math.round(smoothedFps),
      hiddenByPluginView,
    };
  }

  return {
    update,
    triggerBurst,
    dispose,
    getStats,
  };
}
