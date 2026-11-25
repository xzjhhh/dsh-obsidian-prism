import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const name = 'dsh-obsidian-prism';
export const inject = ['webServer'];
export const ROUTE_PREFIX = '/dsh-obsidian-prism';

const DEFAULT_CONTEXT_WINDOW = 1048576;
const SESSION_FILE_RE = /^session-.+\.json$/i;
const GENERIC_NEW_SESSION_TITLES = new Set(['新会话', 'new chat', 'new session']);
const TITLE_APP_SUFFIX_RE = /\s*[—–-]\s*DeepSeek\s+Harness\s*$/i;
const TITLE_REL_TIME_SUFFIX_RE =
  /\s+(?:刚刚|\d+\s*(?:秒|分钟|小时|天|周|个月|年)前?|\d+\s*[smhdw])$/i;

function normalizeSessionTitleForMatch(rawTitle) {
  if (typeof rawTitle !== 'string') return '';
  let t = rawTitle.trim();
  t = t.replace(TITLE_APP_SUFFIX_RE, '').trim();
  t = t.replace(TITLE_REL_TIME_SUFFIX_RE, '').trim();
  return t;
}

function toOptionalNonNegInt(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return Math.round(value);
}

function toNonNegInt(value, fallback = 0) {
  const n = toOptionalNonNegInt(value);
  return n === null ? fallback : n;
}

export function resolveDshHomeDir(explicitHome) {
  if (typeof explicitHome === 'string' && explicitHome.trim() !== '') {
    return path.resolve(explicitHome.trim());
  }
  if (typeof process.env.DSH_HOME === 'string' && process.env.DSH_HOME.trim() !== '') {
    return path.resolve(process.env.DSH_HOME.trim());
  }
  return path.join(os.homedir(), '.dsh');
}

function normalizeSessionRecord(sessionId, parsed, mtimeMs) {
  const rows = parsed?.record?.rows;
  if (!rows || typeof rows !== 'object') {
    return null;
  }

  const rawTitle = rows.title?.val;
  const title =
    typeof rawTitle === 'string' && rawTitle.trim() !== '' ? rawTitle.trim() : null;

  const stats = rows.sessionStats?.val ?? {};
  const turns = toNonNegInt(stats.turns, 0);
  const steps = toNonNegInt(stats.steps, 0);
  const decodeTokens = toNonNegInt(stats.decodeTokens, 0);
  const decodeMs = toNonNegInt(stats.decodeMs, 0);
  const decodeTokPerSec =
    decodeMs > 0 && decodeTokens > 0
      ? Number(((decodeTokens * 1000) / decodeMs).toFixed(1))
      : 0;

  const pressure = rows.contextPressure?.val ?? {};
  const rawWindow = toOptionalNonNegInt(pressure.contextWindow);
  const contextWindow =
    rawWindow !== null && rawWindow > 0 ? rawWindow : DEFAULT_CONTEXT_WINDOW;

  const rawProjected = toOptionalNonNegInt(pressure.projectedTokens);
  const rawPressure = toOptionalNonNegInt(pressure.pressureTokens);
  const rawSurface = toOptionalNonNegInt(pressure.surfaceTokens);
  const rawAnchorTotal = toOptionalNonNegInt(
    rows.tokenMeasurement?.val?.anchor?.usage?.totalTokens,
  );
  const surfaceTokens = rawSurface ?? 0;
  const usedTokens =
    rawProjected ??
    rawPressure ??
    (rawSurface !== null && rawSurface > 0
      ? rawSurface
      : rawAnchorTotal ?? rawSurface ?? 0);

  const rawBreakdown = rows.contextBreakdown?.val?.breakdown ?? {};
  const breakdown = {
    systemTokens: toNonNegInt(rawBreakdown.systemTokens, 0),
    toolsTokens: toNonNegInt(rawBreakdown.toolsTokens, 0),
    messageTokens: toNonNegInt(rawBreakdown.messageTokens, 0),
  };

  const rawTotals = rows.tokenUsage?.val?.totals ?? {};
  const totals = {
    uncachedInputTokens: toNonNegInt(rawTotals.uncachedInputTokens, 0),
    outputTokens: toNonNegInt(rawTotals.outputTokens, 0),
    cacheReadTokens: toNonNegInt(rawTotals.cacheReadTokens, 0),
    cacheWriteTokens: toNonNegInt(rawTotals.cacheWriteTokens, 0),
  };
  const sessionTotalTokens =
    totals.uncachedInputTokens +
    totals.outputTokens +
    totals.cacheReadTokens +
    totals.cacheWriteTokens;

  const cacheDenom = totals.cacheReadTokens + totals.uncachedInputTokens;
  const cacheHitRate = cacheDenom > 0 ? totals.cacheReadTokens / cacheDenom : null;

  const lastUsed = rows.modelSelection?.val?.lastUsed;
  const model =
    lastUsed && typeof lastUsed === 'object'
      ? {
          provider: typeof lastUsed.provider === 'string' ? lastUsed.provider : null,
          model: typeof lastUsed.model === 'string' ? lastUsed.model : null,
          reasoningEffort:
            typeof lastUsed.reasoningEffort === 'string'
              ? lastUsed.reasoningEffort
              : null,
        }
      : null;

  const createdAt = toNonNegInt(parsed?.record?.identity?.createdAt, 0);

  return {
    sessionId,
    title,
    turns,
    steps,
    decodeTokens,
    decodeMs,
    decodeTokPerSec,
    contextWindow,
    usedTokens,
    surfaceTokens,
    sessionTotalTokens,
    breakdown,
    totals,
    cacheHitRate,
    model,
    createdAt,
    updatedAt: Number.isFinite(mtimeMs) ? mtimeMs : 0,
  };
}

