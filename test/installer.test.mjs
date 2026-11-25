import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { installToDshProfile } from '../scripts/install-dsh.mjs';
import { uninstallFromDshProfile } from '../scripts/uninstall-dsh.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

function createTempFixture(t, { includeClient = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-prism-inst-'));
  t.after(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  const sourceDir = path.join(root, 'source');
  const profileDir = path.join(root, 'profile');

  fs.mkdirSync(path.join(sourceDir, 'lib'), { recursive: true });
  fs.mkdirSync(profileDir, { recursive: true });

  fs.writeFileSync(
    path.join(sourceDir, 'package.json'),
    JSON.stringify(
      {
        name: 'dsh-obsidian-prism',
        version: '1.0.0',
        type: 'module',
        main: './lib/index.js',
        exports: {
          '.': './lib/index.js',
          './client': './lib/client.js',
          './cordis.patch.yml': './cordis.patch.yml',
          './package.json': './package.json',
        },
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );
  fs.writeFileSync(
    path.join(sourceDir, 'cordis.patch.yml'),
    'plugins:\n  dsh-obsidian-prism: {}\n',
    'utf8',
  );
  fs.writeFileSync(
    path.join(sourceDir, 'lib', 'index.js'),
    'export const name = "dsh-obsidian-prism";\n',
    'utf8',
  );
  if (includeClient) {
    fs.writeFileSync(
      path.join(sourceDir, 'lib', 'client.js'),
      'window.__DSH_OBSIDIAN_PRISM__ = { ready: true };\n',
      'utf8',
    );
  }

  const initialProfilePkg = {
    name: 'dsh-profile-desktop',
    private: true,
    dependencies: {
      'billion-context': '0.1.216',
      'dsh-pet': '0.4.9',
      dshmarket: 'github:dsh-market/dsh-market',
    },
    dsh: {
      profile: {
        bundles: [
          '@deepseek-ai/dsh-base',
          '@deepseek-ai/dsh-web-app',
          'dshmarket',
          'billion-context',
          'dsh-pet',
        ],
      },
    },
  };
  const initialProfileRaw = JSON.stringify(initialProfilePkg, null, 2) + '\n';
  fs.writeFileSync(path.join(profileDir, 'package.json'), initialProfileRaw, 'utf8');

  return { root, sourceDir, profileDir, initialProfilePkg, initialProfileRaw };
}

test('installToDshProfile copies runtime files, creates backup, and registers bundle & dependency', (t) => {
  const { sourceDir, profileDir, initialProfileRaw } = createTempFixture(t);

  // Plant a stale file inside target plugin dir to verify cleanup before copy
  const staleDir = path.join(profileDir, 'node_modules', 'dsh-obsidian-prism');
  fs.mkdirSync(staleDir, { recursive: true });
  fs.writeFileSync(path.join(staleDir, 'stale.txt'), 'old junk', 'utf8');

  const result = installToDshProfile({ sourceDir, profileDir });

  assert.equal(result.ok, true);
  assert.equal(result.targetPluginDir, path.join(profileDir, 'node_modules', 'dsh-obsidian-prism'));
  assert.equal(result.profilePackageJson, path.join(profileDir, 'package.json'));
  assert.equal(result.backupPath, path.join(profileDir, 'package.json.prism-backup.json'));
  assert.deepEqual(result.copiedFiles, [
    'package.json',
    'cordis.patch.yml',
    'lib/index.js',
    'lib/client.js',
  ]);
  assert.equal(result.alreadyInBundles, false);

  // Stale file removed, all 4 runtime files copied accurately
  assert.equal(fs.existsSync(path.join(staleDir, 'stale.txt')), false);
  for (const rel of result.copiedFiles) {
    const srcContent = fs.readFileSync(path.join(sourceDir, rel), 'utf8');
    const dstContent = fs.readFileSync(path.join(result.targetPluginDir, rel), 'utf8');
    assert.equal(dstContent, srcContent, `copied ${rel} should match source`);
  }

  // Backup matches exact pre-install package.json
  assert.equal(fs.existsSync(result.backupPath), true);
  assert.equal(fs.readFileSync(result.backupPath, 'utf8'), initialProfileRaw);

  // Profile package.json updated with bundle + file: dependency using forward slashes
  const updatedPkg = JSON.parse(fs.readFileSync(result.profilePackageJson, 'utf8'));
  assert.ok(updatedPkg.dsh.profile.bundles.includes('dsh-obsidian-prism'));
  assert.equal(
    updatedPkg.dsh.profile.bundles.filter((b) => b === 'dsh-obsidian-prism').length,
    1,
  );
  assert.equal(
    updatedPkg.dependencies['dsh-obsidian-prism'],
    `file:${path.resolve(sourceDir).replace(/\\/g, '/')}`,
  );
  // Existing entries preserved
  assert.equal(updatedPkg.dependencies['dsh-pet'], '0.4.9');
  assert.ok(updatedPkg.dsh.profile.bundles.includes('@deepseek-ai/dsh-base'));
});

test('installToDshProfile is idempotent across repeated runs and preserves original backup', (t) => {
  const { sourceDir, profileDir, initialProfileRaw } = createTempFixture(t);

  const first = installToDshProfile({ sourceDir, profileDir });
  assert.equal(first.alreadyInBundles, false);

  // Simulate another plugin being installed after our first install
  const pkgPath = path.join(profileDir, 'package.json');
  const midPkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  midPkg.dependencies['other-plugin'] = '1.2.3';
  midPkg.dsh.profile.bundles.push('other-plugin');
  fs.writeFileSync(pkgPath, JSON.stringify(midPkg, null, 2) + '\n', 'utf8');

  const second = installToDshProfile({ sourceDir, profileDir });
  assert.equal(second.ok, true);
  assert.equal(second.alreadyInBundles, true);

  // Bundle is not duplicated and other-plugin is preserved
  const afterSecond = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  assert.equal(
    afterSecond.dsh.profile.bundles.filter((b) => b === 'dsh-obsidian-prism').length,
    1,
  );
  assert.ok(afterSecond.dsh.profile.bundles.includes('other-plugin'));
  assert.equal(afterSecond.dependencies['other-plugin'], '1.2.3');

  // Original pre-prism backup was NOT overwritten on second install
  const backupRaw = fs.readFileSync(second.backupPath, 'utf8');
  assert.equal(backupRaw, initialProfileRaw);
});

test('installToDshProfile throws clear build error when lib/client.js is missing without mutating profileDir', (t) => {
  const { sourceDir, profileDir, initialProfileRaw } = createTempFixture(t, {
    includeClient: false,
  });

  assert.throws(
    () => installToDshProfile({ sourceDir, profileDir }),
    (err) => {
      assert.match(err.message, /lib\/client\.js/);
      assert.match(err.message, /npm run build/);
      return true;
    },
  );

  // Profile dir completely untouched
  assert.equal(fs.readFileSync(path.join(profileDir, 'package.json'), 'utf8'), initialProfileRaw);
  assert.equal(fs.existsSync(path.join(profileDir, 'package.json.prism-backup.json')), false);
  assert.equal(
    fs.existsSync(path.join(profileDir, 'node_modules', 'dsh-obsidian-prism')),
    false,
  );
});

test('installToDshProfile throws when profile package.json is invalid JSON without creating backup or copying files', (t) => {
  const { sourceDir, profileDir } = createTempFixture(t);
  fs.writeFileSync(path.join(profileDir, 'package.json'), '{ broken', 'utf8');

  assert.throws(
    () => installToDshProfile({ sourceDir, profileDir }),
    /Failed to parse.*valid JSON/,
  );

  assert.equal(fs.existsSync(path.join(profileDir, 'package.json.prism-backup.json')), false);
  assert.equal(
    fs.existsSync(path.join(profileDir, 'node_modules', 'dsh-obsidian-prism')),
    false,
  );
});

test('uninstallFromDshProfile removes plugin cleanly while preserving plugins added after install', (t) => {
  const { sourceDir, profileDir } = createTempFixture(t);

  installToDshProfile({ sourceDir, profileDir });

  // User installs another plugin after dsh-obsidian-prism
  const pkgPath = path.join(profileDir, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  pkg.dependencies['user-new-plugin'] = '2.0.0';
  pkg.dsh.profile.bundles.push('user-new-plugin');
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

  const res = uninstallFromDshProfile({ profileDir });
  assert.deepEqual(res, {
    ok: true,
    removedPluginDir: true,
    updatedPackageJson: true,
    removedBackup: true,
  });

  assert.equal(
    fs.existsSync(path.join(profileDir, 'node_modules', 'dsh-obsidian-prism')),
    false,
  );
  assert.equal(fs.existsSync(path.join(profileDir, 'package.json.prism-backup.json')), false);

  const finalPkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  assert.equal(finalPkg.dsh.profile.bundles.includes('dsh-obsidian-prism'), false);
  assert.equal('dsh-obsidian-prism' in finalPkg.dependencies, false);

  // Other plugins (both original and post-install) are preserved
  assert.equal(finalPkg.dependencies['dsh-pet'], '0.4.9');
  assert.equal(finalPkg.dependencies['user-new-plugin'], '2.0.0');
  assert.ok(finalPkg.dsh.profile.bundles.includes('user-new-plugin'));
  assert.ok(finalPkg.dsh.profile.bundles.includes('@deepseek-ai/dsh-base'));

  // Second uninstall is a clean no-op
  const second = uninstallFromDshProfile({ profileDir });
  assert.deepEqual(second, {
    ok: true,
    removedPluginDir: false,
    updatedPackageJson: false,
    removedBackup: false,
  });
});

test('uninstallFromDshProfile falls back to backup if package.json is corrupted', (t) => {
  const { sourceDir, profileDir, initialProfileRaw } = createTempFixture(t);

  installToDshProfile({ sourceDir, profileDir });

  // Corrupt package.json
  const pkgPath = path.join(profileDir, 'package.json');
  fs.writeFileSync(pkgPath, '{ corrupted json', 'utf8');

  const res = uninstallFromDshProfile({ profileDir });
  assert.deepEqual(res, {
    ok: true,
    removedPluginDir: true,
    updatedPackageJson: true,
    removedBackup: true,
  });

  assert.equal(fs.readFileSync(pkgPath, 'utf8'), initialProfileRaw);
  assert.equal(fs.existsSync(path.join(profileDir, 'package.json.prism-backup.json')), false);
});

test('CLI invocation of install-dsh.mjs and uninstall-dsh.mjs works with temp dirs', (t) => {
  const { sourceDir, profileDir } = createTempFixture(t);

  const installOut = execFileSync(
    process.execPath,
    [
      path.join(PROJECT_ROOT, 'scripts', 'install-dsh.mjs'),
      '--source-dir',
      sourceDir,
      '--profile-dir',
      profileDir,
    ],
    { encoding: 'utf8' },
  );
  const installJson = JSON.parse(installOut);
  assert.equal(installJson.ok, true);
  assert.equal(installJson.alreadyInBundles, false);

  const uninstallOut = execFileSync(
    process.execPath,
    [
      path.join(PROJECT_ROOT, 'scripts', 'uninstall-dsh.mjs'),
      '--profile-dir',
      profileDir,
    ],
    { encoding: 'utf8' },
  );
  const uninstallJson = JSON.parse(uninstallOut);
  assert.deepEqual(uninstallJson, {
    ok: true,
    removedPluginDir: true,
    updatedPackageJson: true,
    removedBackup: true,
  });
});
