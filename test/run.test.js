import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runExample } from '../dist/run.js';

/** Build an Example with sensible defaults for tests. */
function example(overrides) {
  return {
    file: 'demo.md',
    line: 1,
    lang: 'bash',
    code: '',
    expect: null,
    run: null,
    skip: false,
    ...overrides,
  };
}

async function inTemp(fn) {
  const dir = await mkdtemp(path.join(tmpdir(), 'docsmoke-test-'));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('passes when stdout matches expected output', async () => {
  const result = await inTemp((dir) =>
    runExample(example({ code: 'echo hello', expect: 'hello' }), 0, dir, 5000),
  );
  assert.equal(result.status, 'pass');
  assert.equal(result.reason, undefined);
});

test('fails when stdout does not match expected output', async () => {
  const result = await inTemp((dir) =>
    runExample(example({ code: 'echo actual', expect: 'expected' }), 0, dir, 5000),
  );
  assert.equal(result.status, 'fail');
  assert.equal(result.reason, 'output does not match');
  assert.equal(result.stdout.trim(), 'actual');
});

test('fails on a non-zero exit code even without expected output', async () => {
  const result = await inTemp((dir) =>
    runExample(example({ code: 'exit 3', expect: null }), 0, dir, 5000),
  );
  assert.equal(result.status, 'fail');
  assert.equal(result.reason, 'exit code 3');
});

test('fails when a block times out', async () => {
  const result = await inTemp((dir) =>
    runExample(example({ code: 'sleep 5', expect: null }), 0, dir, 200),
  );
  assert.equal(result.status, 'fail');
  assert.match(result.reason, /timed out/);
});

test('skips a block with the skip directive and does not run it', async () => {
  const result = await inTemp(async (dir) => {
    const res = await runExample(
      example({ code: 'touch should-not-exist\nexit 1', skip: true }),
      0,
      dir,
      5000,
    );
    return { res, files: await readdir(dir) };
  });
  assert.equal(result.res.status, 'skip');
  assert.deepEqual(result.files, []);
});

test('skips a language with no default runner', async () => {
  const result = await inTemp((dir) =>
    runExample(example({ lang: 'go', code: 'fmt.Println("hi")' }), 0, dir, 5000),
  );
  assert.equal(result.status, 'skip');
  assert.match(result.reason, /no runner for language "go"/);
});

test('runs a custom command with {file}', async () => {
  const result = await inTemp((dir) =>
    runExample(
      example({ lang: 'text', code: 'hello', expect: 'HELLO', run: 'tr a-z A-Z < {file}' }),
      0,
      dir,
      5000,
    ),
  );
  assert.equal(result.status, 'pass');
});

test('gives the block file path in DOCSMOKE_FILE', async () => {
  const result = await inTemp((dir) =>
    runExample(
      example({ lang: 'text', code: 'hello', expect: 'hello', run: 'cat "$DOCSMOKE_FILE"' }),
      0,
      dir,
      5000,
    ),
  );
  assert.equal(result.status, 'pass');
});
