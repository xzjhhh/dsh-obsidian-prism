import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import * as hostPlugin from '../lib/index.js';

function createTempDshFixture() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-prism-usage-'));
  const sessionsDir = path.join(tmpDir, 'storages', 'session_projcache', 'sessions');
  fs.mkdirSync(sessionsDir, { recursive: true });

  const activeSessionId = 'session-ba22db74-4336-403e-8441-586698637c7c';
  const emptySessionId = 'session-4dd5426d-abf2-4b9b-b376-dbdb7948e65d';
  const corruptSessionId = 'session-corrupt-0001';

  const activePayload = {
    version: 7,
    record: {
      identity: {
        createdAt: 1795154952057,
        cwd: 'C:\\Users\\demo\\secret-workspace',
      },
      rows: {
        contextPressure: {
          ver: 5,
          seq: 129,
          val: {
            surfaceTokens: 23964,
            contextWindow: 1048576,
            pressureTokens: 36958,
            sampledSurfaceTokens: 23647,
          },
        },
        contextBreakdown: {
          ver: 2,
          seq: 129,
          val: {
            surfaceTokens: 23964,
            breakdown: {
              systemTokens: 1583,
              toolsTokens: 8202,
              messageTokens: 22381,
            },
          },
        },
        tokenUsage: {
          ver: 2,
          seq: 129,
          val: {
            totals: {
              uncachedInputTokens: 34164,
              outputTokens: 4153,
              cacheReadTokens: 245888,
              cacheWriteTokens: 0,
            },
            last: {
              turn: 1,
              step: 12,
              buckets: {
                uncachedInputTokens: 1758,
                outputTokens: 470,
                cacheReadTokens: 35200,
                cacheWriteTokens: 0,
              },
            },
          },
        },
        tokenMeasurement: {
          ver: 2,
          seq: 129,
          val: {
            anchor: {
              usage: {
                inputTokens: 1758,
                outputTokens: 470,
                cacheReadTokens: 35200,
                totalTokens: 37428,
              },
            },
          },
        },
        sessionStats: {
          ver: 1,
          seq: 129,
          val: {
            turns: 1,
            steps: 12,
            llmMs: 30059,
            decodeMs: 21583,
            decodeTokens: 4153,
            ttftMs: 8476,
          },
        },
        modelSelection: {
          ver: 3,
          seq: 129,
          val: {
            lastUsed: {
              provider: 'deepseek-account',
              model: 'deepseek-flash',
              reasoningEffort: 'low',
            },
            pending: null,
          },
        },
        title: {
          ver: 1,
          seq: 129,
          val: '请求权限后安装插件',
        },
      },
    },
  };

  const emptyPayload = {
    version: 7,
    record: {
      identity: {
        createdAt: 1795155952057,
        cwd: 'C:\\Users\\demo\\secret-workspace',
      },
      rows: {
        contextPressure: {
          ver: 5,
          seq: 3,
          val: { surfaceTokens: 0 },
        },
        sessionStats: {
          ver: 1,
          seq: 3,
          val: {
            turns: 0,
            steps: 0,
            llmMs: 0,
            decodeMs: 0,
            decodeTokens: 0,
            ttftMs: 0,
          },
        },
        modelSelection: {
          ver: 3,
          seq: 3,
          val: { lastUsed: null, pending: null },
        },
        title: {
          ver: 1,
          seq: 3,
          val: null,
        },
      },
    },
  };

  const activeFile = path.join(sessionsDir, `${activeSessionId}.json`);
  const emptyFile = path.join(sessionsDir, `${emptySessionId}.json`);
  const corruptFile = path.join(sessionsDir, `${corruptSessionId}.json`);

  fs.writeFileSync(activeFile, JSON.stringify(activePayload), 'utf8');
  fs.writeFileSync(emptyFile, JSON.stringify(emptyPayload), 'utf8');
  fs.writeFileSync(corruptFile, '{ malformed json :::', 'utf8');

  // Set deterministic mtimes: empty session newer than active session
  const tOld = new Date(1700000100000);
  const tNew = new Date(1700000200000);
  fs.utimesSync(activeFile, tOld, tOld);
  fs.utimesSync(emptyFile, tNew, tNew);

  return {
    tmpDir,
    sessionsDir,
    activeSessionId,
    emptySessionId,
    activeFile,
    emptyFile,
    cleanup() {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}

function createMockRes() {
  const res = {
    statusCode: 0,
    headers: {},
    body: '',
    writeHead(status, headers = {}) {
      this.statusCode = status;
      this.headers = { ...headers };
    },
    end(chunk = '') {
      this.body += String(chunk);
    },
  };
  return res;
}

test('lib/index.js exports required Cordis plugin metadata and usage API symbols', () => {
  assert.equal(hostPlugin.name, 'dsh-obsidian-prism');
  assert.deepEqual(hostPlugin.inject, ['webServer']);
  assert.equal(hostPlugin.ROUTE_PREFIX, '/dsh-obsidian-prism');
  assert.equal(typeof hostPlugin.resolveDshHomeDir, 'function');
  assert.equal(typeof hostPlugin.readDshUsageSnapshot, 'function');
  assert.equal(typeof hostPlugin.createUsageRequestHandler, 'function');
  assert.equal(typeof hostPlugin.apply, 'function');
});

test('resolveDshHomeDir prioritizes explicitHome, then DSH_HOME env, then ~/.dsh', () => {
  const prev = process.env.DSH_HOME;
  try {
    process.env.DSH_HOME = path.join(os.tmpdir(), 'env-dsh-home');
    assert.equal(
      hostPlugin.resolveDshHomeDir(path.join(os.tmpdir(), 'explicit-dsh')),
      path.resolve(path.join(os.tmpdir(), 'explicit-dsh')),
    );
    assert.equal(
      hostPlugin.resolveDshHomeDir(),
      path.resolve(path.join(os.tmpdir(), 'env-dsh-home')),
    );
    delete process.env.DSH_HOME;
    assert.equal(hostPlugin.resolveDshHomeDir(), path.join(os.homedir(), '.dsh'));
  } finally {
    if (prev === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = prev;
  }
});

test('readDshUsageSnapshot parses v7 sessions, aggregates workspaceTotals, and skips malformed files', () => {
  const fixture = createTempDshFixture();
  try {
    const snap = hostPlugin.readDshUsageSnapshot({ dshHome: fixture.tmpDir });

    assert.equal(snap.ok, true);
    assert.equal(snap.source, 'dsh-db');
    assert.equal(typeof snap.fetchedAt, 'number');
    assert.equal(snap.dshHome, fixture.tmpDir);
    assert.equal(snap.sessions.length, 2, 'malformed session JSON must be skipped safely');

    // Empty session has newer mtime -> default activeSession
    assert.equal(snap.activeSession.sessionId, fixture.emptySessionId);
    assert.equal(snap.activeSession.title, null);
    assert.equal(snap.activeSession.usedTokens, 0);
    assert.equal(snap.activeSession.contextWindow, 1048576);

    // latestUsedSession must still point to the active session with real usage
    assert.ok(snap.latestUsedSession);
    assert.equal(snap.latestUsedSession.sessionId, fixture.activeSessionId);
    assert.equal(snap.latestUsedSession.title, '请求权限后安装插件');
    assert.equal(snap.latestUsedSession.turns, 1);
    assert.equal(snap.latestUsedSession.steps, 12);
    assert.equal(snap.latestUsedSession.decodeTokens, 4153);
    assert.equal(snap.latestUsedSession.decodeMs, 21583);
    assert.ok(Math.abs(snap.latestUsedSession.decodeTokPerSec - 192.4) < 0.2);
    assert.equal(snap.latestUsedSession.contextWindow, 1048576);
    assert.equal(snap.latestUsedSession.usedTokens, 36958);
    assert.equal(snap.latestUsedSession.surfaceTokens, 23964);
    assert.deepEqual(snap.latestUsedSession.breakdown, {
      systemTokens: 1583,
      toolsTokens: 8202,
      messageTokens: 22381,
    });
    assert.deepEqual(snap.latestUsedSession.totals, {
      uncachedInputTokens: 34164,
      outputTokens: 4153,
      cacheReadTokens: 245888,
      cacheWriteTokens: 0,
    });
    const expectedCacheRate = 245888 / (245888 + 34164);
    assert.ok(Math.abs(snap.latestUsedSession.cacheHitRate - expectedCacheRate) < 1e-6);
    assert.deepEqual(snap.latestUsedSession.model, {
      provider: 'deepseek-account',
      model: 'deepseek-flash',
      reasoningEffort: 'low',
    });

    // Workspace totals aggregation
    assert.equal(snap.workspaceTotals.sessionCount, 2);
    assert.equal(snap.workspaceTotals.totalTurns, 1);
    assert.equal(snap.workspaceTotals.uncachedInputTokens, 34164);
    assert.equal(snap.workspaceTotals.outputTokens, 4153);
    assert.equal(snap.workspaceTotals.cacheReadTokens, 245888);
    assert.equal(snap.workspaceTotals.cacheWriteTokens, 0);
    assert.ok(Math.abs(snap.workspaceTotals.cacheHitRate - expectedCacheRate) < 1e-6);

    // Ensure sensitive cwd is not leaked into session summaries
    assert.equal('cwd' in snap.latestUsedSession, false);
  } finally {
    fixture.cleanup();
  }
});

test('readDshUsageSnapshot selects exact sessionId, title, and 新会话 cleanly', () => {
  const fixture = createTempDshFixture();
  try {
    const byId = hostPlugin.readDshUsageSnapshot({
      dshHome: fixture.tmpDir,
      sessionId: fixture.activeSessionId,
    });
    assert.equal(byId.activeSession.sessionId, fixture.activeSessionId);

    const byTitle = hostPlugin.readDshUsageSnapshot({
      dshHome: fixture.tmpDir,
      title: '  请求权限后安装插件  ',
    });
    assert.equal(byTitle.activeSession.sessionId, fixture.activeSessionId);

    const byNewChat = hostPlugin.readDshUsageSnapshot({
      dshHome: fixture.tmpDir,
      title: '新会话',
    });
    assert.equal(byNewChat.activeSession.sessionId, fixture.emptySessionId);
    assert.equal(byNewChat.latestUsedSession.sessionId, fixture.activeSessionId);

    // Tie-breaker: when timestamps are identical, prefer session with usage
    const tSame = new Date(1800000500000);
    fs.utimesSync(fixture.activeFile, tSame, tSame);
    fs.utimesSync(fixture.emptyFile, tSame, tSame);
    const tied = hostPlugin.readDshUsageSnapshot({ dshHome: fixture.tmpDir });
    assert.equal(tied.activeSession.sessionId, fixture.activeSessionId);

    // Normalized title matching: trailing relative time badges or app title suffix
    const byBreadcrumbSuffix = hostPlugin.readDshUsageSnapshot({
      dshHome: fixture.tmpDir,
      title: '请求权限后安装插件 4天',
    });
    assert.equal(byBreadcrumbSuffix.activeSession.sessionId, fixture.activeSessionId);

    const byDocTitleSuffix = hostPlugin.readDshUsageSnapshot({
      dshHome: fixture.tmpDir,
      title: '请求权限后安装插件 — DeepSeek Harness',
    });
    assert.equal(byDocTitleSuffix.activeSession.sessionId, fixture.activeSessionId);

    // Bare UUID sessionId normalization
    const bareUuid = fixture.activeSessionId.replace(/^session-/, '');
    const byBareUuid = hostPlugin.readDshUsageSnapshot({
      dshHome: fixture.tmpDir,
      sessionId: bareUuid,
    });
    assert.equal(byBareUuid.activeSession.sessionId, fixture.activeSessionId);
  } finally {
    fixture.cleanup();
  }
});

test('readDshUsageSnapshot prioritizes projectedTokens for usedTokens and computes sessionTotalTokens', () => {
  const fixture = createTempDshFixture();
  try {
    const newestSessionId = 'session-4dfba678-5a9f-4547-90e2-178bc41e1736';
    const newestFile = path.join(fixture.sessionsDir, `${newestSessionId}.json`);
    const newestPayload = {
      version: 7,
      record: {
        identity: {
          createdAt: 1795510306000,
        },
        rows: {
          contextPressure: {
            ver: 5,
            seq: 18,
            val: {
              contextWindow: 1048576,
              projectedTokens: 21450,
              pressureTokens: 18200,
              surfaceTokens: 15100,
            },
          },
          tokenUsage: {
            ver: 2,
            seq: 18,
            val: {
              totals: {
                uncachedInputTokens: 3197,
                outputTokens: 1143,
                cacheReadTokens: 54528,
                cacheWriteTokens: 0,
              },
            },
          },
          sessionStats: {
            ver: 1,
            seq: 18,
            val: {
              turns: 1,
              steps: 4,
              decodeMs: 6723,
              decodeTokens: 1143,
            },
          },
          title: {
            ver: 1,
            seq: 18,
            val: '当前最强模型是什么',
          },
        },
      },
    };
    fs.writeFileSync(newestFile, JSON.stringify(newestPayload), 'utf8');
    // Even if file mtime is older, higher createdAt should sort newest first
    const olderMtime = new Date(1700000050000);
    fs.utimesSync(newestFile, olderMtime, olderMtime);

    const snap = hostPlugin.readDshUsageSnapshot({ dshHome: fixture.tmpDir });
    assert.equal(snap.activeSession.sessionId, newestSessionId);
    assert.equal(snap.activeSession.title, '当前最强模型是什么');
    assert.equal(snap.activeSession.usedTokens, 21450, 'must prioritize projectedTokens');
    assert.equal(
      snap.activeSession.sessionTotalTokens,
      3197 + 1143 + 54528,
      'must compute sessionTotalTokens = 58868 (58.9K)',
    );
    assert.equal(snap.activeSession.createdAt, 1795510306000);
  } finally {
    fixture.cleanup();
  }
});

test('createUsageRequestHandler serves 200 JSON on /dsh-obsidian-prism/usage and 404 on unknown paths', async () => {
  const fixture = createTempDshFixture();
  try {
    const handler = hostPlugin.createUsageRequestHandler({ dshHome: fixture.tmpDir });

    const resOk = createMockRes();
    await handler(
      {
        method: 'GET',
        url: `/dsh-obsidian-prism/usage?title=${encodeURIComponent('请求权限后安装插件')}`,
      },
      resOk,
    );
    assert.equal(resOk.statusCode, 200);
    assert.equal(resOk.headers['Content-Type'], 'application/json; charset=utf-8');
    assert.equal(resOk.headers['Cache-Control'], 'no-store');
    const body = JSON.parse(resOk.body);
    assert.equal(body.ok, true);
    assert.equal(body.source, 'dsh-db');
    assert.equal(body.activeSession.sessionId, fixture.activeSessionId);
    assert.equal(body.activeSession.usedTokens, 36958);

    const res404 = createMockRes();
    await handler({ method: 'GET', url: '/dsh-obsidian-prism/does-not-exist' }, res404);
    assert.equal(res404.statusCode, 404);
    assert.equal(res404.headers['Content-Type'], 'application/json; charset=utf-8');
    assert.equal(res404.headers['Cache-Control'], 'no-store');
    assert.equal(JSON.parse(res404.body).ok, false);
  } finally {
    fixture.cleanup();
  }
});

test('apply(ctx) registers prefix route via ctx.webServer inside ctx.effect and disposes cleanly', () => {
  // Defensive guard when webServer is absent
  assert.doesNotThrow(() => hostPlugin.apply());
  assert.doesNotThrow(() => hostPlugin.apply({}));

  const registered = [];
  let routeDisposed = false;
  let effectLabel = null;
  let effectDisposer = null;

  const mockCtx = {
    effect(fn, label) {
      effectLabel = label;
      effectDisposer = fn();
    },
    webServer: {
      register(spec) {
        registered.push(spec);
        return () => {
          routeDisposed = true;
        };
      },
    },
  };

  hostPlugin.apply(mockCtx);

  assert.equal(registered.length, 1);
  assert.equal(registered[0].kind, 'prefix');
  assert.equal(registered[0].path, '/dsh-obsidian-prism');
  assert.equal(typeof registered[0].handler, 'function');
  assert.equal(effectLabel, 'dsh-obsidian-prism: usage api');
  assert.equal(typeof effectDisposer, 'function');
  assert.equal(routeDisposed, false);

  effectDisposer();
  assert.equal(routeDisposed, true);
});
