export const HOME_STAGE_STYLE_ID = 'dsh-obsidian-prism-home-stage';
export const HERO_CYBER_DOT_INTERVAL_MS = 2000;
export const HERO_CYBER_DOT_COUNT = 16;
export const HERO_DATAMOSH_SEED = 512;

const CYBER_DOT_COLORS = Object.freeze([
  '#00F0FF', // neon cyan (scanline & blue-channel offset)
  '#FF0055', // cyber red-magenta (red-channel offset)
  '#A855F7', // VHS chroma violet
  '#39FF14', // datamosh acid green
  '#38BDF8', // laser sky blue
  '#FACC15', // cyber amber
]);

const ATTRS = Object.freeze({
  stage: 'data-dsh-prism-home-stage',
  hero: 'data-dsh-prism-hero',
  heroSlot: 'data-dsh-prism-hero-slot',
  glitchText: 'data-glitch-text',
  glitchActive: 'data-dsh-prism-glitch-active',
  glitchDots: 'data-dsh-prism-glitch-dots',
  cyberDot: 'data-dsh-prism-cyber-dot',
  composerDock: 'data-dsh-prism-composer-dock',
  composerMeta: 'data-dsh-prism-composer-meta',
  composerElevated: 'data-dsh-prism-composer-elevated',
  halo: 'data-dsh-prism-composer-halo',
});

const HERO_PHRASE = '探索未至之境';
const HERO_BADGE_HINT = '预览版';
const WORKSPACE_TOOLBAR_HINTS = ['默认工作区', '标准模式'];

const SIDEBAR_SELECTOR =
  'aside, nav, [data-sidebar], .dsh-sidebar, [class*="sidebarCol"], [class*="SidebarCol"], [data-sidebar-drawer]';
const MAIN_WORKSPACE_SELECTOR =
  '[data-conversation-content], [data-conversation-region="chat"], [class*="centerCol"], [class*="mainPanel"], [data-conversation-scroll], main[data-workspace], main[data-chat-canvas], main';

const COMPOSER_CARD_SELECTORS = [
  '[data-composer-card]',
  '[data-composer-box]',
  '.dsh-composer',
].join(', ');

const MAIN_SCOPE_SELECTORS = [
  MAIN_WORKSPACE_SELECTOR,
  '[data-workspace]',
  '[data-chat-canvas]',
  '.dsh-canvas',
].join(', ');

const TURN_DIRECT_SELECTORS = [
  '[data-message-id]',
  '[data-message-role]',
  '[data-turn-id]',
  '[data-chat-turn]',
  '[data-role="user"]',
  '[data-role="assistant"]',
  '[data-author="user"]',
  '[data-author="assistant"]',
  '.chat-message',
  '.message-turn',
  '.conversation-turn',
  '.dsh-message',
  '.message-bubble',
  '.transcript-turn',
].join(', ');

const TURN_CLASS_TOKENS = new Set([
  'chat-message',
  'message-turn',
  'conversation-turn',
  'dsh-message',
  'message-bubble',
  'transcript-turn',
]);

const HALO_PAD_X = 160;
const HALO_PAD_Y = 85;

function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

function getTag(el) {
  return String(el?.tagName || '').toUpperCase();
}

function getChildren(el) {
  if (!el || !el.children) return [];
  return Array.isArray(el.children) ? el.children : Array.from(el.children);
}

function getClassString(el) {
  if (!el) return '';
  if (typeof el.className === 'string') return el.className;
  if (el.className && typeof el.className.baseVal === 'string') return el.className.baseVal;
  return String(el.getAttribute?.('class') || '');
}

function hasClassToken(el, token) {
  if (!el) return false;
  if (el.classList && typeof el.classList.contains === 'function') {
    return el.classList.contains(token);
  }
  return getClassString(el).split(/\s+/).includes(token);
}

function hasAttr(el, name) {
  if (!el) return false;
  if (typeof el.hasAttribute === 'function') return el.hasAttribute(name);
  return el.getAttribute?.(name) != null;
}

function getText(el) {
  return String(el?.textContent || '').trim();
}

function containsNode(ancestor, descendant) {
  if (!ancestor || !descendant) return false;
  if (ancestor === descendant) return true;
  if (typeof ancestor.contains === 'function') {
    try {
      return Boolean(ancestor.contains(descendant));
    } catch {
      // Fallback to parentNode walk
    }
  }
  let cur = descendant.parentNode;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.parentNode;
  }
  return false;
}

function isIgnoredElement(el) {
  if (!el) return true;
  const tag = getTag(el);
  if (
    tag === 'ASIDE' ||
    tag === 'NAV' ||
    tag === 'SCRIPT' ||
    tag === 'STYLE' ||
    tag === 'NOSCRIPT' ||
    tag === 'TEMPLATE'
  ) {
    return true;
  }
  if (
    hasAttr(el, 'data-sidebar') ||
    hasAttr(el, 'data-sidebar-drawer') ||
    hasAttr(el, 'data-dsh-prism-layer') ||
    hasAttr(el, ATTRS.halo) ||
    hasAttr(el, ATTRS.glitchDots) ||
    hasAttr(el, ATTRS.cyberDot)
  ) {
    return true;
  }
  const role = String(el.getAttribute?.('role') || '').toLowerCase();
  if (role === 'dialog' || role === 'menu' || role === 'menubar') {
    return true;
  }
  const cls = getClassString(el);
  if (
    hasClassToken(el, 'dsh-sidebar') ||
    hasClassToken(el, 'dsh-prism-settings') ||
    hasClassToken(el, 'preview-toolbar') ||
    cls.includes('sidebarCol') ||
    cls.includes('SidebarCol')
  ) {
    return true;
  }
  return false;
}

function isInsideIgnoredRegion(el, boundary) {
  let cur = el;
  while (cur && cur !== boundary) {
    if (isIgnoredElement(cur)) return true;
    cur = cur.parentNode;
  }
  return false;
}

function isNodeHidden(el, win, boundary) {
  let cur = el;
  while (cur && cur !== boundary) {
    if (cur.hidden === true || hasAttr(cur, 'hidden')) return true;
    if (cur.style?.display === 'none' || cur.style?.visibility === 'hidden') return true;
    if (win && typeof win.getComputedStyle === 'function') {
      try {
        const cs = win.getComputedStyle(cur);
        if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) {
          return true;
        }
      } catch {
        // Ignore host computed style errors
      }
    }
    cur = cur.parentNode;
  }
  return false;
}

function walkElements(root, visit, { skipIgnored = true } = {}) {
  if (!root) return;
  const stack = [root];
  while (stack.length > 0) {
    const node = stack.pop();
    if (!node) continue;
    if (skipIgnored && node !== root && isIgnoredElement(node)) continue;
    if (visit(node) === false) continue;
    const children = getChildren(node);
    for (let i = children.length - 1; i >= 0; i -= 1) {
      stack.push(children[i]);
    }
  }
}

function resolveMainScope(doc, mainScope) {
  if (mainScope) return mainScope;
  if (!doc) return null;
  if (typeof doc.querySelector === 'function') {
    const found = doc.querySelector(MAIN_SCOPE_SELECTORS);
    if (found) return found;
  }
  let fallbackMain = null;
  walkElements(doc.body || doc.documentElement, (node) => {
    if (fallbackMain) return false;
    const tag = getTag(node);
    const region = String(node.getAttribute?.('data-conversation-region') || '').toLowerCase();
    const cls = getClassString(node);
    if (
      hasAttr(node, 'data-conversation-content') ||
      region === 'chat' ||
      cls.includes('centerCol') ||
      cls.includes('mainPanel') ||
      hasAttr(node, 'data-conversation-scroll') ||
      tag === 'MAIN' ||
      hasAttr(node, 'data-workspace') ||
      hasAttr(node, 'data-chat-canvas') ||
      hasClassToken(node, 'dsh-canvas')
    ) {
      fallbackMain = node;
      return false;
    }
    return true;
  });
  return fallbackMain || doc.body || doc.documentElement || null;
}

function hasDescendantComposerCard(node) {
  if (!node) return false;
  if (typeof node.querySelector === 'function') {
    try {
      if (node.querySelector('[data-composer-card]')) return true;
    } catch {
      // Fallback to manual walk
    }
  }
  let found = false;
  walkElements(node, (cur) => {
    if (found) return false;
    if (cur !== node && hasAttr(cur, 'data-composer-card')) {
      found = true;
      return false;
    }
    return true;
  });
  return found;
}

function isComposerCardMarkerNode(node) {
  if (!node) return false;
  return (
    hasAttr(node, 'data-composer-card') ||
    hasAttr(node, 'data-composer-box') ||
    hasClassToken(node, 'dsh-composer')
  );
}

function isComposerDirectNode(node) {
  if (!node) return false;
  if (isComposerCardMarkerNode(node)) {
    return !containsHeroText(node);
  }
  if (hasAttr(node, 'data-composer-seat')) {
    return !containsHeroText(node) && !hasDescendantComposerCard(node);
  }
  return false;
}

function isEditableInputNode(node) {
  if (!node) return false;
  const tag = getTag(node);
  if (tag === 'TEXTAREA') return true;
  const role = String(node.getAttribute?.('role') || '').toLowerCase();
  if (role === 'textbox') return true;
  const rawCe = node.getAttribute?.('contenteditable');
  if (rawCe === null || rawCe === undefined) return false;
  const ce = String(rawCe).toLowerCase();
  return ce === 'true' || ce === '';
}

