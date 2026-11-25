# `dsh-obsidian-prism` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `dsh-obsidian-prism`, a zero-dependency native DeepSeek Harness Cordis UI plugin delivering six WebGL2/Canvas optical & physics engines plus a native settings panel, verified via unit tests and a 1:1 DeepSeek Harness browser preview before safe installation into `C:\Users\XZJ36\.dsh\profiles\desktop`.

**Architecture:** Modular ES source files under `src/` (pure testable physics + WebGL2/2D renderers + React settings panel) are bundled by a zero-dep `scripts/build.mjs` into a single self-contained `lib/client.js` compatible with DeepSeek Harness's `window.__ModuleLoader__.load` contract and a standalone `preview.html` harness. Host lifecycle is handled cleanly by `lib/index.js` and `cordis.patch.yml` with zero external runtime dependencies or background daemons.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "Source Modules (src/)"
        CFG[src/core/config.js]
        THM[src/theme/palettes.js]
        M1[src/engines/ripple-matrix.js]
        M2[src/engines/prism-rim.js]
        M3[src/engines/horizon-aurora.js]
        M4[src/engines/context-vial.js]
        M5[src/engines/crystal-slider.js]
        UI[src/ui/settings-panel.js]
        ENT[src/client-entry.js]
    end
    CFG --> THM & M1 & M2 & M3 & M4 & M5 & UI
    THM & M1 & M2 & M3 & M4 & M5 & UI --> ENT
    ENT --> BLD[scripts/build.mjs]
    BLD --> LIB[lib/client.js]
    LIB --> DSH["DeepSeek Harness (window.__ModuleLoader__)"]
    LIB --> PRV["preview.html (1:1 Visual QA)"]
