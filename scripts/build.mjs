import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export const MODULE_ORDER = [
  'src/core/config.js',
  'src/core/view-guard.js',
  'src/theme/palettes.js',
  'src/engines/home-stage.js',
  'src/engines/ripple-matrix.js',
  'src/engines/prism-rim.js',
  'src/engines/horizon-aurora.js',
  'src/engines/context-vial.js',
  'src/engines/crystal-slider.js',
  'src/engines/whale-companions.js',
  'src/ui/settings-panel.js',
  'src/client-entry.js',
];

function normalizePosix(p) {
  return p.split(path.sep).join('/');
}

function resolveModuleId(fromModuleId, specifier) {
  if (!specifier.startsWith('.')) {
    return specifier;
  }
  const fromDir = path.posix.dirname(fromModuleId);
  const resolved = path.posix.normalize(path.posix.join(fromDir, specifier));
  return resolved;
}

function isIdentStart(ch) {
  return (
    (ch >= 'a' && ch <= 'z') ||
    (ch >= 'A' && ch <= 'Z') ||
    ch === '_' ||
    ch === '$'
  );
}

function isIdentPart(ch) {
  return isIdentStart(ch) || (ch >= '0' && ch <= '9');
}

function skipString(src, i, quote) {
  i += 1;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === quote) {
      return i + 1;
    }
    i += 1;
  }
  return i;
}

function skipTemplateLiteral(src, i) {
  i += 1; // skip opening `
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '`') {
      return i + 1;
    }
    if (ch === '$' && src[i + 1] === '{') {
      i += 2;
      let depth = 1;
      while (i < src.length && depth > 0) {
        const c = src[i];
        if (c === "'" || c === '"') {
          i = skipString(src, i, c);
        } else if (c === '`') {
          i = skipTemplateLiteral(src, i);
        } else if (c === '/' && src[i + 1] === '/') {
          while (i < src.length && src[i] !== '\n') i += 1;
        } else if (c === '/' && src[i + 1] === '*') {
          i += 2;
          while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i += 1;
          i = Math.min(src.length, i + 2);
        } else if (c === '{') {
          depth += 1;
          i += 1;
        } else if (c === '}') {
          depth -= 1;
          i += 1;
        } else {
          i += 1;
        }
      }
      continue;
    }
    i += 1;
  }
  return i;
}

function skipWhitespaceAndComments(src, i) {
  while (i < src.length) {
    const ch = src[i];
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      i += 1;
    } else if (ch === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i += 1;
    } else if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i += 1;
      i = Math.min(src.length, i + 2);
    } else {
      break;
    }
  }
  return i;
}

function readWord(src, i) {
  let end = i;
  while (end < src.length && isIdentPart(src[end])) end += 1;
  return { word: src.slice(i, end), end };
}

function parseNamedBindings(blockText) {
  const cleaned = blockText
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .trim();
  if (!cleaned) return [];
  return cleaned
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((entry) => {
      const m = /^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/.exec(entry);
      if (!m) {
        throw new Error(`Unsupported named import/export binding: "${entry}"`);
      }
      return { original: m[1], alias: m[2] ?? m[1] };
    });
}

