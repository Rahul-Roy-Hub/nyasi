// Walks a project folder and returns a plain object describing the personal data in it.
// Runs entirely on this machine. Nothing is sent anywhere unless cli.js is told to push.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join, relative, sep } from 'node:path';
import { CATEGORIES, classify, isPersonTable, personKey } from './classify.js';
import { buildTables, parseColumnsCsv, parseJs, parsePhp, parsePrisma, parsePython, parseRuby, parseSql } from './schemas.js';
import { CHECKS, checkCode } from './checks.js';
import { vendorForPackage, vendorsInLine } from './vendors.js';

export const SCAN_VERSION = 1;

const SKIP_DIRS = new Set(['node_modules', '.git', '.hg', '.svn', 'dist', 'build', 'out', 'target', 'vendor', '.next', '.nuxt',
  '.svelte-kit', '.turbo', '.cache', 'coverage', '__pycache__', 'venv', '.venv', 'env', 'site-packages', 'Pods', '.gradle',
  '.idea', '.vscode', '.dart_tool', 'tmp', 'log', 'logs', '.terraform']);
const SKIP_FILES = /(?:\.min\.(?:js|css)|\.map|package-lock\.json|yarn\.lock|pnpm-lock\.yaml|poetry\.lock|Gemfile\.lock|composer\.lock|go\.sum|nyasi-scan\.(?:json|html))$/;
const CODE = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts', '.vue', '.svelte', '.py', '.rb', '.php', '.java', '.kt',
  '.kts', '.swift', '.dart', '.go', '.cs', '.html', '.htm', '.ejs', '.hbs', '.erb', '.twig', '.liquid', '.astro', '.prisma', '.sql', '.gradle']);
const MARKUP = new Set(['.html', '.htm', '.ejs', '.hbs', '.erb', '.twig', '.liquid', '.astro', '.vue', '.svelte', '.php', '.jsx', '.tsx', '.js', '.ts']);
const DATA = new Set(['.csv', '.tsv', '.json', '.sql', '.yml', '.yaml', '.txt']);
const JS = new Set(['.js', '.mjs', '.cjs', '.ts', '.mts', '.cts', '.jsx', '.tsx']);
const MAX_BYTES = 1_500_000;

function* walk(dir) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))) {
    const path = join(dir, e.name);
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) yield* walk(path); }
    else if (e.isFile() && !SKIP_FILES.test(e.name)) yield path;
  }
}

