import { PALETTES, ACCENTS } from '../core/config.js';

export const SETTINGS_STYLE_ID = 'dsh-obsidian-prism-settings-style';

const THEME_MODES = Object.freeze([
  { id: 'auto', label: '跟随宿主' },
  { id: 'dark', label: '深色' },
  { id: 'light', label: '浅色' },
]);

const DARK_PALETTES = Object.freeze(['obsidian', 'warm']);
const LIGHT_PALETTES = Object.freeze(['crystal', 'alabaster']);

const ACCENT_OPTIONS = Object.freeze([
  { id: 'default', label: '棱镜光谱' },
  { id: 'cobalt', label: '钴蓝' },
  { id: 'iris', label: '鸢尾紫' },
  { id: 'amber', label: '琥珀金' },
  { id: 'mono', label: '纯银单色' },
]);

const PRESET_OPTIONS = Object.freeze([
  { id: 'full', label: '完整光效', hint: '全引擎 85%' },
  { id: 'focus', label: '专注编码', hint: '边框 + 试管' },
  { id: 'silent', label: '静默省电', hint: '纯色板 0fps' },
]);

const MODULE_OPTIONS = Object.freeze([
  { key: 'rippleMatrix', label: '字符涟漪矩阵', desc: '2D 波动网格 + 漂浮星云' },
  { key: 'prismRim', label: '240px 追光棱镜边框', desc: '近场光谱描边 + 镜面微光' },
  { key: 'horizonAurora', label: '底部 32% 地平线极光', desc: 'Domain-Warped fBm + 流式抬升' },
  { key: 'contextVial', label: '512K 浅水波试管', desc: '120Hz 浅水波 + 玻璃焦散' },
  { key: 'crystalSlider', label: '切工水晶 & 星空滑块', desc: 'Voronoi 色散 + 22 颗星尘轨' },
  { key: 'whaleCompanions', label: '鲸鱼娘像素伙伴', desc: '像素鲸鱼看板娘与桌面漫游' },
  { key: 'homeStage', label: '首页布局与柔光', desc: '标题上移柔光纱与底部光晕' },
  { key: 'themeStyles', label: '主题配色', desc: '四套光学色板与滚条变量' },
]);

