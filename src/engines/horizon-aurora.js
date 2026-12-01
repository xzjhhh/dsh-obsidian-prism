import { syncNonChatViewAttribute } from '../core/view-guard.js';

const SIDEBAR_SELECTOR =
  'aside, nav, [data-sidebar], .dsh-sidebar, [class*="sidebarCol"], [class*="SidebarCol"], [data-sidebar-drawer]';
const MAIN_WORKSPACE_SELECTOR =
  '[data-conversation-content], [data-conversation-region="chat"], [class*="centerCol"], [class*="mainPanel"], [data-conversation-scroll], main[data-workspace], main[data-chat-canvas], main';
const STREAMING_SELECTOR = '[data-streaming="true"], [data-generating="true"], [data-stop-generation], button[data-action="stop"]';
const COMPOSER_CARD_SELECTOR =
  '[data-composer-card], [data-composer-box], .dsh-composer, [data-composer-seat], [data-dsh-prism-composer-dock]';
const HERO_PHRASE = '探索未至之境';
const FRAME_INTERVAL_MS = 33; // ~30fps cap
const DEFAULT_IDLE_SLEEP_MS = 1200;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hexToRgb01(hex, fallback = [0.48, 0.62, 1.0]) {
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

function rgb255To01(rgb, fallback = [0.48, 0.62, 1.0]) {
  if (!Array.isArray(rgb) || rgb.length < 3) return fallback;
  return [
    clamp(Number(rgb[0]) / 255, 0, 1),
    clamp(Number(rgb[1]) / 255, 0, 1),
    clamp(Number(rgb[2]) / 255, 0, 1),
  ];
}

function rgb01ToCss(rgb, alpha) {
  const r = Math.round(clamp(rgb[0], 0, 1) * 255);
  const g = Math.round(clamp(rgb[1], 0, 1) * 255);
  const b = Math.round(clamp(rgb[2], 0, 1) * 255);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1).toFixed(4)})`;
}

// ============================================================================
// WebGL2 Shaders (Domain-Warped fBm + Dual-Frequency Curtains + IGN Dithering)
// ============================================================================

const AURORA_VS = `#version 300 es
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  // vUv.y = 0.0 at bottom edge, 1.0 at top edge of the 32vh band
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const AURORA_FS = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform float uReach;
uniform float uSurge;
uniform float uIntensity;
uniform float uIsDark;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
uniform vec4 uComposerRect;
uniform float uComposerRadius;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  float val = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    val += amp * valueNoise(p);
    p = rot * p * 2.03 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return val;
}

