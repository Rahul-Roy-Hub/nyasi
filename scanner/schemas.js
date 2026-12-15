// Reads table and column names out of the schema formats startups actually use.
// Every parser takes (text, file) and returns operations:
//   { op: 'table',  table, columns: [{ name, type, line }], file, line, format }
//   { op: 'add',    table, columns: [...] }
//   { op: 'drop',   table, column }
//   { op: 'rename', table, from, to }
//   { op: 'dropTable', table }
// Operations are applied in file order so migrations end in the right final state.

const lineAt = (text, index) => {
  let n = 1;
  for (let i = text.indexOf('\n'); i !== -1 && i < index; i = text.indexOf('\n', i + 1)) n++;
  return n;
};

// Replaces comments (and optionally strings) with spaces so offsets stay correct.
function blank(text, { line = [], block = [], strings = false }) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    const lineMark = line.find((m) => text.startsWith(m, i));
    const blockMark = block.find(([open]) => text.startsWith(open, i));
    if (lineMark) {
      while (i < text.length && text[i] !== '\n') { out += ' '; i++; }
    } else if (blockMark) {
      const end = text.indexOf(blockMark[1], i + blockMark[0].length);
      const stop = end === -1 ? text.length : end + blockMark[1].length;
      out += text.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
    } else if (ch === "'" || ch === '"' || ch === '`') {
      let j = i + 1;
      while (j < text.length && text[j] !== ch) j += text[j] === '\\' ? 2 : 1;
      const raw = text.slice(i, j + 1);
      out += strings ? ch + raw.slice(1, -1).replace(/[^\n]/g, ' ') + (raw.length > 1 ? ch : '') : raw;
      i = j + 1;
    } else { out += ch; i++; }
  }
  return out;
}

// Index of the bracket that closes the one at `open`, ignoring brackets in strings.
function closing(text, open) {
  const pairs = { '(': ')', '{': '}', '[': ']' };
  const stack = [];
  for (let i = open; i < text.length; i++) {
    const ch = text[i];
    if (ch === "'" || ch === '"' || ch === '`') {
      i++;
      while (i < text.length && text[i] !== ch) i += text[i] === '\\' ? 2 : 1;
    } else if (pairs[ch]) stack.push(pairs[ch]);
    else if (ch === ')' || ch === '}' || ch === ']') {
      if (stack.pop() !== ch) return -1;
      if (!stack.length) return i;
    }
  }
  return -1;
}

// Splits at top-level commas, keeping each part's offset.
function parts(text, start, end) {
  const out = [];
  let from = start;
  for (let i = start; i < end; i++) {
    const ch = text[i];
    if (ch === "'" || ch === '"' || ch === '`') {
      i++;
      while (i < end && text[i] !== ch) i += text[i] === '\\' ? 2 : 1;
    } else if ('({['.includes(ch)) {
      const c = closing(text, i);
      if (c === -1) break;
      i = c;
    } else if (ch === ',') { out.push([text.slice(from, i), from]); from = i + 1; }
  }
  out.push([text.slice(from, end), from]);
  return out.filter(([s]) => s.trim());
}

