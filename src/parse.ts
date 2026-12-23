import type { Example } from './types.js';

interface Directives {
  run: string | null;
  skip: boolean;
}

const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const EXPECT_LINE = /^\s*(?:\/\/|#|--|;|%)\s*=>\s?(.*)$/;

function parseDirectives(comments: string[]): Directives | null {
  let result: Directives | null = null;
  for (const raw of comments) {
    const text = raw.replace(/\s+/g, ' ').trim();
    if (!/^docsmoke\b/i.test(text)) continue;
    const m = /^docsmoke(?:\s+([a-z]+))?(?:[\s=:]+(.+))?$/i.exec(text);
    if (!m) continue;
    const action = (m[1] ?? 'run').toLowerCase();
    let value = (m[2] ?? '').trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    const prev = result as Directives | null;
    if (action === 'skip') {
      result = { run: prev ? prev.run : null, skip: true };
    } else if (action === 'run') {
      result = { run: value || null, skip: prev ? prev.skip : false };
    }
  }
  return result;
}

function splitExpected(body: string[]): { code: string; expect: string | null } {
  let end = body.length;
  while (end > 0 && body[end - 1].trim() === '') end--;
  const expected: string[] = [];
  let i = end;
  while (i > 0) {
    const m = EXPECT_LINE.exec(body[i - 1]);
    if (!m) break;
    expected.unshift(m[1]);
    i--;
  }
  if (expected.length === 0) return { code: body.join('\n'), expect: null };
  return { code: body.slice(0, i).join('\n'), expect: expected.join('\n') };
}

/**
 * Find runnable examples in a Markdown document.
 * Only fenced code blocks with a `<!-- docsmoke ... -->` comment directly above them count.
 */
export function parseMarkdown(filePath: string, text: string): Example[] {
  const lines = text.split(/\r?\n/);
  const examples: Example[] = [];
  let pending: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trimStart();

    if (trimmed.startsWith('<!--')) {
      let comment = '';
      let j = i;
      while (j < lines.length) {
        comment += lines[j] + '\n';
        if (lines[j].includes('-->')) break;
        j++;
      }
      pending.push(
        comment.replace(/^[\s\S]*?<!--/, '').replace(/-->[\s\S]*$/, ''),
      );
      i = j + 1;
      continue;
    }

    if (trimmed === '') {
      i++;
      continue;
    }

    const open = FENCE_OPEN.exec(line);
    if (open) {
      const marker = open[1];
      const info = open[2].trim();
      const closeRe = new RegExp('^ {0,3}' + marker[0] + '{' + marker.length + ',}\\s*$');
      const body: string[] = [];
      let j = i + 1;
      while (j < lines.length && !closeRe.test(lines[j])) {
        body.push(lines[j]);
        j++;
      }

      const directives = parseDirectives(pending);
      pending = [];

      if (directives) {
        const lang = (info.split(/\s+/)[0] ?? '').toLowerCase();
        const { code, expect } = splitExpected(body);
        examples.push({
          file: filePath,
          line: i + 1,
          lang,
          code,
          expect,
          run: directives.run,
          skip: directives.skip,
        });
      }

      i = j + 1;
      continue;
    }

    pending = [];
    i++;
  }

  return examples;
}
