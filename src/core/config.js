const THEME_MODES = new Set(['auto', 'dark', 'light']);
const DARK_PALETTES = new Set(['obsidian', 'warm']);
const LIGHT_PALETTES = new Set(['crystal', 'alabaster']);

export const DEFAULT_CONFIG = Object.freeze({
  themeMode: 'auto',
  darkPalette: 'obsidian',
  lightPalette: 'crystal',
  accent: 'default',
  ambientIntensity: 0.85,
  preset: 'full',
  modules: Object.freeze({
    rippleMatrix: true,
    prismRim: true,
    horizonAurora: true,
    contextVial: true,
    crystalSlider: true,
    themeStyles: true,
    whaleCompanions: true,
    homeStage: true,
  }),
  vialPosition: Object.freeze({ x: null, y: null }),
});

const MODULE_KEYS = new Set(Object.keys(DEFAULT_CONFIG.modules));

export const PALETTES = Object.freeze({
  obsidian: Object.freeze({
    id: 'obsidian',
    label: '深空黑曜',
    isDark: true,
    sidebar: '#08090D',
    canvas: '#101218',
    surface: '#171A22',
    ink: '#E8ECF4',
    inkMuted: '#94A0B8',
    inkRgb: Object.freeze([232, 236, 244]),
    waveRgb: Object.freeze([130, 170, 255]),
    rimStops: Object.freeze(['#60A5FA', '#A78BFA', '#38BDF8', '#E2E8F0']),
    accentHex: '#7C9CFF',
    borderCss: 'rgba(232, 236, 244, 0.10)',
    composerBg: '#171A22',
    scrollbarThumb: 'rgba(232, 236, 244, 0.18)',
    scrollbarThumbHover: 'rgba(232, 236, 244, 0.32)',
  }),
  warm: Object.freeze({
    id: 'warm',
    label: '暖炭玄岩',
    isDark: true,
    sidebar: '#0E0D0C',
    canvas: '#151413',
    surface: '#1E1C1A',
    ink: '#EFECE6',
    inkMuted: '#A8A297',
    inkRgb: Object.freeze([239, 236, 230]),
    waveRgb: Object.freeze([236, 184, 118]),
    rimStops: Object.freeze(['#F59E0B', '#FDBA74', '#E5C07B', '#F5EFE6']),
    accentHex: '#E5A95C',
    borderCss: 'rgba(239, 236, 230, 0.10)',
    composerBg: '#1E1C1A',
    scrollbarThumb: 'rgba(239, 236, 230, 0.18)',
    scrollbarThumbHover: 'rgba(239, 236, 230, 0.32)',
  }),
  crystal: Object.freeze({
    id: 'crystal',
    label: '白昼冷晶',
    isDark: false,
    sidebar: '#E3EBF6',
    canvas: '#F6F9FD',
    surface: '#FFFFFF',
    ink: '#18212F',
    inkMuted: '#5B6B82',
    inkRgb: Object.freeze([24, 33, 47]),
    waveRgb: Object.freeze([59, 116, 226]),
    rimStops: Object.freeze(['#2563EB', '#0284C7', '#7C3AED', '#38BDF8']),
    accentHex: '#2563EB',
    borderCss: 'rgba(15, 23, 42, 0.09)',
    composerBg: '#FFFFFF',
    scrollbarThumb: 'rgba(24, 33, 47, 0.18)',
    scrollbarThumbHover: 'rgba(24, 33, 47, 0.32)',
  }),
  alabaster: Object.freeze({
    id: 'alabaster',
    label: '暖白画册',
    isDark: false,
    sidebar: '#E6E0D3',
    canvas: '#F6F3EB',
    surface: '#FFFDF9',
    ink: '#26211B',
    inkMuted: '#6F6559',
    inkRgb: Object.freeze([38, 33, 27]),
    waveRgb: Object.freeze([178, 118, 56]),
    rimStops: Object.freeze(['#B45309', '#D97706', '#9A6B4C', '#E09F5A']),
    accentHex: '#B45309',
    borderCss: 'rgba(38, 33, 27, 0.09)',
    composerBg: '#FFFDF9',
    scrollbarThumb: 'rgba(38, 33, 27, 0.18)',
    scrollbarThumbHover: 'rgba(38, 33, 27, 0.32)',
  }),
});

