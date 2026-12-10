// Cloudflare Worker：静态资源 + 存档 API
// 无 D1 绑定时自动降级为纯静态托管，前端改用 localStorage。

const MAX_BODY = 512 * 1024;
const SLOT_RE = /^[a-zA-Z0-9_-]{4,32}$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      try {
        return await api(request, env, url);
      } catch (err) {
        return json({ error: String(err && err.message || err) }, 500);
      }
    }

    // 静态资源
    if (env.ASSETS) {
      const res = await env.ASSETS.fetch(request);
      if (res.status === 404) {
        return env.ASSETS.fetch(new Request(new URL('/', url), request));
      }
      return res;
    }
    return new Response('assets binding missing', { status: 500 });
  },
};

async function api(request, env, url) {
  if (url.pathname === '/api/health') {
    return json({ ok: true, d1: !!env.DB, ts: Date.now() });
  }

  if (url.pathname === '/api/save' && request.method === 'POST') {
    if (!env.DB) return json({ ok: false, reason: 'no-d1' }, 503);
    const len = Number(request.headers.get('content-length') || 0);
    if (len > MAX_BODY) return json({ error: 'state too large' }, 413);

    const body = await request.json();
    const slot = String(body.slot || '');
    if (!SLOT_RE.test(slot)) return json({ error: 'bad slot' }, 400);
    if (!body.state) return json({ error: 'no state' }, 400);

    const text = JSON.stringify(body.state);
    if (text.length > MAX_BODY) return json({ error: 'state too large' }, 413);

    await env.DB.prepare(
      `INSERT INTO saves (slot, state, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(slot) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`
    ).bind(slot, text, Date.now()).run();

    return json({ ok: true, bytes: text.length });
  }

  if (url.pathname === '/api/load' && request.method === 'GET') {
    if (!env.DB) return json({ ok: false, reason: 'no-d1' }, 503);
    const slot = String(url.searchParams.get('slot') || '');
    if (!SLOT_RE.test(slot)) return json({ error: 'bad slot' }, 400);

    const row = await env.DB.prepare('SELECT state, updated_at FROM saves WHERE slot = ?')
      .bind(slot).first();
    if (!row) return json({ error: 'not found' }, 404);
    return json({ ok: true, state: JSON.parse(row.state), updated_at: row.updated_at });
  }

  return json({ error: 'not found' }, 404);
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}
