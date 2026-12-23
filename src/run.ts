import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Example, Result } from './types.js';

interface Runner {
  ext: string;
  cmd: string;
}

function defaultRunner(lang: string, code: string): Runner | null {
  switch (lang) {
    case 'sh':
    case 'bash':
    case 'shell':
    case 'zsh':
      return { ext: 'sh', cmd: 'bash {file}' };
    case 'js':
    case 'javascript':
    case 'mjs':
    case 'cjs':
      return /\b(?:import|export)\b/.test(code)
        ? { ext: 'mjs', cmd: 'node {file}' }
        : { ext: 'js', cmd: 'node {file}' };
    case 'ts':
    case 'typescript':
      return { ext: 'ts', cmd: 'node {file}' };
    case 'python':
    case 'py':
      return { ext: 'py', cmd: 'python3 {file}' };
    default:
      return null;
  }
}

function quote(value: string): string {
  return "'" + value.replace(/'/g, "'\\''") + "'";
}

function normalize(output: string): string {
  return output
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n+$/, '');
}

/** Run one example inside `cwd` (a temporary folder). */
export async function runExample(
  ex: Example,
  index: number,
  cwd: string,
  timeoutMs: number,
): Promise<Result> {
  if (ex.skip) return { example: ex, status: 'skip', ms: 0, reason: 'skipped by directive' };

  const runner = defaultRunner(ex.lang, ex.code);
  if (!runner && ex.run === null) {
    return { example: ex, status: 'skip', ms: 0, reason: `no runner for language "${ex.lang || 'none'}"` };
  }

  const fileName = `block-${String(index + 1).padStart(2, '0')}.${runner?.ext ?? 'txt'}`;
  await writeFile(path.join(cwd, fileName), ex.code, 'utf8');

  const template = ex.run ?? runner!.cmd;
  const command = template.includes('{file}')
    ? template.replaceAll('{file}', quote(fileName))
    : template;

  const started = Date.now();
  return await new Promise<Result>((resolve) => {
    let stdout = '';
    let stderr = '';
    let done = false;

    const finish = (result: Result): void => {
      if (done) return;
      done = true;
      resolve(result);
    };

    let timedOut = false;
    const child = spawn(command, {
      cwd,
      shell: true,
      detached: process.platform !== 'win32',
      env: { ...process.env, DOCSMOKE_FILE: fileName },
    });

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        if (child.pid !== undefined && process.platform !== 'win32') {
          // Kill the whole process group, so child processes do not keep running.
          process.kill(-child.pid, 'SIGKILL');
        } else {
          child.kill('SIGKILL');
        }
      } catch {
        child.kill('SIGKILL');
      }
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      finish({
        example: ex,
        status: 'fail',
        ms: Date.now() - started,
        reason: `could not start command: ${err.message}`,
        stdout,
        stderr,
      });
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      const ms = Date.now() - started;
      const base = { example: ex, ms, stdout, stderr };
      if (timedOut) {
        finish({ ...base, status: 'fail', reason: `timed out after ${timeoutMs} ms` });
        return;
      }
      if (code !== 0) {
        finish({ ...base, status: 'fail', reason: `exit code ${code ?? signal}` });
        return;
      }
      if (ex.expect !== null && normalize(ex.expect) !== normalize(stdout)) {
        finish({ ...base, status: 'fail', reason: 'output does not match' });
        return;
      }
      finish({ ...base, status: 'pass' });
    });
  });
}