export const ACCENTS = Object.freeze({
  default: Object.freeze({
    id: 'default',
    label: '棱镜光谱',
    code: 0,
    dark: Object.freeze({
      primary: '#7C9CFF',
      secondary: '#C084FC',
      glow: 'rgba(124, 156, 255, 0.34)',
      stops: Object.freeze(['#38BDF8', '#818CF8', '#C084FC', '#F472B6']),
      rgb: Object.freeze([124, 156, 255]),
      selectionBg: 'rgba(124, 156, 255, 0.28)',
    }),
    light: Object.freeze({
      primary: '#2563EB',
      secondary: '#7C3AED',
      glow: 'rgba(37, 99, 235, 0.22)',
      stops: Object.freeze(['#0284C7', '#2563EB', '#7C3AED', '#DB2777']),
      rgb: Object.freeze([37, 99, 235]),
      selectionBg: 'rgba(37, 99, 235, 0.18)',
    }),
  }),
  cobalt: Object.freeze({
    id: 'cobalt',
    label: '钴蓝深海',
    code: 1,
    dark: Object.freeze({
      primary: '#38BDF8',
      secondary: '#3B82F6',
      glow: 'rgba(56, 189, 248, 0.34)',
      stops: Object.freeze(['#22D3EE', '#38BDF8', '#3B82F6', '#60A5FA']),
      rgb: Object.freeze([56, 189, 248]),
      selectionBg: 'rgba(56, 189, 248, 0.26)',
    }),
    light: Object.freeze({
      primary: '#0369A1',
      secondary: '#1D4ED8',
      glow: 'rgba(3, 105, 161, 0.22)',
      stops: Object.freeze(['#0891B2', '#0284C7', '#1D4ED8', '#2563EB']),
      rgb: Object.freeze([3, 105, 161]),
      selectionBg: 'rgba(2, 132, 199, 0.18)',
    }),
  }),
  iris: Object.freeze({
    id: 'iris',
    label: '鸢尾星云',
    code: 2,
    dark: Object.freeze({
      primary: '#A78BFA',
      secondary: '#F472B6',
      glow: 'rgba(167, 139, 250, 0.34)',
      stops: Object.freeze(['#818CF8', '#A78BFA', '#C084FC', '#F472B6']),
      rgb: Object.freeze([167, 139, 250]),
      selectionBg: 'rgba(167, 139, 250, 0.28)',
    }),
    light: Object.freeze({
      primary: '#6D28D9',
      secondary: '#BE185D',
      glow: 'rgba(109, 40, 217, 0.22)',
      stops: Object.freeze(['#4F46E5', '#7C3AED', '#9333EA', '#DB2777']),
      rgb: Object.freeze([109, 40, 217]),
      selectionBg: 'rgba(124, 58, 237, 0.18)',
    }),
  }),
  amber: Object.freeze({
    id: 'amber',
    label: '琥珀日冕',
    code: 3,
    dark: Object.freeze({
      primary: '#F59E0B',
      secondary: '#FB7185',
      glow: 'rgba(245, 158, 11, 0.34)',
      stops: Object.freeze(['#FBBF24', '#F59E0B', '#FB923C', '#FB7185']),
      rgb: Object.freeze([245, 158, 11]),
      selectionBg: 'rgba(245, 158, 11, 0.26)',
    }),
    light: Object.freeze({
      primary: '#B45309',
      secondary: '#C2410C',
      glow: 'rgba(180, 83, 9, 0.22)',
      stops: Object.freeze(['#D97706', '#B45309', '#C2410C', '#BE123C']),
      rgb: Object.freeze([180, 83, 9]),
      selectionBg: 'rgba(217, 119, 6, 0.18)',
    }),
  }),
  mono: Object.freeze({
    id: 'mono',
    label: '玄霜单色',
    code: 4,
    dark: Object.freeze({
      primary: '#E2E8F0',
      secondary: '#94A3B8',
      glow: 'rgba(226, 232, 240, 0.28)',
      stops: Object.freeze(['#F8FAFC', '#CBD5E1', '#94A3B8', '#E2E8F0']),
      rgb: Object.freeze([226, 232, 240]),
      selectionBg: 'rgba(226, 232, 240, 0.22)',
    }),
    light: Object.freeze({
      primary: '#334155',
      secondary: '#64748B',
      glow: 'rgba(51, 65, 85, 0.18)',
      stops: Object.freeze(['#1E293B', '#334155', '#64748B', '#475569']),
      rgb: Object.freeze([51, 65, 85]),
      selectionBg: 'rgba(51, 65, 85, 0.16)',
    }),
  }),
});