void main() {
  if (uIntensity <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }

  float aspect = uResolution.x / max(1.0, uResolution.y);
  float h = clamp(vUv.y, 0.0, 1.0);
  float t = uTime * (0.28 + uSurge * 0.42);

  // Domain-warped fBm coordinates
  vec2 p = vec2(vUv.x * aspect * 0.85, h * 1.65);
  vec2 q = vec2(
    fbm(p + vec2(t * 0.35, -t * 0.14)),
    fbm(p + vec2(5.2 - t * 0.24, 1.3 + t * 0.18))
  );
  vec2 r = vec2(
    fbm(p + 2.2 * q + vec2(1.7, 9.2) + t * 0.22),
    fbm(p + 2.2 * q + vec2(8.3, 2.8) - t * 0.17)
  );
  float warp = fbm(p + 1.9 * r);

  // Dual-frequency undulating sine curtains
  float c1 = 0.5 + 0.5 * sin(vUv.x * 7.5 + t * 1.15 + warp * 4.4);
  float c2 = 0.5 + 0.5 * sin(vUv.x * 13.8 - t * 0.85 + r.x * 5.2 + 1.4);
  float curtain = mix(c1, c2, 0.44);
  curtain = pow(clamp(curtain, 0.0, 1.0), 1.35);

  // Gaussian vertical decay + smooth top feather cutoff (zero hard seam at 36vh)
  float reachScale = mix(1.45, 0.78, clamp(uReach, 0.0, 1.0));
  float hScaled = h * reachScale;
  float verticalDecay = exp(-hScaled * hScaled * 4.0);
  float topFeather = smoothstep(1.0, 0.68, h);
  float edgeX = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
  float horizShape = mix(0.65, 1.0, edgeX);

  float horizonBase = pow(clamp(1.0 - h, 0.0, 1.0), 1.55) * smoothstep(1.0, 0.12, h);
  float field = verticalDecay * topFeather * horizShape * (0.48 + 0.52 * curtain) * (0.72 + 0.48 * warp);
  field = mix(horizonBase, field, 0.55);

  // Multi-band prism color blend
  vec3 col = mix(uColorA, uColorB, clamp(warp * 1.15, 0.0, 1.0));
  col = mix(col, uColorC, clamp(curtain * 0.65 + uSurge * 0.22, 0.0, 0.85));

  // Interleaved Gradient Noise (IGN) dithering to eliminate 8-bit banding
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));

  vec3 outRgb;
  float outAlpha;

  if (uIsDark > 0.5) {
    // Dark mode: luminous prism aurora rising from the horizon
    float boost = 0.72 + uSurge * 0.68;
    outAlpha = clamp(field * (0.46 + uSurge * 0.22) * uIntensity, 0.0, 0.78);
    outRgb = col * boost * (0.85 + 0.35 * curtain);
    outRgb = clamp(outRgb + (ign - 0.5) / 255.0, 0.0, 1.0);
  } else {
    // Light mode: warm/prism horizon gradient visibly rising from bottom edge
    outAlpha = clamp(field * (0.42 + uSurge * 0.18) * uIntensity, 0.0, 0.62);
    vec3 lightCol = mix(mix(uColorA, uColorB, clamp(h * 0.75 + warp * 0.45, 0.0, 1.0)), uColorC, clamp(curtain * 0.55 + (1.0 - h) * 0.2, 0.0, 0.85));
    outRgb = mix(lightCol * 0.90, lightCol * 0.72, h * 0.45);
    outRgb = clamp(outRgb + (ign - 0.5) / 255.0, 0.0, 1.0);
  }

  // Mask out the composer input box obstacle-avoidance zone (strictly 0 alpha inside [data-composer-card])
  if (uComposerRect.z > uComposerRect.x && uComposerRect.w > uComposerRect.y) {
    vec2 centerPx = 0.5 * (uComposerRect.xy + uComposerRect.zw);
    vec2 halfSizePx = 0.5 * (uComposerRect.zw - uComposerRect.xy);
    float r = min(max(0.0, uComposerRadius), min(halfSizePx.x, halfSizePx.y));
    vec2 qComp = abs(gl_FragCoord.xy - centerPx) - (halfSizePx - vec2(r));
    float dComposer = length(max(qComp, 0.0)) + min(max(qComp.x, qComp.y), 0.0) - r;
    float composerMask = smoothstep(0.0, 6.0, dComposer);
    outAlpha *= composerMask;
  }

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

function detectSidebarLayout(doc, win) {
  const vw = Math.max(1, win?.innerWidth || 1280);
  const vh = Math.max(1, win?.innerHeight || 800);
  let sidebarEl = null;
  let sidebarWidth = 0;

  if (doc && typeof doc.querySelectorAll === 'function') {
    for (const el of doc.querySelectorAll(SIDEBAR_SELECTOR)) {
      if (!el || typeof el.getBoundingClientRect !== 'function') continue;
      const rect = el.getBoundingClientRect();
      if (rect && rect.left <= 12 && rect.width >= 48 && rect.width < vw * 0.55 && rect.height >= vh * 0.4) {
        if (rect.width > sidebarWidth) {
          sidebarWidth = rect.width;
          sidebarEl = el;
        }
      }
    }
  }

  if (doc && typeof doc.querySelector === 'function') {
    const mainEl = doc.querySelector(MAIN_WORKSPACE_SELECTOR);
    if (mainEl && typeof mainEl.getBoundingClientRect === 'function') {
      const mainRect = mainEl.getBoundingClientRect();
      if (mainRect && Number.isFinite(mainRect.left) && mainRect.left > 0 && mainRect.left < vw * 0.65) {
        if (mainRect.left > sidebarWidth) {
          sidebarWidth = mainRect.left;
          if (!sidebarEl) sidebarEl = mainEl;
        }
      }
    }
  }

  return { sidebarEl, sidebarWidth: Math.round(sidebarWidth), vw, vh };
}

