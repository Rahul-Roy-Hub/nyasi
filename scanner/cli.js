#!/usr/bin/env node
// nyasi-scan: maps personal data in a project. No dependencies, no network by default.

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { forUpload, scan, categoryLabel } from './scan.js';

const HELP = `Usage: nyasi-scan [folder] [options]

Finds personal data in database schemas and code, lists the vendors that receive it,
and flags risky code. Runs on your machine and reads no database rows.

  --columns <file>   Also read a CSV of table_name,column_name,data_type
  --sqlite <file>    Also read the schema of a SQLite database
  --name <name>      Name for this project (default: the folder name). Use it when two
                     repositories have folders with the same name.
  --out <file>       Where to save the result (default: nyasi-scan.json)
  --push <url>       Send the map to your dashboard. Needs NYASI_SECRET_KEY.
                     Sends names and file locations, never code or stored values.
  --ci               Exit with code 1 if there are high-severity findings
  --help             Show this help

To export columns from PostgreSQL or MySQL, run this and save the output as CSV:
  select table_name, column_name, data_type from information_schema.columns
  where table_schema not in ('information_schema','pg_catalog','mysql','performance_schema','sys');`;

const tty = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (s) => (tty ? `\u001b[${code}m${s}\u001b[0m` : String(s));
const bold = paint('1'); const dim = paint('2'); const red = paint('31'); const yellow = paint('33'); const green = paint('32');

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      columns: { type: 'string', multiple: true, default: [] },
      sqlite: { type: 'string', multiple: true, default: [] },
      name: { type: 'string' },
      out: { type: 'string', default: 'nyasi-scan.json' },
      push: { type: 'string' },
      ci: { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
  });
  if (values.help) return console.log(HELP);

  const root = resolve(positionals[0] || '.');
  const result = await scan(root, values);
  if (values.name) result.project = values.name;
  writeFileSync(values.out, JSON.stringify(result, null, 2));

  const s = result.summary;
  console.log(`\n${bold('Personal data map')}  ${dim(root)}`);
  console.log(`${s.files} files read. ${s.fields} personal data fields in ${s.tables} of ${s.tablesRead} tables. ${s.vendors} vendors.\n`);
  for (const t of result.tables) {
    console.log(`${bold(t.name)}  ${dim(`${t.file}:${t.line}`)}`);
    const groups = Map.groupBy(t.fields.filter((f) => f.category !== 'link'), (f) => f.category);
    for (const [category, fields] of groups) {
      const names = fields.map((f) => (f.confidence === 'high' ? f.name : `${f.name}?`)).join(', ');
      console.log(`  ${(fields[0].high ? yellow : String)(categoryLabel(category).padEnd(28))} ${names}`);
    }
    if (!groups.size) console.log(dim('  Linked to a person, no direct details'));
  }
  if (!result.tables.length) {
    console.log('No tables with personal data were found. If your schema is not in this folder,\nexport the column list and pass it with --columns. See --help.');
  }
  if (result.vendors.length) {
    console.log(`\n${bold('Vendors that may receive it')}`);
    for (const v of result.vendors) console.log(`  ${v.name.padEnd(22)} ${v.purpose.padEnd(22)} ${dim(`${v.seen[0].file}:${v.seen[0].line}`)}`);
  }
  if (result.findings.length) {
    console.log(`\n${bold('Things to fix')}`);
    for (const f of result.findings) {
      console.log(`  ${(f.severity === 'high' ? red : yellow)(f.severity.padEnd(7))}${f.title}  ${dim(`${f.file}:${f.line}`)}`);
      if (f.evidence) console.log(`         ${dim(f.evidence)}`);
    }
  } else console.log(green('\nNo risky code was found.'));
  if (s.skipped.length) console.log(dim(`\nSkipped ${s.skipped.length} files over 1.5 MB: ${s.skipped.slice(0, 3).join(', ')}${s.skipped.length > 3 ? ', ...' : ''}`));
  console.log(dim(`\nNames marked ? are guesses to confirm. Saved to ${values.out}`));

  if (values.push) {
    const key = process.env.NYASI_SECRET_KEY;
    if (!key) throw new Error('Set NYASI_SECRET_KEY to a secret key from Settings before using --push.');
    const res = await fetch(new URL('/v1/scans', values.push), {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify(forUpload(result)),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`The dashboard refused the scan: ${body.error || res.status}`);
    console.log(green(`Sent to ${new URL(values.push).host}. Review it at ${body.review}`));
  }
  if (values.ci && s.highFindings) process.exitCode = 1;
}

main().catch((err) => {
  console.error(red(err.message));
  process.exitCode = 2;
});