export const PRESETS = Object.freeze({
  full: Object.freeze({
    id: 'full',
    label: '完整光学',
    ambientIntensity: 0.85,
    modules: Object.freeze({
      rippleMatrix: true,
      prismRim: true,
      horizonAurora: true,
      contextVial: true,
      crystalSlider: true,
      themeStyles: true,
      whaleCompanions: true,
      homeStage: true,
    }),
  }),
  focus: Object.freeze({
    id: 'focus',
    label: '专注均衡',
    ambientIntensity: 0.55,
    modules: Object.freeze({
      rippleMatrix: false,
      prismRim: true,
      horizonAurora: true,
      contextVial: true,
      crystalSlider: true,
      themeStyles: true,
      whaleCompanions: true,
      homeStage: true,
    }),
  }),
  silent: Object.freeze({
    id: 'silent',
    label: '静默零动画',
    ambientIntensity: 0,
    modules: Object.freeze({
      rippleMatrix: false,
      prismRim: false,
      horizonAurora: false,
      contextVial: false,
      crystalSlider: false,
      themeStyles: true,
      whaleCompanions: false,
      homeStage: true,
    }),
  }),
});

const ACCENT_IDS = new Set(Object.keys(ACCENTS));
const PRESET_IDS = new Set(Object.keys(PRESETS));

function cloneConfig(cfg) {
  return {
    themeMode: cfg.themeMode,
    darkPalette: cfg.darkPalette,
    lightPalette: cfg.lightPalette,
    accent: cfg.accent,
    ambientIntensity: cfg.ambientIntensity,
    preset: cfg.preset,
    modules: { ...cfg.modules },
    vialPosition: { ...cfg.vialPosition },
  };
}

