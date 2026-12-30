// Alternative entry for deploying through the Cloudflare API, where uploading the files in public/ is awkward.
// It copies each file once from this repo, at one fixed commit, into D1, then always serves the D1 copy.
// Needs: DB (D1), HOST_KEY (secret), COMMIT (plain text variable with a full commit id).
import { handleApi } from '../src/api.js';

const BASE = '/jsc';
const REPO = 'dustinanglin/space-center-houston';
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png', webmanifest: 'application/manifest+json' };
const OK = /^\/(index\.html|control\.html|sw\.js|icon\.svg|icon-\d+\.png|control\.webmanifest|(css|js|fonts)\/[\w-]+\.(css|js|woff2))$/;

async function asset(env, path) {
  const key = env.COMMIT + path;
  const row = await env.DB.prepare('SELECT body FROM assets WHERE key = ?').bind(key).first();
  if (row) return Uint8Array.from(atob(row.body), c => c.charCodeAt(0));
  const r = await fetch(`https://raw.githubusercontent.com/${REPO}/${env.COMMIT}/public${path}`);
  if (!r.ok) return null;
  const bytes = new Uint8Array(await r.arrayBuffer());
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  await env.DB.prepare('INSERT OR REPLACE INTO assets (key, body) VALUES (?, ?)').bind(key, btoa(bin)).run();
  return bytes;
}

export default {
  async fetch(request, env, ctx) {
    let { pathname, search } = new URL(request.url);
    if (pathname === BASE) return new Response(null, { status: 302, headers: { location: `${BASE}/${search}` } });
    if (!pathname.startsWith(BASE + '/')) return new Response('Lost in space', { status: 404 });
    pathname = pathname.slice(BASE.length);
    try {
      if (pathname.startsWith('/api/')) return await handleApi(request, env, pathname.slice(5), p => ctx?.waitUntil(p));
      if (pathname === '/') pathname = '/index.html';
      if (pathname === '/control') pathname = '/control.html';
      const body = OK.test(pathname) && await asset(env, pathname);
      if (!body) return new Response('Lost in space', { status: 404 });
      return new Response(body, { headers: { 'content-type': MIME[pathname.split('.').pop()], 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' } });
    } catch (e) { console.error(e); return new Response('{"error":"server error"}', { status: 500, headers: { 'content-type': 'application/json' } }); }
  },
};
