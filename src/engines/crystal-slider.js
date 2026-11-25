export const PROXIMITY_ATTACK_SEC = 0.045;
export const PROXIMITY_RELEASE_SEC = 0.28;
export const STAR_COUNT = 22;
export const EFFORT_LEVELS = Object.freeze(['Off', 'Low', 'Medium', 'High', 'Max']);

const SPRING_STIFFNESS = 420;
const SPRING_DAMPING = 30;
const SPRING_FIXED_DT = 1 / 120;
const MAX_FRAME_DT = 0.05;
const CRYSTAL_STYLE_ID = 'dsh-obsidian-prism-crystal-style';
const PROXIMITY_RADIUS_PX = 115;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hash01(seed) {
  let x = (seed | 0) + 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x = (x ^ (x >>> 16)) >>> 0;
  return x / 4294967295;
}

function hexToRgb01(hex, fallback = [0.49, 0.61, 1.0]) {
  if (typeof hex !== 'string') return fallback;
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * Exponential asymmetric smoothing: fast optical wake-up (attackSec), slow crystalline decay (releaseSec).
 */
export function stepAsymmetricSmooth(
  current,
  target,
  dt,
  attackSec = PROXIMITY_ATTACK_SEC,
  releaseSec = PROXIMITY_RELEASE_SEC,
) {
  if (
    typeof current !== 'number' ||
    !Number.isFinite(current) ||
    typeof target !== 'number' ||
    !Number.isFinite(target) ||
    typeof dt !== 'number' ||
    !Number.isFinite(dt) ||
    dt <= 0
  ) {
    return current;
  }
  if (current === target) return target;

  const tau = target > current ? attackSec : releaseSec;
  if (typeof tau !== 'number' || !Number.isFinite(tau) || tau <= 0) {
    return target;
  }

  const alpha = 1 - Math.exp(-dt / tau);
  const next = current + (target - current) * alpha;
  if (target > current) {
    return next > target ? target : next < current ? current : next;
  }
  return next < target ? target : next > current ? current : next;
}

/**
 * Deterministic hash-based starfield layout in [0, 1] (zero Math.random()).
 */
export function generateStarfield(count = STAR_COUNT) {
  const n = typeof count === 'number' && Number.isFinite(count) ? Math.max(0, Math.floor(count)) : STAR_COUNT;
  const stars = [];
  for (let i = 0; i < n; i += 1) {
    const hU = hash01(i * 101 + 7);
    const hV = hash01(i * 197 + 19);
    const hSize = hash01(i * 313 + 41);
    const hBright = hash01(i * 449 + 67);
    const hPhase = hash01(i * 593 + 89);
    const hSpeed = hash01(i * 733 + 113);

    // Stratified across horizontal track to avoid visual clumping
    const cell = (i + 0.18 + hU * 0.64) / Math.max(1, n);
    stars.push({
      u: clamp(0.03 + cell * 0.94, 0, 1),
      v: clamp(0.14 + hV * 0.72, 0, 1),
      size: 0.28 + hSize * 0.72,
      brightness: 0.36 + hBright * 0.64,
      twinklePhase: hPhase,
      twinkleSpeed: 0.32 + hSpeed * 0.68,
    });
  }
  return stars;
}

function parseEffortIndex(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return clamp(Math.round(raw), 0, EFFORT_LEVELS.length - 1);
  }
  if (typeof raw !== 'string') return -1;
  const trimmed = raw.trim().toLowerCase();
  for (let i = 0; i < EFFORT_LEVELS.length; i += 1) {
    if (trimmed === EFFORT_LEVELS[i].toLowerCase()) return i;
  }
  const suffixMatch = trimmed.match(/[·•|\-]\s*(off|low|medium|high|max)\b/i);
  if (suffixMatch) {
    return parseEffortIndex(suffixMatch[1]);
  }
  return -1;
}