function clampUnit(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function mergeConfig(base, partial) {
  const next = cloneConfig(base);
  if (!partial || typeof partial !== 'object') return next;

  if (THEME_MODES.has(partial.themeMode)) {
    next.themeMode = partial.themeMode;
  }
  if (DARK_PALETTES.has(partial.darkPalette)) {
    next.darkPalette = partial.darkPalette;
  }
  if (LIGHT_PALETTES.has(partial.lightPalette)) {
    next.lightPalette = partial.lightPalette;
  }
  if (ACCENT_IDS.has(partial.accent)) {
    next.accent = partial.accent;
  }
  if (PRESET_IDS.has(partial.preset)) {
    next.preset = partial.preset;
  }
  if ('ambientIntensity' in partial) {
    const clamped = clampUnit(partial.ambientIntensity);
    if (clamped !== null) {
      next.ambientIntensity = clamped;
    }
  }
  if (partial.modules && typeof partial.modules === 'object') {
    for (const [key, val] of Object.entries(partial.modules)) {
      if (MODULE_KEYS.has(key) && typeof val === 'boolean') {
        next.modules[key] = val;
      }
    }
  }
  if (partial.vialPosition && typeof partial.vialPosition === 'object') {
    for (const axis of ['x', 'y']) {
      if (axis in partial.vialPosition) {
        const coord = partial.vialPosition[axis];
        if (coord === null || (typeof coord === 'number' && Number.isFinite(coord))) {
          next.vialPosition[axis] = coord;
        }
      }
    }
  }

  return next;
}

function parseRgbColor(colorStr) {
  if (typeof colorStr !== 'string' || !colorStr) return null;
  const match = colorStr
    .trim()
    .match(/^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i);
  if (!match) return null;
  const r = Number(match[1]);
  const g = Number(match[2]);
  const b = Number(match[3]);
  const a = match[4] !== undefined ? Number(match[4]) : 1;
  if (![r, g, b, a].every(Number.isFinite)) return null;
  return { r, g, b, a };
}

function checkThemeAttribute(el) {
  if (!el || typeof el.getAttribute !== 'function') return null;
  const raw =
    el.getAttribute('data-theme') ??
    el.getAttribute('data-color-scheme') ??
    el.getAttribute('data-mode');
  if (!raw) return null;
  const normalized = String(raw).trim().toLowerCase();
  if (normalized === 'dark' || normalized.includes('dark')) return true;
  if (normalized === 'light' || normalized.includes('light')) return false;
  return null;
}

function checkThemeClass(el) {
  if (!el) return null;
  const hasClass = (token) => {
    if (el.classList && typeof el.classList.contains === 'function') {
      return el.classList.contains(token);
    }
    if (typeof el.className === 'string') {
      return el.className.split(/\s+/).includes(token);
    }
    return false;
  };

  if (hasClass('dark') || hasClass('dark-theme') || hasClass('theme-dark')) return true;
  if (hasClass('light') || hasClass('light-theme') || hasClass('theme-light')) return false;
  return null;
}

export function detectHostDark(
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
) {
  const html = doc?.documentElement ?? null;
  const body = doc?.body ?? null;

  for (const el of [html, body]) {
    const attrResult = checkThemeAttribute(el);
    if (attrResult !== null) return attrResult;
  }

  for (const el of [html, body]) {
    const classResult = checkThemeClass(el);
    if (classResult !== null) return classResult;
  }

  if (win && typeof win.getComputedStyle === 'function') {
    for (const el of [body, html]) {
      if (!el) continue;
      try {
        const bg = win.getComputedStyle(el)?.backgroundColor;
        const parsed = parseRgbColor(bg);
        if (parsed && parsed.a > 0.05) {
          const luminance = 0.2126 * parsed.r + 0.7152 * parsed.g + 0.0722 * parsed.b;
          return luminance < 128;
        }
      } catch {
        // Ignore host style inspection failures
      }
    }
  }

  if (win && typeof win.matchMedia === 'function') {
    try {
      return Boolean(win.matchMedia('(prefers-color-scheme: dark)')?.matches);
    } catch {
      // Ignore matchMedia failures
    }
  }

  return false;
}

function resolveDefaultStorage(win) {
  try {
    if (win && win.localStorage) return win.localStorage;
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Restricted storage access
  }
  return null;
}

export function createConfigStore(opts = {}) {
  const normalizedOpts = typeof opts === 'string' ? { storageKey: opts } : (opts ?? {});
  const storageKey = normalizedOpts.storageKey ?? 'dsh-obsidian-prism:v1';
  const doc =
    'doc' in normalizedOpts
      ? normalizedOpts.doc
      : typeof document !== 'undefined'
        ? document
        : null;
  const win =
    'win' in normalizedOpts
      ? normalizedOpts.win
      : typeof window !== 'undefined'
        ? window
        : null;
  const storage =
    'storage' in normalizedOpts ? normalizedOpts.storage : resolveDefaultStorage(win);

  let state = cloneConfig(DEFAULT_CONFIG);
  const listeners = new Set();

  if (storage && typeof storage.getItem === 'function') {
    try {
      const raw = storage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        state = mergeConfig(DEFAULT_CONFIG, parsed);
      }
    } catch {
      state = cloneConfig(DEFAULT_CONFIG);
    }
  }

  function persist() {
    if (!storage || typeof storage.setItem !== 'function') return;
    try {
      storage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // Quota exceeded or storage blocked
    }
  }

  function notify() {
    const snapshot = cloneConfig(state);
    for (const listener of [...listeners]) {
      try {
        listener(snapshot);
      } catch {
        // Isolate listener failures
      }
    }
  }

  function get() {
    return cloneConfig(state);
  }

  function set(partial) {
    state = mergeConfig(state, partial);
    persist();
    notify();
    return get();
  }

  function setModule(key, enabled) {
    if (!MODULE_KEYS.has(key)) return get();
    state = mergeConfig(state, { modules: { [key]: Boolean(enabled) } });
    persist();
    notify();
    return get();
  }

  function applyPreset(name) {
    const preset = PRESETS[name];
    if (!preset) return get();
    state = mergeConfig(state, {
      preset: name,
      ambientIntensity: preset.ambientIntensity,
      modules: { ...preset.modules },
    });
    persist();
    notify();
    return get();
  }

  function reset() {
    state = cloneConfig(DEFAULT_CONFIG);
    persist();
    notify();
    return get();
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function resolveDark() {
    if (state.themeMode === 'dark') return true;
    if (state.themeMode === 'light') return false;
    return detectHostDark(doc, win);
  }

  function getActivePalette() {
    return resolveDark() ? PALETTES[state.darkPalette] : PALETTES[state.lightPalette];
  }

  function getAccentTokens() {
    const isDark = resolveDark();
    const accentDef = ACCENTS[state.accent] ?? ACCENTS.default;
    const branch = isDark ? accentDef.dark : accentDef.light;
    return {
      id: accentDef.id,
      label: accentDef.label,
      code: accentDef.code,
      isDark,
      primary: branch.primary,
      secondary: branch.secondary,
      glow: branch.glow,
      stops: [...branch.stops],
      rgb: [...branch.rgb],
      selectionBg: branch.selectionBg,
    };
  }

  return {
    get,
    set,
    setModule,
    applyPreset,
    reset,
    subscribe,
    resolveDark,
    getActivePalette,
    getPaletteTokens: getActivePalette,
    getAccentTokens,
  };
}