const SETTINGS_CSS = `
.dsh-prism-settings {
  --psp-bg: rgba(18, 19, 25, 0.92);
  --psp-card: rgba(255, 255, 255, 0.035);
  --psp-card-hover: rgba(255, 255, 255, 0.065);
  --psp-border: rgba(232, 236, 244, 0.11);
  --psp-border-strong: rgba(232, 236, 244, 0.22);
  --psp-ink: #E8ECF4;
  --psp-muted: #94A0B8;
  --psp-accent: var(--dsh-prism-accent, #7C9CFF);
  --psp-accent-2: var(--dsh-prism-accent-secondary, #C084FC);
  --psp-accent-glow: var(--dsh-prism-accent-glow, rgba(124, 156, 255, 0.30));
  --psp-track: rgba(232, 236, 244, 0.14);
  --psp-status-bg: rgba(10, 11, 16, 0.72);
  --psp-ok: #34D399;
  --psp-sleep: #94A3B8;

  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  color: var(--psp-ink);
  background: var(--psp-bg);
  border: 1px solid var(--psp-border);
  border-radius: 16px;
  padding: 12px 16px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 9px;
  max-width: 680px;
  width: 100%;
  box-shadow: 0 14px 40px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
}

.dsh-prism-settings[data-prism-panel-dark="false"] {
  --psp-bg: rgba(252, 253, 255, 0.94);
  --psp-card: rgba(15, 23, 42, 0.03);
  --psp-card-hover: rgba(15, 23, 42, 0.06);
  --psp-border: rgba(24, 33, 47, 0.11);
  --psp-border-strong: rgba(24, 33, 47, 0.22);
  --psp-ink: #18212F;
  --psp-muted: #5B6B82;
  --psp-accent: var(--dsh-prism-accent, #2563EB);
  --psp-accent-2: var(--dsh-prism-accent-secondary, #7C3AED);
  --psp-accent-glow: var(--dsh-prism-accent-glow, rgba(37, 99, 235, 0.20));
  --psp-track: rgba(24, 33, 47, 0.14);
  --psp-status-bg: rgba(241, 245, 249, 0.9);
  --psp-ok: #059669;
  --psp-sleep: #64748B;
  box-shadow: 0 14px 36px rgba(15, 23, 42, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.9);
}

.dsh-prism-settings *,
.dsh-prism-settings *::before,
.dsh-prism-settings *::after {
  box-sizing: border-box;
}

.dsh-prism-settings-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 9px;
  border-bottom: 1px solid var(--psp-border);
}

.dsh-prism-settings-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.dsh-prism-settings-title {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
  letter-spacing: 0.01em;
  display: flex;
  align-items: center;
  gap: 8px;
}

.dsh-prism-settings-gem {
  width: 10px;
  height: 10px;
  border-radius: 3px;
  transform: rotate(45deg);
  background: linear-gradient(135deg, var(--psp-accent), var(--psp-accent-2));
  box-shadow: 0 0 10px var(--psp-accent-glow);
  flex-shrink: 0;
}

.dsh-prism-settings-sub {
  margin: 0;
  font-size: 12px;
  color: var(--psp-muted);
}

.dsh-prism-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--psp-border);
  background: var(--psp-card);
  color: var(--psp-ink);
  white-space: nowrap;
}

.dsh-prism-section {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.dsh-prism-section-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 520px) {
  .dsh-prism-section-row {
    grid-template-columns: 1fr;
  }
}

.dsh-prism-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.dsh-prism-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--psp-muted);
  letter-spacing: 0.02em;
}

.dsh-prism-value {
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--psp-accent);
}

.dsh-prism-segment {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;
  padding: 3px;
  border-radius: 10px;
  background: var(--psp-card);
  border: 1px solid var(--psp-border);
}

.dsh-prism-seg-btn {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--psp-muted);
  font-size: 12px;
  font-weight: 550;
  padding: 5px 10px;
  border-radius: 7px;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
}

.dsh-prism-seg-btn:hover {
  background: var(--psp-card-hover);
  color: var(--psp-ink);
}

.dsh-prism-seg-btn[data-active="true"] {
  background: color-mix(in srgb, var(--psp-accent) 16%, transparent);
  border-color: color-mix(in srgb, var(--psp-accent) 52%, transparent);
  color: var(--psp-ink);
  box-shadow: 0 0 14px var(--psp-accent-glow);
}

.dsh-prism-seg-hint {
  font-size: 10px;
  font-weight: 450;
  opacity: 0.72;
}

.dsh-prism-palette-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.dsh-prism-palette-btn {
  appearance: none;
  border: 1px solid var(--psp-border);
  background: var(--psp-card);
  color: var(--psp-ink);
  border-radius: 9px;
  padding: 6px 10px;
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 550;
  transition: border-color 140ms ease, background-color 140ms ease, box-shadow 140ms ease;
}

.dsh-prism-palette-btn:hover {
  background: var(--psp-card-hover);
  border-color: var(--psp-border-strong);
}

.dsh-prism-palette-btn[data-active="true"] {
  border-color: var(--psp-accent);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--psp-accent) 45%, transparent), 0 0 14px var(--psp-accent-glow);
}

.dsh-prism-swatch {
  width: 22px;
  height: 16px;
  border-radius: 5px;
  overflow: hidden;
  display: flex;
  border: 1px solid var(--psp-border-strong);
  flex-shrink: 0;
}

.dsh-prism-swatch-half {
  width: 50%;
  height: 100%;
  display: block;
}

.dsh-prism-pill-row {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.dsh-prism-accent-pill {
  appearance: none;
  border: 1px solid var(--psp-border);
  background: var(--psp-card);
  color: var(--psp-ink);
  border-radius: 999px;
  padding: 5px 10px;
  font-size: 12px;
  font-weight: 550;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, box-shadow 140ms ease;
}

.dsh-prism-accent-pill:hover {
  background: var(--psp-card-hover);
}

.dsh-prism-accent-pill[data-active="true"] {
  border-color: var(--psp-accent);
  background: color-mix(in srgb, var(--psp-accent) 16%, transparent);
  box-shadow: 0 0 12px var(--psp-accent-glow);
}

.dsh-prism-accent-dot {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  flex-shrink: 0;
  border: 1px solid rgba(255, 255, 255, 0.28);
}

.dsh-prism-range-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 12px;
  border-radius: 9px;
  background: var(--psp-card);
  border: 1px solid var(--psp-border);
}

.dsh-prism-range {
  flex: 1;
  width: 100%;
  accent-color: var(--psp-accent);
  cursor: pointer;
  height: 5px;
}

.dsh-prism-modules-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}

@media (max-width: 540px) {
  .dsh-prism-modules-grid {
    grid-template-columns: 1fr;
  }
}

.dsh-prism-module-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 9px;
  border-radius: 10px;
  background: var(--psp-card);
  border: 1px solid var(--psp-border);
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease;
  text-align: left;
  width: 100%;
  color: inherit;
}

.dsh-prism-module-card:hover {
  background: var(--psp-card-hover);
  border-color: var(--psp-border-strong);
}

.dsh-prism-module-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.dsh-prism-module-name {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--psp-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dsh-prism-module-desc {
  font-size: 11px;
  color: var(--psp-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dsh-prism-switch {
  width: 34px;
  height: 19px;
  border-radius: 999px;
  background: var(--psp-track);
  position: relative;
  flex-shrink: 0;
  transition: background-color 150ms ease, box-shadow 150ms ease;
}

.dsh-prism-switch[data-checked="true"] {
  background: var(--psp-accent);
  box-shadow: 0 0 10px var(--psp-accent-glow);
}

.dsh-prism-switch-knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: #FFFFFF;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
  transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.dsh-prism-switch[data-checked="true"] .dsh-prism-switch-knob {
  transform: translateX(15px);
}

.dsh-prism-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--psp-status-bg);
  border: 1px solid var(--psp-border);
}

.dsh-prism-status-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 11.5px;
  color: var(--psp-muted);
}

.dsh-prism-status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--psp-sleep);
  flex-shrink: 0;
}

.dsh-prism-status-dot[data-awake="true"] {
  background: var(--psp-ok);
  box-shadow: 0 0 8px var(--psp-ok);
}

.dsh-prism-status-chip {
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--psp-border);
  background: var(--psp-card);
  color: var(--psp-ink);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.dsh-prism-reset-btn {
  appearance: none;
  border: 1px solid var(--psp-border-strong);
  background: transparent;
  color: var(--psp-ink);
  font-size: 12px;
  font-weight: 550;
  padding: 5px 12px;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.dsh-prism-reset-btn:hover {
  background: var(--psp-card-hover);
  border-color: var(--psp-accent);
}
`;