function containsComposer(node) {
  if (!node) return false;
  let found = false;
  walkElements(node, (cur) => {
    if (found) return false;
    if (isComposerDirectNode(cur) || isEditableInputNode(cur)) {
      found = true;
      return false;
    }
    return true;
  });
  return found;
}

function containsHeroText(node) {
  if (!node) return false;
  return getText(node).includes(HERO_PHRASE);
}

function hasWorkspaceToolbarText(node) {
  if (!node) return false;
  const text = getText(node);
  if (!text) return false;
  return WORKSPACE_TOOLBAR_HINTS.some((hint) => text.includes(hint));
}

function isWorkspaceToolbarNode(node) {
  if (!node) return false;
  if (containsComposer(node) || containsHeroText(node)) return false;
  if (
    hasAttr(node, 'data-composer-meta') ||
    hasClassToken(node, 'composer-meta-row') ||
    hasClassToken(node, 'composer-toolbar')
  ) {
    return true;
  }
  const text = getText(node);
  if (text.length > 0 && text.length <= 80 && hasWorkspaceToolbarText(node)) {
    return true;
  }
  return false;
}

function containsVisualIcon(node) {
  if (!node) return false;
  let found = false;
  walkElements(node, (cur) => {
    if (found) return false;
    const tag = getTag(cur);
    if (tag === 'SVG' || tag === 'IMG') {
      found = true;
      return false;
    }
    const cls = getClassString(cur).toLowerCase();
    if (cls.includes('whale') || cls.includes('logo') || cls.includes('brand-icon')) {
      found = true;
      return false;
    }
    return true;
  });
  return found;
}

function isConversationTurnElement(el) {
  if (!el || isIgnoredElement(el)) return false;
  if (
    hasAttr(el, 'data-message-id') ||
    hasAttr(el, 'data-message-role') ||
    hasAttr(el, 'data-turn-id') ||
    hasAttr(el, 'data-chat-turn')
  ) {
    return true;
  }
  const roleAttr = String(
    el.getAttribute?.('data-role') || el.getAttribute?.('data-author') || '',
  ).toLowerCase();
  if (roleAttr === 'user' || roleAttr === 'assistant' || roleAttr === 'system') {
    return true;
  }
  const classes = getClassString(el).split(/\s+/);
  for (const token of classes) {
    if (TURN_CLASS_TOKENS.has(token)) return true;
  }
  return false;
}

function hasConversationTurns(doc, scope, win, excludeNodes = []) {
  if (!scope) return false;
  const isExcluded = (node) =>
    excludeNodes.some((ex) => ex && (ex === node || containsNode(ex, node) || containsNode(node, ex)));

  if (typeof scope.querySelectorAll === 'function') {
    try {
      const directMatches = scope.querySelectorAll(TURN_DIRECT_SELECTORS);
      for (const node of directMatches) {
        if (isInsideIgnoredRegion(node, scope)) continue;
        if (isNodeHidden(node, win, scope)) continue;
        if (isExcluded(node)) continue;
        return true;
      }
    } catch {
      // Fall back to manual walk
    }
  }

  let found = false;
  walkElements(scope, (node) => {
    if (found) return false;
    if (node === scope) return true;
    if (isNodeHidden(node, win, scope)) return false;
    if (isConversationTurnElement(node) && !isExcluded(node)) {
      found = true;
      return false;
    }
    if (
      (hasAttr(node, 'data-transcript') ||
        hasAttr(node, 'data-message-list') ||
        String(node.getAttribute?.('role') || '').toLowerCase() === 'log') &&
      !isExcluded(node)
    ) {
      const children = getChildren(node).filter(
        (child) =>
          !isIgnoredElement(child) &&
          !isNodeHidden(child, win, scope) &&
          !isExcluded(child) &&
          getText(child).length > 0,
      );
      if (children.length > 0) {
        found = true;
        return false;
      }
    }
    return true;
  });

  return found;
}

