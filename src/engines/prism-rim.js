const NEAR_FIELD_RADIUS = 240;
const POINTER_DEADZONE_PX = 1.5;
const DEFAULT_SCAN_INTERVAL_MS = 2500;
const MAX_TARGETS = 36;

const HERO_PHRASE = '探索未至之境';

const DIRECT_SELECTORS = [
  '[data-composer-card]',
  '[data-composer-seat]',
  '[data-prism-rim]',
  '[data-composer-box]',
  '.dsh-composer',
  '[data-card]',
  '.dsh-card',
].join(', ');

const SIDEBAR_BUTTON_SELECTORS = [
  'aside button',
  'nav button',
  '[data-sidebar] button',
  '.dsh-sidebar button',
].join(', ');

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hexToRgba(hex, alpha, fallback = [124, 156, 255]) {
  let r = fallback[0];
  let g = fallback[1];
  let b = fallback[2];
  if (typeof hex === 'string') {
    const clean = hex.trim().replace(/^#/, '');
    if (clean.length === 3) {
      const rr = parseInt(clean[0] + clean[0], 16);
      const gg = parseInt(clean[1] + clean[1], 16);
      const bb = parseInt(clean[2] + clean[2], 16);
      if ([rr, gg, bb].every(Number.isFinite)) { r = rr; g = gg; b = bb; }
    } else if (clean.length === 6) {
      const rr = parseInt(clean.slice(0, 2), 16);
      const gg = parseInt(clean.slice(2, 4), 16);
      const bb = parseInt(clean.slice(4, 6), 16);
      if ([rr, gg, bb].every(Number.isFinite)) { r = rr; g = gg; b = bb; }
    }
  }
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1).toFixed(4)})`;
}

function traceRoundedRect(ctx, x, y, w, h, r) {
  const rad = clamp(r, 0, Math.min(w, h) * 0.5);
  ctx.beginPath();
  if (rad <= 0.5) {
    ctx.rect?.(x, y, w, h);
    if (!ctx.rect) {
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
    }
    return;
  }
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

function parseRadiusPx(style) {
  if (!style) return 12;
  const raw = style.borderTopLeftRadius || style.borderRadius || '';
  const num = parseFloat(raw);
  return Number.isFinite(num) && num >= 0 ? num : 12;
}

function containsHeroPhrase(el) {
  if (!el) return false;
  return String(el.textContent || '').includes(HERO_PHRASE);
}

function isOuterComposerSeatWrapper(el) {
  if (!el) return false;
  if (containsHeroPhrase(el)) return true;
  if (el.hasAttribute?.('data-composer-seat')) {
    if (typeof el.querySelector === 'function' && el.querySelector('[data-composer-card]')) {
      return true;
    }
    const stack = Array.isArray(el.children) ? [...el.children] : Array.from(el.children || []);
    while (stack.length > 0) {
      const cur = stack.pop();
      if (!cur) continue;
      if (cur.hasAttribute?.('data-composer-card')) return true;
      if (cur.children) {
        for (const child of Array.from(cur.children)) stack.push(child);
      }
    }
  }
  return false;
}

function findComposerCardForTextarea(ta, doc, win) {
  if (!ta) return null;
  let cur = ta.parentNode;
  for (let depth = 0; depth < 4 && cur && cur !== doc.body && cur !== doc.documentElement; depth += 1) {
    if (containsHeroPhrase(cur)) break;
    if (
      cur.hasAttribute?.('data-composer-card') ||
      cur.hasAttribute?.('data-composer-box') ||
      (cur.hasAttribute?.('data-composer-seat') && !isOuterComposerSeatWrapper(cur))
    ) {
      return cur;
    }
    const style = win.getComputedStyle?.(cur);
    const radius = parseRadiusPx(style);
    const rect = cur.getBoundingClientRect?.();
    if (rect && rect.width >= 180 && rect.height >= 40 && rect.height < 420 && radius >= 6) {
      return cur;
    }
    cur = cur.parentNode;
  }
  return null;
}

function isSidebarActionButton(btn, win) {
  if (!btn || btn.disabled) return false;
  if (btn.hasAttribute?.('data-new-session') || btn.hasAttribute?.('data-prism-rim')) return true;
  const text = String(btn.textContent || '').trim();
  if (/^(新会话|新建对话|new chat|new session|\+\s*new)/i.test(text)) return true;
  const style = win.getComputedStyle?.(btn);
  const radius = parseRadiusPx(style);
  const rect = btn.getBoundingClientRect?.();
  if (rect && rect.width >= 100 && rect.height >= 28 && rect.height <= 64 && radius >= 6) {
    return true;
  }
  return false;
}

/**
 * Mounts the 240px near-field Prism Rim glow engine across DeepSeek Harness cards,
 * composer seats, and sidebar primary buttons with zero forced reflow in pointermove.
 */
export function mountPrismRim(configStore, opts = {}) {
  const doc = 'doc' in opts ? opts.doc : (typeof document !== 'undefined' ? document : null);
  const win = 'win' in opts ? opts.win : (typeof window !== 'undefined' ? window : null);
  const container = opts.container ?? null;
  const scanIntervalMs = Number.isFinite(opts.scanIntervalMs) ? opts.scanIntervalMs : DEFAULT_SCAN_INTERVAL_MS;

  if (!doc || !win) {
    return {
      update() {},
      refreshTargets() {},
      dispose() {},
      getStats() {
        return { active: false, sleeping: true, targetCount: 0, paintedCount: 0, backend: 'none' };
      },
    };
  }

  const reqRaf = (cb) => (typeof win.requestAnimationFrame === 'function' ? win.requestAnimationFrame(cb) : 0);
  const cancelRaf = (id) => {
    if (id && typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(id);
  };

  let disposed = false;
  let rafId = 0;
  let geometryDirty = false;
  let mutationScanQueued = false;
  let pausedByVisibility = Boolean(doc.hidden);

  let pointerX = -9999;
  let pointerY = -9999;
  let lastAcceptedX = -9999;
  let lastAcceptedY = -9999;
  let pointerActive = false;

  // Dedicated pointer-events:none overlay host so target DOM trees stay untouched
  const layer = doc.createElement('div');
  layer.setAttribute?.('data-dsh-prism-layer', 'prism-rim');
  layer.style.position = 'fixed';
  layer.style.top = '0';
  layer.style.left = '0';
  layer.style.width = '100vw';
  layer.style.height = '100vh';
  layer.style.pointerEvents = 'none';
  layer.style.zIndex = '6';
  layer.style.overflow = 'hidden';
  (container || doc.body || doc.documentElement).appendChild(layer);

  /** @type {Map<Element, { el: Element, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D | null, rect: { left: number, top: number, width: number, height: number }, radius: number, visible: boolean, dpr: number, wasPainted: boolean, lastSig: string }>} */
  const targets = new Map();

  function isEnabled() {
    const cfg = configStore?.get?.();
    if (!cfg) return true;
    return cfg.modules?.prismRim !== false && (cfg.ambientIntensity ?? 0.85) > 0.001;
  }

  function measureEntry(entry) {
    const el = entry.el;
    if (!el || el.isConnected === false || typeof el.getBoundingClientRect !== 'function') {
      entry.visible = false;
      return;
    }
    const rect = el.getBoundingClientRect();
    const style = win.getComputedStyle?.(el);
    const isHidden =
      !rect ||
      rect.width < 16 ||
      rect.height < 16 ||
      style?.display === 'none' ||
      style?.visibility === 'hidden' ||
      style?.opacity === '0';

    entry.visible = !isHidden;
    if (isHidden) {
      entry.canvas.style.display = 'none';
      return;
    }

    const dpr = clamp(Number(win.devicePixelRatio) || 1, 1, 2);
    entry.rect = {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    };
    entry.radius = parseRadiusPx(style);
    entry.dpr = dpr;

    entry.canvas.style.display = 'block';
    entry.canvas.style.left = `${rect.left}px`;
    entry.canvas.style.top = `${rect.top}px`;
    entry.canvas.style.width = `${rect.width}px`;
    entry.canvas.style.height = `${rect.height}px`;

    const physW = Math.max(1, Math.round(rect.width * dpr));
    const physH = Math.max(1, Math.round(rect.height * dpr));
    if (entry.canvas.width !== physW || entry.canvas.height !== physH) {
      entry.canvas.width = physW;
      entry.canvas.height = physH;
      entry.lastSig = '';
    }
  }

  const ResizeObs = win.ResizeObserver ?? globalThis.ResizeObserver;
  const resizeObserver = typeof ResizeObs === 'function'
    ? new ResizeObs((entries) => {
        if (disposed) return;
        for (const item of entries) {
          const tracked = targets.get(item.target);
          if (tracked) {
            measureEntry(tracked);
            tracked.lastSig = '';
          }
        }
        if (pointerActive) scheduleDraw();
      })
    : null;

  function attachTarget(el) {
    if (!el || targets.has(el) || targets.size >= MAX_TARGETS) return;
    if (el === layer || el.hasAttribute?.('data-dsh-prism-layer')) return;

    const canvas = doc.createElement('canvas');
    canvas.style.position = 'fixed';
    canvas.style.pointerEvents = 'none';
    canvas.style.left = '0px';
    canvas.style.top = '0px';
    canvas.style.width = '0px';
    canvas.style.height = '0px';
    layer.appendChild(canvas);

    const ctx = canvas.getContext?.('2d') ?? null;
    const entry = {
      el,
      canvas,
      ctx,
      rect: { left: 0, top: 0, width: 0, height: 0 },
      radius: 12,
      visible: false,
      dpr: 1,
      wasPainted: false,
      lastSig: '',
    };
    measureEntry(entry);
    targets.set(el, entry);
    resizeObserver?.observe?.(el);
  }

  function detachTarget(el) {
    const entry = targets.get(el);
    if (!entry) return;
    resizeObserver?.unobserve?.(el);
    entry.canvas.remove?.();
    targets.delete(el);
  }

  function discoverTargets() {
    if (disposed || typeof doc.querySelectorAll !== 'function') return;

    const found = new Set();
    for (const el of doc.querySelectorAll(DIRECT_SELECTORS)) {
      if (isOuterComposerSeatWrapper(el)) {
        const innerCard = el.querySelector?.('[data-composer-card]');
        if (innerCard && !containsHeroPhrase(innerCard)) {
          found.add(innerCard);
        }
        continue;
      }
      found.add(el);
    }

    // Composer card wrapping <textarea> or [contenteditable="true"]
    for (const ta of doc.querySelectorAll('textarea, [contenteditable="true"]')) {
      const card = findComposerCardForTextarea(ta, doc, win);
      if (card) found.add(card);
    }

    // Sidebar primary action buttons (capped cleanly)
    let sidebarBtnCount = 0;
    for (const btn of doc.querySelectorAll(SIDEBAR_BUTTON_SELECTORS)) {
      if (sidebarBtnCount >= 6) break;
      if (isSidebarActionButton(btn, win)) {
        found.add(btn);
        sidebarBtnCount += 1;
      }
    }

    // Remove disconnected or no-longer-matched targets
    for (const [el] of [...targets.entries()]) {
      if (el.isConnected === false || !found.has(el)) {
        detachTarget(el);
      }
    }

    // Add newly discovered targets
    for (const el of found) {
      if (!targets.has(el)) {
        attachTarget(el);
      }
    }
  }

  function clearEntry(entry) {
    if (!entry.wasPainted || !entry.ctx) return;
    entry.ctx.setTransform(1, 0, 0, 1, 0, 0);
    entry.ctx.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
    entry.wasPainted = false;
    entry.lastSig = '';
  }

  function clearAll() {
    for (const entry of targets.values()) {
      clearEntry(entry);
    }
  }

  function drawAll() {
    rafId = 0;
    if (disposed) return;

    if (geometryDirty) {
      geometryDirty = false;
      for (const entry of targets.values()) {
        measureEntry(entry);
      }
    }

    const enabled = isEnabled();
    if (!enabled || pausedByVisibility || !pointerActive) {
      layer.style.display = enabled ? 'block' : 'none';
      clearAll();
      return;
    }

    layer.style.display = 'block';
    const cfg = configStore?.get?.() ?? {};
    const isDark = Boolean(configStore?.resolveDark?.());
    const palette = configStore?.getActivePalette?.() ?? {};
    const accent = configStore?.getAccentTokens?.() ?? {};
    const intensity = clamp(Number.isFinite(cfg.ambientIntensity) ? cfg.ambientIntensity : 0.85, 0, 1);

    const stops = accent.stops?.length >= 3
      ? accent.stops
      : (palette.rimStops?.length >= 3 ? palette.rimStops : ['#60A5FA', '#A78BFA', '#38BDF8', '#E2E8F0']);
    const themeKey = `${palette.id ?? 'p'}:${accent.id ?? 'a'}:${isDark ? 1 : 0}:${intensity.toFixed(2)}`;

    for (const entry of targets.values()) {
      if (!entry.visible || !entry.ctx) {
        clearEntry(entry);
        continue;
      }

      const { left, top, width, height } = entry.rect;
      const right = left + width;
      const bottom = top + height;
      const dx = Math.max(left - pointerX, 0, pointerX - right);
      const dy = Math.max(top - pointerY, 0, pointerY - bottom);
      const dist = Math.hypot(dx, dy);

      if (dist > NEAR_FIELD_RADIUS) {
        clearEntry(entry);
        continue;
      }

      const lx = pointerX - left;
      const ly = pointerY - top;
      const sig = `${themeKey}|${Math.round(lx * 2)}|${Math.round(ly * 2)}|${Math.round(width)}x${Math.round(height)}|${Math.round(entry.radius)}`;
      if (sig === entry.lastSig && entry.wasPainted) {
        continue;
      }
      entry.lastSig = sig;

      const ctx = entry.ctx;
      const dpr = entry.dpr;
      const prox = Math.pow(1 - Math.min(dist, NEAR_FIELD_RADIUS) / NEAR_FIELD_RADIUS, 1.45);
      const inside = dx === 0 && dy === 0;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // 1. Subtle interior glass specular wash + faint mirrored cursor highlight
      ctx.save();
      traceRoundedRect(ctx, 0.5, 0.5, Math.max(1, width - 1), Math.max(1, height - 1), entry.radius);
      ctx.clip();

      const washRadius = Math.max(120, NEAR_FIELD_RADIUS * 0.92);
      const washGrad = ctx.createRadialGradient(lx, ly, 0, lx, ly, washRadius);
      const washAlpha = (isDark ? 0.055 : 0.04) * prox * intensity;
      washGrad.addColorStop(0, hexToRgba(stops[0], washAlpha));
      washGrad.addColorStop(0.45, hexToRgba(stops[1], washAlpha * 0.52));
      washGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = washGrad;
      ctx.fillRect(0, 0, width, height);

      if (inside) {
        const mx = width - lx;
        const my = height - ly;
        const mirrorRadius = Math.max(48, Math.min(width, height) * 0.55);
        const mirrorGrad = ctx.createRadialGradient(mx, my, 0, mx, my, mirrorRadius);
        const mirrorAlpha = (isDark ? 0.05 : 0.032) * intensity;
        mirrorGrad.addColorStop(0, hexToRgba(stops[2] ?? stops[0], mirrorAlpha));
        mirrorGrad.addColorStop(0.55, hexToRgba(stops[3] ?? stops[1], mirrorAlpha * 0.35));
        mirrorGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = mirrorGrad;
        ctx.fillRect(0, 0, width, height);
      }
      ctx.restore();

      // 2. Multi-stop spectral radial gradient along the rounded-rect border (1.25px physical stroke)
      const rimGrad = ctx.createRadialGradient(lx, ly, 0, lx, ly, NEAR_FIELD_RADIUS);
      const peakAlpha = (isDark ? 0.92 : 0.72) * prox * intensity;
      rimGrad.addColorStop(0, hexToRgba(stops[0], peakAlpha));
      rimGrad.addColorStop(0.32, hexToRgba(stops[1], peakAlpha * 0.84));
      rimGrad.addColorStop(0.65, hexToRgba(stops[2], peakAlpha * 0.48));
      rimGrad.addColorStop(1, hexToRgba(stops[3] ?? stops[2], 0));

      const inset = 0.75 / dpr;
      ctx.save();
      traceRoundedRect(
        ctx,
        inset,
        inset,
        Math.max(1, width - inset * 2),
        Math.max(1, height - inset * 2),
        Math.max(0, entry.radius - inset),
      );
      ctx.strokeStyle = rimGrad;
      ctx.lineWidth = 1.25 / dpr;
      ctx.stroke();

      // Delicate optical outer whisper so 1.25px hairline reads smoothly on HiDPI
      ctx.globalAlpha = (isDark ? 0.28 : 0.16) * prox * intensity;
      ctx.lineWidth = 2.6 / dpr;
      ctx.stroke();
      ctx.restore();

      entry.wasPainted = true;
    }
  }

  function scheduleDraw() {
    if (disposed || rafId) return;
    rafId = reqRaf(drawAll);
  }

  // Zero forced reflow in pointermove: only records coordinates & checks 1.5px deadzone
  function onPointerMove(e) {
    if (disposed || pausedByVisibility || !isEnabled()) return;
    const cx = Number(e?.clientX);
    const cy = Number(e?.clientY);
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;

    if (pointerActive) {
      const moved = Math.hypot(cx - lastAcceptedX, cy - lastAcceptedY);
      if (moved < POINTER_DEADZONE_PX) return;
    }

    pointerX = cx;
    pointerY = cy;
    lastAcceptedX = cx;
    lastAcceptedY = cy;
    pointerActive = true;
    scheduleDraw();
  }

  function onPointerClear() {
    pointerActive = false;
    lastAcceptedX = -9999;
    lastAcceptedY = -9999;
    clearAll();
  }

  function onGeometryInvalidate() {
    if (disposed) return;
    geometryDirty = true;
    if (pointerActive) scheduleDraw();
  }

  function onVisibilityChange() {
    pausedByVisibility = Boolean(doc.hidden);
    if (pausedByVisibility) {
      if (rafId) {
        cancelRaf(rafId);
        rafId = 0;
      }
      clearAll();
    }
  }

  function onBlur() {
    pointerActive = false;
    if (rafId) {
      cancelRaf(rafId);
      rafId = 0;
    }
    clearAll();
  }

  // MutationObserver for dynamically added cards/composer/buttons
  const MutObs = win.MutationObserver ?? globalThis.MutationObserver;
  const mutationObserver = typeof MutObs === 'function'
    ? new MutObs((records) => {
        if (disposed || mutationScanQueued) return;
        const onlySelf =
          Array.isArray(records) &&
          records.length > 0 &&
          records.every((r) => r.target === layer || r.target?.parentNode === layer);
        if (onlySelf) return;
        mutationScanQueued = true;
        Promise.resolve().then(() => {
          mutationScanQueued = false;
          if (!disposed) {
            discoverTargets();
            geometryDirty = true;
            if (pointerActive) scheduleDraw();
          }
        });
      })
    : null;

  if (mutationObserver && doc.body) {
    try {
      mutationObserver.observe(doc.body, { childList: true, subtree: true });
    } catch {
      // Ignore mock observer failures
    }
  }

  let scanTimer = null;
  if (scanIntervalMs > 0 && typeof setInterval === 'function') {
    scanTimer = setInterval(() => {
      if (!disposed && !pausedByVisibility) {
        discoverTargets();
        geometryDirty = true;
      }
    }, scanIntervalMs);
    scanTimer.unref?.();
  }

  win.addEventListener?.('pointermove', onPointerMove, { passive: true });
  win.addEventListener?.('resize', onGeometryInvalidate, { passive: true });
  win.addEventListener?.('scroll', onGeometryInvalidate, { passive: true, capture: true });
  win.addEventListener?.('blur', onBlur);
  doc.addEventListener?.('visibilitychange', onVisibilityChange);
  doc.documentElement?.addEventListener?.('pointerleave', onPointerClear, { passive: true });

  function refreshTargets() {
    if (disposed) return;
    discoverTargets();
    for (const entry of targets.values()) {
      measureEntry(entry);
      entry.lastSig = '';
    }
    if (pointerActive) scheduleDraw();
  }

  function update() {
    if (disposed) return;
    for (const entry of targets.values()) {
      entry.lastSig = '';
    }
    if (!isEnabled()) {
      layer.style.display = 'none';
      clearAll();
      return;
    }
    layer.style.display = 'block';
    if (pointerActive) scheduleDraw();
  }

  const unsubscribe = typeof configStore?.subscribe === 'function'
    ? configStore.subscribe(() => update())
    : () => {};

  discoverTargets();

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (rafId) {
      cancelRaf(rafId);
      rafId = 0;
    }
    if (scanTimer !== null) {
      clearInterval(scanTimer);
      scanTimer = null;
    }
    unsubscribe();
    mutationObserver?.disconnect?.();
    resizeObserver?.disconnect?.();
    win.removeEventListener?.('pointermove', onPointerMove);
    win.removeEventListener?.('resize', onGeometryInvalidate);
    win.removeEventListener?.('scroll', onGeometryInvalidate, true);
    win.removeEventListener?.('blur', onBlur);
    doc.removeEventListener?.('visibilitychange', onVisibilityChange);
    doc.documentElement?.removeEventListener?.('pointerleave', onPointerClear);
    for (const [el] of [...targets.entries()]) {
      detachTarget(el);
    }
    layer.remove?.();
  }

  function getStats() {
    let paintedCount = 0;
    for (const entry of targets.values()) {
      if (entry.wasPainted) paintedCount += 1;
    }
    return {
      active: !disposed && isEnabled() && pointerActive && paintedCount > 0,
      sleeping: !rafId,
      targetCount: targets.size,
      paintedCount,
      backend: disposed ? 'none' : '2d',
    };
  }

  return {
    update,
    refreshTargets,
    dispose,
    getStats,
  };
}