```

**Tech Stack:** Native WebGL2 (GLSL ES 3.00), HTML5 2D Canvas, Node.js `>=22` (ESM, `node:test`), DeepSeek Harness Cordis Bundle API (`window.__ModuleLoader__`, `ctx.slots`, `ctx.effect`, injected React).

**Spec:** `C:\Users\XZJ36\.gemini\antigravity\brain\b385a565-0240-4c59-b4ab-65a6a9adf99a\design.md`

## Global Constraints

- Project root: `C:\Users\XZJ36\.gemini\antigravity\scratch\dsh-obsidian-prism`.
- Zero external runtime npm dependencies (no Three.js, GSAP, bundler npm packages); only built-in Node APIs and DSH host-provided `react`.
- Every visual overlay MUST use `pointer-events: none` (except explicit interactive controls like the context vial button/popover and settings panel).
- Zero forced synchronous reflow inside `pointermove`: geometry must be cached via `ResizeObserver`.
- True `0fps` idle sleep after `1200ms` of inactivity / energy convergence, plus immediate pause on `document.hidden` or window blur.
- Every WebGL2 module MUST have a graceful 2D Canvas fallback and separate light/dark optical formulas (no washed-out light mode).
- Clean teardown: calling the returned `dispose()` function removes every injected `<canvas>`, `<style>`, DOM node, listener, observer, and `rAF`.

## Review Focus

- WebGL2 context unavailable or lost: each WebGL2 renderer must cleanly fall back to 2D Canvas without throwing.
- High-refresh displays (144Hz–300Hz) vs 60Hz: fixed-timestep physics (`FIXED_DT = 1/120`, capped `MAX_SUBSTEPS = 8`) and clamped `dt` prevent explosion or speed drift.
- DeepSeek Harness DOM variations (empty home view vs active conversation vs settings modal): selectors must degrade gracefully and avoid covering modals/text.
- Repeated mount/unmount cycles (plugin disable/re-enable): `dispose()` must leave zero orphaned canvases, styles, or timers.
- Safe desktop profile installation: `install-dsh.mjs` must never corrupt `package.json`, must create a backup before writing, and `uninstall-dsh.mjs` must cleanly restore it.

---

### Task 1: Project Scaffolding, Manifest, Config Store & Theme Palettes

**Files:**
- Create: `package.json`, `cordis.patch.yml`, `lib/index.js`
- Create: `src/core/config.js`, `src/theme/palettes.js`
- Test: `test/config.test.mjs`

**Interfaces:**
- Produces `createConfigStore(storageKey?)`: `{ get(), set(partial), applyPreset(preset), reset(), subscribe(fn), resolveDark(), getPaletteTokens() }`
- Produces `mountThemeStyles(configStore)`: `{ update(), dispose() }`

- [ ] **Step 1:** Create `package.json`, `cordis.patch.yml`, `lib/index.js`, and write failing tests in `test/config.test.mjs` testing defaults, preset application (`full`/`focus`/`silent`), palette resolution for light/dark modes, and persistence.
- [ ] **Step 2:** Run `node --test test/config.test.mjs` to confirm failure.
- [ ] **Step 3:** Implement `src/core/config.js` and `src/theme/palettes.js` (4 palettes: `obsidian`, `warm`, `crystal`, `alabaster` + `auto` host detection; 5 accents: `default`, `cobalt`, `iris`, `amber`, `mono`).
- [ ] **Step 4:** Run `node --test test/config.test.mjs` and confirm PASS.

---

### Task 2: Physics Core & Optical Engines Batch A (`ripple-matrix.js`, `prism-rim.js`, `horizon-aurora.js`)

**Files:**
- Create: `src/engines/ripple-matrix.js`, `src/engines/prism-rim.js`, `src/engines/horizon-aurora.js`
- Test: `test/ripple-aurora.test.mjs`

**Interfaces:**
- Consumes: `configStore` from Task 1
- Produces:
  - `createWaveField(cols, rows, opts?)` + `mountRippleMatrix(configStore, opts?) -> { update(), triggerBurst(x, y), dispose(), getStats() }`
  - `mountPrismRim(configStore, opts?) -> { update(), refreshTargets(), dispose(), getStats() }`
  - `mountHorizonAurora(configStore, opts?) -> { update(), setActive(bool), dispose(), getStats() }`

- [ ] **Step 1:** Write failing tests in `test/ripple-aurora.test.mjs` verifying 2D damped wave stability under large impulses, active bounding box contraction, convergence to `moving === false` (0fps sleep), and non-NaN output across 60Hz/240Hz steps.
- [ ] **Step 2:** Run `node --test test/ripple-aurora.test.mjs` to confirm failure.
- [ ] **Step 3:** Implement `src/engines/ripple-matrix.js` (2D wave field + WebGL2 Glyph Atlas & RGBA8 cell shader + 3 nebula lobes + polar cursor aura + 2D fallback), `src/engines/prism-rim.js` (`ResizeObserver` cache + 240px radial prism stroke + mirror reflection + 1.5px deadzone), and `src/engines/horizon-aurora.js` (WebGL2 Domain-Warped fBm + IGN dithering + 30fps cap + 1200ms idle sleep + 2D fallback).
- [ ] **Step 4:** Run `node --test test/ripple-aurora.test.mjs` and confirm PASS.

---

### Task 3: Physics Core & Optical Engines Batch B (`context-vial.js`, `crystal-slider.js`)

**Files:**
- Create: `src/engines/context-vial.js`, `src/engines/crystal-slider.js`
- Test: `test/vial-crystal.test.mjs`

**Interfaces:**
- Consumes: `configStore` from Task 1
- Produces:
  - `createVialPhysics(opts?)` + `mountContextVial(configStore, opts?) -> { update(), setUsage(usedTokens, maxTokens), impulse(xNorm, strength), dispose(), getStats() }`
  - `stepAsymmetricSmooth(cur, target, dt, attackSec, releaseSec)`, `generateStarfield(count)` + `mountCrystalSlider(configStore, opts?) -> { update(), refreshTargets(), dispose(), getStats() }`

- [ ] **Step 1:** Write failing tests in `test/vial-crystal.test.mjs` verifying `FIXED_DT = 1/120` substep determinism (comparing 60Hz vs 240Hz total elapsed time), wave settling to `isSettled() === true`, asymmetric attack (`0.045s`) faster than release (`0.28s`), and 22-star deterministic layout.
- [ ] **Step 2:** Run `node --test test/vial-crystal.test.mjs` to confirm failure.
- [ ] **Step 3:** Implement `src/engines/context-vial.js` (24-node damped shallow-water + gravity pendulum + 8 stardust bubbles + WebGL2 SDF glass/caustics shader + 2D fallback + interactive telemetry popover) and `src/engines/crystal-slider.js` (WebGL2 Voronoi cut-crystal + Cauchy dispersion + asymmetric proximity glow + 22-starfield effort slider + MutationObserver attachment).
- [ ] **Step 4:** Run `node --test test/vial-crystal.test.mjs` and confirm PASS.

---

### Task 4: Native Settings Panel, Client Entry, Zero-Dep Bundler & 1:1 DeepSeek Harness Preview

**Files:**
- Create: `src/ui/settings-panel.js`, `src/client-entry.js`, `scripts/build.mjs`, `preview.html`
- Generate: `lib/client.js`
- Test: `test/bundle.test.mjs`

**Interfaces:**
- Consumes: all modules from Tasks 1–3
- Produces: `lib/client.js` (DSH `window.__ModuleLoader__` + standalone `window.__DSH_OBSIDIAN_PRISM__`), `preview.html`

- [ ] **Step 1:** Implement `src/ui/settings-panel.js` (using pure `React.createElement` for full DSH React compatibility + standalone DOM renderer fallback for `preview.html`), `src/client-entry.js` (registering `settings.section` and `plugins.bundle.config` slots + mounting/disposing all 6 modules via `ctx.effect`), and `scripts/build.mjs`.
- [ ] **Step 2:** Run `node scripts/build.mjs` to generate `lib/client.js`.
- [ ] **Step 3:** Create `preview.html` faithfully replicating the uploaded DeepSeek Harness window screenshot (light & dark switch, interactive model/effort menu, mock streaming toggle, settings modal, context usage slider, live FPS/sleep HUD).
- [ ] **Step 4:** Write and run `test/bundle.test.mjs` verifying `package.json` DSH bundle fields, `cordis.patch.yml` format, `lib/index.js` exports, `lib/client.js` syntax & `__ModuleLoader__` registration.

---

### Task 5: Visual QA on `preview.html` & Safe Installation into DeepSeek Harness Desktop

**Files:**
- Create: `scripts/install-dsh.mjs`, `scripts/uninstall-dsh.mjs`
- Test: `test/installer.test.mjs` (dry-run against temp directory)

- [ ] **Step 1:** Write `scripts/install-dsh.mjs` and `scripts/uninstall-dsh.mjs` supporting `--profile-dir <path>` for safe temp-dir testing and defaulting to `C:\Users\XZJ36\.dsh\profiles\desktop`.
- [ ] **Step 2:** Write and run `test/installer.test.mjs` verifying backup creation, bundle insertion, idempotency, and clean uninstall restoration on a temp profile.
- [ ] **Step 3:** Serve `preview.html` on a local HTTP port and run `browser` subagent visual QA in both light (`白昼冷晶`) and dark (`深空黑曜`) modes, verifying ripple matrix, prism rim glow, horizon aurora, context vial popover, model menu Voronoi crystal & starfield slider, settings panel, and zero console errors.
- [ ] **Step 4:** Run full test suite (`npm test`), rebuild (`npm run build`), and execute `node scripts/install-dsh.mjs` to deploy `dsh-obsidian-prism` into `C:\Users\XZJ36\.dsh\profiles\desktop`.