const CRYSTAL_VERTEX_SHADER = `#version 300 es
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

const CRYSTAL_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_res;
uniform vec2 u_pointer;
uniform float u_proximity;
uniform float u_time;
uniform float u_radius;
uniform float u_intensity;
uniform float u_isDark;
uniform vec3 u_accent;
uniform vec3 u_secondary;

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float roundedBoxSdf(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// Returns vec4(edgeDist, normalX, normalY, cellId)
vec4 facetVoronoi(vec2 x) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float f1 = 8.0;
  float f2 = 8.0;
  vec2 bestVec = vec2(0.0);
  float bestId = 0.0;

  for (int j = -1; j <= 1; j += 1) {
    for (int i = -1; i <= 1; i += 1) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g);
      // Cut-crystal faceted jitter (static crisp geometry)
      vec2 r = g + (0.18 + 0.64 * o) - f;
      float d = dot(r, r);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        bestVec = r;
        bestId = o.x;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }

  float edge = sqrt(f2) - sqrt(f1);
  vec2 normal = normalize(bestVec + vec2(1e-4));
  return vec4(edge, normal.x, normal.y, bestId);
}

// Cauchy-inspired spectral RGB dispersion across crystal facet angles
vec3 cauchySpectrum(float t, float isDark) {
  float a = fract(t) * 6.2831853;
  vec3 prism = 0.5 + 0.5 * cos(a + vec3(0.0, 2.0944, 4.1888));
  if (isDark > 0.5) {
    return mix(vec3(0.75, 0.85, 1.0), prism * 1.15, 0.72);
  }
  return mix(vec3(0.12, 0.25, 0.58), prism * 0.88, 0.76);
}

void main() {
  vec2 pxPos = v_uv * u_res;
  vec2 halfSize = u_res * 0.5;
  float rad = min(u_radius, min(halfSize.x, halfSize.y));
  float dBox = roundedBoxSdf(pxPos - halfSize, halfSize - vec2(0.5), rad);
  float clipMask = smoothstep(1.0, -0.5, dBox);
  if (clipMask <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }

  // Facet grid scaled cleanly to bar aspect ratio
  vec2 aspectUv = vec2(v_uv.x * (u_res.x / max(u_res.y, 1.0)), v_uv.y);
  vec2 vorCoord = aspectUv * 3.2;
  vec4 vor = facetVoronoi(vorCoord);
  float edgeDist = vor.x;
  vec2 fNorm = vor.yz;
  float cellId = vor.w;

  // Pointer optical light vector
  vec2 pDir = vec2(v_uv.x - u_pointer.x, (1.0 - v_uv.y) - u_pointer.y);
  float pDist = length(pDir * vec2(u_res.x / max(u_res.y, 1.0), 1.0));
  vec3 lightDir = normalize(vec3(-pDir.x * 2.2, pDir.y * 2.2, 0.65));
  vec3 surfNorm = normalize(vec3(fNorm * 0.68, 0.74));

  float ndl = max(dot(surfNorm, lightDir), 0.0);
  float spec = pow(ndl, 10.0) * (0.28 + u_proximity * 0.95);
  float glint = pow(max(dot(reflect(-lightDir, surfNorm), vec3(0.0, 0.0, 1.0)), 0.0), 22.0);
  float sweep = exp(-pDist * pDist * 1.45) * u_proximity;

  // Bevel ridges with Cauchy RGB chromatic dispersion offset
  float bevel = smoothstep(0.14, 0.012, edgeDist);
  float bevelR = smoothstep(0.13, 0.010, facetVoronoi(vorCoord + fNorm * 0.032).x);
  float bevelB = smoothstep(0.13, 0.010, facetVoronoi(vorCoord - fNorm * 0.032).x);
  vec3 dispersion = vec3(bevelR, bevel, bevelB);

  vec3 spectrum = cauchySpectrum(cellId + ndl * 0.45 + u_pointer.x * 0.35 + u_time * 0.04, u_isDark);
  vec3 baseFacet = mix(u_accent, u_secondary, cellId);
  vec3 rimHighlight = exp(-abs(dBox) * 0.55) * mix(u_accent, spectrum, 0.55);

  float energy = (0.14 + u_proximity * 0.86) * (0.42 + u_intensity * 0.68);
  vec3 col;
  float alpha;

  if (u_isDark > 0.5) {
    col = baseFacet * (0.18 + ndl * 0.38)
        + dispersion * spectrum * (0.55 + sweep * 0.75)
        + vec3(0.95, 0.98, 1.0) * (spec * 0.42 + glint * 0.58 * u_proximity)
        + rimHighlight * (0.45 + u_proximity * 0.55);
    alpha = clamp(
      (0.08 + bevel * 0.24 + spec * 0.24 + sweep * 0.22 + exp(-abs(dBox) * 0.6) * 0.38) * energy,
      0.0,
      0.72
    );
  } else {
    // Light mode: crisp jewel refraction & darker sapphire bevel edges so text remains legible
    col = mix(baseFacet * 0.75, spectrum, 0.45) * (0.35 + ndl * 0.45)
        + dispersion * spectrum * (0.48 + sweep * 0.62)
        + vec3(1.0) * (glint * 0.52 * u_proximity)
        + rimHighlight * (0.52 + u_proximity * 0.42);
    alpha = clamp(
      (0.06 + bevel * 0.22 + spec * 0.18 + sweep * 0.18 + exp(-abs(dBox) * 0.6) * 0.34) * energy,
      0.0,
      0.56
    );
  }

  alpha *= clipMask;
  fragColor = vec4(col * alpha, alpha);
}
`;

function createWebGL2CrystalRenderer(canvas) {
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

  const vs = compile(gl.VERTEX_SHADER, CRYSTAL_VERTEX_SHADER);
  const fs = compile(gl.FRAGMENT_SHADER, CRYSTAL_FRAGMENT_SHADER);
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
    pointer: gl.getUniformLocation(program, 'u_pointer'),
    proximity: gl.getUniformLocation(program, 'u_proximity'),
    time: gl.getUniformLocation(program, 'u_time'),
    radius: gl.getUniformLocation(program, 'u_radius'),
    intensity: gl.getUniformLocation(program, 'u_intensity'),
    isDark: gl.getUniformLocation(program, 'u_isDark'),
    accent: gl.getUniformLocation(program, 'u_accent'),
    secondary: gl.getUniformLocation(program, 'u_secondary'),
  };

  return {
    kind: 'webgl2',
    render(state, theme) {
      if (gl.isContextLost?.()) return false;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindVertexArray(vao);

      gl.uniform2f(locs.res, canvas.width, canvas.height);
      gl.uniform2f(locs.pointer, state.pointerU, state.pointerV);
      gl.uniform1f(locs.proximity, state.proximity);
      gl.uniform1f(locs.time, state.time);
      gl.uniform1f(locs.radius, state.borderRadius * state.dpr);
      gl.uniform1f(locs.intensity, theme.intensity);
      gl.uniform1f(locs.isDark, theme.isDark ? 1.0 : 0.0);
      gl.uniform3fv(locs.accent, theme.accentRgb);
      gl.uniform3fv(locs.secondary, theme.secondaryRgb);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    },
    dispose() {
      try {
        if (vao) gl.deleteVertexArray(vao);
        if (program) gl.deleteProgram(program);
      } catch {
        // Ignore teardown failures
      }
    },
  };
}

