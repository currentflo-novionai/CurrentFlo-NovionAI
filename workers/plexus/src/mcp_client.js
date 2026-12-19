// Minimal MCP client (Streamable HTTP). Bearer-token auth only (no OAuth flow yet).
export async function mcpSession(env, cfg) {
  if (!cfg.url) throw new Error('MCP connection needs a url');
  const token = cfg.secret ? env[cfg.secret] : null;
  if (cfg.secret && !token) throw new Error('Token "' + cfg.secret + '" is not set. Add it under Tokens.');
  let sid = null, id = 0;
  const send = async (method, params, notify) => {
    const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
    if (token) headers.authorization = 'Bearer ' + token;
    if (sid) headers['mcp-session-id'] = sid;
    const body = { jsonrpc: '2.0', method, params: params || {} };
    if (!notify) body.id = ++id;
    const res = await fetch(cfg.url, { method: 'POST', headers, body: JSON.stringify(body) });
    sid = res.headers.get('mcp-session-id') || sid;
    const text = await res.text();
    if (!res.ok) throw new Error('MCP ' + res.status + ': ' + text.slice(0, 200));
    if (notify || !text) return null;
    let j;
    if ((res.headers.get('content-type') || '').includes('event-stream')) {
      const msgs = text.split('\n').filter((l) => l.startsWith('data:')).map((l) => JSON.parse(l.slice(5).trim()));
      j = msgs.find((m) => m.id === body.id) || msgs[msgs.length - 1];
    } else j = JSON.parse(text);
    if (j.error) throw new Error(j.error.message || 'MCP error');
    return j.result;
  };
  await send('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'plexus', version: '0.3.0' } });
  await send('notifications/initialized', {}, true);
  return { list: async () => ((await send('tools/list')) || {}).tools || [], call: (name, args) => send('tools/call', { name, arguments: args || {} }) };
}