function detectDomStreaming(doc) {
  if (!doc || typeof doc.querySelector !== 'function') return false;
  if (doc.querySelector(STREAMING_SELECTOR)) return true;
  if (typeof doc.querySelectorAll === 'function') {
    for (const btn of doc.querySelectorAll('button')) {
      const aria = String(btn.getAttribute?.('aria-label') || '');
      const text = String(btn.textContent || '').trim();
      if (/(stop generating|stop response|停止生成|停止响应)/i.test(aria) || /^(stop|停止生成|停止)$/i.test(text)) {
        return true;
      }
    }
  }
  return false;
}

function hasInnerComposerCard(el) {
  if (!el) return false;
  if (typeof el.querySelector === 'function') {
    try {
      if (el.querySelector('[data-composer-card], [data-composer-box], .dsh-composer')) return true;
    } catch {
      // Fall back to child traversal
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
      for (const ch of Array.from(cur.children)) stack.push(ch);
    }
  }
  return false;
}

function detectComposerCardLocalRect(doc, win, canvasLeft, canvasTop, cssWidth, cssHeight) {
  if (!doc || typeof doc.querySelectorAll !== 'function') return null;

  let bestRect = null;
  let bestEl = null;
  let bestPriority = 0;
  let bestRadius = 16;

  const candidates = doc.querySelectorAll(COMPOSER_CARD_SELECTOR);
  for (const el of candidates) {
    if (!el || typeof el.getBoundingClientRect !== 'function') continue;
    if (el.closest?.(SIDEBAR_SELECTOR)) continue;
    if (typeof win?.getComputedStyle === 'function') {
      const cs = win.getComputedStyle(el);
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) continue;
    }
    const text = String(el.textContent || '');
    const hasHero = text.includes(HERO_PHRASE);
    const isDirectCard =
      el.hasAttribute?.('data-composer-card') ||
      el.hasAttribute?.('data-composer-box') ||
      el.classList?.contains?.('dsh-composer') ||
      String(el.getAttribute?.('class') || '').split(/\s+/).includes('dsh-composer');

    if (isDirectCard && hasHero) continue;
    if (!isDirectCard && (hasHero || hasInnerComposerCard(el))) continue;

    const r = el.getBoundingClientRect();
    if (!r || !Number.isFinite(r.left) || !Number.isFinite(r.top)) continue;
    const right = Number.isFinite(r.right) ? r.right : r.left + r.width;
    const bottom = Number.isFinite(r.bottom) ? r.bottom : r.top + r.height;
    const w = right - r.left;
    const h = bottom - r.top;
    if (w < 40 || h < 16 || w > cssWidth * 0.96 || h > (win?.innerHeight || 800) * 0.65) continue;

    const priority = isDirectCard ? 2 : 1;
    if (
      priority > bestPriority ||
      (priority === bestPriority && bestRect && w * h > bestRect.width * bestRect.height)
    ) {
      bestRect = { left: r.left, top: r.top, right, bottom, width: w, height: h };
      bestEl = el;
      bestPriority = priority;
      if (typeof win?.getComputedStyle === 'function') {
        const cs = win.getComputedStyle(el);
        const rad = parseFloat(cs?.borderTopLeftRadius || cs?.borderRadius || '16');
        if (Number.isFinite(rad) && rad >= 0) bestRadius = rad;
      }
    }
  }

  if (!bestRect) return null;

  const localLeft = bestRect.left - canvasLeft;
  const localTop = bestRect.top - canvasTop;
  const localRight = bestRect.right - canvasLeft;
  const localBottom = bestRect.bottom - canvasTop;

  if (localRight <= 0 || localLeft >= cssWidth || localBottom <= 0 || localTop >= cssHeight) {
    return null;
  }

  return {
    left: localLeft,
    top: localTop,
    right: localRight,
    bottom: localBottom,
    width: localRight - localLeft,
    height: localBottom - localTop,
    radiusPx: bestRadius,
    el: bestEl,
  };
}

