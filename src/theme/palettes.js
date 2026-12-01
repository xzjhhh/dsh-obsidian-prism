import { NON_CHAT_VIEW_ATTR, clearNonChatViewAttribute } from '../core/view-guard.js';

export const THEME_STYLE_ID = 'dsh-obsidian-prism-theme';

const ROOT_ATTRS = Object.freeze({
  palette: 'data-dsh-prism-palette',
  dark: 'data-dsh-prism-dark',
  accent: 'data-dsh-prism-accent',
});

export function buildThemeCss(palette, accentTokens, config = {}) {
  if (!palette || config?.modules?.themeStyles === false) {
    return '';
  }

  const accentPrimary = accentTokens?.primary ?? palette.accentHex;
  const accentSecondary = accentTokens?.secondary ?? palette.accentHex;
  const accentGlow = accentTokens?.glow ?? 'rgba(124, 156, 255, 0.25)';
  const selectionBg =
    accentTokens?.selectionBg ??
    (palette.isDark ? 'rgba(124, 156, 255, 0.28)' : 'rgba(37, 99, 235, 0.18)');
  const intensity =
    typeof config?.ambientIntensity === 'number' && Number.isFinite(config.ambientIntensity)
      ? Math.min(1, Math.max(0, config.ambientIntensity))
      : 0.85;
  const thumb =
    palette.scrollbarThumb ??
    (palette.isDark ? 'rgba(232, 236, 244, 0.18)' : 'rgba(24, 33, 47, 0.18)');
  const thumbHover =
    palette.scrollbarThumbHover ??
    (palette.isDark ? 'rgba(232, 236, 244, 0.32)' : 'rgba(24, 33, 47, 0.32)');
  const composerShadow = palette.isDark
    ? '0 8px 30px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.05)'
    : '0 8px 28px rgba(15, 23, 42, 0.07), inset 0 1px 0 rgba(255, 255, 255, 0.85)';

  return [
    `:root[${ROOT_ATTRS.palette}] {`,
    `  --dsh-prism-sidebar: ${palette.sidebar};`,
    `  --dsh-prism-canvas: ${palette.canvas};`,
    `  --dsh-prism-surface: ${palette.surface};`,
    `  --dsh-prism-ink: ${palette.ink};`,
    `  --dsh-prism-ink-muted: ${palette.inkMuted ?? palette.ink};`,
    `  --dsh-prism-accent: ${accentPrimary};`,
    `  --dsh-prism-accent-secondary: ${accentSecondary};`,
    `  --dsh-prism-accent-glow: ${accentGlow};`,
    `  --dsh-prism-border: ${palette.borderCss};`,
    `  --dsh-prism-composer-bg: ${palette.composerBg};`,
    `  --dsh-prism-selection-bg: ${selectionBg};`,
    `  --dsh-prism-scrollbar-thumb: ${thumb};`,
    `  --dsh-prism-scrollbar-thumb-hover: ${thumbHover};`,
    `  --dsh-prism-intensity: ${intensity};`,
    `  --dsw-specific-sidebar-fill: var(--dsh-prism-sidebar);`,
    `  --dsw-alias-bg-base: var(--dsh-prism-canvas);`,
    `  --dsw-alias-bg-layer-1: var(--dsh-prism-surface);`,
    `  --dsw-specific-input-major: var(--dsh-prism-composer-bg);`,
    `  --dsh-windows-content-radius: 0px;`,
    `  color-scheme: ${palette.isDark ? 'dark' : 'light'};`,
    `}`,
    '',
    `:root[${ROOT_ATTRS.palette}] [data-windows-titlebar] [class*="frame"],`,
    `:root[${ROOT_ATTRS.palette}] [class*="frame"] {`,
    `  --dsh-windows-content-radius: 0px !important;`,
    `}`,
    '',
    `/* Universal stacking-layer architecture: keep root shell un-isolated so foreground chrome & views sit at z-index: 2 above z-index: 0 ambient canvases */`,
    `:root[${ROOT_ATTRS.palette}] [class*="root"][data-phase="hero"] {`,
    `  isolation: auto !important;`,
    `}`,
    '',
    `/* Gentle shell surfaces — intentionally avoids overriding native dialogs/modals or button contrast */`,
    `:root[${ROOT_ATTRS.palette}] body {`,
    `  background-color: var(--dsh-prism-canvas);`,
    `  color: var(--dsh-prism-ink);`,
    `}`,
    '',
    `:root[${ROOT_ATTRS.palette}] aside,`,
    `:root[${ROOT_ATTRS.palette}] [data-sidebar],`,
    `:root[${ROOT_ATTRS.palette}] .dsh-sidebar,`,
    `:root[${ROOT_ATTRS.palette}] [class*="sidebarCol"],`,
    `:root[${ROOT_ATTRS.palette}] [class*="SidebarCol"] {`,
    `  position: relative;`,
    `  z-index: 2;`,
    `  background-color: var(--dsh-prism-sidebar);`,
    `  border-right: 1px solid var(--dsh-prism-border);`,
    `  border-color: var(--dsh-prism-border);`,
    `}`,
    '',
    `:root[${ROOT_ATTRS.palette}] [class*="header"],`,
    `:root[${ROOT_ATTRS.palette}] [data-conversation-tabs] {`,
    `  position: relative;`,
    `  z-index: 2;`,
    `}`,
    '',
    `:root[${ROOT_ATTRS.palette}] main,`,
    `:root[${ROOT_ATTRS.palette}] [class*="centerCol"],`,
    `:root[${ROOT_ATTRS.palette}] [data-workspace],`,
    `:root[${ROOT_ATTRS.palette}] [data-chat-canvas],`,
    `:root[${ROOT_ATTRS.palette}] .dsh-canvas {`,
    `  background-color: var(--dsh-prism-canvas);`,
    `  color: var(--dsh-prism-ink);`,
    `}`,
    '',
    `:root[${ROOT_ATTRS.palette}] [data-conversation-content],`,
    `:root[${ROOT_ATTRS.palette}] [data-conversation-region="chat"] {`,
    `  position: relative;`,
    `  z-index: 2;`,
    `  background: transparent !important;`,
    `  color: var(--dsh-prism-ink);`,
    `}`,
    '',
    `:root[${ROOT_ATTRS.palette}] [data-conversation-scroll] {`,
    `  background: transparent !important;`,
    `  color: var(--dsh-prism-ink);`,
    `}`,
    '',
    `:root[${ROOT_ATTRS.palette}] [class*="viewArea"] > :not([data-conversation-content]):not([data-conversation-region="chat"]),`,
    `:root[${ROOT_ATTRS.palette}] [data-plugin-panel] {`,
    `  position: relative;`,
    `  z-index: 2;`,
    `  background-color: var(--dsh-prism-canvas);`,
    `}`,
    '',
    `:root[${ROOT_ATTRS.palette}] [class*="centerCol"],`,
    `:root[${ROOT_ATTRS.palette}] main[data-workspace],`,
    `:root[${ROOT_ATTRS.palette}] [data-conversation-content] {`,
    `  border-top-left-radius: 0px !important;`,
    `  border-radius: 0px !important;`,
    `}`,
    '',
    `:root[${ROOT_ATTRS.palette}] [class*="centerCol"],`,
    `:root[${ROOT_ATTRS.palette}] main[data-workspace] {`,
    `  border-top: 1px solid var(--dsh-prism-border);`,
    `  box-shadow: -1px 0 0 var(--dsh-prism-border);`,
    `}`,
    '',
    `/* Universal boundary: ONLY chat view shows composer seat, ambient layers, whales, and halo */`,
    `:root[${ROOT_ATTRS.palette}][${NON_CHAT_VIEW_ATTR}="true"] [data-composer-seat],`,
    `:root[${ROOT_ATTRS.palette}][${NON_CHAT_VIEW_ATTR}="true"] [data-dsh-prism-layer="horizon-aurora"],`,
    `:root[${ROOT_ATTRS.palette}][${NON_CHAT_VIEW_ATTR}="true"] [data-dsh-prism-layer="ripple-matrix"],`,
    `:root[${ROOT_ATTRS.palette}][${NON_CHAT_VIEW_ATTR}="true"] [data-dsh-whale-companions="stage"],`,
    `:root[${ROOT_ATTRS.palette}][${NON_CHAT_VIEW_ATTR}="true"] [data-dsh-prism-composer-halo] {`,
    `  display: none !important;`,
    `}`,
    '',
    `/* Home / Hero / Blank phase: keep composer seat transparent above ambient canvases */`,
    `:root[${ROOT_ATTRS.palette}] [data-phase="hero"] [data-composer-seat],`,
    `:root[${ROOT_ATTRS.palette}] [data-content-phase="hero"] [data-composer-seat],`,
    `:root[${ROOT_ATTRS.palette}] [data-phase="blank"] [data-composer-seat],`,
    `:root[${ROOT_ATTRS.palette}] [data-composer-seat]:has([data-dsh-prism-home-stage="true"]) {`,
    `  z-index: 2;`,
    `  background: transparent !important;`,
    `  box-shadow: none !important;`,
    `  border-color: transparent !important;`,
    `}`,
    '',
    `/* Active Chat: sticky composer seat + feathered ::before linear-blur bottom veil */`,
    `:root[${ROOT_ATTRS.palette}] [data-phase="active"] [data-composer-seat],`,
    `:root[${ROOT_ATTRS.palette}] [data-content-phase="active"] [data-composer-seat] {`,
    `  position: sticky;`,
    `  bottom: 0;`,
    `  z-index: 9;`,
    `  isolation: isolate;`,
    `  background: transparent !important;`,
    `  box-shadow: none !important;`,
    `  border-color: transparent !important;`,
    `}`,
    '',
    `:root[${ROOT_ATTRS.palette}] [data-phase="active"] [data-composer-seat]::before,`,
    `:root[${ROOT_ATTRS.palette}] [data-content-phase="active"] [data-composer-seat]::before {`,
    `  content: "";`,
    `  position: absolute;`,
    `  top: -36px;`,
    `  bottom: 0;`,
    `  left: 50%;`,
    `  transform: translateX(-50%);`,
    `  width: min(100%, calc(var(--dsh-composer-card-max-width, 760px) + 96px));`,
    `  z-index: -1;`,
    `  pointer-events: none;`,
    `  background: linear-gradient(180deg, transparent 0px, color-mix(in srgb, var(--dsh-prism-canvas) 58%, transparent) 22px, color-mix(in srgb, var(--dsh-prism-canvas) 78%, transparent) 46px, color-mix(in srgb, var(--dsh-prism-canvas) 74%, transparent) 100%);`,
    `  backdrop-filter: blur(11px);`,
    `  -webkit-backdrop-filter: blur(11px);`,
    `  mask-image: linear-gradient(180deg, transparent 0px, rgba(0, 0, 0, 0.48) 18px, #000 44px, #000 100%), linear-gradient(90deg, transparent 0px, rgba(0, 0, 0, 0.65) 28px, #000 58px, #000 calc(100% - 58px), rgba(0, 0, 0, 0.65) calc(100% - 28px), transparent 100%);`,
    `  mask-composite: intersect;`,
    `  -webkit-mask-image: linear-gradient(180deg, transparent 0px, rgba(0, 0, 0, 0.48) 18px, #000 44px, #000 100%), linear-gradient(90deg, transparent 0px, rgba(0, 0, 0, 0.65) 28px, #000 58px, #000 calc(100% - 58px), rgba(0, 0, 0, 0.65) calc(100% - 28px), transparent 100%);`,
    `  -webkit-mask-composite: source-in;`,
    `}`,
    '',
    `:root[${ROOT_ATTRS.palette}] [data-composer-card],`,
    `:root[${ROOT_ATTRS.palette}] [data-composer-box],`,
    `:root[${ROOT_ATTRS.palette}] .dsh-composer {`,
    `  position: relative;`,
    `  z-index: 2;`,
    `  background: var(--dsh-prism-composer-bg) !important;`,
    `  background-color: var(--dsh-prism-composer-bg) !important;`,
    `  border-color: var(--dsh-prism-border);`,
    `  box-shadow: ${composerShadow};`,
    `  transition: border-color 180ms ease, box-shadow 220ms ease, background-color 180ms ease;`,
    `}`,
    '',
    `:root[${ROOT_ATTRS.palette}] [data-composer-card]:focus-within,`,
    `:root[${ROOT_ATTRS.palette}] [data-composer-box]:focus-within,`,
    `:root[${ROOT_ATTRS.palette}] .dsh-composer:focus-within {`,
    `  border-color: var(--dsh-prism-accent);`,
    `}`,
    '',
    `/* Subtle optical scrollbars */`,
    `:root[${ROOT_ATTRS.palette}] * {`,
    `  scrollbar-color: var(--dsh-prism-scrollbar-thumb) transparent;`,
    `}`,
    '',
    `:root[${ROOT_ATTRS.palette}] ::-webkit-scrollbar {`,
    `  width: 7px;`,
    `  height: 7px;`,
    `}`,
    '',
    `:root[${ROOT_ATTRS.palette}] ::-webkit-scrollbar-track {`,
    `  background: transparent;`,
    `}`,
    '',
    `:root[${ROOT_ATTRS.palette}] ::-webkit-scrollbar-thumb {`,
    `  background: var(--dsh-prism-scrollbar-thumb);`,
    `  border-radius: 999px;`,
    `}`,
    '',
    `:root[${ROOT_ATTRS.palette}] ::-webkit-scrollbar-thumb:hover {`,
    `  background: var(--dsh-prism-scrollbar-thumb-hover);`,
    `}`,
    '',
    `/* Selection highlight */`,
    `:root[${ROOT_ATTRS.palette}] ::selection {`,
    `  background-color: var(--dsh-prism-selection-bg);`,
    `}`,
  ].join('\n');
}

