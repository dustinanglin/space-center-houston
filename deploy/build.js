// Joins push.js, api.js and from-github.js into one module to upload: node deploy/build.js
import { readFileSync, writeFileSync } from 'node:fs';
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const bare = f => read(f).replace(/^import .*\n/gm, '').replace(/^export /gm, '');
writeFileSync(new URL('worker.bundle.js', import.meta.url), bare('../src/push.js') + '\n' + bare('../src/api.js') + '\n' + read('from-github.js').replace(/^import .*\n/m, ''));