// Dependency names from whichever manifest this is.
function dependencies(name, text) {
  const list = (pattern) => [...text.matchAll(pattern)].map((m) => [m[1], text.slice(0, m.index).split('\n').length]);
  if (name === 'package.json') {
    try {
      const json = JSON.parse(text);
      return Object.keys({ ...json.dependencies, ...json.devDependencies, ...json.optionalDependencies })
        .map((d) => [d, Math.max(1, text.slice(0, text.indexOf(`"${d}"`)).split('\n').length)]);
    } catch { return []; }
  }
  if (/^requirements.*\.txt$/.test(name)) return list(/^\s*([A-Za-z][\w.-]*)/gm);
  if (name === 'pyproject.toml' || name === 'Pipfile') return list(/^\s*["']?([A-Za-z][\w-]*)["']?\s*(?:=|[<>~!]=|\[|,|["'])/gm);
  if (name === 'Gemfile') return list(/^\s*gem\s+["']([\w-]+)/gm);
  if (name === 'composer.json') return list(/"([\w-]+\/[\w-]+)"\s*:/g).flatMap(([d, l]) => [[d.split('/')[0], l], [d.split('/')[1], l]]);
  if (name === 'pubspec.yaml') return list(/^\s{2}([a-z][\w]*)\s*:/gm);
  if (name === 'Podfile') return list(/^\s*pod\s+["']([\w-]+)/gm);
  if (/^build\.gradle(?:\.kts)?$/.test(name)) return list(/(?:implementation|api)\s*\(?\s*["'][\w.-]+:([\w-]+)/g);
  return [];
}

// Reads table names and columns from a SQLite file. Opens read-only and runs only
// schema queries, so no rows are read.
async function sqliteOps(path) {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return db.prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%'").all().map(({ name }) => ({
      op: 'table', table: name, file: basename(path), line: 1, format: 'SQLite file',
      columns: db.prepare('select name, type from pragma_table_info(?)').all(name).map((c) => ({ ...c, line: 1 })),
    }));
  } finally { db.close(); }
}

export async function scan(root, { columns = [], sqlite = [] } = {}) {
  if (!statSync(root).isDirectory()) throw new Error(`${root} is not a folder.`);
  const ops = [];
  const vendors = new Map();
  const findings = [];
  const skipped = [];
  let files = 0;

  const seeVendor = (vendor, file, line, via) => {
    if (!vendors.has(vendor.id)) vendors.set(vendor.id, { id: vendor.id, name: vendor.name, purpose: vendor.purpose, home: vendor.home, seen: [] });
    const { seen } = vendors.get(vendor.id);
    if (seen.length < 5 && !seen.some((s) => s.file === file)) seen.push({ file, line, via });
  };

  for (const path of walk(root)) {
    const ext = extname(path).toLowerCase();
    const name = basename(path);
    const file = relative(root, path).split(sep).join('/');
    const manifest = /^(?:package\.json|requirements.*\.txt|pyproject\.toml|Pipfile|Gemfile|composer\.json|pubspec\.yaml|Podfile|build\.gradle(?:\.kts)?)$/.test(name);
    if (!CODE.has(ext) && !DATA.has(ext) && !manifest) continue;
    if (statSync(path).size > MAX_BYTES) { skipped.push(file); continue; }
    const text = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
    if (text.includes('\u0000')) continue;
    files++;

    if (manifest) {
      for (const [dep, line] of dependencies(name, text)) {
        const vendor = vendorForPackage(dep);
        if (vendor) seeVendor(vendor, file, line, `package ${dep}`);
      }
      continue;
    }
    if (ext === '.sql') ops.push(...parseSql(text, file));
    else if (ext === '.prisma') ops.push(...parsePrisma(text, file));
    else if (ext === '.py') ops.push(...parsePython(text, file));
    else if (ext === '.rb') ops.push(...parseRuby(text, file));
    else if (ext === '.php') ops.push(...parsePhp(text, file));
    else if (JS.has(ext)) ops.push(...parseJs(text, file));

    if (CODE.has(ext)) {
      text.split('\n').forEach((line, i) => {
        if (line.length < 2000 && line.includes('//')) for (const vendor of vendorsInLine(line)) seeVendor(vendor, file, i + 1, 'address in code');
      });
    }
    for (const f of checkCode(text, { markup: MARKUP.has(ext), data: DATA.has(ext) })) findings.push({ ...f, file });
  }

  for (const path of columns) ops.push(...parseColumnsCsv(readFileSync(path, 'utf8'), basename(path)));
  for (const path of sqlite) ops.push(...await sqliteOps(path));

  const all = buildTables(ops);
  const tables = [];
  for (const t of all) {
    const fields = t.columns.flatMap((c) => {
      const hit = classify(c.name.split('.').pop(), c.name.includes('.') ? `${t.name}_${c.name.split('.')[0]}` : t.name, c.type);
      return hit ? [{ name: c.name, type: c.type, file: c.file, line: c.line, ...hit }] : [];
    });
    // A table that only links to a person (orders.user_id) still holds data about them.
    const real = fields.filter((f) => f.category !== 'link' && f.confidence !== 'low');
    if (!fields.length || (!real.length && !fields.some((f) => f.category === 'link' && /^(?:user|customer|client|member|employee|patient|student|buyer|lead|subscriber)/i.test(f.name)))) {
      if (!isPersonTable(t.name)) continue;
    }
    if (!fields.length) continue;
    tables.push({ name: t.name, file: t.file, line: t.line, format: t.format, key: personKey(t.name, t.columns), columns: t.columns.length, fields });

    for (const f of fields) {
      const needsProtection = f.category === 'government_id' || f.label === 'Card details' || f.label === 'Bank account';
      const textual = !/^(?:bytea|blob|binary|varbinary|bytes|buffer|encrypted)/i.test(f.type || '');
      if (needsProtection && f.confidence === 'high' && !f.protectedName && textual && !/(?:url|holder|name)$/i.test(f.name)) {
        findings.push({ check: 'plain-id-column', file: f.file, line: f.line, evidence: `${t.name}.${f.name} (${f.type || 'unknown type'})` });
      }
    }
  }

  const rank = { high: 0, medium: 1, low: 2 };
  const fullFindings = findings
    .map((f) => ({ ...f, ...CHECKS[f.check] }))
    .sort((a, b) => rank[a.severity] - rank[b.severity] || a.file.localeCompare(b.file) || a.line - b.line);
  const everyField = tables.flatMap((t) => t.fields);
  return {
    kind: 'nyasi-scan',
    version: SCAN_VERSION,
    scannedAt: new Date().toISOString(),
    project: basename(root) || 'project',
    summary: {
      files,
      tablesRead: all.length,
      tables: tables.length,
      fields: everyField.filter((f) => f.category !== 'link').length,
      highHarm: everyField.filter((f) => f.high).length,
      vendors: vendors.size,
      findings: fullFindings.length,
      highFindings: fullFindings.filter((f) => f.severity === 'high').length,
      childSignals: everyField.filter((f) => f.label === 'Child flag or school' || f.label === 'Parent or guardian').length,
      skipped,
    },
    tables,
    vendors: [...vendors.values()],
    findings: fullFindings,
  };
}

/** What is sent to the dashboard: names and locations, never code or values. */
export function forUpload(result) {
  return { ...result, findings: result.findings.map(({ evidence, ...f }) => (f.check === 'plain-id-column' || f.check === 'contacts-in-repo' || f.check === 'tracker-before-consent' ? { ...f, evidence } : f)) };
}

export const categoryLabel = (id) => CATEGORIES[id]?.label || id;
