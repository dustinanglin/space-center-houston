import { handleApi } from './api.js';
export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/api/')) {
      try { return await handleApi(request, env, pathname.slice(5)); }
      catch (e) { console.error(e); return new Response('{"error":"server error"}', { status: 500, headers: { 'content-type': 'application/json' } }); }
    }
    return env.ASSETS.fetch(request);
  },
};