function hasSessionUsage(session) {
  return Boolean(session && (session.usedTokens > 0 || session.turns > 0));
}

export function readDshUsageSnapshot({ dshHome, sessionId, title } = {}) {
  const resolvedHome = resolveDshHomeDir(dshHome);
  const sessionsDir = path.join(resolvedHome, 'storages', 'session_projcache', 'sessions');

  const allSessions = [];
  let entries = [];
  try {
    entries = fs.readdirSync(sessionsDir, { withFileTypes: true });
  } catch {
    entries = [];
  }

  for (const entry of entries) {
    if (!entry || !entry.isFile?.() || !SESSION_FILE_RE.test(entry.name)) {
      continue;
    }
    const filePath = path.join(sessionsDir, entry.name);
    let stat;
    let raw;
    try {
      stat = fs.statSync(filePath);
      if (!stat.isFile()) continue;
      raw = fs.readFileSync(filePath, 'utf8');
    } catch {
      continue;
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      continue;
    }

    const parsedSessionId = entry.name.slice(0, -5);
    const summary = normalizeSessionRecord(parsedSessionId, parsed, stat.mtimeMs);
    if (summary) {
      allSessions.push(summary);
    }
  }

  allSessions.sort((a, b) => {
    const timeA = Math.max(a.updatedAt || 0, a.createdAt || 0);
    const timeB = Math.max(b.updatedAt || 0, b.createdAt || 0);
    if (timeB !== timeA) {
      return timeB - timeA;
    }
    const usageDiff = Number(hasSessionUsage(b)) - Number(hasSessionUsage(a));
    if (usageDiff !== 0) return usageDiff;
    if (b.turns !== a.turns) return b.turns - a.turns;
    if (b.usedTokens !== a.usedTokens) return b.usedTokens - a.usedTokens;
    return a.sessionId.localeCompare(b.sessionId);
  });

  let totalTurns = 0;
  let uncachedInputTokens = 0;
  let outputTokens = 0;
  let cacheReadTokens = 0;
  let cacheWriteTokens = 0;

  for (const s of allSessions) {
    totalTurns += s.turns;
    uncachedInputTokens += s.totals.uncachedInputTokens;
    outputTokens += s.totals.outputTokens;
    cacheReadTokens += s.totals.cacheReadTokens;
    cacheWriteTokens += s.totals.cacheWriteTokens;
  }

  const wsCacheDenom = cacheReadTokens + uncachedInputTokens;
  const workspaceTotals = {
    sessionCount: allSessions.length,
    totalTurns,
    uncachedInputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    cacheHitRate: wsCacheDenom > 0 ? cacheReadTokens / wsCacheDenom : null,
  };

  const latestUsedSession = allSessions.find(hasSessionUsage) ?? null;

  const rawQuerySessionId =
    typeof sessionId === 'string' && sessionId.trim() !== '' ? sessionId.trim() : null;
  const querySessionId = rawQuerySessionId
    ? /^session-/i.test(rawQuerySessionId)
      ? rawQuerySessionId
      : `session-${rawQuerySessionId}`
    : null;
  const queryTitle =
    typeof title === 'string' && title.trim() !== '' ? title.trim() : null;
  const normalizedQueryTitle = queryTitle ? normalizeSessionTitleForMatch(queryTitle) : '';

  let activeSession = null;
  if (querySessionId) {
    activeSession =
      allSessions.find((s) => s.sessionId === querySessionId) ??
      allSessions.find((s) => s.sessionId.toLowerCase() === querySessionId.toLowerCase()) ??
      null;
  }
  if (!activeSession && queryTitle) {
    const checkGeneric =
      GENERIC_NEW_SESSION_TITLES.has(queryTitle.toLowerCase()) ||
      (normalizedQueryTitle && GENERIC_NEW_SESSION_TITLES.has(normalizedQueryTitle.toLowerCase()));
    if (checkGeneric) {
      activeSession =
        allSessions.find((s) => s.title === null && s.turns === 0) ??
        allSessions.find((s) => s.title === queryTitle) ??
        (normalizedQueryTitle
          ? allSessions.find((s) => s.title === normalizedQueryTitle)
          : null) ??
        null;
    } else {
      activeSession =
        allSessions.find((s) => s.title === queryTitle) ??
        (normalizedQueryTitle
          ? allSessions.find(
              (s) =>
                s.title === normalizedQueryTitle ||
                (s.title && normalizeSessionTitleForMatch(s.title) === normalizedQueryTitle),
            )
          : null) ??
        null;
    }
  }
  if (!activeSession) {
    activeSession = allSessions[0] ?? null;
  }

  return {
    ok: true,
    source: 'dsh-db',
    fetchedAt: Date.now(),
    dshHome: resolvedHome,
    activeSession,
    latestUsedSession,
    workspaceTotals,
    sessions: allSessions.slice(0, 5),
  };
}

