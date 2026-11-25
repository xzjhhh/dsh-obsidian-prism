# Obsidian Prism Optical & Physics Visual Engine

**Obsidian Prism** (`dsh-obsidian-prism`) is a zero-dependency WebGL2 optical and 2D physics visual engine built natively for **DeepSeek Harness (DSH)**. It transforms the DeepSeek Harness workspace into a tactile optical instrument while automatically sleeping at `0fps` whenever animations settle.

> **Inspiration & Credits**: This plugin is inspired by the **Google Antigravity Obsidian Prism** appearance plugin ([RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism)), originally created by GitHub **[@RMvdesi](https://github.com/RMvdesi)** (Bilibili UP: **@泷MvI-ng**).

---

## Core Optical & Physics Modules

### 1. 2D Wave-Equation ASCII Ripple Matrix (`rippleMatrix`)
- **Isotropic Physical Wave Solver**: Fixed-timestep (`1/180s`) 2D damped wave equation in physical pixel space (`440 px/s` base speed) with circular wavefront propagation.
- **Solid Wall Reflection**: Waves reflect off the 4-sided composer input card and the top status bar boundary (`WALL_RESTITUTION = 0.90`) with bounce amplitude proportional to incident wave force.
- **Graduated Organic Depth Clouds**: Around 10% of the resting canvas forms isotropic, domain-warped character clouds that transition smoothly from faint outer mist (`·`, `.`) to focal cores, while 90% of the canvas remains clean void.
- **Composer Proximity Solid Micro-Squares & 3s Micro-Pulse**: ASCII characters near the composer smoothly morph into colored micro-squares, accompanied by a gentle micro-ripple every `3000ms` along the outer composer perimeter.
- **Strict Calm Zones**: Zero characters ever enter the composer interior, top status bar, sidebar, or dense Settings / Plugins / Conversation transcript views.

### 2. Live Borosilicate Context Usage Vial (`contextVial`)
- **Real DSH Session Telemetry**: Connects directly to the local DeepSeek Harness `/dsh-obsidian-prism/usage` endpoint reading `~/.dsh/sessions/*.v7.json` (`1,000,000` token context window, projected context tokens, cumulative session tokens, and workspace totals).
- **2D Spring-Damper Sloshing Meniscus**: Dual-mode liquid surface physics with Fresnel borosilicate glass refraction and asymmetric exponential smoothing.
- **Docked Bottom-Left & Occlusion-Safe**: Anchored at the bottom-left of the sidebar (`left: 14px, bottom: 54px`), opening its telemetry card to the right and automatically yielding pointer priority when native menus or dialogs open.

### 3. Resident Bottom-Up Horizon Aurora (`horizonAurora`)
- **Domain-Warped fBm Aurora**: Continuous bottom-up multi-stop gradient (`36vh`) with Interleaved Gradient Noise (IGN) dithering to prevent 8-bit color banding.
- **Composer Obstacle-Avoidance Mask**: Strictly masks out `[data-composer-card]` in both WebGL2 and 2D Canvas so the composer input box interior stays 100% pure and untinted.

### 4. Specular Prism Rim (`prismRim`)
- **Near-Field Conic Rim Lighting**: Illuminates interactive cards and the composer border with a proximity-weighted specular prism rim without triggering synchronous DOM reflows during pointer movement.

### 5. Cauchy-Dispersion Voronoi Crystal Slider (`crystalSlider`)
- **3D Faceted Crystal Effort Selector**: Enhances the reasoning effort selector with 3D Voronoi crystal facet normals, Cauchy RGB wavelength dispersion, and internal starfield parallax.

### 6. Home Stage Layout & Cyberpunk Datamosh Glitch (`homeStage` & `whaleCompanions`)
- **Elevated Home Stage**: Positions `探索未至之境` in the upper-center workspace with a soft blurred edge mist on character strokes (`0 0 6px / 16px / 26px`) and zero rectangular background cutout.
- **Cyberpunk Datamosh Hover Glitch (Seed 512, 2s Cadence)**: Hovering the hero title or whale mark triggers lightweight rectangular datamosh corruption blocks with RGB channel split, cyan scanlines, and a sweeping VHS tracking bar updating on a calm `2000ms` cadence.
- **Pixel Sea Companions**: Four interactive pixel companions (*Whale-Chan*, *Puffer*, *Octo*, *Starfish*) patrol the top edge of the composer with click-jump physics and drag-to-stack towers.

---

## Palettes, Accents & Presets

- **4 Dual-Theme Palettes**:
  - **Dark**: *Obsidian* (`#08090D` / `#101218`) · *Warm Charcoal* (`#0E0D0C` / `#151413`)
  - **Light**: *Daylight Crystal* (`#E3EBF6` / `#F6F9FD`) · *Warm Alabaster* (`#E6E0D3` / `#F6F3EB`)
- **5 Optical Accents**: *Prism Spectrum*, *Cobalt Deep*, *Iris Nebula*, *Amber Corona*, *Frost Monochrome*.
- **3 One-Click Presets**: *Full Optical* (`85%`), *Focus Balanced* (`55%`), and *Silent Zero-Animation* (`0%`).

---

## Configuration

Open **Settings -> Obsidian Prism · Optical** (or **Plugins -> Obsidian Prism -> Configure**) inside DeepSeek Harness to switch theme modes, palettes, accents, ambient intensity, or toggle any of the 8 modules individually in real time.

---

## Inspiration & Credits

- **Original Inspiration**: Google Antigravity appearance plugin **[Obsidian Prism](https://github.com/RMvdesi/obsidian-prism)**
- **Original Author**: GitHub **[@RMvdesi](https://github.com/RMvdesi)** (Bilibili UP: **@泷MvI-ng**)
- **DeepSeek Harness Adaptation Repository**: [xzjhhh/dsh-obsidian-prism](https://github.com/xzjhhh/dsh-obsidian-prism)
