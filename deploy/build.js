// Joins api.js and from-github.js into one module to upload: node deploy/build.js
import { readFileSync, writeFileSync } from 'node:fs';
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
writeFileSync(new URL('worker.bundle.js', import.meta.url), read('../src/api.js').replace('export async function', 'async function') + '\n' + read('from-github.js').replace(/^import .*\n/m, ''));
