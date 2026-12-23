import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkdown } from '../dist/parse.js';

test('finds marked blocks with line numbers, code, and expected output', () => {
  const doc = [
    '# Demo',
    '',
    '<!-- docsmoke run -->',
    '```bash',
    'echo "hello"',
    '# => hello',
    '```',
    '',
    '<!-- docsmoke skip -->',
    '```js',
    'console.log(1)',
    '```',
    '',
    '<!-- docsmoke run="tr a-z A-Z < {file}" -->',
    '```text',
    'hello',
    '# => HELLO',
    '```',
    '',
    '```bash',
    'echo "ignored"',
    '```',
  ].join('\n');

  const examples = parseMarkdown('demo.md', doc);
  assert.equal(examples.length, 3);

  assert.deepEqual(examples[0], {
    file: 'demo.md',
    line: 4,
    lang: 'bash',
    code: 'echo "hello"',
    expect: 'hello',
    run: null,
    skip: false,
  });

  assert.deepEqual(examples[1], {
    file: 'demo.md',
    line: 10,
    lang: 'js',
    code: 'console.log(1)',
    expect: null,
    run: null,
    skip: true,
  });

  assert.deepEqual(examples[2], {
    file: 'demo.md',
    line: 15,
    lang: 'text',
    code: 'hello',
    expect: 'HELLO',
    run: 'tr a-z A-Z < {file}',
    skip: false,
  });
});

test('ignores blocks without a directive and blocks nested in a longer fence', () => {
  const doc = [
    '````markdown',
    '<!-- docsmoke run -->',
    '```bash',
    'echo nope',
    '```',
    '````',
    '',
    '<!-- docsmoke run -->',
    '```js',
    'console.log(1)',
    '// => 1',
    '```',
  ].join('\n');

  const examples = parseMarkdown('demo.md', doc);
  assert.equal(examples.length, 1);
  assert.equal(examples[0].line, 9);
  assert.equal(examples[0].lang, 'js');
  assert.equal(examples[0].expect, '1');
});

test('keeps multiple expected lines and expects nothing when there are none', () => {
  const doc = [
    '<!-- docsmoke run -->',
    '```sh',
    'echo one',
    'echo two',
    '# => one',
    '# => two',
    '```',
    '<!-- docsmoke run -->',
    '```sh',
    'true',
    '```',
    '',
    '<!-- docsmoke skip -->',
    '```sh',
    'false',
    '```',
  ].join('\n');

  const examples = parseMarkdown('demo.md', doc);
  assert.equal(examples.length, 3);
  assert.equal(examples[0].code, 'echo one\necho two');
  assert.equal(examples[0].expect, 'one\ntwo');
  assert.equal(examples[1].expect, null);
  assert.equal(examples[2].skip, true);
});

test('reads a multi-line HTML comment directive', () => {
  const doc = [
    '<!--',
    'docsmoke run="echo {file}"',
    '-->',
    '```text',
    'hi',
    '```',
  ].join('\n');

  const examples = parseMarkdown('demo.md', doc);
  assert.equal(examples.length, 1);
  assert.equal(examples[0].run, 'echo {file}');
});
