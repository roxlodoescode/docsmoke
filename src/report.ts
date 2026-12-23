import path from 'node:path';
import type { Result } from './types.js';

const colorOn = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
const paint = (code: string, text: string): string =>
  colorOn ? `\x1b[${code}m${text}\x1b[0m` : text;
const green = (s: string): string => paint('32', s);
const red = (s: string): string => paint('31', s);
const dim = (s: string): string => paint('2', s);
const bold = (s: string): string => paint('1', s);

export function displayPath(file: string): string {
  const rel = path.relative(process.cwd(), file);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : file;
}

function outputLines(label: string, text: string): string[] {
  const rows = text.replace(/\r\n/g, '\n').replace(/\n+$/, '').split('\n');
  const shown = rows.slice(0, 20);
  const out = [dim(`      ${label}:`), ...shown.map((l) => `        ${l}`)];
  if (rows.length > shown.length) out.push(dim(`        ... ${rows.length - shown.length} more lines`));
  return out;
}

export function renderReport(results: Result[], verbose: boolean): string {
  const out: string[] = [];
  const byFile = new Map<string, Result[]>();
  for (const r of results) {
    const key = displayPath(r.example.file);
    const list = byFile.get(key) ?? [];
    list.push(r);
    byFile.set(key, list);
  }

  let pass = 0;
  let fail = 0;
  let skip = 0;

  for (const [file, list] of byFile) {
    out.push(bold(file));
    for (const r of list) {
      const ex = r.example;
      const label = `line ${ex.line}  [${ex.lang || 'text'}]`;
      const secs = dim(`(${(r.ms / 1000).toFixed(2)}s)`);
      if (r.status === 'pass') {
        pass++;
        out.push(`  ${green('✓')} ${label}  ${secs}`);
      } else if (r.status === 'skip') {
        skip++;
        out.push(`  ${dim('-')} ${label}  skipped: ${r.reason}`);
      } else {
        fail++;
        out.push(`  ${red('✗')} ${label}  ${red(r.reason ?? 'failed')}  ${secs}`);
        if (r.reason === 'output does not match' && ex.expect !== null) {
          out.push(...outputLines('expected', ex.expect));
          out.push(...outputLines('actual', r.stdout ?? ''));
        }
        if (verbose) {
          if (r.stdout?.trim()) out.push(...outputLines('stdout', r.stdout));
          if (r.stderr?.trim()) out.push(...outputLines('stderr', r.stderr));
        }
      }
    }
    out.push('');
  }

  out.push(
    `${green(`${pass} passed`)}, ${fail > 0 ? red(`${fail} failed`) : '0 failed'}, ${skip} skipped`,
  );
  return out.join('\n');
}

export function renderJson(results: Result[]): string {
  const passed = results.filter((r) => r.status === 'pass').length;
  const failed = results.filter((r) => r.status === 'fail').length;
  const skipped = results.filter((r) => r.status === 'skip').length;
  const payload = {
    passed,
    failed,
    skipped,
    results: results.map((r) => ({
      file: displayPath(r.example.file),
      line: r.example.line,
      lang: r.example.lang || null,
      status: r.status,
      ms: r.ms,
      reason: r.reason ?? null,
      expected: r.example.expect,
      actual: r.status === 'fail' ? (r.stdout ?? '') : undefined,
    })),
  };
  return JSON.stringify(payload, null, 2);
}
