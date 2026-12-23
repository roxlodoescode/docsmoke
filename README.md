# docsmoke

Smoke-test the code examples in your Markdown docs.

Your README shows a command. A library changes an option. Nobody updates the docs. The next reader copies a broken example and gets an error.

`docsmoke` fixes that. You mark the examples you want to keep working. `docsmoke` finds them, runs each one in a clean temporary folder, and fails when an example breaks. Put it in CI, and broken docs fail the build.

## Quick start

```sh
npx docsmoke README.md
```

Or check every Markdown file in `docs/`:

```sh
npx docsmoke docs
```

## Mark an example to run

Add an HTML comment directly above a code block. The comment does not show in the rendered page.

````markdown
<!-- docsmoke run -->
```bash
echo "docs that run"
# => docs that run
```
````

The block runs with `bash`. The line `# => docs that run` is the output you expect. `docsmoke` passes when stdout matches that line exactly.

## Check the output

Write expected lines at the end of the block, as comments. These comment styles work: `#`, `//`, `--`, `;`, `%`.

These two examples are live. `docsmoke` checks this README in CI:

<!-- docsmoke run -->
```bash
echo "hello"
# => hello
```

<!-- docsmoke run -->
```js
const total = [1, 2, 3].reduce((a, b) => a + b, 0);
console.log(total);
// => 6
```

If a block has no expected lines, `docsmoke` checks only that the command exits with code 0. A non-zero exit code is a failure.

## Skip a block or change the command

- `<!-- docsmoke skip -->` skips a block. The markdown fence stays untouched.
- `<!-- docsmoke run="command" -->` runs your own command instead of the default one. Write `{file}` where the block file path belongs.
- `$DOCSMOKE_FILE` is set to the block file path. You can read it from your script.
- `<!-- docsmoke run="..." -->` also works for languages that have no default runner.

````markdown
<!-- docsmoke run="tr a-z A-Z < {file}" -->
```text
hello
# => HELLO
```
````

Output:

```text
docs/quickstart.md
  ✓ line 12  [bash]  (0.04s)
  ✓ line 20  [js]  (0.05s)
  ✓ line 31  [text]  (0.03s)
  - line 44  [go]  skipped: no runner for language "go"

3 passed, 0 failed, 1 skipped
```

`docsmoke` exits with code 1 when any block fails.

## Supported languages

| Fence language | Default command | Notes |
| --- | --- | --- |
| `bash`, `sh`, `shell`, `zsh` | `bash {file}` | |
| `js`, `javascript` | `node {file}` | Uses `.mjs` when the block has `import` or `export` |
| `ts`, `typescript` | `node {file}` | Needs Node 22.18 or newer. Type stripping only |
| `python`, `py` | `python3 {file}` | |

Other languages are skipped with a note. Add a custom `run` command to check them.

## How blocks run

- Each Markdown file gets its own temporary folder.
- Blocks run in order, from top to bottom, and share that folder. A file created by one block is still there for the next block.
- `docsmoke` deletes the folder when the file is done. Use `--keep` to keep it.
- Blocks are not sandboxed. They run as your user, with your network. Treat them like tests.
- Each block has a time limit. The default is 30 seconds. Change it with `--timeout <ms>`.
- Only top-level code fences are read. A fence inside another fence is ignored.

## Use it in GitHub Actions

Add the action to a workflow:

```yaml
name: Docs

on: [push, pull_request]

jobs:
  docsmoke:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: roxlodoescode/docsmoke@v1
        with:
          files: README.md docs
```

Or run it with npx after `actions/setup-node`:

```yaml
      - run: npx --yes docsmoke README.md docs
```

## Command line

```text
docsmoke [options] [files or globs...]

  With no files, docsmoke checks README.md.
  Directories are expanded to all Markdown files inside.
  Globs such as "docs/**/*.md" are expanded too.

Options:
  --timeout <ms>   Kill a block after this many ms (default: 30000)
  --json           Print results as JSON
  --verbose        Show stdout and stderr for failed blocks
  --keep           Keep temporary folders for debugging
  -h, --help       Show this help
  -V, --version    Show the version
```

`--json` prints this shape, for scripts and CI dashboards:

```json
{
  "passed": 1,
  "failed": 0,
  "skipped": 0,
  "results": [
    { "file": "README.md", "line": 12, "lang": "bash", "status": "pass", "ms": 40 }
  ]
}
```

## Limits

- Markdown only. Other file types are not parsed.
- A block cannot depend on files in your repository, because it runs in a temporary folder. Use a custom `run` command with an absolute path when needed.
- `cd` in one `bash` block does not change the folder for the next block. Create files in the shared folder to pass state.
- Expected output must match exactly, after trailing whitespace is ignored.

## Development

```sh
npm install
npm run build
npm run check:docs
```

`npm run check:docs` runs `docsmoke` on this README and on `examples/quickstart.md`.

## License

MIT