function transformImportStatement(stmt, moduleId) {
  const stripped = stmt.replace(/;$/, '').trim();

  // Side-effect import: import './foo.js'
  let m = /^import\s+(['"])([^'"]+)\1$/.exec(stripped);
  if (m) {
    const depId = resolveModuleId(moduleId, m[2]);
    return `__require(${JSON.stringify(depId)});`;
  }

  // Namespace import: import * as ns from './foo.js'
  m = /^import\s+\*\s+as\s+([A-Za-z_$][\w$]*)\s+from\s+(['"])([^'"]+)\2$/.exec(stripped);
  if (m) {
    const depId = resolveModuleId(moduleId, m[3]);
    return `const ${m[1]} = __require(${JSON.stringify(depId)});`;
  }

  // Named import: import { a, b as c } from './foo.js'
  m = /^import\s+\{([\s\S]*?)\}\s+from\s+(['"])([^'"]+)\2$/.exec(stripped);
  if (m) {
    const bindings = parseNamedBindings(m[1]);
    const depId = resolveModuleId(moduleId, m[3]);
    const destruct = bindings
      .map((b) => (b.original === b.alias ? b.original : `${b.original}: ${b.alias}`))
      .join(', ');
    return `const { ${destruct} } = __require(${JSON.stringify(depId)});`;
  }

  // Default + Named import: import def, { a, b } from './foo.js'
  m = /^import\s+([A-Za-z_$][\w$]*)\s*,\s*\{([\s\S]*?)\}\s+from\s+(['"])([^'"]+)\3$/.exec(stripped);
  if (m) {
    const bindings = parseNamedBindings(m[2]);
    const depId = resolveModuleId(moduleId, m[4]);
    const tmp = `__imp_${Math.random().toString(36).slice(2, 8)}`;
    const destruct = bindings
      .map((b) => (b.original === b.alias ? b.original : `${b.original}: ${b.alias}`))
      .join(', ');
    return `const ${tmp} = __require(${JSON.stringify(depId)}); const ${m[1]} = ${tmp}.default; const { ${destruct} } = ${tmp};`;
  }

  // Default import: import def from './foo.js'
  m = /^import\s+([A-Za-z_$][\w$]*)\s+from\s+(['"])([^'"]+)\2$/.exec(stripped);
  if (m) {
    const depId = resolveModuleId(moduleId, m[3]);
    return `const ${m[1]} = __require(${JSON.stringify(depId)}).default;`;
  }

  throw new Error(`Unsupported import statement in ${moduleId}: ${stripped}`);
}

export function transformModuleSource(src, moduleId) {
  const out = [];
  const exportPairs = [];
  let i = 0;
  let braceDepth = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  let atStatementStart = true;

  while (i < src.length) {
    const ch = src[i];

    // Comments
    if (ch === '/' && src[i + 1] === '/') {
      const start = i;
      while (i < src.length && src[i] !== '\n') i += 1;
      out.push(src.slice(start, i));
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      const start = i;
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i += 1;
      i = Math.min(src.length, i + 2);
      out.push(src.slice(start, i));
      continue;
    }

    // Strings & template literals
    if (ch === "'" || ch === '"') {
      const end = skipString(src, i, ch);
      out.push(src.slice(i, end));
      i = end;
      atStatementStart = false;
      continue;
    }
    if (ch === '`') {
      const end = skipTemplateLiteral(src, i);
      out.push(src.slice(i, end));
      i = end;
      atStatementStart = false;
      continue;
    }

    // Top-level ESM import / export statements
    if (
      braceDepth === 0 &&
      parenDepth === 0 &&
      bracketDepth === 0 &&
      atStatementStart &&
      isIdentStart(ch)
    ) {
      const { word, end: wordEnd } = readWord(src, i);

      if (word === 'import') {
        const after = skipWhitespaceAndComments(src, wordEnd);
        const nextCh = src[after];
        if (nextCh !== '(' && nextCh !== '.') {
          // Scan to end of import statement (closing quote of module specifier + optional ;)
          let j = after;
          let foundSpecifier = false;
          while (j < src.length) {
            const c = src[j];
            if (c === "'" || c === '"') {
              j = skipString(src, j, c);
              foundSpecifier = true;
              break;
            }
            if (c === '/' && src[j + 1] === '/') {
              while (j < src.length && src[j] !== '\n') j += 1;
              continue;
            }
            if (c === '/' && src[j + 1] === '*') {
              j += 2;
              while (j < src.length && !(src[j] === '*' && src[j + 1] === '/')) j += 1;
              j = Math.min(src.length, j + 2);
              continue;
            }
            j += 1;
          }
          if (!foundSpecifier) {
            throw new Error(`Unterminated import statement in ${moduleId}`);
          }
          const afterQuote = skipWhitespaceAndComments(src, j);
          const stmtEnd = src[afterQuote] === ';' ? afterQuote + 1 : j;
          const stmt = src.slice(i, stmtEnd);
          out.push(transformImportStatement(stmt, moduleId));
          i = stmtEnd;
          atStatementStart = true;
          continue;
        }
      }

      if (word === 'export') {
        const after = skipWhitespaceAndComments(src, wordEnd);
        const nextCh = src[after];

        // export { a, b as c } [from '...'];
        if (nextCh === '{') {
          let j = after + 1;
          while (j < src.length && src[j] !== '}') j += 1;
          const block = src.slice(after + 1, j);
          j += 1; // skip '}'
          const afterBrace = skipWhitespaceAndComments(src, j);
          const maybeFrom = readWord(src, afterBrace);

          if (maybeFrom.word === 'from') {
            const qPos = skipWhitespaceAndComments(src, maybeFrom.end);
            const qEnd = skipString(src, qPos, src[qPos]);
            const spec = src.slice(qPos + 1, qEnd - 1);
            const depId = resolveModuleId(moduleId, spec);
            const bindings = parseNamedBindings(block);
            const afterSpec = skipWhitespaceAndComments(src, qEnd);
            const stmtEnd = src[afterSpec] === ';' ? afterSpec + 1 : qEnd;
            const tmp = `__reexp_${Math.random().toString(36).slice(2, 8)}`;
            const assigns = bindings
              .map((b) => `__exports[${JSON.stringify(b.alias)}] = ${tmp}[${JSON.stringify(b.original)}];`)
              .join(' ');
            out.push(`const ${tmp} = __require(${JSON.stringify(depId)}); ${assigns}`);
            i = stmtEnd;
            atStatementStart = true;
            continue;
          }

          const bindings = parseNamedBindings(block);
          for (const b of bindings) {
            exportPairs.push({ exported: b.alias, local: b.original });
          }
          const stmtEnd = src[afterBrace] === ';' ? afterBrace + 1 : j;
          i = stmtEnd;
          atStatementStart = true;
          continue;
        }

        const { word: kw, end: kwEnd } = readWord(src, after);
        if (kw === 'default') {
          out.push('__exports.default = ');
          i = skipWhitespaceAndComments(src, kwEnd);
          atStatementStart = false;
          continue;
        }

        if (kw === 'const' || kw === 'let' || kw === 'var' || kw === 'function' || kw === 'class') {
          const namePos = skipWhitespaceAndComments(src, kwEnd);
          const { word: declName } = readWord(src, namePos);
          if (!declName) {
            throw new Error(`Unsupported export declaration in ${moduleId} near: ${src.slice(i, i + 40)}`);
          }
          exportPairs.push({ exported: declName, local: declName });
          // Emit from `kw` onwards (stripping `export `)
          i = after;
          atStatementStart = false;
          continue;
        }

        if (kw === 'async') {
          const fnPos = skipWhitespaceAndComments(src, kwEnd);
          const { word: fnKw, end: fnKwEnd } = readWord(src, fnPos);
          if (fnKw === 'function') {
            const namePos = skipWhitespaceAndComments(src, fnKwEnd);
            const { word: declName } = readWord(src, namePos);
            if (!declName) {
              throw new Error(`Unsupported export async function in ${moduleId}`);
            }
            exportPairs.push({ exported: declName, local: declName });
            i = after;
            atStatementStart = false;
            continue;
          }
        }

        throw new Error(`Unsupported export syntax in ${moduleId} near: ${src.slice(i, i + 40)}`);
      }
    }

    // Track nesting depths
    if (ch === '{') braceDepth += 1;
    else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    else if (ch === '(') parenDepth += 1;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '[') bracketDepth += 1;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);

    if (ch === '\n' || ch === ';') {
      atStatementStart = true;
    } else if (ch !== ' ' && ch !== '\t' && ch !== '\r') {
      atStatementStart = false;
    }

    out.push(ch);
    i += 1;
  }

  let body = out.join('');
  if (exportPairs.length > 0) {
    const getters = exportPairs
      .map(
        ({ exported, local }) =>
          `  Object.defineProperty(__exports, ${JSON.stringify(exported)}, { enumerable: true, get: () => ${local} });`,
      )
      .join('\n');
    body += `\n${getters}\n`;
  }

  return body;
}

export function buildClientBundle({ rootDir = ROOT_DIR, verify = true } = {}) {
  const sections = [];

  for (const relPath of MODULE_ORDER) {
    const absPath = path.resolve(rootDir, relPath);
    const raw = fs.readFileSync(absPath, 'utf8');
    const transformed = transformModuleSource(raw, normalizePosix(relPath));
    sections.push(
      `  __modules[${JSON.stringify(normalizePosix(relPath))}] = function (__exports, __require) {\n${transformed}\n  };`,
    );
  }

  const bundle = `/* dsh-obsidian-prism client bundle — generated by scripts/build.mjs */
(function () {
  'use strict';

  const __modules = Object.create(null);
  const __cache = Object.create(null);

  function __require(id) {
    if (__cache[id]) return __cache[id].exports;
    const factory = __modules[id];
    if (!factory) {
      throw new Error('[dsh-obsidian-prism] Unknown bundled module: ' + id);
    }
    const mod = { exports: {} };
    __cache[id] = mod;
    factory(mod.exports, __require);
    return mod.exports;
  }

${sections.join('\n\n')}

  __require('src/client-entry.js');
})();
`;

  const outPath = path.resolve(rootDir, 'lib/client.js');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, bundle, 'utf8');

  if (verify) {
    execFileSync(process.execPath, ['--check', outPath], { stdio: 'pipe' });
  }

  const bytes = Buffer.byteLength(bundle, 'utf8');
  return {
    outPath,
    bytes,
    kb: Number((bytes / 1024).toFixed(2)),
    modules: MODULE_ORDER.length,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const res = buildClientBundle();
  console.log(
    `[dsh-obsidian-prism] Built ${path.relative(ROOT_DIR, res.outPath)} (${res.kb} KB, ${res.modules} modules) — syntax check passed.`,
  );
}
