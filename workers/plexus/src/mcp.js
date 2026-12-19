// Plexus as an MCP server (Streamable HTTP, stateless). Admin only.
import { TOOLS } from './tools.js';
export async function handleMcp(request, env, user) {
  const ctx = { env, user };
  const rpc = async (m) => {
    const ok = (result) => ({ jsonrpc: '2.0', id: m.id, result });
    const err = (code, message) => ({ jsonrpc: '2.0', id: m.id, error: { code, message } });
    if (m.id === undefined) return null;
    if (m.method === 'initialize') return ok({ protocolVersion: '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'plexus', version: '0.3.0' } });
    if (m.method === 'ping') return ok({});
    if (m.method === 'tools/list') return ok({ tools: TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.schema })) });
    if (m.method === 'tools/call') {
      const t = TOOLS.find((x) => x.name === (m.params || {}).name);
      if (!t) return err(-32602, 'unknown tool');
      try { return ok({ content: [{ type: 'text', text: JSON.stringify(await t.run(ctx, m.params.arguments || {}), null, 1) }] }); }
      catch (e) { return ok({ isError: true, content: [{ type: 'text', text: e.message }] }); }
    }
    return err(-32601, 'method not found');
  };
  const body = await request.json();
  const out = Array.isArray(body) ? (await Promise.all(body.map(rpc))).filter(Boolean) : await rpc(body);
  if (!out || (Array.isArray(out) && !out.length)) return new Response(null, { status: 202 });
  return new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json' } });
}
