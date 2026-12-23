export interface Example {
  /** Absolute path to the Markdown file. */
  file: string;
  /** 1-based line number of the opening fence. */
  line: number;
  /** Fence language, lowercased. Empty when the fence has no language. */
  lang: string;
  /** Block code, without the expected-output lines. */
  code: string;
  /** Expected output, or null when the block checks exit code only. */
  expect: string | null;
  /** Custom shell command from `docsmoke run="..."`, or null for the default runner. */
  run: string | null;
  /** True when the block has a `docsmoke skip` directive. */
  skip: boolean;
}

export interface Result {
  example: Example;
  status: 'pass' | 'fail' | 'skip';
  ms: number;
  reason?: string;
  stdout?: string;
  stderr?: string;
}