function drawRoundedClip(ctx, x, y, w, h, r) {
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

function createCanvas2DCrystalRenderer(canvas) {
  let ctx = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    return null;
  }
  if (!ctx) return null;

  // Precomputed deterministic triangular crystal facets in normalized [0..1] space
  const facets = [];
  const cols = 7;
  for (let i = 0; i < cols; i += 1) {
    const x0 = i / cols;
    const x1 = (i + 1) / cols;
    const xm = x0 + (0.28 + hash01(i * 29 + 5) * 0.44) / cols;
    const ym = 0.22 + hash01(i * 43 + 11) * 0.56;
    facets.push({ pts: [[x0, 0], [x1, 0], [xm, ym]], id: hash01(i * 71 + 3) });
    facets.push({ pts: [[x0, 1], [x1, 1], [xm, ym]], id: hash01(i * 89 + 17) });
    facets.push({ pts: [[x0, 0], [x0, 1], [xm, ym]], id: hash01(i * 107 + 23) });
  }

  return {
    kind: '2d',
    render(state, theme) {
      const w = canvas.width;
      const h = canvas.height;
      const cssW = Math.max(1, w / state.dpr);
      const cssH = Math.max(1, h / state.dpr);
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.scale(state.dpr, state.dpr);

      drawRoundedClip(ctx, 0.5, 0.5, cssW - 1, cssH - 1, state.borderRadius);
      ctx.clip();

      const energy = (0.14 + state.proximity * 0.86) * (0.45 + theme.intensity * 0.65);
      const ar = Math.round(theme.accentRgb[0] * 255);
      const ag = Math.round(theme.accentRgb[1] * 255);
      const ab = Math.round(theme.accentRgb[2] * 255);
      const sr = Math.round(theme.secondaryRgb[0] * 255);
      const sg = Math.round(theme.secondaryRgb[1] * 255);
      const sb = Math.round(theme.secondaryRgb[2] * 255);

      for (const f of facets) {
        ctx.beginPath();
        ctx.moveTo(f.pts[0][0] * cssW, f.pts[0][1] * cssH);
        ctx.lineTo(f.pts[1][0] * cssW, f.pts[1][1] * cssH);
        ctx.lineTo(f.pts[2][0] * cssW, f.pts[2][1] * cssH);
        ctx.closePath();

        const cx = (f.pts[0][0] + f.pts[1][0] + f.pts[2][0]) / 3;
        const dist = Math.abs(cx - state.pointerU);
        const lit = Math.exp(-dist * dist * 5.0) * state.proximity;
        const r = Math.round(ar * (1 - f.id) + sr * f.id);
        const g = Math.round(ag * (1 - f.id) + sg * f.id);
        const b = Math.round(ab * (1 - f.id) + sb * f.id);

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${((theme.isDark ? 0.14 : 0.09) + lit * 0.24) * energy})`;
        ctx.fill();
        ctx.strokeStyle = theme.isDark
          ? `rgba(210, 232, 255, ${(0.14 + lit * 0.42) * energy})`
          : `rgba(${r}, ${g}, ${b}, ${(0.22 + lit * 0.35) * energy})`;
        ctx.lineWidth = 0.75;
        ctx.stroke();
      }

      // Pointer dispersion glint
      if (state.proximity > 0.01) {
        const gx = state.pointerU * cssW;
        const gy = state.pointerV * cssH;
        const grad = ctx.createRadialGradient(gx, gy, 1, gx, gy, Math.max(cssW * 0.36, 48));
        grad.addColorStop(0, theme.isDark ? `rgba(255, 255, 255, ${0.32 * state.proximity})` : `rgba(${ar}, ${ag}, ${ab}, ${0.24 * state.proximity})`);
        grad.addColorStop(0.45, `rgba(${sr}, ${sg}, ${sb}, ${0.14 * state.proximity})`);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, cssW, cssH);
      }

      // Crisp prism outer rim
      drawRoundedClip(ctx, 0.75, 0.75, cssW - 1.5, cssH - 1.5, state.borderRadius);
      ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${(0.26 + state.proximity * 0.45) * energy})`;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.restore();
      return true;
    },
    dispose() {},
  };
}

function buildCrystalStyles() {
  return `
.dsh-prism-crystal-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 2;
  border-radius: inherit;
}
.dsh-prism-effort-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 0;
  border-radius: inherit;
}
.dsh-prism-effort-stops {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  align-items: center;
  gap: 2px;
  width: 100%;
  height: 100%;
  padding: 2px 4px;
  box-sizing: border-box;
}
.dsh-prism-effort-stop {
  appearance: none;
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 11px;
  font-weight: 500;
  line-height: 22px;
  border-radius: 999px;
  cursor: pointer;
  text-align: center;
  opacity: 0.72;
  transition: opacity 140ms ease, color 140ms ease, font-weight 140ms ease;
}
.dsh-prism-effort-stop:hover {
  opacity: 0.96;
}
.dsh-prism-effort-stop[data-active="true"] {
  opacity: 1;
  font-weight: 680;
}
`;
}

/**
 * Mounts WebGL2 Voronoi cut-crystal bars and 22-starfield reasoning effort tracks.
 */