function ensureSettingsStyle(doc) {
  if (!doc || typeof doc.createElement !== 'function') return null;
  const existing = doc.getElementById?.(SETTINGS_STYLE_ID);
  if (existing) return existing;
  if (!doc.head || typeof doc.head.appendChild !== 'function') return null;
  const styleEl = doc.createElement('style');
  styleEl.id = SETTINGS_STYLE_ID;
  styleEl.textContent = SETTINGS_CSS;
  doc.head.appendChild(styleEl);
  return styleEl;
}

function summarizeStats(rawStats, cfg) {
  const modules = cfg?.modules ?? {};
  const enabledCount = MODULE_OPTIONS.reduce(
    (sum, item) => sum + (modules[item.key] ? 1 : 0),
    0,
  );

  if (!rawStats || typeof rawStats !== 'object') {
    return {
      backendLabel: '待机',
      fpsLabel: '0fps · 休眠',
      awake: false,
      enabledCount,
    };
  }

  if (rawStats.summary) {
    const { backend, fps, sleeping } = rawStats.summary;
    const backendLabel =
      backend === 'webgl2' ? 'WebGL2' : backend === '2d' ? '2D Canvas' : '待机';
    const safeFps = sleeping ? 0 : Math.max(0, Math.round(Number(fps) || 0));
    return {
      backendLabel,
      fpsLabel: sleeping || safeFps === 0 ? '0fps · 休眠' : `${safeFps}fps · 渲染中`,
      awake: !sleeping && safeFps > 0,
      enabledCount,
    };
  }

  const entries = [
    rawStats.rippleMatrix,
    rawStats.horizonAurora,
    rawStats.contextVial,
    rawStats.crystalSlider,
    rawStats.prismRim,
    rawStats.whaleCompanions,
    rawStats.homeStage,
  ].filter(Boolean);

  let backend = 'none';
  if (entries.some((e) => e.backend === 'webgl2')) {
    backend = 'webgl2';
  } else if (entries.some((e) => e.backend === '2d')) {
    backend = '2d';
  }

  const maxFps = entries.reduce((acc, e) => {
    const v = e.sleeping ? 0 : Number(e.fps) || 0;
    return Math.max(acc, v);
  }, 0);
  const anyAwake = entries.some((e) => e.active && !e.sleeping);

  const backendLabel =
    backend === 'webgl2' ? 'WebGL2' : backend === '2d' ? '2D Canvas' : '待机';
  const fpsLabel =
    anyAwake && maxFps > 0 ? `${Math.round(maxFps)}fps · 渲染中` : '0fps · 休眠';

  return {
    backendLabel,
    fpsLabel,
    awake: anyAwake && maxFps > 0,
    enabledCount,
  };
}

function getAccentGradient(accentId, isDark) {
  const def = ACCENTS[accentId] ?? ACCENTS.default;
  const branch = isDark ? def.dark : def.light;
  const stops = branch.stops;
  return `linear-gradient(135deg, ${stops[0]}, ${stops[1]}, ${stops[2] ?? stops[1]})`;
}