const offsetOf = ([s, at]) => at + (s.length - s.trimStart().length);
const unquote = (s) => s.replace(/^["'`[]+|["'`\]]+$/g, '');
const bare = (qualified) => unquote(qualified.split('.').pop().trim());

// ---------------------------------------------------------------- SQL
const IDENT = '(?:"[^"]+"|`[^`]+`|\\[[^\\]]+\\]|[\\w$]+)';
const QNAME = `${IDENT}(?:\\s*\\.\\s*${IDENT})*`;
const NOT_COLUMN = /^(?:constraint|primary|foreign|unique|check|key|index|exclude|like|fulltext|spatial|period)\b/i;

function sqlColumn(part, text) {
  const raw = part[0].trim();
  if (NOT_COLUMN.test(raw)) return null;
  const m = raw.match(new RegExp(`^(${IDENT})\\s+([\\w]+(?:\\s*\\([^)]*\\))?)`));
  return m ? { name: unquote(m[1]), type: m[2], line: lineAt(text, offsetOf(part)) } : null;
}

export function parseSql(source, file) {
  const text = blank(source, { line: ['--', '#'], block: [['/*', '*/']] });
  const ops = [];
  const statement = new RegExp(
    `create\\s+(?:(?:global|local|temp|temporary|unlogged)\\s+)*table\\s+(?:if\\s+not\\s+exists\\s+)?(${QNAME})\\s*\\(` +
    `|alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?(${QNAME})\\s+([^;]+)` +
    `|drop\\s+table\\s+(?:if\\s+exists\\s+)?(${QNAME})`, 'gi');
  for (let m; (m = statement.exec(text));) {
    const at = { file, line: lineAt(text, m.index), format: 'SQL' };
    if (m[1]) {
      const open = statement.lastIndex - 1;
      const close = closing(text, open);
      if (close === -1) continue;
      const columns = parts(text, open + 1, close).map((p) => sqlColumn(p, text)).filter(Boolean);
      ops.push({ op: 'table', table: bare(m[1]), columns, ...at });
      statement.lastIndex = close;
    } else if (m[2]) {
      const table = bare(m[2]);
      const from = m.index + m[0].length - m[3].length;
      for (const part of parts(text, from, from + m[3].length)) {
        const action = part[0].trim();
        let a;
        if ((a = action.match(/^add\s+(?:column\s+)?(?:if\s+not\s+exists\s+)?/i))) {
          const col = sqlColumn([action.slice(a[0].length), offsetOf(part) + a[0].length], text);
          if (col) ops.push({ op: 'add', table, columns: [col], ...at });
        } else if ((a = action.match(new RegExp(`^drop\\s+(?:column\\s+)?(?:if\\s+exists\\s+)?(${IDENT})`, 'i'))) && !/^drop\s+(?:constraint|index|primary|foreign)/i.test(action)) {
          ops.push({ op: 'drop', table, column: unquote(a[1]) });
        } else if ((a = action.match(new RegExp(`^rename\\s+(?:column\\s+)?(${IDENT})\\s+to\\s+(${IDENT})`, 'i')))) {
          ops.push({ op: 'rename', table, from: unquote(a[1]), to: unquote(a[2]) });
        }
      }
    } else ops.push({ op: 'dropTable', table: bare(m[4]) });
  }
  return ops;
}

// ---------------------------------------------------------------- Prisma
export function parsePrisma(source, file) {
  const text = blank(source, { line: ['//'] });
  const models = [...text.matchAll(/^\s*(model|type)\s+(\w+)\s*\{/gm)];
  const names = new Set(models.map((m) => m[2]));
  return models.map((m) => {
    const open = m.index + m[0].length - 1;
    const body = text.slice(open + 1, closing(text, open));
    const columns = [];
    let offset = open + 1;
    for (const row of body.split('\n')) {
      const f = row.match(/^\s*(\w+)\s+(\w+)(\[\])?\??(.*)$/);
      if (f && !names.has(f[2])) {
        const mapped = f[4].match(/@map\(\s*(?:name:\s*)?"([^"]+)"/);
        columns.push({ name: mapped ? mapped[1] : f[1], type: f[2], line: lineAt(text, offset + row.search(/\S/)) });
      }
      offset += row.length + 1;
    }
    const table = body.match(/@@map\(\s*(?:name:\s*)?"([^"]+)"/);
    return { op: 'table', table: table ? table[1] : m[2], columns, file, line: lineAt(text, m.index + m[0].search(/\S/)), format: 'Prisma' };
  });
}

// ---------------------------------------------------------------- Python: Django and SQLAlchemy
export function parsePython(source, file) {
  const ops = [];
  const lines = source.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const head = lines[i].match(/^(\s*)class\s+(\w+)\s*\(([^)]*)\)\s*:/);
    if (!head) continue;
    const indent = head[1].length;
    const columns = [];
    let table = null;
    let django = /models\.Model|AbstractUser|AbstractBaseUser/.test(head[3]);
    let sqlalchemy = false;
    for (let j = i + 1; j < lines.length; j++) {
      const row = lines[j];
      if (row.trim() && row.search(/\S/) <= indent) break;
      let m;
      if ((m = row.match(/^\s*__tablename__\s*=\s*["'](\w+)["']/))) { table = m[1]; sqlalchemy = true; }
      else if ((m = row.match(/^\s*db_table\s*=\s*["']([^"']+)["']/))) table = bare(m[1]);
      else if ((m = row.match(/^\s*(\w+)\s*(?::[^=]+)?=\s*(?:\w+\.)*(Column|mapped_column)\s*\(\s*(?:["'](\w+)["']\s*,\s*)?(?:\w+\.)*(\w+)?/))) {
        sqlalchemy = true;
        columns.push({ name: m[3] || m[1], type: m[4] || '', line: j + 1 });
      } else if ((m = row.match(/^\s*(\w+)\s*=\s*(?:\w+\.)?(\w*Field|ForeignKey|OneToOneField)\s*\(/))) {
        if (m[2] === 'ManyToManyField') continue;
        if (/Field$/.test(m[2]) || django) {
          columns.push({ name: /^(ForeignKey|OneToOneField)$/.test(m[2]) ? `${m[1]}_id` : m[1], type: m[2], line: j + 1 });
        }
      }
    }
    if (/AbstractUser/.test(head[3])) {
      for (const name of ['username', 'first_name', 'last_name', 'email', 'password', 'last_login']) {
        if (!columns.some((c) => c.name === name)) columns.push({ name, type: 'inherited', line: i + 1 });
      }
    }
    // Serializers and forms also have *Field attributes but hold no data.
    if (!django && !sqlalchemy) continue;
    if (columns.length) ops.push({ op: 'table', table: table || head[2], columns, file, line: i + 1, format: sqlalchemy ? 'SQLAlchemy' : 'Django' });
  }
  return ops;
}

// ---------------------------------------------------------------- Ruby on Rails
export function parseRuby(source, file) {
  const ops = [];
  let table = null;
  source.split('\n').forEach((row, i) => {
    let m;
    if ((m = row.match(/^\s*create_table\s*\(?\s*[:"'](\w+)/))) {
      table = { op: 'table', table: m[1], columns: [], file, line: i + 1, format: 'Rails' };
      ops.push(table);
    } else if (table && /^\s*end\b/.test(row)) table = null;
    else if (table && (m = row.match(/^\s*t\.(\w+)\s*\(?\s*[:"'](\w+)/)) && m[1] !== 'index') {
      table.columns.push({ name: /^(references|belongs_to)$/.test(m[1]) ? `${m[2]}_id` : m[2], type: m[1], line: i + 1 });
    } else if ((m = row.match(/^\s*add_column\s*\(?\s*[:"'](\w+)["']?\s*,\s*[:"'](\w+)["']?\s*,\s*:?(\w+)/))) {
      ops.push({ op: 'add', table: m[1], columns: [{ name: m[2], type: m[3], line: i + 1 }], file, line: i + 1, format: 'Rails' });
    } else if ((m = row.match(/^\s*remove_column\s*\(?\s*[:"'](\w+)["']?\s*,\s*[:"'](\w+)/))) {
      ops.push({ op: 'drop', table: m[1], column: m[2] });
    }
  });
  return ops;
}

// ---------------------------------------------------------------- Laravel
export function parsePhp(source, file) {
  const text = blank(source, { line: ['//'], block: [['/*', '*/']] });
  const ops = [];
  for (const m of text.matchAll(/Schema::(create|table)\(\s*['"](\w+)['"]\s*,[^{]*\{/g)) {
    const open = m.index + m[0].length - 1;
    const close = closing(text, open);
    if (close === -1) continue;
    const columns = [];
    for (const c of text.slice(open, close).matchAll(/\$table->(\w+)\(\s*['"](\w+)['"]/g)) {
      if (/^(index|unique|primary|foreign|dropColumn|dropForeign|dropIndex|renameColumn)$/.test(c[1])) continue;
      columns.push({ name: c[2], type: c[1], line: lineAt(text, open + c.index) });
    }
    if (m[1] === 'create' && /\$table->rememberToken\(/.test(text.slice(open, close))) columns.push({ name: 'remember_token', type: 'string', line: lineAt(text, open) });
    ops.push({ op: m[1] === 'create' ? 'table' : 'add', table: m[2], columns, file, line: lineAt(text, m.index), format: 'Laravel' });
  }
  return ops;
}

// ---------------------------------------------------------------- JS and TS: Mongoose, Sequelize, Drizzle, TypeORM
// Walks an object literal. A key whose value has its own `type` is a field;
// any other nested object is a group, so `address: { city: String }` becomes address.city.
function objectFields(text, open, prefix = '', depth = 0) {
  const close = closing(text, open);
  if (close === -1 || depth > 5) return [];
  return parts(text, open + 1, close).flatMap((part) => {
    const at = offsetOf(part);
    const m = part[0].trim().match(/^(["'`]?)([\w$.-]+)\1\s*:\s*([\s\S]+)$/);
    if (!m) return [];
    const name = prefix + m[2];
    const valueAt = at + m[0].length - m[3].length;
    const inner = m[3].startsWith('[') ? valueAt + 1 + (text.slice(valueAt + 1).match(/^\s*/)[0].length) : valueAt;
    if (text[inner] === '{') {
      const end = closing(text, inner);
      const keys = end === -1 ? [] : parts(text, inner + 1, end).map(([s]) => s.trim().match(/^["'`]?([\w$]+)/)?.[1]);
      const typed = parts(text, inner + 1, end === -1 ? inner + 1 : end).find(([s]) => /^\s*["'`]?type["'`]?\s*:/.test(s));
      if (!typed) return keys.length ? objectFields(text, inner, `${name}.`, depth + 1) : [];
      const type = typed[0].replace(/^[^:]*:\s*/, '').trim();
      return [{ name, type: type.slice(0, 40), line: lineAt(text, at) }];
    }
    return [{ name, type: m[3].replace(/\s+/g, ' ').slice(0, 40), line: lineAt(text, at) }];
  });
}

export function parseJs(source, file) {
  if (!/Schema\s*\(|\.define\s*\(|\.init\s*\(|(?:pg|mysql|sqlite)Table\s*\(|@Entity/.test(source)) return [];
  const text = blank(source, { line: ['//'], block: [['/*', '*/']] });
  const ops = [];
  const push = (table, columns, index, format) => {
    if (columns.length) ops.push({ op: 'table', table, columns, file, line: lineAt(text, index), format });
  };

  // Mongoose. Prefer the name given to mongoose.model('User', userSchema).
  const modelNames = new Map([...text.matchAll(/\bmodel\s*(?:<[^>]*>)?\s*\(\s*['"`](\w+)['"`]\s*,\s*(\w+)/g)].map((m) => [m[2], m[1]]));
  for (const m of text.matchAll(/(?:(?:const|let|var)\s+(\w+)\s*(?::[^=]+)?=\s*)?new\s+(?:mongoose\.)?Schema\s*(?:<[^>]*>)?\s*\(\s*\{/g)) {
    const open = m.index + m[0].length - 1;
    const variable = m[1] || '';
    push(modelNames.get(variable) || variable.replace(/Schema$/i, '') || 'document', objectFields(text, open), m.index, 'Mongoose');
  }
  // Sequelize
  for (const m of text.matchAll(/\.define\s*\(\s*['"`](\w+)['"`]\s*,\s*\{|\b(\w+)\.init\s*\(\s*\{/g)) {
    const open = m.index + m[0].length - 1;
    const body = text.slice(open, closing(text, open));
    if (/DataTypes?\.|Sequelize\./.test(body)) push(m[1] || m[2], objectFields(text, open), m.index, 'Sequelize');
  }
  // Drizzle: the string passed to the column builder is the real column name.
  for (const m of text.matchAll(/\b(?:pg|mysql|sqlite)Table\s*\(\s*['"`](\w+)['"`]\s*,\s*\{/g)) {
    const open = m.index + m[0].length - 1;
    const close = closing(text, open);
    if (close === -1) continue;
    const columns = parts(text, open + 1, close).flatMap((part) => {
      const c = part[0].trim().match(/^["']?(\w+)["']?\s*:\s*(\w+)\s*\(\s*(?:['"`]([\w]+)['"`])?/);
      return c ? [{ name: c[3] || c[1], type: c[2], line: lineAt(text, offsetOf(part)) }] : [];
    });
    push(m[1], columns, m.index, 'Drizzle');
  }
  // TypeORM
  for (const m of text.matchAll(/@Entity\s*\(([^)]*)\)\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+(\w+)[^{]*\{/g)) {
    const open = m.index + m[0].length - 1;
    const close = closing(text, open);
    if (close === -1) continue;
    const body = text.slice(open, close);
    const columns = [...body.matchAll(/@((?:PrimaryGenerated|Primary|CreateDate|UpdateDate|DeleteDate)?Column)\s*\(/g)].flatMap((c) => {
      const end = closing(body, c.index + c[0].length - 1);
      const f = body.slice(end + 1).match(/^\s*(?:@\w+\([^)]*\)\s*)*(?:(?:public|private|protected|readonly)\s+)*(\w+)[!?]?\s*:\s*([\w[\]| ]+)/);
      const named = body.slice(c.index, end).match(/name\s*:\s*['"`](\w+)['"`]/);
      return f ? [{ name: named ? named[1] : f[1], type: f[2].trim(), line: lineAt(text, open + end + 1 + f[0].length - 1) }] : [];
    });
    const named = m[1].match(/['"`](\w+)['"`]/);
    push(named ? named[1] : m[2], columns, m.index, 'TypeORM');
  }
  return ops;
}

// ---------------------------------------------------------------- Exported column list
// A CSV or TSV from information_schema.columns, for people who would rather not
// point the scanner at migrations. Needs table_name and column_name headers.
export function parseColumnsCsv(source, file) {
  const rows = source.replace(/^﻿/, '').split(/\r?\n/).filter((r) => r.trim());
  if (!rows.length) return [];
  const sep = rows[0].includes('\t') ? '\t' : rows[0].includes('|') ? '|' : ',';
  const cells = (row) => row.split(sep).map((c) => unquote(c.trim()));
  const head = cells(rows[0]).map((h) => h.toLowerCase());
  const at = (n) => head.indexOf(n);
  if (at('table_name') < 0 || at('column_name') < 0) {
    throw new Error(`${file}: the first row needs table_name and column_name headings.`);
  }
  const tables = new Map();
  rows.slice(1).forEach((row, i) => {
    const c = cells(row);
    const table = c[at('table_name')];
    const name = c[at('column_name')];
    if (!table || !name || /^-+$/.test(table)) return;
    if (!tables.has(table)) tables.set(table, { op: 'table', table, columns: [], file, line: i + 2, format: 'Database export' });
    tables.get(table).columns.push({ name, type: at('data_type') >= 0 ? c[at('data_type')] || '' : '', line: i + 2 });
  });
  return [...tables.values()];
}

/** Applies operations in order and returns the final tables. */
export function buildTables(ops) {
  const tables = new Map();
  const key = (t) => t.toLowerCase();
  for (const o of ops) {
    const existing = tables.get(key(o.table));
    if (o.op === 'table' || o.op === 'add') {
      const target = existing || { name: o.table, file: o.file, line: o.line, format: o.format, columns: [] };
      tables.set(key(o.table), target);
      for (const c of o.columns) {
        if (!target.columns.some((x) => x.name.toLowerCase() === c.name.toLowerCase())) target.columns.push({ ...c, file: o.file });
      }
    } else if (o.op === 'dropTable') tables.delete(key(o.table));
    else if (existing && o.op === 'drop') {
      existing.columns = existing.columns.filter((c) => c.name.toLowerCase() !== o.column.toLowerCase());
    } else if (existing && o.op === 'rename') {
      const c = existing.columns.find((x) => x.name.toLowerCase() === o.from.toLowerCase());
      if (c) c.name = o.to;
    }
  }
  return [...tables.values()];
}
