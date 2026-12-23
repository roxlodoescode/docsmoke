# Quickstart demo

This is a demo document. `docsmoke` checks it in CI.

## 1. Create a tiny module

<!-- docsmoke run -->
```bash
mkdir -p demo
printf 'export const greet = (name) => `Hello, ${name}!`;\n' > demo/greet.mjs
```

## 2. Use it

<!-- docsmoke run -->
```js
import { greet } from './demo/greet.mjs';

console.log(greet('docs'));
// => Hello, docs!
```

## 3. Check the type-stripped TypeScript example

<!-- docsmoke run -->
```ts
function double(n: number): number {
  return n * 2;
}

console.log(double(21));
// => 42
```
