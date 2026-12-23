#!/usr/bin/env node
import { existsSync, globSync, readFileSync, statSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseMarkdown } from './parse.js';
import { runExample } from './run.js';
import { renderJson, renderReport } from './report.js';
import type { Result } from './types.js';

const VERSION = (
  JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
    version: string;
  }
).version;

const HELP = `docsmoke ${VERSION}
Smoke-test the code examples in your Markdown docs.

Usage:
  docsmoke [options] [files or globs...]

  With no files, docsmoke checks README.md.
  Directories are expanded to all Markdown files inside.

Options:
  --timeout <ms>   Kill a block after this many ms (default: 30000)
  --json           Print results as JSON
  --verbose        Show stdout and stderr for failed blocks
  --keep           Keep temporary folders for debugging
  -h, --help       Show this help
  -V, --version    Show the version
`;

function fail(message: string): never {
  console.error(`docsmoke: ${message}`);
  process.exit(2);
}

const IGNORED = /(^|[\\/])(node_modules|\.git)([\\/]|$)/;

function expandInputs(inputs: string[]): string[] {
  const files: string[] = [];
  const seen = new Set<string>();
  const add = (file: string): void => {
    const abs = path.resolve(file);
    if (!seen.has(abs)) {
      seen.add(abs);
      files.push(abs);
    }
  };

  for (const input of inputs) {
    if (existsSync(input)) {
      if (statSync(input).isDirectory()) {
        const pattern = path.join(input, '**/*.md').replaceAll('\\', '/');
        for (const m of globSync(pattern).filter((p) => !IGNORED.test(p)).sort()) add(m);
      } else {
        add(input);
      }
    } else if (/[*?[\]{}]/.test(input)) {
      const matches = globSync(input).filter((p) => !IGNORED.test(p)).sort();
      if (matches.length === 0) fail(`no files match: ${input}`);
      for (const m of matches) add(m);
    } else {
      fail(`file not found: ${input}`);
    }
  }
  return files;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  let json = false;
  let verbose = false;
  let keep = false;
  let timeoutMs = 30_000;
  const inputs: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      process.stdout.write(HELP);
      return;
    }
    if (arg === '-V' || arg === '--version') {
      console.log(VERSION);
      return;
    }
    if (arg === '--json') {
      json = true;
      continue;
    }
    if (arg === '--verbose') {
      verbose = true;
      continue;
    }
    if (arg === '--keep') {
      keep = true;
      continue;
    }
    if (arg === '--timeout') {
      const raw = argv[++i];
      const value = Number(raw);
      if (!raw || !Number.isFinite(value) || value <= 0) {
        fail('--timeout needs a positive number of milliseconds');
      }
      timeoutMs = value;
      continue;
    }
    if (arg.startsWith('-') && arg.length > 1) fail(`unknown option "${arg}"`);
    inputs.push(arg);
  }

  if (inputs.length === 0) inputs.push('README.md');
  const files = expandInputs(inputs);
  if (files.length === 0) fail('no Markdown files found');

  const results: Result[] = [];

  for (const file of files) {
    const text = await readFile(file, 'utf8');
    const examples = parseMarkdown(file, text);
    if (examples.length === 0) continue;

    const workDir = await mkdtemp(path.join(tmpdir(), 'docsmoke-'));
    try {
      for (let i = 0; i < examples.length; i++) {
        results.push(await runExample(examples[i], i, workDir, timeoutMs));
      }
    } finally {
      if (keep) {
        console.error(`docsmoke: kept ${workDir}`);
      } else {
        await rm(workDir, { recursive: true, force: true });
      }
    }
  }

  if (json) {
    process.stdout.write(renderJson(results) + '\n');
  } else if (results.length === 0) {
    console.log('No runnable examples found. Add a <!-- docsmoke run --> comment above a code block.');
  } else {
    process.stdout.write(renderReport(results, verbose) + '\n');
  }

  process.exitCode = results.some((r) => r.status === 'fail') ? 1 : 0;
}

main().catch((err: unknown) => {
  console.error(`docsmoke: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(2);
});
