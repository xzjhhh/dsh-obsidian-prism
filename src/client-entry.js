import { createConfigStore, PALETTES, ACCENTS, PRESETS } from './core/config.js';
import { clearNonChatViewAttribute } from './core/view-guard.js';
import { mountThemeStyles } from './theme/palettes.js';
import { mountHomeStage } from './engines/home-stage.js';
import { mountRippleMatrix } from './engines/ripple-matrix.js';
import { mountPrismRim } from './engines/prism-rim.js';
import { mountHorizonAurora } from './engines/horizon-aurora.js';
import { mountContextVial } from './engines/context-vial.js';
import { mountCrystalSlider } from './engines/crystal-slider.js';
import { mountWhaleCompanions } from './engines/whale-companions.js';
import {
  createReactSettingsSection,
  mountDomSettingsPanel,
  SETTINGS_STYLE_ID,
} from './ui/settings-panel.js';

const PLUGIN_ID = 'dsh-obsidian-prism';
const registeredLoaders = new WeakSet();

export function createPrismRuntime(opts = {}) {
  const doc =
    'doc' in opts ? opts.doc : typeof document !== 'undefined' ? document : null;
  const win =
    'win' in opts ? opts.win : typeof window !== 'undefined' ? window : null;

  const configStore =
    opts.configStore ??
    createConfigStore({
      ...opts,
      doc,
      win,
    });

  const isDshHost = Boolean(win?.__ModuleLoader__);
  const allowSimulation =
    typeof opts.allowSimulation === 'boolean' ? opts.allowSimulation : !isDshHost;

  const engineOpts = { ...opts, doc, win, allowSimulation };

  // Mount homeStage FIRST so layout attributes (`data-dsh-prism-home-stage`,
  // `data-dsh-prism-hero`, `data-dsh-prism-composer-dock`) are applied before
  // downstream engines measure composer and hero bounding rects.
  const homeStage = mountHomeStage(configStore, engineOpts);

  const engines = {
    homeStage,
    themeStyles: mountThemeStyles(configStore, engineOpts),
    rippleMatrix: mountRippleMatrix(configStore, engineOpts),
    prismRim: mountPrismRim(configStore, engineOpts),
    horizonAurora: mountHorizonAurora(configStore, engineOpts),
    contextVial: mountContextVial(configStore, engineOpts),
    crystalSlider: mountCrystalSlider(configStore, engineOpts),
    whaleCompanions: mountWhaleCompanions(configStore, engineOpts),
  };

  let disposed = false;
  let lastResolvedDark = configStore.resolveDark();

  function updateAll() {
    if (disposed) return;
    lastResolvedDark = configStore.resolveDark();
    engines.homeStage?.update?.();
    engines.themeStyles?.update?.();
    engines.rippleMatrix?.update?.();
    engines.prismRim?.update?.();
    engines.horizonAurora?.update?.();
    engines.contextVial?.update?.();
    engines.crystalSlider?.update?.();
    engines.whaleCompanions?.refreshTarget?.();
    engines.whaleCompanions?.update?.();
  }

  const unsubscribe =
    typeof configStore.subscribe === 'function'
      ? configStore.subscribe(() => {
          updateAll();
        })
      : () => {};

  // Watch host theme changes when themeMode === 'auto'
  let hostThemeObserver = null;
  if (
    doc &&
    doc.documentElement &&
    typeof win?.MutationObserver === 'function'
  ) {
    try {
      hostThemeObserver = new win.MutationObserver(() => {
        if (disposed) return;
        const cfg = configStore.get();
        if (cfg.themeMode !== 'auto') return;
        const nextDark = configStore.resolveDark();
        if (nextDark !== lastResolvedDark) {
          updateAll();
        }
      });
      hostThemeObserver.observe(doc.documentElement, {
        attributes: true,
        attributeFilter: ['class', 'data-theme', 'data-color-scheme', 'style'],
      });
    } catch {
      hostThemeObserver = null;
    }
  }

  let mediaQuery = null;
  const onMediaChange = () => {
    if (disposed) return;
    if (configStore.get().themeMode !== 'auto') return;
    const nextDark = configStore.resolveDark();
    if (nextDark !== lastResolvedDark) {
      updateAll();
    }
  };
  if (win && typeof win.matchMedia === 'function') {
    try {
      mediaQuery = win.matchMedia('(prefers-color-scheme: dark)');
      if (typeof mediaQuery?.addEventListener === 'function') {
        mediaQuery.addEventListener('change', onMediaChange);
      } else if (typeof mediaQuery?.addListener === 'function') {
        mediaQuery.addListener(onMediaChange);
      }
    } catch {
      mediaQuery = null;
    }
  }

  function getEngineStats() {
    const cfg = configStore.get();
    const homeStage = engines.homeStage?.getStats?.() ?? {
      active: false,
      stageActive: false,
      haloActive: false,
      hasHero: false,
      hasComposer: false,
      sleeping: true,
      backend: 'none',
    };
    const rippleMatrix = engines.rippleMatrix?.getStats?.() ?? {
      active: false,
      sleeping: true,
      backend: 'none',
      fps: 0,
    };
    const prismRim = engines.prismRim?.getStats?.() ?? {
      active: false,
      sleeping: true,
      targetCount: 0,
      paintedCount: 0,
      backend: 'none',
    };
    const horizonAurora = engines.horizonAurora?.getStats?.() ?? {
      active: false,
      sleeping: true,
      backend: 'none',
      fps: 0,
      surge: 0,
      reach: 0,
    };
    const contextVial = engines.contextVial?.getStats?.() ?? {
      active: false,
      sleeping: true,
      backend: 'none',
      fps: 0,
    };
    const crystalSlider = engines.crystalSlider?.getStats?.() ?? {
      active: false,
      sleeping: true,
      backend: 'none',
      mounted: false,
    };
    const whaleCompanions = engines.whaleCompanions?.getStats?.() ?? {
      active: false,
      sleeping: true,
      enabled: false,
      companionCount: 0,
      maxStackHeight: 0,
      rainbowTimer: 0,
      particleCount: 0,
      hasTarget: false,
      railWidth: 0,
      backend: 'none',
    };
    const themeStyles = {
      active: !disposed && Boolean(cfg.modules?.themeStyles),
    };

    const visualEngines = [
      rippleMatrix,
      horizonAurora,
      contextVial,
      crystalSlider,
      prismRim,
      whaleCompanions,
    ];
    let backend = 'none';
    if (visualEngines.some((e) => e.backend === 'webgl2')) {
      backend = 'webgl2';
    } else if (visualEngines.some((e) => e.backend === '2d')) {
      backend = '2d';
    }

    const fps = visualEngines.reduce((maxFps, e) => {
      const value = e.sleeping ? 0 : Number(e.fps) || 0;
      return Math.max(maxFps, value);
    }, 0);

    const activeCount = visualEngines.filter((e) => e.active && !e.sleeping).length;
    const sleeping = activeCount === 0 && fps === 0;

    return {
      homeStage,
      rippleMatrix,
      prismRim,
      horizonAurora,
      contextVial,
      crystalSlider,
      whaleCompanions,
      themeStyles,
      summary: {
        backend,
        fps: Math.round(fps),
        sleeping,
        activeCount,
      },
    };
  }

  function triggerBurst(x, y) {
    if (disposed) return;
    engines.rippleMatrix?.triggerBurst?.(x, y);
  }

  function setStreaming(active) {
    if (disposed) return;
    engines.horizonAurora?.setActive?.(Boolean(active));
  }

  function setUsage(used, max) {
    if (disposed) return;
    engines.contextVial?.setUsage?.(used, max);
  }

  function pokeCompanion(id) {
    if (disposed) return;
    engines.whaleCompanions?.poke?.(id);
  }

  function triggerRainbow() {
    if (disposed) return;
    engines.whaleCompanions?.triggerRainbow?.();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    unsubscribe();

    if (hostThemeObserver) {
      hostThemeObserver.disconnect();
      hostThemeObserver = null;
    }

    if (mediaQuery) {
      if (typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', onMediaChange);
      } else if (typeof mediaQuery.removeListener === 'function') {
        mediaQuery.removeListener(onMediaChange);
      }
      mediaQuery = null;
    }

    engines.whaleCompanions?.dispose?.();
    engines.crystalSlider?.dispose?.();
    engines.contextVial?.dispose?.();
    engines.horizonAurora?.dispose?.();
    engines.prismRim?.dispose?.();
    engines.rippleMatrix?.dispose?.();
    engines.themeStyles?.dispose?.();
    engines.homeStage?.dispose?.();
    clearNonChatViewAttribute(doc);

    if (doc && typeof doc.querySelectorAll === 'function') {
      const leftovers = doc.querySelectorAll(
        '[data-dsh-prism-layer], [data-dsh-prism-vial], [data-dsh-prism-vial-popover], [data-dsh-whale-companions], [data-dsh-prism-composer-halo]',
      );
      for (const node of leftovers) {
        node.remove?.();
      }
    }
    const settingsStyle = doc?.getElementById?.(SETTINGS_STYLE_ID);
    if (settingsStyle && !doc?.querySelector?.('[data-prism-settings]')) {
      settingsStyle.remove?.();
    }
  }

  return {
    configStore,
    engines,
    getEngineStats,
    triggerBurst,
    setStreaming,
    setUsage,
    pokeCompanion,
    triggerRainbow,
    update: updateAll,
    dispose,
  };
}