function formatPercent(ambientIntensity) {
  const clamped = Math.min(1, Math.max(0, Number(ambientIntensity) || 0));
  return Math.round(clamped * 100);
}

export function createReactSettingsSection(React, configStore, getEngineStats) {
  if (!React || typeof React.createElement !== 'function') {
    throw new TypeError('createReactSettingsSection requires a React instance with createElement');
  }

  const h = React.createElement;
  const useState = React.useState;
  const useEffect = React.useEffect;

  return function ObsidianPrismSettingsSection() {
    const [cfg, setCfg] = useState(() => configStore.get());
    const [stats, setStats] = useState(() =>
      typeof getEngineStats === 'function' ? getEngineStats() : null,
    );

    useEffect(() => {
      if (typeof document !== 'undefined') {
        ensureSettingsStyle(document);
      }

      const unsubscribe =
        typeof configStore.subscribe === 'function'
          ? configStore.subscribe((next) => {
              setCfg(next);
              if (typeof getEngineStats === 'function') {
                setStats(getEngineStats());
              }
            })
          : () => {};

      let timer = null;
      if (typeof getEngineStats === 'function' && typeof setInterval === 'function') {
        timer = setInterval(() => {
          setStats(getEngineStats());
        }, 800);
      }

      return () => {
        unsubscribe();
        if (timer !== null && typeof clearInterval === 'function') {
          clearInterval(timer);
        }
      };
    }, []);

    const isDark = configStore.resolveDark();
    const activePalette = configStore.getActivePalette();
    const intensityPct = formatPercent(cfg.ambientIntensity);
    const summary = summarizeStats(stats, cfg);

    return h(
      'section',
      {
        className: 'dsh-prism-settings',
        'data-prism-settings': 'true',
        'data-prism-panel-dark': String(Boolean(isDark)),
      },
      // Header
      h(
        'header',
        { className: 'dsh-prism-settings-head' },
        h(
          'div',
          { className: 'dsh-prism-settings-title-wrap' },
          h(
            'h3',
            { className: 'dsh-prism-settings-title' },
            h('span', { className: 'dsh-prism-settings-gem', 'aria-hidden': 'true' }),
            '黑曜棱镜 · 光学引擎',
          ),
          h(
            'p',
            { className: 'dsh-prism-settings-sub' },
            'Obsidian Prism · WebGL2 光学渲染与物理交互实时控制',
          ),
        ),
        h(
          'span',
          { className: 'dsh-prism-badge' },
          `${activePalette.label} · ${isDark ? '深色' : '浅色'}`,
        ),
      ),

      // 1. Theme mode
      h(
        'div',
        { className: 'dsh-prism-section' },
        h('span', { className: 'dsh-prism-label' }, '主题模式'),
        h(
          'div',
          { className: 'dsh-prism-segment', role: 'radiogroup', 'aria-label': '主题模式' },
          ...THEME_MODES.map((mode) =>
            h(
              'button',
              {
                key: mode.id,
                type: 'button',
                className: 'dsh-prism-seg-btn',
                'data-setting': 'themeMode',
                'data-value': mode.id,
                'data-active': String(cfg.themeMode === mode.id),
                'aria-pressed': String(cfg.themeMode === mode.id),
                onClick: () => configStore.set({ themeMode: mode.id }),
              },
              mode.label,
            ),
          ),
        ),
      ),

      // 2 & 3. Dark & Light Palettes
      h(
        'div',
        { className: 'dsh-prism-section-row' },
        h(
          'div',
          { className: 'dsh-prism-section' },
          h('span', { className: 'dsh-prism-label' }, '深色色板'),
          h(
            'div',
            { className: 'dsh-prism-palette-grid' },
            ...DARK_PALETTES.map((pid) => {
              const p = PALETTES[pid];
              const active = cfg.darkPalette === pid;
              return h(
                'button',
                {
                  key: pid,
                  type: 'button',
                  className: 'dsh-prism-palette-btn',
                  'data-setting': 'darkPalette',
                  'data-value': pid,
                  'data-active': String(active),
                  'aria-pressed': String(active),
                  onClick: () => configStore.set({ darkPalette: pid }),
                },
                h(
                  'span',
                  { className: 'dsh-prism-swatch', 'aria-hidden': 'true' },
                  h('span', {
                    className: 'dsh-prism-swatch-half',
                    style: { background: p.canvas },
                  }),
                  h('span', {
                    className: 'dsh-prism-swatch-half',
                    style: { background: p.accentHex },
                  }),
                ),
                h('span', null, p.label),
              );
            }),
          ),
        ),
        h(
          'div',
          { className: 'dsh-prism-section' },
          h('span', { className: 'dsh-prism-label' }, '浅色色板'),
          h(
            'div',
            { className: 'dsh-prism-palette-grid' },
            ...LIGHT_PALETTES.map((pid) => {
              const p = PALETTES[pid];
              const active = cfg.lightPalette === pid;
              return h(
                'button',
                {
                  key: pid,
                  type: 'button',
                  className: 'dsh-prism-palette-btn',
                  'data-setting': 'lightPalette',
                  'data-value': pid,
                  'data-active': String(active),
                  'aria-pressed': String(active),
                  onClick: () => configStore.set({ lightPalette: pid }),
                },
                h(
                  'span',
                  { className: 'dsh-prism-swatch', 'aria-hidden': 'true' },
                  h('span', {
                    className: 'dsh-prism-swatch-half',
                    style: { background: p.canvas },
                  }),
                  h('span', {
                    className: 'dsh-prism-swatch-half',
                    style: { background: p.accentHex },
                  }),
                ),
                h('span', null, p.label),
              );
            }),
          ),
        ),
      ),

      // 4. Optical Accents
      h(
        'div',
        { className: 'dsh-prism-section' },
        h('span', { className: 'dsh-prism-label' }, '光学强调色'),
        h(
          'div',
          { className: 'dsh-prism-pill-row' },
          ...ACCENT_OPTIONS.map((opt) => {
            const active = cfg.accent === opt.id;
            return h(
              'button',
              {
                key: opt.id,
                type: 'button',
                className: 'dsh-prism-accent-pill',
                'data-setting': 'accent',
                'data-value': opt.id,
                'data-active': String(active),
                'aria-pressed': String(active),
                onClick: () => configStore.set({ accent: opt.id }),
              },
              h('span', {
                className: 'dsh-prism-accent-dot',
                'aria-hidden': 'true',
                style: { background: getAccentGradient(opt.id, isDark) },
              }),
              h('span', null, opt.label),
            );
          }),
        ),
      ),

      // 5. Scene Presets
      h(
        'div',
        { className: 'dsh-prism-section' },
        h('span', { className: 'dsh-prism-label' }, '场景预设'),
        h(
          'div',
          { className: 'dsh-prism-segment' },
          ...PRESET_OPTIONS.map((opt) => {
            const active = cfg.preset === opt.id;
            return h(
              'button',
              {
                key: opt.id,
                type: 'button',
                className: 'dsh-prism-seg-btn',
                'data-setting': 'preset',
                'data-value': opt.id,
                'data-active': String(active),
                'aria-pressed': String(active),
                onClick: () => configStore.applyPreset(opt.id),
              },
              h('span', null, opt.label),
              h('span', { className: 'dsh-prism-seg-hint' }, opt.hint),
            );
          }),
        ),
      ),

      // 6. Ambient Intensity
      h(
        'div',
        { className: 'dsh-prism-section' },
        h(
          'div',
          { className: 'dsh-prism-label-row' },
          h('span', { className: 'dsh-prism-label' }, '环境光强度'),
          h('span', { className: 'dsh-prism-value', 'data-intensity-readout': 'true' }, `${intensityPct}%`),
        ),
        h(
          'div',
          { className: 'dsh-prism-range-wrap' },
          h('input', {
            type: 'range',
            min: 0,
            max: 100,
            step: 1,
            value: intensityPct,
            className: 'dsh-prism-range',
            'aria-label': '环境光强度',
            onChange: (e) => {
              const raw = Number(e?.target?.value ?? intensityPct);
              configStore.set({ ambientIntensity: Math.min(1, Math.max(0, raw / 100)) });
            },
          }),
        ),
      ),

      // 7. Module Switches
      h(
        'div',
        { className: 'dsh-prism-section' },
        h(
          'div',
          { className: 'dsh-prism-label-row' },
          h('span', { className: 'dsh-prism-label' }, '模块独立开关'),
          h('span', { className: 'dsh-prism-value' }, `${summary.enabledCount} / ${MODULE_OPTIONS.length} 已启用`),
        ),
        h(
          'div',
          { className: 'dsh-prism-modules-grid' },
          ...MODULE_OPTIONS.map((mod) => {
            const enabled = Boolean(cfg.modules?.[mod.key]);
            return h(
              'button',
              {
                key: mod.key,
                type: 'button',
                role: 'switch',
                className: 'dsh-prism-module-card',
                'data-module-toggle': mod.key,
                'aria-checked': String(enabled),
                onClick: () => configStore.setModule(mod.key, !enabled),
              },
              h(
                'span',
                { className: 'dsh-prism-module-info' },
                h('span', { className: 'dsh-prism-module-name' }, mod.label),
                h('span', { className: 'dsh-prism-module-desc' }, mod.desc),
              ),
              h(
                'span',
                { className: 'dsh-prism-switch', 'data-checked': String(enabled), 'aria-hidden': 'true' },
                h('span', { className: 'dsh-prism-switch-knob' }),
              ),
            );
          }),
        ),
      ),

      // 8. Live Engine Status Bar + Reset
      h(
        'footer',
        { className: 'dsh-prism-footer', 'data-prism-status-bar': 'true' },
        h(
          'div',
          { className: 'dsh-prism-status-group' },
          h('span', {
            className: 'dsh-prism-status-dot',
            'data-awake': String(summary.awake),
            'aria-hidden': 'true',
          }),
          h('span', { className: 'dsh-prism-status-chip', 'data-status-backend': 'true' }, summary.backendLabel),
          h('span', { className: 'dsh-prism-status-chip', 'data-status-fps': 'true' }, summary.fpsLabel),
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'dsh-prism-reset-btn',
            'data-prism-reset': 'true',
            onClick: () => configStore.reset(),
          },
          '恢复默认',
        ),
      ),
    );
  };
}

