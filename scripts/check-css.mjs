// Fails the build if any stylesheet has unbalanced braces. One broken rule can make the browser drop styles across the whole app.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (name.endsWith('.css')) out.push(full);
  }
  return out;
}

let bad = 0;
for (const file of walk('src')) {
  const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""');
  let depth = 0;
  let low = 0;
  for (const ch of text) {
    if (ch === '{') depth += 1;
    else if (ch === '}') low = Math.min(low, --depth);
  }
  if (depth !== 0 || low < 0) {
    console.error(`CSS braces do not match in ${file} (open ${depth}, extra closing ${-low})`);
    bad += 1;
  }
}
if (bad) process.exit(1);
console.log('CSS check passed');
