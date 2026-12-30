// Prints which update this build is made from, so the Cloudflare log shows whether it picked up the newest files.
import { readFileSync } from 'node:fs';
const v = readFileSync(new URL('../src/shared/version.ts', import.meta.url), 'utf8').match(/APP_UPDATE\s*=\s*'(\d+)'/);
const a = readFileSync(new URL('../src/admin/AdminApp.tsx', import.meta.url), 'utf8');
console.log(`Snacktic update ${v ? v[1] : '?'} | AdminApp has feedbrain in Tab: ${/^type Tab = .*'feedbrain'/m.test(a)}`);