export function mountDomSettingsPanel(containerEl, configStore, getEngineStats) {
  if (!containerEl || !configStore) {
    return { dispose() {} };
  }

  const doc = containerEl.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.createElement !== 'function') {
    return { dispose() {} };
  }

  ensureSettingsStyle(doc);

  let disposed = false;
  const cleanups = [];

  const root = doc.createElement('section');
  root.className = 'dsh-prism-settings';
  root.setAttribute('data-prism-settings', 'true');

  function el(tag, className, text) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function bind(node, event, handler) {
    node.addEventListener?.(event, handler);
    cleanups.push(() => node.removeEventListener?.(event, handler));
  }

  // Header
  const head = el('header', 'dsh-prism-settings-head');
  const titleWrap = el('div', 'dsh-prism-settings-title-wrap');
  const title = el('h3', 'dsh-prism-settings-title');
  const gem = el('span', 'dsh-prism-settings-gem');
  gem.setAttribute('aria-hidden', 'true');
  title.appendChild(gem);
  title.appendChild(doc.createTextNode('黑曜棱镜 · 光学引擎'));
  const sub = el('p', 'dsh-prism-settings-sub', 'Obsidian Prism · WebGL2 光学渲染与物理交互实时控制');
  titleWrap.appendChild(title);
  titleWrap.appendChild(sub);
  const badgeEl = el('span', 'dsh-prism-badge');
  head.appendChild(titleWrap);
  head.appendChild(badgeEl);
  root.appendChild(head);

  // 1. Theme Mode
  const modeSection = el('div', 'dsh-prism-section');
  modeSection.appendChild(el('span', 'dsh-prism-label', '主题模式'));
  const modeSeg = el('div', 'dsh-prism-segment');
  modeSeg.setAttribute('role', 'radiogroup');
  modeSeg.setAttribute('aria-label', '主题模式');
  const modeButtons = new Map();
  for (const mode of THEME_MODES) {
    const btn = el('button', 'dsh-prism-seg-btn', mode.label);
    btn.type = 'button';
    btn.setAttribute('data-setting', 'themeMode');
    btn.setAttribute('data-value', mode.id);
    bind(btn, 'click', () => configStore.set({ themeMode: mode.id }));
    modeSeg.appendChild(btn);
    modeButtons.set(mode.id, btn);
  }
  modeSection.appendChild(modeSeg);
  root.appendChild(modeSection);

  // 2 & 3. Dark & Light Palettes
  const paletteRow = el('div', 'dsh-prism-section-row');
  const darkPaletteButtons = new Map();
  const lightPaletteButtons = new Map();

  function buildPaletteColumn(titleText, ids, settingKey, mapRef) {
    const col = el('div', 'dsh-prism-section');
    col.appendChild(el('span', 'dsh-prism-label', titleText));
    const grid = el('div', 'dsh-prism-palette-grid');
    for (const pid of ids) {
      const p = PALETTES[pid];
      const btn = el('button', 'dsh-prism-palette-btn');
      btn.type = 'button';
      btn.setAttribute('data-setting', settingKey);
      btn.setAttribute('data-value', pid);

      const swatch = el('span', 'dsh-prism-swatch');
      swatch.setAttribute('aria-hidden', 'true');
      const left = el('span', 'dsh-prism-swatch-half');
      left.style.background = p.canvas;
      const right = el('span', 'dsh-prism-swatch-half');
      right.style.background = p.accentHex;
      swatch.appendChild(left);
      swatch.appendChild(right);

      btn.appendChild(swatch);
      btn.appendChild(el('span', '', p.label));
      bind(btn, 'click', () => configStore.set({ [settingKey]: pid }));
      grid.appendChild(btn);
      mapRef.set(pid, btn);
    }
    col.appendChild(grid);
    return col;
  }

  paletteRow.appendChild(buildPaletteColumn('深色色板', DARK_PALETTES, 'darkPalette', darkPaletteButtons));
  paletteRow.appendChild(buildPaletteColumn('浅色色板', LIGHT_PALETTES, 'lightPalette', lightPaletteButtons));
  root.appendChild(paletteRow);

  // 4. Optical Accents
  const accentSection = el('div', 'dsh-prism-section');
  accentSection.appendChild(el('span', 'dsh-prism-label', '光学强调色'));
  const accentRow = el('div', 'dsh-prism-pill-row');
  const accentButtons = new Map();
  for (const opt of ACCENT_OPTIONS) {
    const btn = el('button', 'dsh-prism-accent-pill');
    btn.type = 'button';
    btn.setAttribute('data-setting', 'accent');
    btn.setAttribute('data-value', opt.id);
    const dot = el('span', 'dsh-prism-accent-dot');
    dot.setAttribute('aria-hidden', 'true');
    btn.appendChild(dot);
    btn.appendChild(el('span', '', opt.label));
    bind(btn, 'click', () => configStore.set({ accent: opt.id }));
    accentRow.appendChild(btn);
    accentButtons.set(opt.id, { btn, dot });
  }
  accentSection.appendChild(accentRow);
  root.appendChild(accentSection);

  // 5. Scene Presets
  const presetSection = el('div', 'dsh-prism-section');
  presetSection.appendChild(el('span', 'dsh-prism-label', '场景预设'));
  const presetSeg = el('div', 'dsh-prism-segment');
  const presetButtons = new Map();
  for (const opt of PRESET_OPTIONS) {
    const btn = el('button', 'dsh-prism-seg-btn');
    btn.type = 'button';
    btn.setAttribute('data-setting', 'preset');
    btn.setAttribute('data-value', opt.id);
    btn.appendChild(el('span', '', opt.label));
    btn.appendChild(el('span', 'dsh-prism-seg-hint', opt.hint));
    bind(btn, 'click', () => configStore.applyPreset(opt.id));
    presetSeg.appendChild(btn);
    presetButtons.set(opt.id, btn);
  }
  presetSection.appendChild(presetSeg);
  root.appendChild(presetSection);

  // 6. Ambient Intensity
  const intensitySection = el('div', 'dsh-prism-section');
  const intensityHead = el('div', 'dsh-prism-label-row');
  intensityHead.appendChild(el('span', 'dsh-prism-label', '环境光强度'));
  const intensityValueEl = el('span', 'dsh-prism-value');
  intensityValueEl.setAttribute('data-intensity-readout', 'true');
  intensityHead.appendChild(intensityValueEl);
  intensitySection.appendChild(intensityHead);

  const rangeWrap = el('div', 'dsh-prism-range-wrap');
  const rangeInput = el('input', 'dsh-prism-range');
  rangeInput.type = 'range';
  rangeInput.min = '0';
  rangeInput.max = '100';
  rangeInput.step = '1';
  rangeInput.setAttribute('aria-label', '环境光强度');
  bind(rangeInput, 'input', () => {
    const pct = Math.min(100, Math.max(0, Number(rangeInput.value) || 0));
    intensityValueEl.textContent = `${pct}%`;
    configStore.set({ ambientIntensity: pct / 100 });
  });
  rangeWrap.appendChild(rangeInput);
  intensitySection.appendChild(rangeWrap);
  root.appendChild(intensitySection);

  // 7. Module Switches
  const modulesSection = el('div', 'dsh-prism-section');
  const modulesHead = el('div', 'dsh-prism-label-row');
  modulesHead.appendChild(el('span', 'dsh-prism-label', '模块独立开关'));
  const modulesCountEl = el('span', 'dsh-prism-value');
  modulesHead.appendChild(modulesCountEl);
  modulesSection.appendChild(modulesHead);

  const modulesGrid = el('div', 'dsh-prism-modules-grid');
  const moduleSwitches = new Map();
  for (const mod of MODULE_OPTIONS) {
    const card = el('button', 'dsh-prism-module-card');
    card.type = 'button';
    card.setAttribute('role', 'switch');
    card.setAttribute('data-module-toggle', mod.key);

    const info = el('span', 'dsh-prism-module-info');
    info.appendChild(el('span', 'dsh-prism-module-name', mod.label));
    info.appendChild(el('span', 'dsh-prism-module-desc', mod.desc));

    const sw = el('span', 'dsh-prism-switch');
    sw.setAttribute('aria-hidden', 'true');
    sw.appendChild(el('span', 'dsh-prism-switch-knob'));

    card.appendChild(info);
    card.appendChild(sw);

    bind(card, 'click', () => {
      const current = Boolean(configStore.get().modules?.[mod.key]);
      configStore.setModule(mod.key, !current);
    });

    modulesGrid.appendChild(card);
    moduleSwitches.set(mod.key, { card, sw });
  }
  modulesSection.appendChild(modulesGrid);
  root.appendChild(modulesSection);

  // 8. Live Status Bar + Reset
  const footer = el('footer', 'dsh-prism-footer');
  footer.setAttribute('data-prism-status-bar', 'true');

  const statusGroup = el('div', 'dsh-prism-status-group');
  const statusDot = el('span', 'dsh-prism-status-dot');
  statusDot.setAttribute('aria-hidden', 'true');
  const backendChip = el('span', 'dsh-prism-status-chip');
  backendChip.setAttribute('data-status-backend', 'true');
  const fpsChip = el('span', 'dsh-prism-status-chip');
  fpsChip.setAttribute('data-status-fps', 'true');
  statusGroup.appendChild(statusDot);
  statusGroup.appendChild(backendChip);
  statusGroup.appendChild(fpsChip);

  const resetBtn = el('button', 'dsh-prism-reset-btn', '恢复默认');
  resetBtn.type = 'button';
  resetBtn.setAttribute('data-prism-reset', 'true');
  bind(resetBtn, 'click', () => configStore.reset());

  footer.appendChild(statusGroup);
  footer.appendChild(resetBtn);
  root.appendChild(footer);

  containerEl.appendChild(root);

  function syncStats(cfg) {
    if (disposed) return;
    const rawStats = typeof getEngineStats === 'function' ? getEngineStats() : null;
    const summary = summarizeStats(rawStats, cfg ?? configStore.get());
    statusDot.setAttribute('data-awake', String(summary.awake));
    backendChip.textContent = summary.backendLabel;
    fpsChip.textContent = summary.fpsLabel;
    modulesCountEl.textContent = `${summary.enabledCount} / ${MODULE_OPTIONS.length} 已启用`;
  }

  function syncUi(cfg = configStore.get()) {
    if (disposed) return;
    const isDark = configStore.resolveDark();
    const activePalette = configStore.getActivePalette();

    root.setAttribute('data-prism-panel-dark', String(Boolean(isDark)));
    badgeEl.textContent = `${activePalette.label} · ${isDark ? '深色' : '浅色'}`;

    for (const [id, btn] of modeButtons.entries()) {
      const active = cfg.themeMode === id;
      btn.setAttribute('data-active', String(active));
      btn.setAttribute('aria-pressed', String(active));
    }

    for (const [pid, btn] of darkPaletteButtons.entries()) {
      const active = cfg.darkPalette === pid;
      btn.setAttribute('data-active', String(active));
      btn.setAttribute('aria-pressed', String(active));
    }

    for (const [pid, btn] of lightPaletteButtons.entries()) {
      const active = cfg.lightPalette === pid;
      btn.setAttribute('data-active', String(active));
      btn.setAttribute('aria-pressed', String(active));
    }

    for (const [aid, { btn, dot }] of accentButtons.entries()) {
      const active = cfg.accent === aid;
      btn.setAttribute('data-active', String(active));
      btn.setAttribute('aria-pressed', String(active));
      dot.style.background = getAccentGradient(aid, isDark);
    }

    for (const [pid, btn] of presetButtons.entries()) {
      const active = cfg.preset === pid;
      btn.setAttribute('data-active', String(active));
      btn.setAttribute('aria-pressed', String(active));
    }

    const pct = formatPercent(cfg.ambientIntensity);
    rangeInput.value = String(pct);
    intensityValueEl.textContent = `${pct}%`;

    for (const [key, { card, sw }] of moduleSwitches.entries()) {
      const enabled = Boolean(cfg.modules?.[key]);
      card.setAttribute('aria-checked', String(enabled));
      sw.setAttribute('data-checked', String(enabled));
    }

    syncStats(cfg);
  }

  const unsubscribe =
    typeof configStore.subscribe === 'function'
      ? configStore.subscribe((next) => syncUi(next))
      : () => {};

  let statsTimer = null;
  if (typeof getEngineStats === 'function' && typeof setInterval === 'function') {
    statsTimer = setInterval(() => syncStats(), 800);
  }

  syncUi();

  function dispose() {
    if (disposed) return;
    disposed = true;
    unsubscribe();
    if (statsTimer !== null && typeof clearInterval === 'function') {
      clearInterval(statsTimer);
      statsTimer = null;
    }
    while (cleanups.length > 0) {
      cleanups.pop()();
    }
    root.remove?.();
  }

  return {
    update: syncUi,
    dispose,
  };
}
