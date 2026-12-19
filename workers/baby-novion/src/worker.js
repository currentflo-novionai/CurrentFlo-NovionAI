export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const method = request.method;

    // Health check endpoint
    if (url.pathname === '/health') {
      return new Response(JSON.stringify({
        status: 'ok',
        worker: 'baby-novion',
        version: env.REVISION || 'development',
        timestamp: new Date().toISOString()
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Main AI prompt endpoint - this is the core functional endpoint
    if (url.pathname === '/prompt' && method === 'POST') {
      try {
        const { prompt, context, sessionId } = await request.json();

        if (!prompt) {
          return new Response(JSON.stringify({ error: 'Missing prompt' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' }
          });
        }

        // Use Novion Console AI via env.AI or fall back to Cloudflare AI
        let aiResult;
        try {
          // Try Novion Console AI model first (free models)
          aiResult = await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
            prompt: `${prompt}

Context: ${JSON.stringify(context || {})}

Session: ${sessionId || 'new'}

Provide a helpful, concise response.`
          });
        } catch (e) {
          // Fallback to available model
          aiResult = await env.AI.run('@cf/mistral/mistral-7b-instruct-v0.1', {
            prompt: prompt
          });
        }

        return new Response(JSON.stringify({
          answer: aiResult.response || 'No response generated',
          model: aiResult.model || 'unknown',
          sessionId: sessionId || 'new'
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      } catch (e) {
        console.error('Prompt error:', e);
        return new Response(JSON.stringify({ error: e.message || 'Internal error' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    // Novion Console API proxy - forward requests to Novion platform
    if (url.pathname.startsWith('/api/') && method === 'GET') {
      try {
        // Extract the Novion API path
        const apiPath = url.pathname.replace('/api/', '');
        // This could forward to Novion Console APIs
        // For now, return available endpoints info
        return new Response(JSON.stringify({
          availableEndpoints: [
            '/health',
            '/prompt',
            '/api/skills',
            '/api/context',
            '/api/memory'
          ],
          note: 'Novion Console API proxy - configure NOVION_API_KEY env var for full integration'
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: e.message }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    // Catch-all: return 404 with helpful info
    return new Response(JSON.stringify({
      error: 'Not found',
      availableRoutes: ['/health', '/prompt (POST)', '/api/*']
    }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' }
    });
  },

  // scheduled handler for background tasks
  async scheduled(event, env, ctx) {
    // Could run daily/weekly tasks like:
    // - Check for new prompts/messages
    // - Update skills/inventory
    // - Send summaries
    ctx.waitUntil(self.fetch(event.request));
  }
};