export function mountThemeStyles(configStore, opts = {}) {
  const doc =
    'doc' in opts ? opts.doc : typeof document !== 'undefined' ? document : null;
  let disposed = false;
  let styleEl = null;

  function clearDom() {
    if (!doc) return;
    const existing = styleEl ?? doc.getElementById?.(THEME_STYLE_ID) ?? null;
    if (existing) {
      if (typeof existing.remove === 'function') {
        existing.remove();
      } else if (existing.parentNode && typeof existing.parentNode.removeChild === 'function') {
        existing.parentNode.removeChild(existing);
      }
    }
    styleEl = null;

    const root = doc.documentElement;
    if (root && typeof root.removeAttribute === 'function') {
      root.removeAttribute(ROOT_ATTRS.palette);
      root.removeAttribute(ROOT_ATTRS.dark);
      root.removeAttribute(ROOT_ATTRS.accent);
    }
    clearNonChatViewAttribute(doc);
  }

  function update() {
    if (disposed || !doc) return;
    const cfg = configStore.get();
    if (!cfg.modules?.themeStyles) {
      clearDom();
      return;
    }

    const palette = configStore.getActivePalette();
    const accentTokens = configStore.getAccentTokens();
    const isDark = configStore.resolveDark();
    const css = buildThemeCss(palette, accentTokens, cfg);

    const root = doc.documentElement;
    if (root && typeof root.setAttribute === 'function') {
      root.setAttribute(ROOT_ATTRS.palette, palette.id ?? (isDark ? cfg.darkPalette : cfg.lightPalette));
      root.setAttribute(ROOT_ATTRS.dark, String(Boolean(isDark)));
      root.setAttribute(ROOT_ATTRS.accent, accentTokens.id ?? cfg.accent);
    }

    if (!styleEl || !styleEl.parentNode) {
      const existing = doc.getElementById?.(THEME_STYLE_ID) ?? null;
      if (existing) {
        styleEl = existing;
      } else if (doc.head && typeof doc.createElement === 'function') {
        styleEl = doc.createElement('style');
        styleEl.id = THEME_STYLE_ID;
        doc.head.appendChild(styleEl);
      }
    }

    if (styleEl) {
      styleEl.textContent = css;
    }
  }

  const unsubscribe =
    typeof configStore?.subscribe === 'function' ? configStore.subscribe(() => update()) : () => {};

  update();

  function dispose() {
    if (disposed) return;
    disposed = true;
    unsubscribe();
    clearDom();
  }

  return {
    update,
    dispose,
  };
}