/**
 * Mounts the bottom 32% Horizon Aurora engine with WebGL2 Domain-Warped fBm +
 * IGN dithering, 2D fallback, 30fps cap, streaming surge, and 1200ms 0fps sleep.
 */
export function mountHorizonAurora(configStore, opts = {}) {
  const doc = 'doc' in opts ? opts.doc : (typeof document !== 'undefined' ? document : null);
  const win = 'win' in opts ? opts.win : (typeof window !== 'undefined' ? window : null);
  const container = opts.container ?? null;
  const idleSleepMs = Number.isFinite(opts.idleSleepMs) ? opts.idleSleepMs : DEFAULT_IDLE_SLEEP_MS;

  if (!doc || !win) {
    return {
      update() {},
      setActive() {},
      dispose() {},
      getStats() {
        return { active: false, sleeping: true, backend: 'none', fps: 0, surge: 0, reach: 0, hiddenByPluginView: false };
      },
    };
  }

  const getNow = () => (win.performance?.now ? win.performance.now() : Date.now());
  const reqRaf = (cb) => (typeof win.requestAnimationFrame === 'function' ? win.requestAnimationFrame(cb) : 0);
  const cancelRaf = (id) => {
    if (id && typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(id);
  };

  let disposed = false;
  let sleeping = true;
  let rafId = 0;
  let backend = 'none';
  let pausedByVisibility = Boolean(doc.hidden);
  let hiddenByPluginView = syncNonChatViewAttribute(doc, win);

  let manualActive = false;
  let domActive = detectDomStreaming(doc);
  let reach = 0.68;
  let surge = 0;
  let elapsedSec = 0;
  let lastRenderMs = 0;
  let lastTickMs = getNow();
  let idleSinceMs = getNow();
  let smoothedFps = 0;

  let canvasLeft = 0;
  let canvasTop = 0;
  let cssWidth = 1;
  let cssHeight = 1;
  let dpr = 1;
  let composerLocalRect = null;

  function createLayerCanvas() {
    const el = doc.createElement('canvas');
    el.setAttribute?.('data-dsh-prism-layer', 'horizon-aurora');
    el.style.pointerEvents = 'none';
    el.style.zIndex = '10';
    if (container) {
      el.style.position = 'absolute';
      el.style.left = '0';
      el.style.bottom = '0';
      el.style.width = '100%';
      el.style.height = '36%';
      container.appendChild(el);
    } else {
      el.style.position = 'fixed';
      el.style.left = '0px';
      el.style.bottom = '0';
      el.style.width = '100vw';
      el.style.height = '36vh';
      (doc.body || doc.documentElement).appendChild(el);
    }
    return el;
  }

  let canvas = createLayerCanvas();

  let gl = null;
  let glProgram = null;
  let glVao = null;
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
      const prog = createProgram(ctx, AURORA_VS, AURORA_FS);
      if (!prog) return false;
      const vao = ctx.createVertexArray();
      gl = ctx;
      glProgram = prog;
      glVao = vao;
      glUniforms = {
        uResolution: ctx.getUniformLocation(prog, 'uResolution'),
        uTime: ctx.getUniformLocation(prog, 'uTime'),
        uReach: ctx.getUniformLocation(prog, 'uReach'),
        uSurge: ctx.getUniformLocation(prog, 'uSurge'),
        uIntensity: ctx.getUniformLocation(prog, 'uIntensity'),
        uIsDark: ctx.getUniformLocation(prog, 'uIsDark'),
        uColorA: ctx.getUniformLocation(prog, 'uColorA'),
        uColorB: ctx.getUniformLocation(prog, 'uColorB'),
        uColorC: ctx.getUniformLocation(prog, 'uColorC'),
        uComposerRect: ctx.getUniformLocation(prog, 'uComposerRect'),
        uComposerRadius: ctx.getUniformLocation(prog, 'uComposerRadius'),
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
      if (glVao) gl.deleteVertexArray(glVao);
      if (glProgram) gl.deleteProgram(glProgram);
    } catch {
      // Ignore context-loss teardown failures
    }
    gl = null;
    glProgram = null;
    glVao = null;
    glUniforms = null;
  }

  if (!initWebGL2()) {
    init2D();
  }

  let observedSidebar = null;
  let observedComposer = null;
  const ResizeObs = win.ResizeObserver ?? globalThis.ResizeObserver;
  const resizeObserver = typeof ResizeObs === 'function'
    ? new ResizeObs(() => {
        if (!disposed) {
          syncLayout();
          renderFrame();
        }
      })
    : null;

  function refreshComposerRect() {
    composerLocalRect = detectComposerCardLocalRect(
      doc,
      win,
      canvasLeft,
      canvasTop,
      cssWidth,
      cssHeight,
    );
    const nextComposerEl = composerLocalRect?.el ?? null;
    if (resizeObserver && nextComposerEl !== observedComposer) {
      if (observedComposer && observedComposer !== observedSidebar) {
        resizeObserver.unobserve(observedComposer);
      }
      if (nextComposerEl && nextComposerEl !== observedSidebar) {
        resizeObserver.observe(nextComposerEl);
      }
      observedComposer = nextComposerEl;
    }
  }

  function syncLayout() {
    dpr = clamp(Number(win.devicePixelRatio) || 1, 1, 2);
    if (container && typeof container.getBoundingClientRect === 'function') {
      const rect = container.getBoundingClientRect();
      const totalH = Math.max(1, Math.round(rect.height || win.innerHeight || 800));
      canvasLeft = Math.round(rect.left || 0);
      cssWidth = Math.max(1, Math.round(rect.width || win.innerWidth || 1280));
      cssHeight = Math.max(1, Math.round(totalH * 0.36));
      canvasTop = Math.round((rect.top || 0) + totalH - cssHeight);
    } else {
      const { sidebarEl, sidebarWidth, vw, vh } = detectSidebarLayout(doc, win);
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
      cssWidth = Math.max(1, vw - sidebarWidth);
      cssHeight = Math.max(1, Math.round(vh * 0.36));
      canvasTop = vh - cssHeight;
      canvas.style.left = `${sidebarWidth}px`;
      canvas.style.width = `${cssWidth}px`;
      canvas.style.height = '36vh';
    }

    const physW = Math.max(1, Math.round(cssWidth * dpr));
    const physH = Math.max(1, Math.round(cssHeight * dpr));
    if (canvas.width !== physW || canvas.height !== physH) {
      canvas.width = physW;
      canvas.height = physH;
    }
    refreshComposerRect();
  }

  function isEnabled() {
    const cfg = configStore?.get?.();
    if (!cfg) return true;
    return cfg.modules?.horizonAurora !== false && (cfg.ambientIntensity ?? 0.85) > 0.001;
  }

  function isEffectivelyActive() {
    return manualActive || domActive;
  }

  function getOpticalColors() {
    const cfg = configStore?.get?.() ?? {};
    const isDark = Boolean(configStore?.resolveDark?.());
    const palette = configStore?.getActivePalette?.() ?? {};
    const accent = configStore?.getAccentTokens?.() ?? {};
    const intensity = clamp(Number.isFinite(cfg.ambientIntensity) ? cfg.ambientIntensity : 0.85, 0, 1);

    const wave = rgb255To01(palette.waveRgb, isDark ? [0.51, 0.67, 1.0] : [0.23, 0.45, 0.88]);
    const stops = accent.stops ?? palette.rimStops ?? [];
    const colA = hexToRgb01(stops[0] ?? accent.primary, wave);
    const colB = hexToRgb01(stops[1] ?? accent.secondary, wave);
    const colC = hexToRgb01(stops[2] ?? stops[0], colA);
    return { isDark, intensity, colA, colB, colC };
  }

  function renderWebGL2(opt) {
    if (!gl || !glProgram) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(glProgram);
    gl.bindVertexArray(glVao);

    gl.uniform2f(glUniforms.uResolution, canvas.width, canvas.height);
    gl.uniform1f(glUniforms.uTime, elapsedSec);
    gl.uniform1f(glUniforms.uReach, reach);
    gl.uniform1f(glUniforms.uSurge, surge);
    gl.uniform1f(glUniforms.uIntensity, opt.intensity);
    gl.uniform1f(glUniforms.uIsDark, opt.isDark ? 1.0 : 0.0);
    gl.uniform3f(glUniforms.uColorA, opt.colA[0], opt.colA[1], opt.colA[2]);
    gl.uniform3f(glUniforms.uColorB, opt.colB[0], opt.colB[1], opt.colB[2]);
    gl.uniform3f(glUniforms.uColorC, opt.colC[0], opt.colC[1], opt.colC[2]);
    if (composerLocalRect) {
      const leftPx = composerLocalRect.left * dpr;
      const rightPx = composerLocalRect.right * dpr;
      const topPx = (cssHeight - composerLocalRect.top) * dpr;
      const bottomPx = (cssHeight - composerLocalRect.bottom) * dpr;
      gl.uniform4f(glUniforms.uComposerRect, leftPx, bottomPx, rightPx, topPx);
      gl.uniform1f(glUniforms.uComposerRadius, (composerLocalRect.radiusPx || 16) * dpr);
    } else {
      gl.uniform4f(glUniforms.uComposerRect, 0, 0, 0, 0);
      gl.uniform1f(glUniforms.uComposerRadius, 0);
    }

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function render2D(opt) {
    if (!ctx2d) return;
    ctx2d.save();
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, cssWidth, cssHeight);

    if (opt.intensity <= 0.001) {
      ctx2d.restore();
      return;
    }

    const baseAlpha = (opt.isDark ? (0.46 + surge * 0.22) : (0.42 + surge * 0.18)) * opt.intensity;
    const t = elapsedSec * (0.4 + surge * 0.5);

    // Base horizon bottom-up gradient
    const vGrad = ctx2d.createLinearGradient(0, cssHeight, 0, 0);
    vGrad.addColorStop(0, rgb01ToCss(opt.colA, baseAlpha));
    vGrad.addColorStop(clamp(0.32 + reach * 0.24, 0.25, 0.78), rgb01ToCss(opt.colB, baseAlpha * 0.58));
    vGrad.addColorStop(0.88, rgb01ToCss(opt.colC, baseAlpha * 0.14));
    vGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx2d.fillStyle = vGrad;
    ctx2d.fillRect(0, 0, cssWidth, cssHeight);

    // Dual undulating aurora curtains
    const bands = [
      { cx: cssWidth * (0.3 + Math.sin(t * 0.55) * 0.14), r: cssWidth * 0.44, col: opt.colB, a: baseAlpha * 0.65 },
      { cx: cssWidth * (0.72 + Math.cos(t * 0.48) * 0.14), r: cssWidth * 0.40, col: opt.colC, a: baseAlpha * 0.55 },
    ];
    for (const band of bands) {
      const cy = cssHeight * (1.06 - reach * 0.14);
      const rg = ctx2d.createRadialGradient(band.cx, cy, 0, band.cx, cy, Math.max(1, band.r));
      rg.addColorStop(0, rgb01ToCss(band.col, band.a));
      rg.addColorStop(0.55, rgb01ToCss(band.col, band.a * 0.28));
      rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx2d.fillStyle = rg;
      ctx2d.fillRect(0, 0, cssWidth, cssHeight);
    }

    // Clear the composer input box obstacle-avoidance zone so bottom gradient never appears inside it
    if (composerLocalRect) {
      const cx = clamp(composerLocalRect.left, 0, cssWidth);
      const cy = clamp(composerLocalRect.top, 0, cssHeight);
      const cr = clamp(composerLocalRect.right, 0, cssWidth);
      const cb = clamp(composerLocalRect.bottom, 0, cssHeight);
      if (cr > cx && cb > cy) {
        ctx2d.clearRect(cx, cy, cr - cx, cb - cy);
      }
    }

    ctx2d.restore();
  }

  function renderFrame() {
    if (!isEnabled() || hiddenByPluginView) {
      canvas.style.display = 'none';
      return;
    }
    canvas.style.display = 'block';
    const opt = getOpticalColors();
    if (backend === 'webgl2') {
      renderWebGL2(opt);
    } else if (backend === '2d') {
      render2D(opt);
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

    // 30fps cap (>= 33ms frame interval)
    if (lastRenderMs > 0 && now - lastRenderMs < FRAME_INTERVAL_MS) {
      rafId = reqRaf(tick);
      return;
    }

    const dtMs = Math.max(0, now - lastTickMs);
    lastTickMs = now;
    const dtSec = Math.min(dtMs / 1000, 0.1);

    if (lastRenderMs > 0) {
      const renderDelta = Math.max(1, now - lastRenderMs);
      const instFps = Math.min(30, 1000 / renderDelta);
      smoothedFps = smoothedFps === 0 ? instFps : smoothedFps * 0.8 + instFps * 0.2;
    }
    lastRenderMs = now;
    elapsedSec += dtSec;

    const active = isEffectivelyActive();
    const targetReach = active ? 0.95 : 0.68;
    const targetSurge = active ? 1.0 : 0.0;
    const rate = active ? 3.2 : 2.6;
    const alpha = 1 - Math.exp(-dtSec * rate);

    reach += (targetReach - reach) * alpha;
    surge += (targetSurge - surge) * alpha;

    if (active) {
      idleSinceMs = now;
    }

    renderFrame();

    if (!active) {
      const idleElapsed = now - idleSinceMs;
      const settled = Math.abs(surge) < 0.015 && Math.abs(reach - targetReach) < 0.02;
      if (idleElapsed >= idleSleepMs && settled) {
        surge = 0;
        reach = targetReach;
        renderFrame();
        enterSleep();
        return;
      }
      if (idleElapsed >= idleSleepMs * 1.5) {
        surge = 0;
        reach = targetReach;
        renderFrame();
        enterSleep();
        return;
      }
    }

    rafId = reqRaf(tick);
  }

  function wake() {
    if (disposed || pausedByVisibility || hiddenByPluginView || !isEnabled()) return;
    const now = getNow();
    if (isEffectivelyActive()) {
      idleSinceMs = now;
    }
    if (sleeping) {
      sleeping = false;
      lastTickMs = now;
      lastRenderMs = 0;
      if (!rafId) rafId = reqRaf(tick);
    }
  }

  function syncPluginViewVisibility() {
    const next = syncNonChatViewAttribute(doc, win);
    if (next === hiddenByPluginView) return next;
    hiddenByPluginView = next;
    if (hiddenByPluginView) {
      canvas.style.display = 'none';
      enterSleep();
    } else if (isEnabled()) {
      canvas.style.display = 'block';
      syncLayout();
      renderFrame();
      if (isEffectivelyActive()) {
        idleSinceMs = getNow();
        wake();
      }
    }
    return hiddenByPluginView;
  }

  function setActive(active) {
    if (disposed) return;
    const next = Boolean(active);
    const wasActive = isEffectivelyActive();
    manualActive = next;
    const nowActive = isEffectivelyActive();
    if (nowActive) {
      idleSinceMs = getNow();
      wake();
    } else if (wasActive && !nowActive) {
      idleSinceMs = getNow();
      wake();
    }
  }

  let mutationCheckQueued = false;
  const MutObs = win.MutationObserver ?? globalThis.MutationObserver;
  const mutationObserver = typeof MutObs === 'function'
    ? new MutObs((records) => {
        if (disposed || mutationCheckQueued) return;
        const onlySelf = Array.isArray(records) && records.length > 0 && records.every((r) => r.target === canvas);
        if (onlySelf) return;
        mutationCheckQueued = true;
        Promise.resolve().then(() => {
          mutationCheckQueued = false;
          if (disposed) return;
          if (syncPluginViewVisibility()) return;
          if (!container) {
            const { sidebarWidth, vw } = detectSidebarLayout(doc, win);
            if (sidebarWidth !== canvasLeft || Math.max(1, vw - sidebarWidth) !== cssWidth) {
              syncLayout();
              renderFrame();
            } else {
              refreshComposerRect();
              if (sleeping && isEnabled()) renderFrame();
            }
          } else {
            refreshComposerRect();
            if (sleeping && isEnabled()) renderFrame();
          }
          const nextDom = detectDomStreaming(doc);
          if (nextDom !== domActive) {
            domActive = nextDom;
            idleSinceMs = getNow();
            wake();
          }
        });
      })
    : null;

  if (mutationObserver && doc.body) {
    try {
      mutationObserver.observe(doc.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-streaming', 'data-generating', 'aria-busy', 'aria-selected', 'hidden'],
      });
    } catch {
      // Ignore mock observer failures
    }
  }

  function onResize() {
    if (disposed) return;
    syncLayout();
    renderFrame();
  }

  function onVisibilityChange() {
    pausedByVisibility = Boolean(doc.hidden);
    if (pausedByVisibility) {
      enterSleep();
    } else if (isEnabled()) {
      renderFrame();
      if (isEffectivelyActive()) wake();
    }
  }

  function onBlur() {
    pausedByVisibility = true;
    enterSleep();
  }

  function onFocus() {
    pausedByVisibility = Boolean(doc.hidden);
    if (!pausedByVisibility && isEnabled()) {
      renderFrame();
      if (isEffectivelyActive()) wake();
    }
  }

  function onContextLost(e) {
    e?.preventDefault?.();
    destroyWebGL2();
    // Swap to a fresh canvas element because a canvas previously bound to WebGL2 cannot acquire a 2D context
    const oldCanvas = canvas;
    oldCanvas.removeEventListener?.('webglcontextlost', onContextLost);
    oldCanvas.remove?.();
    canvas = createLayerCanvas();
    syncLayout();
    init2D();
    renderFrame();
  }

  win.addEventListener?.('resize', onResize, { passive: true });
  win.addEventListener?.('blur', onBlur);
  win.addEventListener?.('focus', onFocus);
  doc.addEventListener?.('visibilitychange', onVisibilityChange);
  canvas.addEventListener?.('webglcontextlost', onContextLost);

  function update() {
    if (disposed) return;
    hiddenByPluginView = syncNonChatViewAttribute(doc, win);
    if (!isEnabled() || hiddenByPluginView) {
      canvas.style.display = 'none';
      enterSleep();
      return;
    }
    canvas.style.display = 'block';
    syncLayout();
    renderFrame();
    if (isEffectivelyActive()) {
      wake();
    }
  }

  const unsubscribe = typeof configStore?.subscribe === 'function'
    ? configStore.subscribe(() => update())
    : () => {};

  syncLayout();
  renderFrame();
  if (isEnabled() && !pausedByVisibility && !hiddenByPluginView && isEffectivelyActive()) {
    wake();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    enterSleep();
    unsubscribe();
    mutationObserver?.disconnect?.();
    resizeObserver?.disconnect?.();
    observedSidebar = null;
    observedComposer = null;
    win.removeEventListener?.('resize', onResize);
    win.removeEventListener?.('blur', onBlur);
    win.removeEventListener?.('focus', onFocus);
    doc.removeEventListener?.('visibilitychange', onVisibilityChange);
    canvas.removeEventListener?.('webglcontextlost', onContextLost);
    destroyWebGL2();
    ctx2d = null;
    backend = 'none';
    canvas.remove?.();
  }

  function getStats() {
    return {
      active: !disposed && isEnabled() && !hiddenByPluginView && isEffectivelyActive(),
      sleeping,
      backend,
      fps: sleeping ? 0 : Math.round(smoothedFps),
      surge: Number(surge.toFixed(3)),
      reach: Number(reach.toFixed(3)),
      hiddenByPluginView,
    };
  }

  return {
    update,
    setActive,
    dispose,
    getStats,
  };
}
