#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);

export const DEFAULT_PROFILE_DIR = path.join(os.homedir(), '.dsh', 'profiles', 'desktop');
export const DEFAULT_PLUGIN_NAME = 'dsh-obsidian-prism';
export const BACKUP_FILENAME = 'package.json.prism-backup.json';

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

/**
 * Cleanly uninstalls dsh-obsidian-prism from a DeepSeek Harness desktop profile
 * without discarding other plugins installed after it.
 *
 * @param {object} [options]
 * @param {string} [options.profileDir]
 * @param {string} [options.pluginName]
 */
export function uninstallFromDshProfile({
  profileDir = DEFAULT_PROFILE_DIR,
  pluginName = DEFAULT_PLUGIN_NAME,
} = {}) {
  const resolvedProfileDir = path.resolve(profileDir);
  const targetPluginDir = resolvePluginDir(resolvedProfileDir, pluginName);
  const profilePackageJson = path.join(resolvedProfileDir, 'package.json');
  const backupPath = path.join(resolvedProfileDir, BACKUP_FILENAME);

  // 1. Remove <profileDir>/node_modules/<pluginName> if present.
  const removedPluginDir = fs.existsSync(targetPluginDir);
  if (removedPluginDir) {
    fs.rmSync(targetPluginDir, { recursive: true, force: true });
  }

  // 2. Surgically remove pluginName from package.json (preserving other plugins),
  //    falling back to backup restoration if package.json is damaged or missing.
  const hasPackageJson = fs.existsSync(profilePackageJson);
  const hasBackup = fs.existsSync(backupPath);
  let updatedPackageJson = false;

  let parsedPkg = null;
  let parseError = null;
  if (hasPackageJson) {
    try {
      const candidate = JSON.parse(fs.readFileSync(profilePackageJson, 'utf8'));
      if (isPlainObject(candidate)) {
        parsedPkg = candidate;
      } else {
        parseError = new Error('root JSON value is not an object');
      }
    } catch (err) {
      parseError = err;
    }
  }

  if (parsedPkg) {
    let changed = false;

    if (Array.isArray(parsedPkg.dsh?.profile?.bundles)) {
      const beforeLen = parsedPkg.dsh.profile.bundles.length;
      parsedPkg.dsh.profile.bundles = parsedPkg.dsh.profile.bundles.filter(
        (entry) => entry !== pluginName,
      );
      if (parsedPkg.dsh.profile.bundles.length !== beforeLen) {
        changed = true;
      }
    }

    if (
      isPlainObject(parsedPkg.dependencies) &&
      Object.prototype.hasOwnProperty.call(parsedPkg.dependencies, pluginName)
    ) {
      delete parsedPkg.dependencies[pluginName];
      changed = true;
    }

    if (changed) {
      writeFileAtomic(profilePackageJson, `${JSON.stringify(parsedPkg, null, 2)}\n`);
      updatedPackageJson = true;
    }
  } else if (hasBackup) {
    const backupRaw = fs.readFileSync(backupPath, 'utf8');
    let parsedBackup;
    try {
      parsedBackup = JSON.parse(backupRaw);
    } catch (err) {
      throw new Error(
        `Profile package.json is unreadable and backup ${backupPath} is invalid JSON: ${err.message}`,
      );
    }
    if (!isPlainObject(parsedBackup)) {
      throw new Error(
        `Profile package.json is unreadable and backup ${backupPath} is not a JSON object.`,
      );
    }
    writeFileAtomic(profilePackageJson, backupRaw);
    updatedPackageJson = true;
  } else if (hasPackageJson && parseError) {
    throw new Error(
      `Failed to parse ${profilePackageJson} as valid JSON (${parseError.message}) and no backup exists at ${backupPath}.`,
    );
  }

  // 3. Remove backup after confirming clean removal/restoration.
  let removedBackup = false;
  if (fs.existsSync(backupPath)) {
    fs.rmSync(backupPath, { force: true });
    removedBackup = true;
  }

  return {
    ok: true,
    removedPluginDir,
    updatedPackageJson,
    removedBackup,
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
    if (arg === '--profile-dir' || arg === '--plugin-name') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) {
        throw new Error(`Missing value for ${arg}`);
      }
      i += 1;
      if (arg === '--profile-dir') opts.profileDir = value;
      if (arg === '--plugin-name') opts.pluginName = value;
      continue;
    }
    if (arg.startsWith('--profile-dir=')) {
      const value = arg.slice('--profile-dir='.length);
      if (!value) throw new Error('Missing value for --profile-dir');
      opts.profileDir = value;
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
        'Usage: node scripts/uninstall-dsh.mjs [--profile-dir <path>] [--plugin-name <name>]\n',
      );
      process.exit(0);
    }
    const summary = uninstallFromDshProfile(opts);
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  } catch (err) {
    process.stderr.write(`Error: ${err.message}\n`);
    process.exitCode = 1;
  }
}