export function mountCrystalSlider(configStore, opts = {}) {
  const doc = 'doc' in opts ? opts.doc : typeof document !== 'undefined' ? document : null;
  const win = 'win' in opts ? opts.win : typeof window !== 'undefined' ? window : null;
  const onEffortChange = typeof opts.onEffortChange === 'function' ? opts.onEffortChange : null;

  const stars = generateStarfield(STAR_COUNT);

  let disposed = false;
  let sleeping = true;
  let rafId = null;
  let lastFrameMs = 0;
  let elapsed = 0;
  let mutationTimer = null;
  let styleEl = null;
  let mutationObserver = null;

  let pointerClientX = -9999;
  let pointerClientY = -9999;
  let pointerKnown = false;

  const crystals = new Map(); // hostEl -> entry
  const efforts = new Map(); // hostEl -> entry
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
    return cfg?.modules?.crystalSlider !== false;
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
      intensity,
    };
  }

  function ensureStyleTag() {
    if (!doc?.head || styleEl) return;
    const existing = doc.getElementById?.(CRYSTAL_STYLE_ID);
    if (existing) {
      styleEl = existing;
      return;
    }
    styleEl = doc.createElement('style');
    styleEl.id = CRYSTAL_STYLE_ID;
    styleEl.textContent = buildCrystalStyles();
    doc.head.appendChild(styleEl);
  }

  function ensurePositioned(el) {
    const prevInlinePosition = el.style?.position ?? '';
    let changed = false;
    if (win && typeof win.getComputedStyle === 'function') {
      try {
        const cs = win.getComputedStyle(el);
        if (cs && cs.position === 'static') {
          el.style.position = 'relative';
          changed = true;
        }
      } catch {
        // Ignore style inspection issues
      }
    }
    return () => {
      if (changed && el.style) {
        el.style.position = prevInlinePosition;
      }
    };
  }

  function readBorderRadius(el) {
    if (win && typeof win.getComputedStyle === 'function') {
      try {
        const br = parseFloat(win.getComputedStyle(el)?.borderTopLeftRadius || '10');
        if (Number.isFinite(br)) return br;
      } catch {
        // Ignore
      }
    }
    return 10;
  }

  function updateEntryRect(entry) {
    if (!entry.host || typeof entry.host.getBoundingClientRect !== 'function') return;
    const r = entry.host.getBoundingClientRect();
    const w = Math.max(1, r.width);
    const h = Math.max(1, r.height);
    entry.rect = { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: w, height: h };
    entry.borderRadius = readBorderRadius(entry.host);
    const dpr = Math.min(win?.devicePixelRatio || 1, 2);
    entry.dpr = dpr;
    const pw = Math.max(1, Math.round(w * dpr));
    const ph = Math.max(1, Math.round(h * dpr));
    if (entry.canvas.width !== pw || entry.canvas.height !== ph) {
      entry.canvas.width = pw;
      entry.canvas.height = ph;
    }
  }

  function computePointerProximity(rect) {
    if (!pointerKnown || !rect || rect.width <= 0 || rect.height <= 0) {
      return { target: 0, u: 0.5, v: 0.5 };
    }
    const dx =
      pointerClientX < rect.left
        ? rect.left - pointerClientX
        : pointerClientX > rect.right
          ? pointerClientX - rect.right
          : 0;
    const dy =
      pointerClientY < rect.top
        ? rect.top - pointerClientY
        : pointerClientY > rect.bottom
          ? pointerClientY - rect.bottom
          : 0;
    const dist = Math.hypot(dx, dy);
    const target = clamp(1 - dist / PROXIMITY_RADIUS_PX, 0, 1);
    const u = clamp((pointerClientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const v = clamp((pointerClientY - rect.top) / Math.max(1, rect.height), 0, 1);
    return { target, u, v };
  }

  function attachCrystal(host) {
    if (crystals.has(host) || !doc) return;
    ensureStyleTag();

    const restorePos = ensurePositioned(host);
    const canvas = doc.createElement('canvas');
    canvas.className = 'dsh-prism-crystal-canvas';
    canvas.setAttribute('data-prism-crystal-overlay', 'true');
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);

    let renderer = createWebGL2CrystalRenderer(canvas) ?? createCanvas2DCrystalRenderer(canvas);
    const entry = {
      host,
      canvas,
      renderer,
      rect: { left: 0, top: 0, right: 0, bottom: 0, width: 1, height: 1 },
      borderRadius: 10,
      dpr: Math.min(win?.devicePixelRatio || 1, 2),
      proximity: 0,
      targetProximity: 0,
      pointerU: 0.5,
      pointerV: 0.5,
      time: 0,
      ro: null,
      dispose() {
        if (this.ro) {
          this.ro.disconnect();
          this.ro = null;
        }
        this.renderer?.dispose();
        this.canvas.remove?.();
        restorePos();
      },
    };

    const onContextLost = (e) => {
      e.preventDefault?.();
      if (entry.renderer?.kind === 'webgl2') {
        entry.renderer.dispose();
        entry.renderer = createCanvas2DCrystalRenderer(canvas);
        renderCrystalEntry(entry, getThemeParams());
      }
    };
    canvas.addEventListener?.('webglcontextlost', onContextLost);
    const origDispose = entry.dispose.bind(entry);
    entry.dispose = () => {
      canvas.removeEventListener?.('webglcontextlost', onContextLost);
      origDispose();
    };

    if (typeof win?.ResizeObserver === 'function') {
      entry.ro = new win.ResizeObserver(() => {
        updateEntryRect(entry);
        renderCrystalEntry(entry, getThemeParams());
      });
      entry.ro.observe(host);
    }

    updateEntryRect(entry);
    crystals.set(host, entry);
    renderCrystalEntry(entry, getThemeParams());
  }

  function renderCrystalEntry(entry, theme) {
    if (!entry.renderer) return;
    const ok = entry.renderer.render(entry, theme);
    if (ok === false && entry.renderer.kind === 'webgl2') {
      entry.renderer.dispose();
      entry.renderer = createCanvas2DCrystalRenderer(entry.canvas);
      entry.renderer?.render(entry, theme);
    }
  }

  function findNativeEffortButtons(host) {
    if (typeof host.querySelectorAll !== 'function') return [];
    const btns = [...host.querySelectorAll('button, [role="radio"], [role="option"], [data-effort-level]')];
    const matched = [];
    for (const btn of btns) {
      if (btn.hasAttribute?.('data-prism-effort-stop')) continue;
      const lvl = parseEffortIndex(btn.getAttribute?.('data-effort-level') || btn.textContent || '');
      if (lvl >= 0) {
        matched.push({ el: btn, index: lvl });
      }
    }
    return matched.length >= 2 ? matched : [];
  }

  function detectInitialEffortIndex(host, nativeButtons) {
    const attr =
      host.getAttribute?.('data-effort') ??
      host.getAttribute?.('data-prism-effort') ??
      host.getAttribute?.('data-reasoning-effort');
    const fromAttr = parseEffortIndex(attr || '');
    if (fromAttr >= 0) return fromAttr;

    for (const item of nativeButtons) {
      const el = item.el;
      if (
        el.getAttribute?.('aria-pressed') === 'true' ||
        el.getAttribute?.('aria-selected') === 'true' ||
        el.getAttribute?.('aria-checked') === 'true' ||
        el.getAttribute?.('data-active') === 'true' ||
        el.classList?.contains?.('active')
      ) {
        return item.index;
      }
    }

    const fromText = parseEffortIndex(host.textContent || '');
    return fromText >= 0 ? fromText : 1; // Default to 'Low' (index 1)
  }

  function renderEffortEntry(entry, theme) {
    const ctx = entry.ctx;
    if (!ctx) return;
    const w = entry.canvas.width;
    const h = entry.canvas.height;
    const cssW = Math.max(1, w / entry.dpr);
    const cssH = Math.max(1, h / entry.dpr);

    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.scale(entry.dpr, entry.dpr);

    drawRoundedClip(ctx, 0.5, 0.5, cssW - 1, cssH - 1, entry.borderRadius);
    ctx.clip();

    const ar = Math.round(theme.accentRgb[0] * 255);
    const ag = Math.round(theme.accentRgb[1] * 255);
    const ab = Math.round(theme.accentRgb[2] * 255);
    const sr = Math.round(theme.secondaryRgb[0] * 255);
    const sg = Math.round(theme.secondaryRgb[1] * 255);
    const sb = Math.round(theme.secondaryRgb[2] * 255);

    const padX = entry.compact ? 8 : Math.min(18, cssW * 0.08);
    const trackW = Math.max(1, cssW - padX * 2);
    const cy = cssH * 0.5;
    const normPos = clamp(entry.springPos / (EFFORT_LEVELS.length - 1), 0, 1);
    const detentX = padX + normPos * trackW;

    // Subtle cosmic backdrop gradient
    const bgGrad = ctx.createLinearGradient(0, 0, cssW, 0);
    if (theme.isDark) {
      bgGrad.addColorStop(0, `rgba(12, 15, 24, ${0.42 + entry.proximity * 0.16})`);
      bgGrad.addColorStop(Math.max(0.05, normPos), `rgba(${ar}, ${ag}, ${ab}, ${0.14 + entry.proximity * 0.12})`);
      bgGrad.addColorStop(1, 'rgba(12, 15, 24, 0.34)');
    } else {
      bgGrad.addColorStop(0, `rgba(228, 236, 248, ${0.46 + entry.proximity * 0.14})`);
      bgGrad.addColorStop(Math.max(0.05, normPos), `rgba(${ar}, ${ag}, ${ab}, ${0.12 + entry.proximity * 0.10})`);
      bgGrad.addColorStop(1, 'rgba(235, 241, 249, 0.38)');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, cssW, cssH);

    // 22 deterministic twinkling stars
    for (let i = 0; i < stars.length; i += 1) {
      const s = stars[i];
      const sx = s.u * cssW;
      const sy = s.v * cssH;
      const lit = s.u <= normPos + 0.04;
      const twinkle =
        0.55 +
        0.45 * Math.sin(s.twinklePhase * Math.PI * 2 + elapsed * (1.2 + s.twinkleSpeed * 2.6));
      const alpha =
        s.brightness *
        twinkle *
        (lit ? 0.65 + entry.proximity * 0.35 : 0.25 + entry.proximity * 0.18) *
        (0.45 + theme.intensity * 0.55);
      const radius = 0.65 + s.size * 1.15;

      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      if (lit) {
        ctx.fillStyle = theme.isDark
          ? `rgba(${Math.min(255, ar + 90)}, ${Math.min(255, ag + 90)}, ${Math.min(255, ab + 90)}, ${alpha})`
          : `rgba(${ar}, ${ag}, ${ab}, ${alpha})`;
      } else {
        ctx.fillStyle = theme.isDark
          ? `rgba(215, 226, 248, ${alpha})`
          : `rgba(52, 72, 104, ${alpha * 0.85})`;
      }
      ctx.fill();
    }

    // Track rail & glowing energy trail
    const railY = entry.compact ? cssH - 3.5 : cy;
    ctx.beginPath();
    ctx.moveTo(padX, railY);
    ctx.lineTo(padX + trackW, railY);
    ctx.strokeStyle = theme.isDark ? 'rgba(232, 236, 244, 0.14)' : 'rgba(24, 33, 47, 0.14)';
    ctx.lineWidth = entry.compact ? 2 : 2.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    if (normPos > 0.002) {
      const trailGrad = ctx.createLinearGradient(padX, railY, detentX, railY);
      trailGrad.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, ${theme.isDark ? 0.72 : 0.62})`);
      trailGrad.addColorStop(1, `rgba(${sr}, ${sg}, ${sb}, ${theme.isDark ? 0.95 : 0.88})`);
      ctx.beginPath();
      ctx.moveTo(padX, railY);
      ctx.lineTo(detentX, railY);
      ctx.strokeStyle = trailGrad;
      ctx.lineWidth = entry.compact ? 2.2 : 3.2;
      ctx.stroke();
    }

    // Glowing spring detent pill/orb
    if (!entry.compact) {
      const orbRadius = Math.min(13, cssH * 0.36);
      const glow = ctx.createRadialGradient(detentX, cy, 1, detentX, cy, orbRadius * 2.1);
      glow.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, ${(theme.isDark ? 0.48 : 0.34) + entry.proximity * 0.24})`);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(detentX, cy, orbRadius * 2.1, 0, Math.PI * 2);
      ctx.fill();

      const pillW = Math.max(36, trackW / EFFORT_LEVELS.length);
      const pillH = Math.max(18, cssH - 6);
      drawRoundedClip(ctx, detentX - pillW * 0.5, cy - pillH * 0.5, pillW, pillH, pillH * 0.5);
      ctx.fillStyle = theme.isDark
        ? `rgba(${ar}, ${ag}, ${ab}, ${0.24 + entry.proximity * 0.14})`
        : `rgba(${ar}, ${ag}, ${ab}, ${0.18 + entry.proximity * 0.10})`;
      ctx.fill();
      ctx.strokeStyle = theme.isDark
        ? `rgba(240, 246, 255, ${0.42 + entry.proximity * 0.28})`
        : `rgba(${ar}, ${ag}, ${ab}, ${0.52 + entry.proximity * 0.24})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.restore();
  }

  function attachEffort(host) {
    if (efforts.has(host) || !doc) return;
    ensureStyleTag();

    const restorePos = ensurePositioned(host);
    const nativeButtons = findNativeEffortButtons(host);
    const isExplicitTrack =
      host.hasAttribute?.('data-prism-effort') ||
      host.hasAttribute?.('data-effort-selector') ||
      host.hasAttribute?.('data-reasoning-effort') ||
      host.classList?.contains?.('dsh-effort-selector');
    const compact = !isExplicitTrack && nativeButtons.length === 0;
    const initialIdx = detectInitialEffortIndex(host, nativeButtons);

    const canvas = doc.createElement('canvas');
    canvas.className = 'dsh-prism-effort-canvas';
    canvas.setAttribute('data-prism-effort-overlay', 'true');
    canvas.setAttribute('aria-hidden', 'true');
    if (host.firstChild) {
      host.insertBefore(canvas, host.firstChild);
    } else {
      host.appendChild(canvas);
    }

    let ctx = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }

    let stopsWrap = null;
    const stopButtons = [];
    const entryCleanups = [];

    const entry = {
      host,
      canvas,
      ctx,
      compact,
      rect: { left: 0, top: 0, right: 0, bottom: 0, width: 1, height: 1 },
      borderRadius: 10,
      dpr: Math.min(win?.devicePixelRatio || 1, 2),
      levelIndex: initialIdx,
      springPos: initialIdx,
      springVel: 0,
      springAccum: 0,
      proximity: 0,
      targetProximity: 0,
      ro: null,
      setLevel(nextIdx, emit = false) {
        const clamped = clamp(Math.round(nextIdx), 0, EFFORT_LEVELS.length - 1);
        this.levelIndex = clamped;
        const level = EFFORT_LEVELS[clamped];
        if (stopButtons.length > 0) {
          for (let i = 0; i < stopButtons.length; i += 1) {
            stopButtons[i].setAttribute('data-active', String(i === clamped));
            stopButtons[i].setAttribute('aria-pressed', String(i === clamped));
          }
        }
        if (emit) {
          host.setAttribute?.('data-effort', level);
          try {
            if (typeof win?.CustomEvent === 'function') {
              host.dispatchEvent?.(
                new win.CustomEvent('prism-effort-change', {
                  bubbles: true,
                  detail: { level, index: clamped },
                }),
              );
            }
          } catch {
            // Ignore CustomEvent issues
          }
          onEffortChange?.(level, clamped);
        }
        wake();
      },
      dispose() {
        if (this.ro) {
          this.ro.disconnect();
          this.ro = null;
        }
        while (entryCleanups.length > 0) {
          entryCleanups.pop()();
        }
        if (stopsWrap) {
          stopsWrap.remove?.();
          stopsWrap = null;
        }
        this.canvas.remove?.();
        restorePos();
      },
    };

    if (nativeButtons.length > 0) {
      for (const item of nativeButtons) {
        const onClick = () => {
          entry.setLevel(item.index, true);
        };
        item.el.addEventListener?.('click', onClick);
        entryCleanups.push(() => item.el.removeEventListener?.('click', onClick));
      }
    } else if (!compact) {
      // Declarative [data-prism-effort] container without native buttons -> render accessible stops
      stopsWrap = doc.createElement('div');
      stopsWrap.className = 'dsh-prism-effort-stops';
      stopsWrap.setAttribute('role', 'group');
      stopsWrap.setAttribute('aria-label', '推理强度档位');

      for (let i = 0; i < EFFORT_LEVELS.length; i += 1) {
        const lvl = EFFORT_LEVELS[i];
        const btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'dsh-prism-effort-stop';
        btn.textContent = lvl;
        btn.setAttribute('data-prism-effort-stop', lvl);
        btn.setAttribute('data-active', String(i === initialIdx));
        btn.setAttribute('aria-pressed', String(i === initialIdx));
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          entry.setLevel(i, true);
        });
        stopsWrap.appendChild(btn);
        stopButtons.push(btn);
      }
      host.appendChild(stopsWrap);
    }

    if (typeof win?.ResizeObserver === 'function') {
      entry.ro = new win.ResizeObserver(() => {
        updateEntryRect(entry);
        renderEffortEntry(entry, getThemeParams());
      });
      entry.ro.observe(host);
    }

    updateEntryRect(entry);
    efforts.set(host, entry);
    renderEffortEntry(entry, getThemeParams());
  }

  function discoverTargets() {
    if (disposed || !doc || typeof doc.querySelectorAll !== 'function' || !isEnabled()) return;

    // 1. Prune detached hosts
    for (const [host, entry] of [...crystals.entries()]) {
      if (!host.isConnected && (!doc.body || !doc.body.contains?.(host))) {
        entry.dispose();
        crystals.delete(host);
      }
    }
    for (const [host, entry] of [...efforts.entries()]) {
      if (!host.isConnected && (!doc.body || !doc.body.contains?.(host))) {
        entry.dispose();
        efforts.delete(host);
      }
    }

    // 2. Discover Voronoi crystal bars
    const crystalNodes = doc.querySelectorAll(
      '[data-prism-crystal], [data-model-menu-header], [data-model-crystal], .dsh-model-menu-header, [role="menu"] [data-high-tier]',
    );
    for (const el of crystalNodes) {
      if (
        el &&
        !el.hasAttribute?.('data-prism-crystal-overlay') &&
        !el.hasAttribute?.('data-dsh-prism-vial') &&
        !el.closest?.('[data-dsh-prism-vial]')
      ) {
        attachCrystal(el);
      }
    }

    // 3. Discover 22-starfield reasoning effort tracks
    const effortNodes = doc.querySelectorAll(
      '[data-prism-effort], [data-effort-selector], [data-reasoning-effort], [data-model-effort], .dsh-effort-selector',
    );
    for (const el of effortNodes) {
      if (
        el &&
        !el.hasAttribute?.('data-prism-effort-overlay') &&
        !el.hasAttribute?.('data-dsh-prism-vial') &&
        !el.closest?.('[data-dsh-prism-vial]')
      ) {
        attachEffort(el);
      }
    }

    // 4. Heuristic match for DeepSeek Harness inline effort pill (e.g. "DeepSeek-V4.1-Flash · Low")
    const pillCandidates = doc.querySelectorAll('button, [role="button"]');
    const modelEffortRe = /DeepSeek[^\n]{0,28}[·•]\s*(Off|Low|Medium|High|Max)\b/i;
    for (const el of pillCandidates) {
      if (efforts.has(el) || crystals.has(el) || el.closest?.('[data-dsh-prism-vial]')) continue;
      if (el.closest?.('[data-prism-effort], [data-effort-selector], [data-reasoning-effort]')) continue;
      const txt = (el.textContent || '').trim();
      if (txt.length > 0 && txt.length <= 48 && modelEffortRe.test(txt)) {
        attachEffort(el);
      }
    }

    // 5. Sync active effort index if host DOM updated (e.g. pill text or active native stop)
    for (const [host, entry] of efforts.entries()) {
      const nativeButtons = findNativeEffortButtons(host);
      const detected = detectInitialEffortIndex(host, nativeButtons);
      if (detected >= 0 && detected !== entry.levelIndex) {
        entry.setLevel(detected, false);
      }
    }
  }

  function detachAll() {
    for (const entry of crystals.values()) {
      entry.dispose();
    }
    crystals.clear();
    for (const entry of efforts.values()) {
      entry.dispose();
    }
    efforts.clear();
  }

  function stopLoop() {
    if (rafId !== null && win && typeof win.cancelAnimationFrame === 'function') {
      win.cancelAnimationFrame(rafId);
    }
    rafId = null;
    sleeping = true;
  }

  function stepEffortSpring(entry, dt) {
    entry.springAccum += dt;
    let steps = 0;
    while (entry.springAccum >= SPRING_FIXED_DT && steps < 8) {
      entry.springAccum -= SPRING_FIXED_DT;
      const force = SPRING_STIFFNESS * (entry.levelIndex - entry.springPos) - SPRING_DAMPING * entry.springVel;
      entry.springVel += force * SPRING_FIXED_DT;
      entry.springPos += entry.springVel * SPRING_FIXED_DT;
      steps += 1;
    }
    if (Math.abs(entry.levelIndex - entry.springPos) < 0.001 && Math.abs(entry.springVel) < 0.002) {
      entry.springPos = entry.levelIndex;
      entry.springVel = 0;
      return true;
    }
    return false;
  }

  function tick(now) {
    rafId = null;
    if (disposed || !isEnabled() || doc?.hidden) {
      stopLoop();
      return;
    }

    const rawDt = lastFrameMs > 0 ? (now - lastFrameMs) / 1000 : 1 / 60;
    lastFrameMs = now;
    const dt = clamp(rawDt, 0.0005, MAX_FRAME_DT);
    elapsed += dt;

    const theme = getThemeParams();
    let anyActive = false;

    for (const entry of crystals.values()) {
      const p = computePointerProximity(entry.rect);
      entry.targetProximity = p.target;
      if (p.target > 0.001) {
        entry.pointerU = p.u;
        entry.pointerV = p.v;
      }
      entry.proximity = stepAsymmetricSmooth(
        entry.proximity,
        entry.targetProximity,
        dt,
        PROXIMITY_ATTACK_SEC,
        PROXIMITY_RELEASE_SEC,
      );
      entry.time = elapsed;

      if (entry.proximity < 0.002 && entry.targetProximity === 0) {
        entry.proximity = 0;
      } else {
        anyActive = true;
      }
      renderCrystalEntry(entry, theme);
    }

    for (const entry of efforts.values()) {
      const p = computePointerProximity(entry.rect);
      entry.targetProximity = p.target;
      entry.proximity = stepAsymmetricSmooth(
        entry.proximity,
        entry.targetProximity,
        dt,
        PROXIMITY_ATTACK_SEC,
        PROXIMITY_RELEASE_SEC,
      );
      const springSettled = stepEffortSpring(entry, dt);
      if (entry.proximity < 0.002 && entry.targetProximity === 0) {
        entry.proximity = 0;
      } else {
        anyActive = true;
      }
      if (!springSettled) {
        anyActive = true;
      }
      renderEffortEntry(entry, theme);
    }

    if (!anyActive) {
      stopLoop();
      return;
    }

    if (win && typeof win.requestAnimationFrame === 'function') {
      rafId = win.requestAnimationFrame(tick);
    }
  }

  function wake() {
    if (disposed || !isEnabled() || doc?.hidden) return;
    if (crystals.size === 0 && efforts.size === 0) return;
    sleeping = false;
    if (rafId === null && win && typeof win.requestAnimationFrame === 'function') {
      lastFrameMs = 0;
      rafId = win.requestAnimationFrame(tick);
    }
  }

  function scheduleDiscovery() {
    if (disposed || !isEnabled() || mutationTimer !== null) return;
    if (win && typeof win.setTimeout === 'function') {
      mutationTimer = win.setTimeout(() => {
        mutationTimer = null;
        discoverTargets();
      }, 48);
    } else {
      discoverTargets();
    }
  }

  function syncAllRects() {
    for (const entry of crystals.values()) updateEntryRect(entry);
    for (const entry of efforts.values()) updateEntryRect(entry);
  }

  function mountHostListeners() {
    if (!doc || !win) return;

    addListener(
      win,
      'pointermove',
      (e) => {
        pointerClientX = e.clientX;
        pointerClientY = e.clientY;
        pointerKnown = true;
        if (crystals.size === 0 && efforts.size === 0) return;

        // Check cached rects only (zero forced reflow)
        for (const entry of crystals.values()) {
          if (computePointerProximity(entry.rect).target > 0.002 || entry.proximity > 0.002) {
            wake();
            return;
          }
        }
        for (const entry of efforts.values()) {
          if (computePointerProximity(entry.rect).target > 0.002 || entry.proximity > 0.002) {
            wake();
            return;
          }
        }
      },
      { passive: true },
    );

    addListener(doc, 'pointerleave', () => {
      pointerKnown = false;
      if (crystals.size > 0 || efforts.size > 0) wake();
    });

    addListener(doc, 'visibilitychange', () => {
      if (doc.hidden) stopLoop();
    });
    addListener(win, 'blur', () => {
      pointerKnown = false;
      stopLoop();
    });
    addListener(win, 'resize', () => syncAllRects(), { passive: true });
    addListener(win, 'scroll', () => syncAllRects(), { passive: true, capture: true });

    if (typeof win.MutationObserver === 'function' && doc.body) {
      const isOwnNode = (node) =>
        Boolean(
          node?.hasAttribute?.('data-prism-crystal-overlay') ||
            node?.hasAttribute?.('data-prism-effort-overlay') ||
            node?.hasAttribute?.('data-prism-effort-stop') ||
            node?.classList?.contains?.('dsh-prism-effort-stops') ||
            node?.hasAttribute?.('data-dsh-prism-vial') ||
            node?.closest?.('[data-dsh-prism-vial]'),
        );

      mutationObserver = new win.MutationObserver((mutations) => {
        for (const m of mutations) {
          if (isOwnNode(m.target)) continue;
          if (m.type === 'childList') {
            const touched = [...(m.addedNodes || []), ...(m.removedNodes || [])];
            if (touched.length > 0 && touched.every(isOwnNode)) continue;
          }
          scheduleDiscovery();
          return;
        }
      });
      mutationObserver.observe(doc.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['data-effort', 'data-active', 'aria-pressed', 'aria-selected', 'class'],
      });
    }
  }

  function refreshTargets() {
    if (disposed) return;
    if (!isEnabled()) {
      stopLoop();
      detachAll();
      return;
    }
    discoverTargets();
    const theme = getThemeParams();
    for (const entry of crystals.values()) renderCrystalEntry(entry, theme);
    for (const entry of efforts.values()) renderEffortEntry(entry, theme);
  }

  function update() {
    if (disposed) return;
    if (!isEnabled()) {
      stopLoop();
      detachAll();
      return;
    }
    refreshTargets();
  }

  const unsubscribe =
    typeof configStore?.subscribe === 'function' ? configStore.subscribe(() => update()) : () => {};

  mountHostListeners();
  if (isEnabled()) {
    discoverTargets();
  }

  function getStats() {
    let rendererKind = 'none';
    for (const entry of crystals.values()) {
      if (entry.renderer?.kind) {
        rendererKind = entry.renderer.kind;
        break;
      }
    }
    if (rendererKind === 'none' && efforts.size > 0) {
      rendererKind = '2d';
    }
    return {
      crystalCount: crystals.size,
      effortCount: efforts.size,
      activeLoops: rafId !== null ? 1 : 0,
      sleeping,
      renderer: rendererKind,
      mounted: crystals.size > 0 || efforts.size > 0,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stopLoop();
    unsubscribe();
    if (mutationTimer !== null && win && typeof win.clearTimeout === 'function') {
      win.clearTimeout(mutationTimer);
      mutationTimer = null;
    }
    if (mutationObserver) {
      mutationObserver.disconnect();
      mutationObserver = null;
    }
    while (cleanups.length > 0) {
      cleanups.pop()();
    }
    detachAll();
    if (styleEl) {
      styleEl.remove?.();
      styleEl = null;
    }
  }

  return {
    update,
    refreshTargets,
    dispose,
    getStats,
  };
}
