// The game lives under BASE on a hostname that another site also uses, so nothing outside BASE is touched.
import { handleApi } from './api.js';
const BASE = '/jsc';
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), { pathname } = url;
    // The pages use relative links, which only work with the trailing slash. Browsers keep any #part of the link.
    if (pathname === BASE) return new Response(null, { status: 302, headers: { location: `${BASE}/${url.search}` } });
    if (pathname.startsWith(`${BASE}/api/`)) {
      try { return await handleApi(request, env, pathname.slice(BASE.length + 5), p => ctx.waitUntil(p)); }
      catch (e) { console.error(e); return new Response('{"error":"server error"}', { status: 500, headers: { 'content-type': 'application/json' } }); }
    }
    return env.ASSETS.fetch(request);
  },
};