function registerSlotCompat(ctx, slotName, descriptor, component) {
  if (!ctx?.slots) return;
  const payload = { name: slotName, ...descriptor };
  if (
    typeof ctx.slots.inject === 'function' &&
    typeof ctx.slots.register === 'function'
  ) {
    ctx.slots.inject(slotName, () => ctx.slots.register(payload, component));
  } else if (typeof ctx.slots.register === 'function') {
    ctx.slots.register(payload, component);
  }
}

export function registerDshPlugin(win = typeof window !== 'undefined' ? window : null) {
  if (
    !win ||
    !win.__ModuleLoader__ ||
    typeof win.__ModuleLoader__.load !== 'function'
  ) {
    return false;
  }

  if (registeredLoaders.has(win.__ModuleLoader__)) {
    return true;
  }
  registeredLoaders.add(win.__ModuleLoader__);

  win.__ModuleLoader__.load({
    id: PLUGIN_ID,
    factory: (require) => {
      const react = typeof require === 'function' ? require('react') : null;

      return {
        name: PLUGIN_ID,
        inject: ['slots'],
        apply(ctx) {
          const doc =
            win.document ?? (typeof document !== 'undefined' ? document : null);
          const configStore = createConfigStore({ win, doc });
          let activeRuntime = null;

          const getStats = () =>
            activeRuntime ? activeRuntime.getEngineStats() : null;

          const startRuntime = () => {
            if (activeRuntime) {
              activeRuntime.dispose();
              activeRuntime = null;
            }
            activeRuntime = createPrismRuntime({
              configStore,
              win,
              doc,
              allowSimulation: false,
            });
            return () => {
              if (activeRuntime) {
                activeRuntime.dispose();
                activeRuntime = null;
              }
            };
          };

          if (ctx && typeof ctx.effect === 'function') {
            ctx.effect(startRuntime, 'dsh-obsidian-prism: runtime');
          } else {
            const stop = startRuntime();
            if (ctx && typeof ctx.on === 'function') {
              ctx.on('dispose', stop);
            }
          }

          if (react && ctx?.slots) {
            const SettingsSection = createReactSettingsSection(
              react,
              configStore,
              getStats,
            );

            const labelFn = () => {
              try {
                if (ctx.locale && typeof ctx.locale.get === 'function') {
                  const lang = ctx.locale.get();
                  if (typeof lang === 'string' && lang.toLowerCase().startsWith('en')) {
                    return 'Obsidian Prism · Optics';
                  }
                }
              } catch {
                // Ignore optional locale lookup failures
              }
              return '黑曜棱镜 · 光学';
            };

            registerSlotCompat(
              ctx,
              'settings.section',
              { id: 'obsidian-prism', order: 40, label: labelFn },
              SettingsSection,
            );

            registerSlotCompat(
              ctx,
              'plugins.bundle.config',
              { key: PLUGIN_ID },
              SettingsSection,
            );
          }
        },
      };
    },
  });

  return true;
}

const publicApi = {
  createPrismRuntime,
  registerDshPlugin,
  mountDomSettingsPanel,
  createReactSettingsSection,
  createConfigStore,
  PALETTES,
  ACCENTS,
  PRESETS,
};

if (typeof globalThis !== 'undefined') {
  globalThis.__DSH_OBSIDIAN_PRISM__ = publicApi;
}
if (typeof window !== 'undefined') {
  window.__DSH_OBSIDIAN_PRISM__ = publicApi;
  registerDshPlugin(window);
}
