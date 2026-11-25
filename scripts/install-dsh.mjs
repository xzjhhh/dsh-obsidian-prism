#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_SOURCE_DIR = path.resolve(__dirname, '..');
export const DEFAULT_PROFILE_DIR = path.join(os.homedir(), '.dsh', 'profiles', 'desktop');
export const DEFAULT_PLUGIN_NAME = 'dsh-obsidian-prism';
export const BACKUP_FILENAME = 'package.json.prism-backup.json';

const REQUIRED_RUNTIME_FILES = [
  'package.json',
  'cordis.patch.yml',
  'lib/index.js',
  'lib/client.js',
];

const OPTIONAL_PACKAGE_FILES = [
  'locale/en.json',
  'locale/zh.json',
  'docs/DETAIL.md',
  'docs/DETAIL.zh.md',
  'assets/icon.svg',
  'LICENSE',
  'README.md',
  'README.zh-CN.md',
];

function writeFileAtomic(filePath, content) {
  const dir = path.dirname(filePath);
  const base = path.basename(filePath);
  const tmpPath = path.join(
    dir,
    `.${base}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
  );
  try {
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.rmSync(tmpPath, { force: true });
      }
    } catch {
      // Best-effort temp cleanup
    }
    throw err;
  }
}

function resolvePluginDir(profileDir, pluginName) {
  if (typeof pluginName !== 'string' || !pluginName.trim()) {
    throw new Error('pluginName must be a non-empty string.');
  }
  const nodeModulesDir = path.resolve(profileDir, 'node_modules');
  const targetDir = path.resolve(nodeModulesDir, pluginName);
  const rel = path.relative(nodeModulesDir, targetDir);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Invalid pluginName "${pluginName}": escapes node_modules directory.`);
  }
  return targetDir;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function pathsEqual(a, b) {
  const ra = path.resolve(a);
  const rb = path.resolve(b);
  return process.platform === 'win32'
    ? ra.toLowerCase() === rb.toLowerCase()
    : ra === rb;
}

/**
 * Safely installs the built dsh-obsidian-prism plugin into a DeepSeek Harness desktop profile.
 *
 * @param {object} [options]
 * @param {string} [options.sourceDir]
 * @param {string} [options.profileDir]
 * @param {string} [options.pluginName]
 */