function parseRadiusPx(style) {
  if (!style) return 0;
  const raw = style.borderTopLeftRadius || style.borderRadius || '';
  const num = parseFloat(raw);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export function findComposerCard(doc, mainScope, win = null) {
  const scope = resolveMainScope(doc, mainScope);
  if (!scope) return null;

  // 1. First check explicit inner composer card markers ([data-composer-card], [data-composer-box], .dsh-composer)
  if (typeof scope.querySelectorAll === 'function') {
    try {
      const directCards = scope.querySelectorAll(COMPOSER_CARD_SELECTORS);
      for (const node of directCards) {
        if (isInsideIgnoredRegion(node, scope)) continue;
        if (isNodeHidden(node, win, scope)) continue;
        if (!containsHeroText(node)) return node;
      }
    } catch {
      // Fallback to manual traversal
    }
  }

  let cardFallback = null;
  walkElements(scope, (node) => {
    if (cardFallback) return false;
    if (node === scope) return true;
    if (isNodeHidden(node, win, scope)) return false;
    if (isComposerCardMarkerNode(node) && !containsHeroText(node)) {
      cardFallback = node;
      return false;
    }
    return true;
  });
  if (cardFallback) return cardFallback;

  // 2. Next check [data-composer-seat] ONLY if !containsHeroText(node) and !hasDescendantComposerCard(node)
  if (typeof scope.querySelectorAll === 'function') {
    try {
      const seats = scope.querySelectorAll('[data-composer-seat]');
      for (const node of seats) {
        if (isInsideIgnoredRegion(node, scope)) continue;
        if (isNodeHidden(node, win, scope)) continue;
        if (!containsHeroText(node) && !hasDescendantComposerCard(node)) return node;
      }
    } catch {
      // Fallback to manual traversal
    }
  }

  let seatFallback = null;
  walkElements(scope, (node) => {
    if (seatFallback) return false;
    if (node === scope) return true;
    if (isNodeHidden(node, win, scope)) return false;
    if (
      hasAttr(node, 'data-composer-seat') &&
      !containsHeroText(node) &&
      !hasDescendantComposerCard(node)
    ) {
      seatFallback = node;
      return false;
    }
    return true;
  });
  if (seatFallback) return seatFallback;

  // 3. Fallback: find visible textarea / [contenteditable="true"] / [role="textbox"] inside scope and walk up to its card
  let editable = null;
  walkElements(scope, (node) => {
    if (editable) return false;
    if (node === scope) return true;
    if (isNodeHidden(node, win, scope)) return false;
    if (isEditableInputNode(node)) {
      editable = node;
      return false;
    }
    return true;
  });
  if (!editable) return null;

  let best = editable;
  let cur = editable.parentNode;
  for (let depth = 0; depth < 4 && cur && cur !== scope && cur !== doc?.body && cur !== doc?.documentElement; depth += 1) {
    if (isIgnoredElement(cur) || containsHeroText(cur) || hasWorkspaceToolbarText(cur)) break;
    if (isComposerDirectNode(cur)) return cur;

    const cls = getClassString(cur).toLowerCase();
    if (
      cls.includes('composer-card') ||
      cls.includes('composer-box') ||
      cls.includes('inputbar_card') ||
      cls.includes('input-bar-card')
    ) {
      return cur;
    }

    const style = win?.getComputedStyle?.(cur);
    const radius = parseRadiusPx(style);
    const rect = typeof cur.getBoundingClientRect === 'function' ? cur.getBoundingClientRect() : null;
    if (rect && rect.width >= 180 && rect.height >= 40 && rect.height < 420 && radius >= 6) {
      return cur;
    }

    // In headless/test DOM or unstyled wrappers without borderRadius, pick the card container holding textarea + action buttons
    if (!style || radius === 0 || !rect || rect.width === 0) {
      const hasButtons = getChildren(cur).some((child) => {
        if (child === editable) return false;
        let btnFound = false;
        walkElements(child, (n) => {
          if (getTag(n) === 'BUTTON') {
            btnFound = true;
            return false;
          }
          return true;
        });
        return btnFound;
      });
      if (hasButtons && !hasWorkspaceToolbarText(cur)) {
        best = cur;
        break;
      }
      if (depth === 0) {
        best = cur;
      }
    }
    cur = cur.parentNode;
  }

  return best;
}

/**
 * Locates the Home welcome hero block wrapping the whale icon + `探索未至之境` (+ `预览版` badge),
 * stopping before grabbing the composer box or shared stage container.
 */
export function findHomeHeroElement(doc, mainScope) {
  const scope = resolveMainScope(doc, mainScope);
  if (!scope) return null;
  const win = doc?.defaultView ?? (typeof window !== 'undefined' ? window : null);

  let deepestTitle = null;
  let deepestDepth = -1;

  function search(node, depth) {
    if (!node) return;
    if (node !== scope && isIgnoredElement(node)) return;
    if (isNodeHidden(node, win, scope)) return;
    if (isComposerDirectNode(node) || isEditableInputNode(node)) return;

    const text = getText(node);
    if (!text.includes(HERO_PHRASE)) return;

    const children = getChildren(node);
    let childMatched = false;
    for (const child of children) {
      if (isIgnoredElement(child) || isNodeHidden(child, win, scope)) continue;
      if (isComposerDirectNode(child) || isEditableInputNode(child)) continue;
      if (getText(child).includes(HERO_PHRASE)) {
        childMatched = true;
        search(child, depth + 1);
      }
    }

    if (!childMatched && depth >= deepestDepth) {
      deepestDepth = depth;
      deepestTitle = node;
    }
  }

  search(scope, 0);
  if (!deepestTitle) return null;

  let candidate = deepestTitle;
  let cur = candidate.parentNode;
  for (
    let steps = 0;
    steps < 4 && cur && cur !== scope && cur !== doc?.body && cur !== doc?.documentElement;
    steps += 1
  ) {
    if (isIgnoredElement(cur)) break;
    if (containsComposer(cur)) break;
    if (hasWorkspaceToolbarText(cur)) break;
    if (isConversationTurnElement(cur)) break;

    const cls = getClassString(cur).toLowerCase();
    if (cls.includes('_root') || cls.includes('_stack')) break;

    const curRect =
      typeof cur.getBoundingClientRect === 'function' ? cur.getBoundingClientRect() : null;
    if (curRect && (curRect.width > 420 || curRect.height > 110)) break;

    const candText = getText(candidate);
    if (
      containsVisualIcon(candidate) &&
      candText.includes(HERO_PHRASE) &&
      candText.includes(HERO_BADGE_HINT)
    ) {
      break;
    }

    const curText = getText(cur);
    if (curText.length > 180) break;

    const looksLikeHeroWrapper =
      cls.includes('hero') ||
      cls.includes('welcome') ||
      cls.includes('greeting') ||
      cls.includes('empty');
    const addsIcon = !containsVisualIcon(candidate) && containsVisualIcon(cur);
    const addsBadge =
      !candText.includes(HERO_BADGE_HINT) && curText.includes(HERO_BADGE_HINT);
    const isInlineHeading = ['H1', 'H2', 'H3', 'H4', 'SPAN', 'P', 'STRONG'].includes(
      getTag(candidate),
    );
    const compactGroup = getChildren(cur).length <= 4;
    const isPureHeroWrapper = compactGroup && curText === candText;

    if (
      looksLikeHeroWrapper ||
      addsIcon ||
      addsBadge ||
      (isInlineHeading && compactGroup) ||
      isPureHeroWrapper
    ) {
      candidate = cur;
      cur = cur.parentNode;
      continue;
    }
    break;
  }

  return candidate;
}

/**
 * Locates the composer container (`[data-composer-seat]` or the block wrapping the
 * composer card + its top `默认工作区 / 标准模式` toolbar row) without confusing it with the hero.
 */
export function findComposerContainer(doc, mainScope) {
  const scope = resolveMainScope(doc, mainScope);
  if (!scope) return null;
  const win = doc?.defaultView ?? (typeof window !== 'undefined' ? window : null);

  const card = findComposerCard(doc, scope, win);
  if (!card) return null;

  // Walk up if an enclosing wrapper pairs the composer card with its `默认工作区 / 标准模式` toolbar
  let candidate = card;
  let cur = card.parentNode;
  for (
    let steps = 0;
    steps < 3 && cur && cur !== scope && cur !== doc?.body && cur !== doc?.documentElement;
    steps += 1
  ) {
    if (isIgnoredElement(cur)) break;
    if (containsHeroText(cur)) break;
    if (hasConversationTurns(doc, cur, win, [card])) break;

    if (hasWorkspaceToolbarText(cur)) {
      candidate = cur;
      break;
    }

    const cls = getClassString(cur).toLowerCase();
    if (
      cls.includes('composer-assembly') ||
      cls.includes('composer-dock') ||
      cls.includes('composer-shell')
    ) {
      candidate = cur;
      break;
    }
    cur = cur.parentNode;
  }

  return candidate;
}

function findLowestCommonAncestor(nodeA, nodeB, boundary) {
  if (!nodeA || !nodeB) return null;
  const ancestorsA = new Set();
  let cur = nodeA;
  while (cur) {
    ancestorsA.add(cur);
    if (cur === boundary) break;
    cur = cur.parentNode;
  }
  cur = nodeB;
  while (cur) {
    if (ancestorsA.has(cur)) return cur;
    if (cur === boundary) break;
    cur = cur.parentNode;
  }
  return null;
}

function findDirectChildOf(parent, descendant) {
  if (!parent || !descendant || parent === descendant) return null;
  let cur = descendant;
  while (cur && cur.parentNode && cur.parentNode !== parent) {
    cur = cur.parentNode;
  }
  return cur && cur.parentNode === parent ? cur : null;
}

function isUnsafeStageElement(stageEl, doc) {
  if (!stageEl) return true;
  if (stageEl === doc?.body || stageEl === doc?.documentElement) return true;
  const tag = getTag(stageEl);
  if (tag === 'BODY' || tag === 'HTML') return true;

  // Must never contain any sidebar or navigation element
  let containsSidebar = false;
  walkElements(
    stageEl,
    (node) => {
      if (containsSidebar) return false;
      const nTag = getTag(node);
      const nCls = getClassString(node);
      if (
        nTag === 'ASIDE' ||
        nTag === 'NAV' ||
        hasAttr(node, 'data-sidebar') ||
        hasAttr(node, 'data-sidebar-drawer') ||
        hasClassToken(node, 'dsh-sidebar') ||
        nCls.includes('sidebarCol') ||
        nCls.includes('SidebarCol')
      ) {
        containsSidebar = true;
        return false;
      }
      return true;
    },
    { skipIgnored: false },
  );
  if (containsSidebar) return true;

  // When [data-conversation-content] exists in doc, stageEl must reside inside (or be) it
  let convContent = null;
  if (doc && typeof doc.querySelector === 'function') {
    try {
      convContent = doc.querySelector('[data-conversation-content]');
    } catch {
      convContent = null;
    }
  }
  if (!convContent && doc) {
    walkElements(
      doc.body || doc.documentElement,
      (node) => {
        if (convContent) return false;
        if (hasAttr(node, 'data-conversation-content')) {
          convContent = node;
          return false;
        }
        return true;
      },
      { skipIgnored: false },
    );
  }
  if (convContent && !containsNode(convContent, stageEl)) {
    return true;
  }

  return false;
}

function getHeroVeilTokens(palette) {
  const id = palette?.id ?? (palette?.isDark ? 'obsidian' : 'crystal');
  if (id === 'alabaster') {
    return {
      halo: 'var(--dsh-prism-canvas, rgba(246, 243, 235, 0.88))',
      edgeMist: 'rgba(246, 243, 235, 0.62)',
      edgeFeather: 'rgba(246, 243, 235, 0.34)',
    };
  }
  if (id === 'obsidian') {
    return {
      halo: 'var(--dsh-prism-canvas, rgba(16, 18, 24, 0.88))',
      edgeMist: 'rgba(16, 18, 24, 0.62)',
      edgeFeather: 'rgba(16, 18, 24, 0.34)',
    };
  }
  if (id === 'warm') {
    return {
      halo: 'var(--dsh-prism-canvas, rgba(21, 20, 19, 0.88))',
      edgeMist: 'rgba(21, 20, 19, 0.62)',
      edgeFeather: 'rgba(21, 20, 19, 0.34)',
    };
  }
  // crystal (light default)
  return {
    halo: 'var(--dsh-prism-canvas, rgba(246, 249, 253, 0.88))',
    edgeMist: 'rgba(246, 249, 253, 0.62)',
    edgeFeather: 'rgba(246, 249, 253, 0.34)',
  };
}

function rgba(rgb, alpha) {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${clamp(alpha, 0, 1).toFixed(3)})`;
}

function buildHaloGradient(accentId, isDark) {
  // Multi-color prism lobes: cobalt + iris + cyan + subtle warm coral/amber
  const palettes = {
    default: [
      [66, 133, 244],  // cobalt #4285F4
      [155, 114, 203], // iris #9B72CB
      [56, 189, 248],  // cyan #38BDF8
      [244, 114, 182], // warm coral #F472B6
      [251, 188, 4],   // soft amber #FBBC04
    ],
    cobalt: [
      [34, 211, 238],  // cyan #22D3EE
      [66, 133, 244],  // cobalt #4285F4
      [56, 189, 248],  // sky #38BDF8
      [129, 140, 248], // indigo #818CF8
      [96, 165, 250],  // blue #60A5FA
    ],
    iris: [
      [155, 114, 203], // iris #9B72CB
      [244, 114, 182], // coral-pink #F472B6
      [129, 140, 248], // indigo #818CF8
      [192, 132, 252], // orchid #C084FC
      [96, 165, 250],  // sky #60A5FA
    ],
    amber: [
      [251, 188, 4],   // amber #FBBC04
      [245, 158, 11],  // gold #F59E0B
      [251, 113, 133], // coral #FB7185
      [251, 146, 60],  // tangerine #FB923C
      [192, 132, 252], // subtle prism iris #C084FC
    ],
    mono: [
      [203, 213, 225], // silver
      [148, 163, 184], // ice slate
      [226, 232, 240], // frost
      [100, 116, 139], // cool slate
      [148, 163, 184], // mist
    ],
  };

  const c = palettes[accentId] ?? palettes.default;
  const aPrimary = isDark ? 0.36 : 0.24;
  const aSecondary = isDark ? 0.32 : 0.22;
  const aTertiary = isDark ? 0.28 : 0.18;
  const aWarm = isDark ? 0.22 : 0.15;
  const aSpark = isDark ? 0.18 : 0.12;

  return [
    `radial-gradient(ellipse 46% 60% at 22% 45%, ${rgba(c[0], aPrimary)} 0%, transparent 70%)`,
    `radial-gradient(ellipse 48% 58% at 78% 42%, ${rgba(c[1], aSecondary)} 0%, transparent 70%)`,
    `radial-gradient(ellipse 44% 56% at 38% 72%, ${rgba(c[2], aTertiary)} 0%, transparent 70%)`,
    `radial-gradient(ellipse 42% 52% at 68% 72%, ${rgba(c[3], aWarm)} 0%, transparent 70%)`,
    `radial-gradient(ellipse 36% 46% at 52% 28%, ${rgba(c[4], aSpark)} 0%, transparent 70%)`,
  ].join(', ');
}

export function buildHomeStageCss(palette, accentTokens, config = {}) {
  if (config?.modules?.homeStage === false) {
    return '';
  }

  const isDark = Boolean(palette?.isDark);
  const accentId = accentTokens?.id ?? config?.accent ?? 'default';
  const intensity =
    typeof config?.ambientIntensity === 'number' && Number.isFinite(config.ambientIntensity)
      ? clamp(config.ambientIntensity, 0, 1)
      : 0.85;
  const isSilent = config?.preset === 'silent' || intensity <= 0.001;
  const haloOpacity = isSilent
    ? 0
    : clamp((isDark ? 0.20 : 0.14) + intensity * (isDark ? 0.16 : 0.12), 0, 0.40);
  const veil = getHeroVeilTokens(palette);
  const haloGradient = buildHaloGradient(accentId, isDark);

  return [
    `@keyframes dsh-prism-composer-halo-breathe {`,
    `  0%, 100% {`,
    `    opacity: calc(var(--dsh-prism-halo-opacity, ${haloOpacity.toFixed(3)}) * 0.84);`,
    `    transform: scale(0.992);`,
    `  }`,
    `  50% {`,
    `    opacity: var(--dsh-prism-halo-opacity, ${haloOpacity.toFixed(3)});`,
    `    transform: scale(1.016);`,
    `  }`,
    `}`,
    ``,
    `:root[data-dsh-prism-palette] [data-conversation-content],`,
    `:root[data-dsh-prism-palette] [data-conversation-scroll],`,
    `[data-conversation-content],`,
    `[data-conversation-scroll] {`,
    `  background: transparent !important;`,
    `}`,
    ``,
    `[data-conversation-scroll]:has([${ATTRS.stage}="true"]) {`,
    `  justify-content: stretch !important;`,
    `}`,
    ``,
    `[data-composer-seat]:has([${ATTRS.stage}="true"]),`,
    `[data-composer-seat][${ATTRS.stage}="true"] {`,
    `  flex: 1 1 auto !important;`,
    `  min-height: 100% !important;`,
    `  display: flex !important;`,
    `  flex-direction: column !important;`,
    `  background: transparent !important;`,
    `  border-color: transparent !important;`,
    `  box-shadow: none !important;`,
    `}`,
    ``,
    `[${ATTRS.stage}="true"] {`,
    `  display: flex !important;`,
    `  flex-direction: column !important;`,
    `  align-items: stretch !important;`,
    `  justify-content: flex-start !important;`,
    `  flex: 1 1 auto !important;`,
    `  min-height: 100% !important;`,
    `  width: min(calc(var(--dsh-composer-card-max-width, 760px) + 2 * var(--dsh-composer-side-clearance, 16px)), 100%) !important;`,
    `  max-width: 820px !important;`,
    `  align-self: center !important;`,
    `  margin-left: auto !important;`,
    `  margin-right: auto !important;`,
    `  padding-top: clamp(72px, 18vh, 185px) !important;`,
    `  padding-bottom: 24px !important;`,
    `  box-sizing: border-box !important;`,
    `}`,
    ``,
    `[${ATTRS.heroSlot}="true"],`,
    `[${ATTRS.heroSlot}="true"] [class*="_stack"] {`,
    `  height: auto !important;`,
    `  min-height: 0 !important;`,
    `  flex: 0 0 auto !important;`,
    `  width: auto !important;`,
    `  align-self: center !important;`,
    `  margin-bottom: auto !important;`,
    `  padding: 0 !important;`,
    `  background: transparent !important;`,
    `  box-shadow: none !important;`,
    `}`,
    ``,
    `[${ATTRS.hero}="true"] {`,
    `  --dsh-prism-hero-veil: ${veil.halo};`,
    `  align-self: center !important;`,
    `  width: fit-content !important;`,
    `  height: auto !important;`,
    `  min-height: 0 !important;`,
    `  flex: 0 0 auto !important;`,
    `  max-width: 100% !important;`,
    `  margin-left: auto !important;`,
    `  margin-right: auto !important;`,
    `  margin-bottom: auto !important;`,
    `  padding: 2px 10px !important;`,
    `  border-radius: 999px !important;`,
    `  position: relative;`,
    `  z-index: 2;`,
    `  background: transparent !important;`,
    `  background-color: transparent !important;`,
    `  box-shadow: none !important;`,
    `  text-shadow: 0 0 6px ${veil.edgeMist}, 0 0 16px ${veil.edgeFeather}, 0 0 26px ${veil.edgeFeather};`,
    `  backdrop-filter: none !important;`,
    `  -webkit-backdrop-filter: none !important;`,
    `}`,
    ``,
    `[${ATTRS.hero}="true"] [class*="fishHitbox"],`,
    `[${ATTRS.hero}="true"] [class*="titleGroup"],`,
    `[${ATTRS.hero}="true"] [class*="previewBadge"],`,
    `[${ATTRS.hero}="true"] .hero-preview-badge {`,
    `  background: transparent !important;`,
    `  background-color: transparent !important;`,
    `  box-shadow: none !important;`,
    `  backdrop-filter: none !important;`,
    `  -webkit-backdrop-filter: none !important;`,
    `}`,
    ``,
    `[${ATTRS.hero}="true"] [class*="fishHitbox"],`,
    `[${ATTRS.hero}="true"] [class*="previewBadge"],`,
    `[${ATTRS.hero}="true"] .hero-preview-badge {`,
    `  text-shadow: none !important;`,
    `}`,
    ``,
    `[${ATTRS.hero}="true"] [class*="previewBadge"],`,
    `[${ATTRS.hero}="true"] .hero-preview-badge {`,
    `  border-color: color-mix(in srgb, var(--dsh-prism-accent, #2563EB) 32%, transparent) !important;`,
    `}`,
    ``,
    `@keyframes dsh-prism-whale-idle-swim {`,
    `  0%, 100% {`,
    `    transform: translate3d(0, 0px, 0) rotate(0deg) scale(1);`,
    `  }`,
    `  25% {`,
    `    transform: translate3d(1.5px, -2.5px, 0) rotate(-3.5deg) scale(1.03, 0.98);`,
    `  }`,
    `  50% {`,
    `    transform: translate3d(0px, -1px, 0) rotate(1.5deg) scale(0.99, 1.02);`,
    `  }`,
    `  75% {`,
    `    transform: translate3d(-1.5px, 2px, 0) rotate(3.2deg) scale(1.02, 0.99);`,
    `  }`,
    `}`,
    ``,
    `@keyframes dsh-prism-cyber-dots-cycle {`,
    `  0% {`,
    `    transform: translate3d(0px, 0px, 0) skewX(0deg);`,
    `    opacity: var(--dot-alpha, 0.86);`,
    `  }`,
    `  33.33% {`,
    `    transform: translate3d(var(--dot-dx1, 4px), var(--dot-dy1, -1px), 0) skewX(-2deg);`,
    `    opacity: calc(var(--dot-alpha, 0.86) * 0.92);`,
    `  }`,
    `  66.66% {`,
    `    transform: translate3d(var(--dot-dx2, -4px), var(--dot-dy2, 1px), 0) skewX(2deg);`,
    `    opacity: var(--dot-alpha, 0.86);`,
    `  }`,
    `  100% {`,
    `    transform: translate3d(0px, 0px, 0) skewX(0deg);`,
    `    opacity: var(--dot-alpha, 0.86);`,
    `  }`,
    `}`,
    ``,
    `@keyframes dsh-prism-vhs-tracking-sweep {`,
    `  0%, 82% {`,
    `    top: 18%;`,
    `    opacity: 0;`,
    `    transform: translate3d(0, 0, 0) scaleX(0.96);`,
    `  }`,
    `  86% {`,
    `    top: 22%;`,
    `    opacity: 0.72;`,
    `    transform: translate3d(-4px, 0, 0) scaleX(1.02);`,
    `  }`,
    `  94% {`,
    `    top: 76%;`,
    `    opacity: 0.64;`,
    `    transform: translate3d(4px, 0, 0) scaleX(1.01);`,
    `  }`,
    `  100% {`,
    `    top: 84%;`,
    `    opacity: 0;`,
    `    transform: translate3d(0, 0, 0) scaleX(0.96);`,
    `  }`,
    `}`,
    ``,
    `@keyframes dsh-prism-vhs-rgb-pulse {`,
    `  0%, 84%, 100% {`,
    `    text-shadow: 0 0 6px ${veil.edgeMist}, 0 0 16px ${veil.edgeFeather}, 0 0 26px ${veil.edgeFeather};`,
    `    transform: translate3d(0, 0, 0);`,
    `  }`,
    `  88% {`,
    `    text-shadow: 3.5px 0 0 rgba(255, 0, 76, 0.78), -3.5px 0 0 rgba(0, 229, 255, 0.78), 0 0 12px ${veil.edgeMist};`,
    `    transform: translate3d(-1.5px, 0, 0) skewX(-1.5deg);`,
    `  }`,
    `  94% {`,
    `    text-shadow: -3px 0 0 rgba(255, 0, 76, 0.72), 3px 0 0 rgba(0, 229, 255, 0.72), 0 0 12px ${veil.edgeMist};`,
    `    transform: translate3d(1.5px, 0, 0) skewX(1.5deg);`,
    `  }`,
    `}`,
    ``,
    `[${ATTRS.hero}="true"] svg,`,
    `[${ATTRS.hero}="true"] [class*="fish"],`,
    `[${ATTRS.hero}="true"] .hero-whale {`,
    `  filter: none !important;`,
    `  -webkit-filter: none !important;`,
    `  background: transparent !important;`,
    `  transform-origin: 55% 55%;`,
    `  will-change: transform;`,
    `  animation: ${isSilent ? 'none' : 'dsh-prism-whale-idle-swim 3.2s ease-in-out infinite'};`,
    `}`,
    ``,
    `[${ATTRS.glitchDots}="true"] {`,
    `  position: absolute;`,
    `  inset: -6px -12px;`,
    `  pointer-events: none !important;`,
    `  z-index: 3;`,
    `  opacity: 0;`,
    `  transition: opacity 160ms ease;`,
    `  overflow: visible;`,
    `}`,
    ``,
    `[${ATTRS.glitchDots}="true"]::before {`,
    `  content: "";`,
    `  position: absolute;`,
    `  inset: 2px 6px;`,
    `  pointer-events: none !important;`,
    `  background: repeating-linear-gradient(180deg, rgba(0, 240, 255, 0.14) 0px, rgba(0, 240, 255, 0.14) 1px, transparent 1px, transparent 4px);`,
    `  mix-blend-mode: screen;`,
    `  opacity: 0.75;`,
    `}`,
    ``,
    `[${ATTRS.glitchDots}="true"]::after {`,
    `  content: "";`,
    `  position: absolute;`,
    `  left: 2%;`,
    `  right: 2%;`,
    `  top: 48%;`,
    `  height: 4px;`,
    `  pointer-events: none !important;`,
    `  background: linear-gradient(90deg, rgba(255, 0, 76, 0.48), rgba(0, 240, 255, 0.58), rgba(168, 85, 247, 0.42));`,
    `  box-shadow: 0 0 8px rgba(0, 240, 255, 0.45);`,
    `  opacity: 0;`,
    `}`,
    ``,
    `.dsh-prism-cyber-dot {`,
    `  position: absolute;`,
    `  display: block;`,
    `  left: var(--dot-x, 50%);`,
    `  top: var(--dot-y, 50%);`,
    `  width: var(--dot-w, 12px);`,
    `  height: var(--dot-h, 7px);`,
    `  border-radius: 0px;`,
    `  background-color: var(--dot-color, rgba(0, 240, 255, 0.32));`,
    `  background-image: repeating-linear-gradient(180deg, rgba(0, 240, 255, 0.38) 0px, rgba(0, 240, 255, 0.38) 1px, transparent 1px, transparent 3px), linear-gradient(90deg, rgba(255, 0, 76, 0.40) 0%, var(--dot-color, rgba(0, 240, 255, 0.32)) 52%, rgba(0, 210, 255, 0.42) 100%);`,
    `  box-shadow: var(--dot-rgb-r, 3px) 0 0 rgba(255, 0, 76, 0.62), var(--dot-rgb-b, -3px) 0 0 rgba(0, 229, 255, 0.62);`,
    `  mix-blend-mode: hard-light;`,
    `  backdrop-filter: hue-rotate(var(--dot-hue, 90deg)) contrast(1.35);`,
    `  -webkit-backdrop-filter: hue-rotate(var(--dot-hue, 90deg)) contrast(1.35);`,
    `  opacity: var(--dot-alpha, 0.86);`,
    `  pointer-events: none !important;`,
    `}`,
    ``,
    `[${ATTRS.hero}="true"]:hover,`,
    `[${ATTRS.hero}="true"][${ATTRS.glitchActive}="true"] {`,
    `  animation: dsh-prism-vhs-rgb-pulse 2000ms steps(2, end) infinite;`,
    `}`,
    ``,
    `[${ATTRS.hero}="true"]:hover [${ATTRS.glitchDots}="true"],`,
    `[${ATTRS.hero}="true"][${ATTRS.glitchActive}="true"] [${ATTRS.glitchDots}="true"] {`,
    `  opacity: 1;`,
    `}`,
    ``,
    `[${ATTRS.hero}="true"]:hover [${ATTRS.glitchDots}="true"]::after,`,
    `[${ATTRS.hero}="true"][${ATTRS.glitchActive}="true"] [${ATTRS.glitchDots}="true"]::after {`,
    `  animation: dsh-prism-vhs-tracking-sweep 2000ms linear infinite;`,
    `}`,
    ``,
    `[${ATTRS.hero}="true"]:hover .dsh-prism-cyber-dot,`,
    `[${ATTRS.hero}="true"][${ATTRS.glitchActive}="true"] .dsh-prism-cyber-dot {`,
    `  animation: dsh-prism-cyber-dots-cycle 6000ms steps(3, end) infinite;`,
    `}`,
    ``,
    `[${ATTRS.heroSlot}="true"] [${ATTRS.hero}="true"] {`,
    `  margin-bottom: 0 !important;`,
    `}`,
    ``,
    `[${ATTRS.composerMeta}="true"] {`,
    `  margin-top: auto !important;`,
    `  width: 100% !important;`,
    `  position: relative;`,
    `  z-index: 2;`,
    `}`,
    ``,
    `/* Natural, borderless workspace / mode bar (默认工作区 | 标准模式) */`,
    `[${ATTRS.composerMeta}="true"],`,
    `[class*="heroWorkspaceRow"],`,
    `[class*="workspaceRow"] {`,
    `  background: transparent !important;`,
    `  background-color: transparent !important;`,
    `  border: none !important;`,
    `  box-shadow: none !important;`,
    `  backdrop-filter: none !important;`,
    `  -webkit-backdrop-filter: none !important;`,
    `}`,
    ``,
    `[${ATTRS.composerMeta}="true"] button,`,
    `[${ATTRS.composerMeta}="true"] [role="button"],`,
    `[class*="heroWorkspaceRow"] button,`,
    `[class*="heroWorkspaceRow"] [role="button"],`,
    `[class*="workspaceRow"] button,`,
    `[class*="workspaceRow"] [role="button"] {`,
    `  background: transparent !important;`,
    `  background-color: transparent !important;`,
    `  border: 1px solid transparent !important;`,
    `  box-shadow: none !important;`,
    `  border-radius: 999px !important;`,
    `  overflow: visible !important;`,
    `  text-shadow: none !important;`,
    `  transition: background-color 180ms ease, box-shadow 180ms ease, border-color 180ms ease;`,
    `}`,
    ``,
    `[${ATTRS.composerMeta}="true"] button:hover,`,
    `[${ATTRS.composerMeta}="true"] button[aria-expanded="true"],`,
    `[${ATTRS.composerMeta}="true"] [role="button"]:hover,`,
    `[${ATTRS.composerMeta}="true"] [role="button"][aria-expanded="true"],`,
    `[class*="heroWorkspaceRow"] button:hover,`,
    `[class*="heroWorkspaceRow"] button[aria-expanded="true"],`,
    `[class*="heroWorkspaceRow"] [role="button"]:hover,`,
    `[class*="heroWorkspaceRow"] [role="button"][aria-expanded="true"],`,
    `[class*="workspaceRow"] button:hover,`,
    `[class*="workspaceRow"] button[aria-expanded="true"],`,
    `[class*="workspaceRow"] [role="button"]:hover,`,
    `[class*="workspaceRow"] [role="button"][aria-expanded="true"] {`,
    `  background: color-mix(in srgb, var(--dsh-prism-composer-bg, ${isDark ? '#151B2B' : '#FFFFFF'}) 54%, transparent) !important;`,
    `  backdrop-filter: blur(8px);`,
    `  -webkit-backdrop-filter: blur(8px);`,
    `  box-shadow: 0 2px 12px ${isDark ? 'rgba(0, 0, 0, 0.22)' : 'rgba(15, 23, 42, 0.06)'};`,
    `}`,
    ``,
    `[${ATTRS.composerDock}="true"] {`,
    `  margin-top: auto;`,
    `  width: 100% !important;`,
    `  position: relative;`,
    `  z-index: 2;`,
    `}`,
    ``,
    `[${ATTRS.composerMeta}="true"] + [${ATTRS.composerDock}="true"],`,
    `[${ATTRS.composerMeta}="true"] ~ [${ATTRS.composerDock}="true"] {`,
    `  margin-top: 0;`,
    `}`,
    ``,
    `[${ATTRS.composerElevated}="true"] {`,
    `  position: relative;`,
    `  z-index: 2;`,
    `  background: var(--dsh-prism-composer-bg, #FFFFFF) !important;`,
    `  background-color: var(--dsh-prism-composer-bg, #FFFFFF) !important;`,
    `}`,
    ``,
    `[${ATTRS.halo}="true"] {`,
    `  --dsh-prism-halo-opacity: ${haloOpacity.toFixed(3)};`,
    `  pointer-events: none;`,
    `  border-radius: 999px;`,
    `  background: ${haloGradient};`,
    `  filter: blur(88px);`,
    `  -webkit-filter: blur(88px);`,
    `  opacity: var(--dsh-prism-halo-opacity);`,
    `  transform-origin: center center;`,
    `  will-change: opacity, transform;`,
    `  transition: opacity 280ms ease;`,
    `  animation: ${isSilent ? 'none' : 'dsh-prism-composer-halo-breathe 7.5s ease-in-out infinite'};`,
    `}`,
    ``,
    `[${ATTRS.halo}="true"][data-breathing="false"] {`,
    `  animation: none;`,
    `}`,
    ``,
    `@media (prefers-reduced-motion: reduce) {`,
    `  [${ATTRS.halo}="true"] {`,
    `    animation: none;`,
    `  }`,
    `}`,
  ].join('\n');
}

function copyRect(rect) {
  if (!rect) return null;
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    right: rect.right,
    bottom: rect.bottom,
  };
}

function measureRect(el) {
  if (!el || typeof el.getBoundingClientRect !== 'function') return null;
  try {
    const r = el.getBoundingClientRect();
    if (!r || !Number.isFinite(r.width) || !Number.isFinite(r.height)) return null;
    if (r.width <= 0 || r.height <= 0) return null;
    return {
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
      right: Number.isFinite(r.right) ? r.right : r.left + r.width,
      bottom: Number.isFinite(r.bottom) ? r.bottom : r.top + r.height,
    };
  } catch {
    return null;
  }
}

/**
 * Mounts the Home Stage layout manager (`探索未至之境` elevated upper-center with
 * soft gradient veil + bottom-docked composer + multi-color blurred ambient halo).
 */
export function mountHomeStage(configStore, opts = {}) {
  const doc = 'doc' in opts ? opts.doc : typeof document !== 'undefined' ? document : null;
  const win = 'win' in opts ? opts.win : typeof window !== 'undefined' ? window : null;
  const container = opts.container ?? null;
  const explicitMainScope = opts.mainScope ?? null;

  if (!doc) {
    return {
      update() {},
      refreshLayout() {},
      getComposerRect() {
        return null;
      },
      getHeroRect() {
        return null;
      },
      dispose() {},
      getStats() {
        return {
          active: false,
          stageActive: false,
          haloActive: false,
          hasHero: false,
          hasComposer: false,
          sleeping: true,
          backend: 'none',
        };
      },
    };
  }

  let disposed = false;
  let styleEl = null;
  let haloEl = null;
  let glitchDotsEl = null;
  let cyberDotTimer = null;
  let cyberDotGeneration = 0;

  let currentStageEl = null;
  let currentHeroEl = null;
  let currentHeroSlotEl = null;
  let currentComposerDockEl = null;
  let currentComposerMetaEl = null;
  let currentComposerCardEl = null;

  let cachedHeroRect = null;
  let cachedComposerRect = null;

  let stageActive = false;
  let haloActive = false;

  let scheduledRaf = 0;
  let scheduledMutation = false;

  const reqRaf =
    typeof win?.requestAnimationFrame === 'function'
      ? (cb) => win.requestAnimationFrame(cb)
      : null;
  const cancelRaf =
    typeof win?.cancelAnimationFrame === 'function'
      ? (id) => win.cancelAnimationFrame(id)
      : null;
  const setTimer =
    typeof win?.setInterval === 'function'
      ? (cb, ms) => win.setInterval(cb, ms)
      : (cb, ms) => setInterval(cb, ms);
  const clearTimer = (id) => {
    if (id === null || id === undefined) return;
    if (typeof win?.clearInterval === 'function') {
      win.clearInterval(id);
    } else {
      clearInterval(id);
    }
  };

  function removeNode(node) {
    if (!node) return;
    if (typeof node.remove === 'function') {
      node.remove();
    } else if (node.parentNode && typeof node.parentNode.removeChild === 'function') {
      node.parentNode.removeChild(node);
    }
  }

  function removeAttrSafe(el, attr) {
    if (el && typeof el.removeAttribute === 'function') {
      el.removeAttribute(attr);
    }
  }

  function setAttrSafe(el, attr, value) {
    if (el && typeof el.setAttribute === 'function') {
      el.setAttribute(attr, String(value));
    }
  }

  function ensureStyleElement(cssText) {
    if (!styleEl || !styleEl.parentNode) {
      const existing = doc.getElementById?.(HOME_STAGE_STYLE_ID) ?? null;
      if (existing) {
        styleEl = existing;
      } else if (doc.head && typeof doc.createElement === 'function') {
        styleEl = doc.createElement('style');
        styleEl.id = HOME_STAGE_STYLE_ID;
        doc.head.appendChild(styleEl);
      }
    }
    if (styleEl) {
      styleEl.textContent = cssText;
    }
  }

  function clearStyleElement() {
    const existing = styleEl ?? doc.getElementById?.(HOME_STAGE_STYLE_ID) ?? null;
    removeNode(existing);
    styleEl = null;
  }

  function ensureHaloElement() {
    if (haloEl && haloEl.parentNode) return haloEl;
    if (typeof doc.createElement !== 'function') return null;
    const host = container || doc.body || doc.documentElement;
    if (!host || typeof host.appendChild !== 'function') return null;

    haloEl = doc.createElement('div');
    setAttrSafe(haloEl, ATTRS.halo, 'true');
    setAttrSafe(haloEl, 'data-dsh-prism-layer', 'home-stage-halo');
    setAttrSafe(haloEl, 'aria-hidden', 'true');
    haloEl.style.position = container ? 'absolute' : 'fixed';
    haloEl.style.pointerEvents = 'none';
    haloEl.style.zIndex = '0';
    haloEl.style.left = '0px';
    haloEl.style.top = '0px';
    haloEl.style.width = '0px';
    haloEl.style.height = '0px';
    haloEl.style.display = 'none';
    host.appendChild(haloEl);
    return haloEl;
  }

  function hideHalo() {
    haloActive = false;
    if (haloEl) {
      haloEl.style.display = 'none';
      haloEl.style.opacity = '0';
      setAttrSafe(haloEl, 'data-breathing', 'false');
    }
    if (currentComposerCardEl) {
      removeAttrSafe(currentComposerCardEl, ATTRS.composerElevated);
    }
  }

  function stopCyberDotTimer() {
    if (cyberDotTimer !== null) {
      clearTimer(cyberDotTimer);
      cyberDotTimer = null;
    }
  }

  function dotHash(index, gen, salt) {
    let n = Math.imul(index + 1, 374761393) + Math.imul(gen + 1, 668265263) + Math.imul(salt, 1442695041);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function updateCyberDotsLayout(gen) {
    if (!glitchDotsEl) return;
    const dots = getChildren(glitchDotsEl);
    for (let i = 0; i < dots.length; i += 1) {
      const dot = dots[i];
      if (!dot) continue;
      // Figure 1 Reference: Seed 512 lightweight rectangular datamosh blocks + RGB channel split + cyan scanlines
      const hx = dotHash(i, gen, HERO_DATAMOSH_SEED + 101);
      const hy = dotHash(i, gen, HERO_DATAMOSH_SEED + 211);
      const hw = dotHash(i, gen, HERO_DATAMOSH_SEED + 307);
      const hh = dotHash(i, gen, HERO_DATAMOSH_SEED + 409);
      const hc = dotHash(i, gen, HERO_DATAMOSH_SEED + 503);
      const ha = dotHash(i, gen, HERO_DATAMOSH_SEED + 607);

      const xPct = (3 + hx * 88).toFixed(1);
      const yPct = (8 + hy * 78).toFixed(1);
      const wPx = (8.0 + hw * 11.0).toFixed(1); // 8px..19px lightweight datamosh rectangular block
      const hPx = (4.5 + hh * 7.5).toFixed(1);  // 4.5px..12px horizontal VHS/datamosh block height
      const color = CYBER_DOT_COLORS[(i + Math.floor(hc * CYBER_DOT_COLORS.length)) % CYBER_DOT_COLORS.length];
      const alpha = (0.68 + ha * 0.24).toFixed(2);
      const rgbShiftR = (2.5 + hw * 3.5).toFixed(1);  // Red channel +X offset
      const rgbShiftB = (-2.5 - hh * 3.5).toFixed(1); // Blue/Cyan channel -X offset
      const hueDeg = Math.round(45 + hc * 220);
      const dx1 = ((hx - 0.5) * 8).toFixed(1);
      const dy1 = ((hy - 0.5) * 3).toFixed(1);
      const dx2 = ((0.5 - hw) * 8).toFixed(1);
      const dy2 = ((0.5 - hh) * 3).toFixed(1);

      if (dot.style) {
        dot.style.left = `${xPct}%`;
        dot.style.top = `${yPct}%`;
        dot.style.width = `${wPx}px`;
        dot.style.height = `${hPx}px`;
        dot.style.backgroundColor = color;
        dot.style.opacity = alpha;
        if (typeof dot.style.setProperty === 'function') {
          dot.style.setProperty('--dot-x', `${xPct}%`);
          dot.style.setProperty('--dot-y', `${yPct}%`);
          dot.style.setProperty('--dot-w', `${wPx}px`);
          dot.style.setProperty('--dot-h', `${hPx}px`);
          dot.style.setProperty('--dot-color', color);
          dot.style.setProperty('--dot-alpha', alpha);
          dot.style.setProperty('--dot-rgb-r', `${rgbShiftR}px`);
          dot.style.setProperty('--dot-rgb-b', `${rgbShiftB}px`);
          dot.style.setProperty('--dot-hue', `${hueDeg}deg`);
          dot.style.setProperty('--dot-dx1', `${dx1}px`);
          dot.style.setProperty('--dot-dy1', `${dy1}px`);
          dot.style.setProperty('--dot-dx2', `${dx2}px`);
          dot.style.setProperty('--dot-dy2', `${dy2}px`);
        }
      }
      setAttrSafe(dot, 'data-dot-color', color);
      setAttrSafe(dot, 'data-dot-step', String(gen));
      setAttrSafe(dot, 'data-datamosh-seed', String(HERO_DATAMOSH_SEED));
    }
    setAttrSafe(glitchDotsEl, 'data-dot-step', String(gen));
    setAttrSafe(glitchDotsEl, 'data-datamosh-seed', String(HERO_DATAMOSH_SEED));
  }

  function ensureHeroGlitchDots(heroEl) {
    if (!heroEl || typeof doc.createElement !== 'function') return null;
    if (glitchDotsEl && glitchDotsEl.parentNode === heroEl) {
      return glitchDotsEl;
    }
    if (glitchDotsEl && glitchDotsEl.parentNode) {
      removeNode(glitchDotsEl);
    }

    const containerEl = doc.createElement('span');
    setAttrSafe(containerEl, ATTRS.glitchDots, 'true');
    setAttrSafe(containerEl, 'aria-hidden', 'true');
    if (containerEl.style) {
      containerEl.style.pointerEvents = 'none';
    }

    for (let i = 0; i < HERO_CYBER_DOT_COUNT; i += 1) {
      const dot = doc.createElement('i');
      dot.className = 'dsh-prism-cyber-dot';
      setAttrSafe(dot, ATTRS.cyberDot, 'true');
      if (dot.style) {
        dot.style.pointerEvents = 'none';
      }
      containerEl.appendChild(dot);
    }

    glitchDotsEl = containerEl;
    updateCyberDotsLayout(cyberDotGeneration);
    if (typeof heroEl.appendChild === 'function') {
      heroEl.appendChild(containerEl);
    }
    return containerEl;
  }

  function removeHeroGlitchDots() {
    stopCyberDotTimer();
    if (glitchDotsEl) {
      removeNode(glitchDotsEl);
      glitchDotsEl = null;
    }
  }

  function onHeroPointerEnter(e) {
    if (disposed || !currentHeroEl) return;
    setAttrSafe(currentHeroEl, ATTRS.glitchActive, 'true');
    ensureHeroGlitchDots(currentHeroEl);
    cyberDotGeneration += 1;
    updateCyberDotsLayout(cyberDotGeneration);
    if (cyberDotTimer === null) {
      cyberDotTimer = setTimer(() => {
        if (disposed || !currentHeroEl) {
          stopCyberDotTimer();
          return;
        }
        cyberDotGeneration += 1;
        updateCyberDotsLayout(cyberDotGeneration);
      }, HERO_CYBER_DOT_INTERVAL_MS);
    }
    // Forward synthetic pointerenter to real DSH .WOwLGG_fishHitbox if pointer entered on text side
    if (typeof currentHeroEl.querySelector === 'function') {
      try {
        const fishHitbox = currentHeroEl.querySelector('[class*="fishHitbox"]');
        if (
          fishHitbox &&
          e?.target !== fishHitbox &&
          !containsNode(fishHitbox, e?.target) &&
          typeof fishHitbox.dispatchEvent === 'function'
        ) {
          const Evt = win?.PointerEvent || win?.MouseEvent || win?.Event || globalThis.Event;
          if (typeof Evt === 'function') {
            fishHitbox.dispatchEvent(new Evt('pointerenter', { bubbles: false }));
          }
        }
      } catch {
        // Ignore synthetic event errors in headless/mock DOMs
      }
    }
  }

  function onHeroPointerLeave() {
    stopCyberDotTimer();
    if (!currentHeroEl) return;
    removeAttrSafe(currentHeroEl, ATTRS.glitchActive);
  }

  function bindHeroListeners(el) {
    if (!el || typeof el.addEventListener !== 'function') return;
    el.addEventListener('pointerenter', onHeroPointerEnter);
    el.addEventListener('pointerleave', onHeroPointerLeave);
    el.addEventListener('mouseenter', onHeroPointerEnter);
    el.addEventListener('mouseleave', onHeroPointerLeave);
  }

  function unbindHeroListeners(el) {
    if (!el || typeof el.removeEventListener !== 'function') return;
    el.removeEventListener('pointerenter', onHeroPointerEnter);
    el.removeEventListener('pointerleave', onHeroPointerLeave);
    el.removeEventListener('mouseenter', onHeroPointerEnter);
    el.removeEventListener('mouseleave', onHeroPointerLeave);
  }

  function clearStageAttributes() {
    if (currentStageEl) {
      removeAttrSafe(currentStageEl, ATTRS.stage);
      currentStageEl = null;
    }
    if (currentHeroSlotEl) {
      removeAttrSafe(currentHeroSlotEl, ATTRS.heroSlot);
      currentHeroSlotEl = null;
    }
    if (currentHeroEl) {
      unbindHeroListeners(currentHeroEl);
      removeHeroGlitchDots();
      removeAttrSafe(currentHeroEl, ATTRS.hero);
      removeAttrSafe(currentHeroEl, ATTRS.glitchText);
      removeAttrSafe(currentHeroEl, ATTRS.glitchActive);
      resizeObserver?.unobserve?.(currentHeroEl);
      currentHeroEl = null;
    }
    if (currentComposerDockEl) {
      removeAttrSafe(currentComposerDockEl, ATTRS.composerDock);
      currentComposerDockEl = null;
    }
    if (currentComposerMetaEl) {
      removeAttrSafe(currentComposerMetaEl, ATTRS.composerMeta);
      currentComposerMetaEl = null;
    }
    cachedHeroRect = null;
    stageActive = false;
  }

  function clearComposerTracking() {
    if (currentComposerCardEl) {
      removeAttrSafe(currentComposerCardEl, ATTRS.composerElevated);
      resizeObserver?.unobserve?.(currentComposerCardEl);
      currentComposerCardEl = null;
    }
    cachedComposerRect = null;
    hideHalo();
  }

  function syncObservedTargets(nextHeroEl, nextComposerCardEl) {
    if (!resizeObserver) return;
    if (currentHeroEl && currentHeroEl !== nextHeroEl) {
      resizeObserver.unobserve?.(currentHeroEl);
    }
    if (nextHeroEl && nextHeroEl !== currentHeroEl) {
      resizeObserver.observe?.(nextHeroEl);
    }
    if (currentComposerCardEl && currentComposerCardEl !== nextComposerCardEl) {
      resizeObserver.unobserve?.(currentComposerCardEl);
    }
    if (nextComposerCardEl && nextComposerCardEl !== currentComposerCardEl) {
      resizeObserver.observe?.(nextComposerCardEl);
    }
  }

  function positionHalo() {
    const cfg = configStore?.get?.() ?? {};
    const moduleEnabled = cfg.modules?.homeStage !== false;
    const intensity =
      typeof cfg.ambientIntensity === 'number' && Number.isFinite(cfg.ambientIntensity)
        ? clamp(cfg.ambientIntensity, 0, 1)
        : 0.85;
    const isSilent = cfg.preset === 'silent' || intensity <= 0.001;

    if (!moduleEnabled || isSilent || !currentComposerCardEl || !cachedComposerRect) {
      hideHalo();
      return;
    }

    const el = ensureHaloElement();
    if (!el) {
      haloActive = false;
      return;
    }

    let offsetX = 0;
    let offsetY = 0;
    if (container) {
      const cRect = measureRect(container);
      if (cRect) {
        offsetX = cRect.left;
        offsetY = cRect.top;
      }
    }

    const left = Math.round(cachedComposerRect.left - offsetX - HALO_PAD_X);
    const top = Math.round(cachedComposerRect.top - offsetY - HALO_PAD_Y);
    const width = Math.round(cachedComposerRect.width + HALO_PAD_X * 2);
    const height = Math.round(cachedComposerRect.height + HALO_PAD_Y * 2);

    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.width = `${width}px`;
    el.style.height = `${height}px`;
    el.style.display = 'block';
    el.style.opacity = '';
    setAttrSafe(el, 'data-breathing', 'true');
    setAttrSafe(currentComposerCardEl, ATTRS.composerElevated, 'true');
    haloActive = true;
  }

  function measureTrackedElements() {
    cachedHeroRect = currentHeroEl ? measureRect(currentHeroEl) : null;
    cachedComposerRect = currentComposerCardEl ? measureRect(currentComposerCardEl) : null;
    positionHalo();
  }

  const ResizeObs = win?.ResizeObserver ?? globalThis.ResizeObserver;
  const resizeObserver =
    typeof ResizeObs === 'function'
      ? new ResizeObs((entries) => {
          if (disposed) return;
          for (const entry of entries) {
            const target = entry?.target;
            if (target && target === currentHeroEl) {
              cachedHeroRect = measureRect(currentHeroEl);
            }
            if (target && target === currentComposerCardEl) {
              cachedComposerRect = measureRect(currentComposerCardEl);
            }
          }
          positionHalo();
        })
      : null;

  function refreshLayout() {
    if (disposed) return;
    const cfg = configStore?.get?.() ?? {};
    if (cfg.modules?.homeStage === false) {
      clearStageAttributes();
      clearComposerTracking();
      clearStyleElement();
      return;
    }

    const scope = resolveMainScope(doc, explicitMainScope);
    if (!scope) {
      clearStageAttributes();
      clearComposerTracking();
      return;
    }

    const nextHeroEl = findHomeHeroElement(doc, scope);
    const nextComposerCard = findComposerCard(doc, scope, win);
    const nextComposerContainer = findComposerContainer(doc, scope);

    // Update composer card tracking (works on both Home view AND active chats)
    if (currentComposerCardEl && currentComposerCardEl !== nextComposerCard) {
      removeAttrSafe(currentComposerCardEl, ATTRS.composerElevated);
      resizeObserver?.unobserve?.(currentComposerCardEl);
    }
    if (nextComposerCard && nextComposerCard !== currentComposerCardEl) {
      resizeObserver?.observe?.(nextComposerCard);
    }
    currentComposerCardEl = nextComposerCard ?? null;
    cachedComposerRect = currentComposerCardEl ? measureRect(currentComposerCardEl) : null;

    // Determine whether empty Welcome / Home view is active
    const turnsPresent = hasConversationTurns(
      doc,
      scope,
      win,
      [nextHeroEl, nextComposerContainer, nextComposerCard].filter(Boolean),
    );
    const shouldActivateStage = Boolean(
      nextHeroEl && nextComposerContainer && !turnsPresent,
    );

    if (!shouldActivateStage) {
      clearStageAttributes();
      positionHalo();
      return;
    }

    const stageEl = findLowestCommonAncestor(nextHeroEl, nextComposerContainer, scope);
    if (
      !stageEl ||
      stageEl === nextHeroEl ||
      stageEl === nextComposerContainer ||
      isUnsafeStageElement(stageEl, doc)
    ) {
      clearStageAttributes();
      positionHalo();
      return;
    }

    // Dock must be a direct flex item of stageEl so `margin-top: auto` anchors it to bottom
    const nextDockEl =
      findDirectChildOf(stageEl, nextComposerContainer) ?? nextComposerContainer;
    if (!nextDockEl || nextDockEl === nextHeroEl || containsNode(nextDockEl, nextHeroEl)) {
      clearStageAttributes();
      positionHalo();
      return;
    }

    const heroSlotEl = findDirectChildOf(stageEl, nextHeroEl) ?? nextHeroEl;
    const nextHeroSlotEl = heroSlotEl !== nextHeroEl ? heroSlotEl : null;

    // Detect an ungrouped `默认工作区 / 标准模式` toolbar row right before composerDock inside stage
    let nextMetaEl = null;
    const stageChildren = getChildren(stageEl);
    const dockIdx = stageChildren.indexOf(nextDockEl);
    if (dockIdx > 0) {
      const prevSibling = stageChildren[dockIdx - 1];
      if (
        prevSibling &&
        prevSibling !== nextHeroEl &&
        prevSibling !== nextHeroSlotEl &&
        !containsNode(prevSibling, nextHeroEl) &&
        isWorkspaceToolbarNode(prevSibling)
      ) {
        nextMetaEl = prevSibling;
      }
    }

    // Clear stale attributes if any element changed
    if (currentStageEl && currentStageEl !== stageEl) {
      removeAttrSafe(currentStageEl, ATTRS.stage);
    }
    if (currentHeroSlotEl && currentHeroSlotEl !== nextHeroSlotEl) {
      removeAttrSafe(currentHeroSlotEl, ATTRS.heroSlot);
    }
    if (currentHeroEl && currentHeroEl !== nextHeroEl) {
      unbindHeroListeners(currentHeroEl);
      removeHeroGlitchDots();
      removeAttrSafe(currentHeroEl, ATTRS.hero);
      removeAttrSafe(currentHeroEl, ATTRS.glitchText);
      removeAttrSafe(currentHeroEl, ATTRS.glitchActive);
    }
    if (currentComposerDockEl && currentComposerDockEl !== nextDockEl) {
      removeAttrSafe(currentComposerDockEl, ATTRS.composerDock);
    }
    if (currentComposerMetaEl && currentComposerMetaEl !== nextMetaEl) {
      removeAttrSafe(currentComposerMetaEl, ATTRS.composerMeta);
    }

    const heroChanged = currentHeroEl !== nextHeroEl;
    syncObservedTargets(nextHeroEl, currentComposerCardEl);

    currentStageEl = stageEl;
    currentHeroSlotEl = nextHeroSlotEl;
    currentHeroEl = nextHeroEl;
    currentComposerDockEl = nextDockEl;
    currentComposerMetaEl = nextMetaEl;
    stageActive = true;

    setAttrSafe(currentStageEl, ATTRS.stage, 'true');
    if (currentHeroSlotEl) {
      setAttrSafe(currentHeroSlotEl, ATTRS.heroSlot, 'true');
    }
    setAttrSafe(currentHeroEl, ATTRS.hero, 'true');
    setAttrSafe(currentHeroEl, ATTRS.glitchText, HERO_PHRASE);
    ensureHeroGlitchDots(currentHeroEl);
    if (heroChanged) {
      bindHeroListeners(currentHeroEl);
    }
    setAttrSafe(currentComposerDockEl, ATTRS.composerDock, 'true');
    if (currentComposerMetaEl) {
      setAttrSafe(currentComposerMetaEl, ATTRS.composerMeta, 'true');
    }

    cachedHeroRect = measureRect(currentHeroEl);
    positionHalo();
  }

  function update() {
    if (disposed) return;
    const cfg = configStore?.get?.() ?? {};
    if (cfg.modules?.homeStage === false) {
      clearStageAttributes();
      clearComposerTracking();
      clearStyleElement();
      return;
    }

    const palette = configStore?.getActivePalette?.() ?? { id: 'crystal', isDark: false };
    const accentTokens = configStore?.getAccentTokens?.() ?? { id: cfg.accent ?? 'default' };
    const css = buildHomeStageCss(palette, accentTokens, cfg);
    ensureStyleElement(css);
    refreshLayout();
  }

  function scheduleGeometrySync() {
    if (disposed) return;
    if (reqRaf) {
      if (scheduledRaf) return;
      scheduledRaf = reqRaf(() => {
        scheduledRaf = 0;
        if (disposed) return;
        measureTrackedElements();
      });
    } else {
      measureTrackedElements();
    }
  }

  function scheduleMutationRefresh() {
    if (disposed || scheduledMutation) return;
    scheduledMutation = true;
    const flush = () => {
      scheduledMutation = false;
      if (disposed) return;
      refreshLayout();
    };
    if (reqRaf) {
      reqRaf(flush);
    } else if (typeof queueMicrotask === 'function') {
      queueMicrotask(flush);
    } else {
      flush();
    }
  }

  function isSelfMutation(records) {
    if (!Array.isArray(records) || records.length === 0) return false;
    const isSelfNode = (n) =>
      Boolean(
        n &&
          (n === haloEl ||
            n === styleEl ||
            n === glitchDotsEl ||
            (glitchDotsEl && containsNode(glitchDotsEl, n))),
      );
    return records.every((rec) => {
      const t = rec?.target;
      if (isSelfNode(t)) return true;
      if (rec?.type === 'childList') {
        const added = Array.from(rec.addedNodes || []);
        const removed = Array.from(rec.removedNodes || []);
        const touched = [...added, ...removed];
        if (touched.length > 0 && touched.every(isSelfNode)) {
          return true;
        }
      }
      if (rec?.type === 'attributes') {
        const name = rec.attributeName;
        if (
          name === ATTRS.stage ||
          name === ATTRS.hero ||
          name === ATTRS.heroSlot ||
          name === ATTRS.glitchText ||
          name === ATTRS.glitchActive ||
          name === ATTRS.glitchDots ||
          name === ATTRS.cyberDot ||
          name === ATTRS.composerDock ||
          name === ATTRS.composerMeta ||
          name === ATTRS.composerElevated ||
          name === ATTRS.halo ||
          name === 'data-breathing' ||
          name === 'data-dot-step' ||
          name === 'data-dot-color'
        ) {
          return true;
        }
      }
      return false;
    });
  }

  const MutationObs = win?.MutationObserver ?? globalThis.MutationObserver;
  let mutationObserver = null;
  if (typeof MutationObs === 'function') {
    const observeTarget = explicitMainScope || doc.body || doc.documentElement;
    if (observeTarget) {
      try {
        mutationObserver = new MutationObs((records) => {
          if (disposed || isSelfMutation(records)) return;
          scheduleMutationRefresh();
        });
        mutationObserver.observe(observeTarget, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['hidden', 'style', 'class', 'data-message-id', 'data-message-role'],
        });
      } catch {
        mutationObserver = null;
      }
    }
  }

  const onViewportChange = () => {
    scheduleGeometrySync();
  };

  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('resize', onViewportChange, { passive: true });
    win.addEventListener('scroll', onViewportChange, { passive: true, capture: true });
  }

  const unsubscribe =
    typeof configStore?.subscribe === 'function' ? configStore.subscribe(() => update()) : () => {};

  update();

  function dispose() {
    if (disposed) return;
    disposed = true;

    if (scheduledRaf && cancelRaf) {
      cancelRaf(scheduledRaf);
      scheduledRaf = 0;
    }

    unsubscribe();
    mutationObserver?.disconnect?.();
    resizeObserver?.disconnect?.();

    if (win && typeof win.removeEventListener === 'function') {
      win.removeEventListener('resize', onViewportChange);
      win.removeEventListener('scroll', onViewportChange, true);
    }

    clearStageAttributes();
    clearComposerTracking();
    removeNode(haloEl);
    haloEl = null;
    clearStyleElement();
  }

  function getStats() {
    const cfg = configStore?.get?.() ?? {};
    const enabled = !disposed && cfg.modules?.homeStage !== false;
    return {
      active: enabled && (stageActive || haloActive),
      stageActive: enabled && stageActive,
      haloActive: enabled && haloActive,
      hasHero: Boolean(currentHeroEl),
      hasComposer: Boolean(currentComposerCardEl),
      sleeping: !enabled || (!stageActive && !haloActive),
      backend: enabled ? 'css' : 'none',
    };
  }

  return {
    update,
    refreshLayout,
    getComposerRect() {
      return copyRect(cachedComposerRect);
    },
    getHeroRect() {
      return copyRect(cachedHeroRect);
    },
    dispose,
    getStats,
  };
}
