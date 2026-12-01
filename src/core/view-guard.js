export const NON_CHAT_VIEW_ATTR = 'data-dsh-prism-non-chat-view';

const CHAT_SURFACE_SELECTOR =
  '[data-conversation-content], [data-conversation-region="chat"], [data-composer-card], [data-composer-box], .dsh-composer';
const COMPOSER_SELECTOR = '[data-composer-card], [data-composer-box], .dsh-composer';
const DSH_SHELL_SELECTOR = '[data-windows-titlebar], [class*="sidebarCol"], [class*="centerCol"]';
const MAIN_WORKSPACE_SELECTOR = '[class*="centerCol"], [class*="viewArea"], main';
const HERO_CANDIDATE_SELECTOR = '[data-dsh-prism-hero], [data-hero], [class*="headline"], h1, h2, h3';
const HERO_PHRASE = '探索未至之境';
const CHAT_TAB_RE = /^(对话|chat|conversation)$/i;

function queryAllSafe(root, selector) {
  if (!root) return [];
  if (typeof root.querySelectorAll === 'function') {
    try {
      return Array.from(root.querySelectorAll(selector));
    } catch {
      return [];
    }
  }
  if (typeof root.querySelector === 'function') {
    try {
      const hit = root.querySelector(selector);
      return hit ? [hit] : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Returns true iff `el` is connected, not hidden via [hidden] or ancestor
 * display:none / visibility:hidden, and does not report a 0x0 bounding box.
 * In minimal unit-test DOMs where getBoundingClientRect is absent, connected
 * non-hidden elements are treated as visible.
 */
export function isElementVisible(el, win) {
  if (!el || el.isConnected === false) return false;

  let cur = el;
  while (cur && cur.nodeType !== 9) {
    if (cur.hasAttribute?.('hidden')) return false;
    if (cur.style?.display === 'none' || cur.style?.visibility === 'hidden') return false;
    if (typeof win?.getComputedStyle === 'function') {
      try {
        const cs = win.getComputedStyle(cur);
        if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
      } catch {
        // Ignore computed style errors on non-Element nodes
      }
    }
    cur = cur.parentNode;
  }

  if (typeof el.getBoundingClientRect === 'function') {
    const rect = el.getBoundingClientRect();
    if (rect && (rect.width <= 0 || rect.height <= 0)) return false;
  }

  return true;
}

function hasVisibleMatch(doc, win, selector) {
  const nodes = queryAllSafe(doc, selector);
  for (const el of nodes) {
    if (isElementVisible(el, win)) return true;
  }
  return false;
}

function hasVisibleHeroPhrase(doc, win) {
  const candidates = queryAllSafe(doc, HERO_CANDIDATE_SELECTOR);
  for (const el of candidates) {
    if (!isElementVisible(el, win)) continue;
    if (String(el.textContent || '').includes(HERO_PHRASE)) return true;
  }
  return false;
}

/**
 * Returns true when DeepSeek Harness is currently displaying a plugin view,
 * non-chat conversation tab (e.g. 轨迹 / 上下文 / 检查), full-panel plugin iframe/terminal,
 * or non-chat shell page (Automations / Schedule / Plugins), so ambient visual
 * canvases (Horizon Aurora, Ripple Matrix) yield and do not paint over plugin UI.
 */
export function isPluginOrNonChatView(doc, win) {
  if (!doc) return false;

  // Check 1: Explicit plugin panel
  if (hasVisibleMatch(doc, win, '[data-plugin-panel]')) {
    return true;
  }

  const hasVisibleComposer = hasVisibleMatch(doc, win, COMPOSER_SELECTOR);
  const hasVisibleChatSurface = hasVisibleComposer || hasVisibleMatch(doc, win, CHAT_SURFACE_SELECTOR);

  // Check 2: Conversation tab bar [data-conversation-tabs]
  const tabBars = queryAllSafe(doc, '[data-conversation-tabs]');
  for (const tabsEl of tabBars) {
    if (!isElementVisible(tabsEl, win)) continue;
    if (!hasVisibleChatSurface) {
      return true;
    }
    const allTabs = queryAllSafe(tabsEl, '[role="tab"]');
    if (allTabs.length >= 2) {
      const activeTab = allTabs.find((tab) => tab.getAttribute?.('aria-selected') === 'true');
      if (
        activeTab &&
        activeTab !== allTabs[0] &&
        !CHAT_TAB_RE.test(String(activeTab.textContent || '').trim())
      ) {
        return true;
      }
    }
  }

  // Check 3: Full-panel plugin iframe / terminal without composer
  if (!hasVisibleComposer) {
    const embeds = queryAllSafe(doc, 'iframe, .xterm');
    for (const el of embeds) {
      if (!isElementVisible(el, win)) continue;
      if (!el.closest?.(MAIN_WORKSPACE_SELECTOR)) continue;
      if (typeof el.getBoundingClientRect === 'function') {
        const r = el.getBoundingClientRect();
        if (r && r.width >= 320 && r.height >= 220) {
          return true;
        }
      }
    }
  }

  // Check 4: Non-chat DSH shell pages (e.g. Automations / Schedule / Plugins)
  const inDshShell = Boolean(doc.querySelector?.(DSH_SHELL_SELECTOR));
  if (inDshShell && !hasVisibleChatSurface && !hasVisibleHeroPhrase(doc, win)) {
    return true;
  }

  return false;
}

/**
 * Computes whether the current view is a non-chat / plugin view and keeps
 * `data-dsh-prism-non-chat-view="true"` synchronized on `doc.documentElement`.
 */
export function syncNonChatViewAttribute(doc, win) {
  const nonChat = isPluginOrNonChatView(doc, win);
  const root = doc?.documentElement;
  if (root) {
    if (nonChat) {
      if (root.getAttribute?.(NON_CHAT_VIEW_ATTR) !== 'true') {
        root.setAttribute?.(NON_CHAT_VIEW_ATTR, 'true');
      }
    } else if (root.hasAttribute?.(NON_CHAT_VIEW_ATTR)) {
      root.removeAttribute?.(NON_CHAT_VIEW_ATTR);
    }
  }
  return nonChat;
}

/**
 * Removes `data-dsh-prism-non-chat-view` from `doc.documentElement` on teardown.
 */
export function clearNonChatViewAttribute(doc) {
  doc?.documentElement?.removeAttribute?.(NON_CHAT_VIEW_ATTR);
}