export function installToDshProfile({
  sourceDir = DEFAULT_SOURCE_DIR,
  profileDir = DEFAULT_PROFILE_DIR,
  pluginName = DEFAULT_PLUGIN_NAME,
} = {}) {
  const resolvedSourceDir = path.resolve(sourceDir);
  const resolvedProfileDir = path.resolve(profileDir);
  const targetPluginDir = resolvePluginDir(resolvedProfileDir, pluginName);
  const profilePackageJson = path.join(resolvedProfileDir, 'package.json');
  const backupPath = path.join(resolvedProfileDir, BACKUP_FILENAME);

  if (pathsEqual(resolvedSourceDir, targetPluginDir)) {
    throw new Error(
      `sourceDir and target plugin directory cannot be the same path: ${resolvedSourceDir}`,
    );
  }

  // 1. Verify all required runtime files exist in sourceDir before touching profileDir.
  const missingFiles = [];
  for (const rel of REQUIRED_RUNTIME_FILES) {
    const absPath = path.join(resolvedSourceDir, rel);
    let stat;
    try {
      stat = fs.statSync(absPath);
    } catch {
      stat = null;
    }
    if (!stat || !stat.isFile()) {
      missingFiles.push(rel);
    }
  }
  if (missingFiles.length > 0) {
    const missingList = missingFiles.join(', ');
    if (missingFiles.includes('lib/client.js')) {
      throw new Error(
        `Missing required runtime file(s) in ${resolvedSourceDir}: ${missingList}. Run "npm run build" to generate lib/client.js before installing.`,
      );
    }
    throw new Error(
      `Missing required runtime file(s) in ${resolvedSourceDir}: ${missingList}.`,
    );
  }

  // 2. Verify <profileDir>/package.json exists and parses cleanly as a JSON object.
  if (!fs.existsSync(profilePackageJson)) {
    throw new Error(`Profile package.json not found at ${profilePackageJson}.`);
  }
  const rawProfilePkg = fs.readFileSync(profilePackageJson, 'utf8');
  let pkg;
  try {
    pkg = JSON.parse(rawProfilePkg);
  } catch (err) {
    throw new Error(`Failed to parse ${profilePackageJson} as valid JSON: ${err.message}`);
  }
  if (!isPlainObject(pkg)) {
    throw new Error(`Invalid profile package.json at ${profilePackageJson}: root must be a JSON object.`);
  }

  // 3. Create one-time backup preserving the original pre-prism state.
  if (!fs.existsSync(backupPath)) {
    writeFileAtomic(backupPath, rawProfilePkg);
  }

  // 4. Stage required runtime files cleanly, then replace <profileDir>/node_modules/<pluginName>/.
  const parentDir = path.dirname(targetPluginDir);
  fs.mkdirSync(parentDir, { recursive: true });
  const stagingDir = path.join(
    parentDir,
    `.${path.basename(targetPluginDir)}.staging-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
  );
  const copiedFiles = [];
  try {
    fs.mkdirSync(stagingDir, { recursive: true });
    for (const rel of REQUIRED_RUNTIME_FILES) {
      const srcPath = path.join(resolvedSourceDir, rel);
      const dstPath = path.join(stagingDir, rel);
      fs.mkdirSync(path.dirname(dstPath), { recursive: true });
      fs.copyFileSync(srcPath, dstPath);
      copiedFiles.push(rel);
    }
    for (const rel of OPTIONAL_PACKAGE_FILES) {
      const srcPath = path.join(resolvedSourceDir, rel);
      if (fs.existsSync(srcPath) && fs.statSync(srcPath).isFile()) {
        const dstPath = path.join(stagingDir, rel);
        fs.mkdirSync(path.dirname(dstPath), { recursive: true });
        fs.copyFileSync(srcPath, dstPath);
      }
    }
    fs.rmSync(targetPluginDir, { recursive: true, force: true });
    fs.renameSync(stagingDir, targetPluginDir);
  } catch (err) {
    try {
      if (fs.existsSync(stagingDir)) {
        fs.rmSync(stagingDir, { recursive: true, force: true });
      }
    } catch {
      // Best-effort staging cleanup
    }
    throw err;
  }

  // 5. Atomically update <profileDir>/package.json (idempotent bundle + file: dependency).
  if (!isPlainObject(pkg.dsh)) {
    pkg.dsh = {};
  }
  if (!isPlainObject(pkg.dsh.profile)) {
    pkg.dsh.profile = {};
  }
  if (!Array.isArray(pkg.dsh.profile.bundles)) {
    pkg.dsh.profile.bundles = [];
  }

  const alreadyInBundles = pkg.dsh.profile.bundles.includes(pluginName);
  if (!alreadyInBundles) {
    pkg.dsh.profile.bundles.push(pluginName);
  }

  if (!isPlainObject(pkg.dependencies)) {
    pkg.dependencies = {};
  }
  pkg.dependencies[pluginName] = `file:${resolvedSourceDir.replace(/\\/g, '/')}`;

  writeFileAtomic(profilePackageJson, `${JSON.stringify(pkg, null, 2)}\n`);

  return {
    ok: true,
    targetPluginDir,
    profilePackageJson,
    backupPath,
    copiedFiles,
    alreadyInBundles,
  };
}

function parseCliArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
      continue;
    }
    if (arg === '--profile-dir' || arg === '--source-dir' || arg === '--plugin-name') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) {
        throw new Error(`Missing value for ${arg}`);
      }
      i += 1;
      if (arg === '--profile-dir') opts.profileDir = value;
      if (arg === '--source-dir') opts.sourceDir = value;
      if (arg === '--plugin-name') opts.pluginName = value;
      continue;
    }
    if (arg.startsWith('--profile-dir=')) {
      const value = arg.slice('--profile-dir='.length);
      if (!value) throw new Error('Missing value for --profile-dir');
      opts.profileDir = value;
      continue;
    }
    if (arg.startsWith('--source-dir=')) {
      const value = arg.slice('--source-dir='.length);
      if (!value) throw new Error('Missing value for --source-dir');
      opts.sourceDir = value;
      continue;
    }
    if (arg.startsWith('--plugin-name=')) {
      const value = arg.slice('--plugin-name='.length);
      if (!value) throw new Error('Missing value for --plugin-name');
      opts.pluginName = value;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }
  return opts;
}

function isDirectCliRun() {
  if (!process.argv[1]) return false;
  const argvPath = path.resolve(process.argv[1]);
  const selfPath = path.resolve(__filename);
  return process.platform === 'win32'
    ? argvPath.toLowerCase() === selfPath.toLowerCase()
    : argvPath === selfPath;
}

if (isDirectCliRun()) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    if (opts.help) {
      process.stdout.write(
        'Usage: node scripts/install-dsh.mjs [--profile-dir <path>] [--source-dir <path>] [--plugin-name <name>]\n',
      );
      process.exit(0);
    }
    const summary = installToDshProfile(opts);
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  } catch (err) {
    process.stderr.write(`Error: ${err.message}\n`);
    process.exitCode = 1;
  }
}