function sendJson(res, statusCode, payload, extraHeaders = {}, isHead = false) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(isHead ? '' : JSON.stringify(payload));
}

export function createUsageRequestHandler(opts = {}) {
  const explicitHome = opts?.dshHome;

  return async function usageRequestHandler(req, res) {
    const method = String(req?.method || 'GET').toUpperCase();
    const isHead = method === 'HEAD';
    if (method !== 'GET' && !isHead) {
      sendJson(res, 405, { ok: false, error: 'Method Not Allowed' }, { Allow: 'GET, HEAD' });
      return;
    }

    let url;
    try {
      url = new URL(req?.url || '/', 'http://127.0.0.1');
    } catch {
      sendJson(res, 400, { ok: false, error: 'Bad Request' }, {}, isHead);
      return;
    }

    let subpath = url.pathname;
    if (subpath === ROUTE_PREFIX || subpath.startsWith(`${ROUTE_PREFIX}/`)) {
      subpath = subpath.slice(ROUTE_PREFIX.length) || '/';
    }
    if (subpath.length > 1 && subpath.endsWith('/')) {
      subpath = subpath.slice(0, -1);
    }

    if (subpath !== '/usage') {
      sendJson(res, 404, { ok: false, error: 'Not Found' }, {}, isHead);
      return;
    }

    try {
      const sessionId = url.searchParams.get('sessionId') ?? undefined;
      const title = url.searchParams.get('title') ?? undefined;
      const snapshot = readDshUsageSnapshot({
        dshHome: explicitHome,
        sessionId,
        title,
      });
      const { dshHome: _omitHomePath, ...publicPayload } = snapshot;
      sendJson(res, 200, publicPayload, {}, isHead);
    } catch {
      sendJson(res, 500, { ok: false, error: 'Internal Server Error' }, {}, isHead);
    }
  };
}

export function apply(ctx) {
  if (!ctx?.webServer || typeof ctx.webServer.register !== 'function') {
    return;
  }
  const handler = createUsageRequestHandler();
  const registerRoute = () =>
    ctx.webServer.register({
      kind: 'prefix',
      path: ROUTE_PREFIX,
      handler,
    });

  if (typeof ctx.effect === 'function') {
    ctx.effect(registerRoute, 'dsh-obsidian-prism: usage api');
  } else {
    const dispose = registerRoute();
    if (typeof dispose === 'function' && typeof ctx.on === 'function') {
      ctx.on('dispose', dispose);
    }
  }
}
