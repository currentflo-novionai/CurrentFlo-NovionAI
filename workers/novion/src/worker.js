export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname;
    
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
    
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }
    
    if (pathname === '/') {
      return new Response('<html><body><h1>BabyNovion AI Agent</h1><p>Your AI automation assistant</p><div style=\"max-width: 600px; margin: 2rem 0\"><h3>Available Endpoints:</h3><ul><li><code>GET /</code> - Agent information and capabilities</li><li><code>GET /ask?question=...</code> - Ask the AI agent anything</li><li><code>GET /skills</code> - List available skills</li><li><code>POST /analyze</code> - Analyze data or cards</li><li><code>POST /ebay-list</code> - Create eBay listing</li></ul><p>Or use the Novion Studio interface for full capabilities.</p></div></body></html>', { headers: { 'Content-Type': 'text/html', ...corsHeaders } });
    }
    
    if (pathname === '/skills') {
      return new Response(JSON.stringify({
        skills: [
          { name: 'ebay-listing', description: 'Write eBay titles and descriptions for sports cards that sell' },
          { name: 'card-flip-analysis', description: 'Decide whether to buy, sell, hold or grade a sports card with numbers' },
          { name: 'data-analysis', description: 'Analyze spreadsheets and CSV files, provide charts and findings' },
          { name: 'business-report-pdf', description: 'Turn research or numbers into a polished PDF report' },
          { name: 'weekly-review', description: 'Weekly review of businesses: what happened, money, and the plan' }
        ],
        agent: 'BabyNovion',
        model: 'Groq · openai/gpt-oss-20b',
        capabilities: ['natural-language-understanding', 'task-automation', 'integrations', '24/7-availability']
      }), { headers: { 'Content-Type': 'application/json', ...corsHeaders } });
    }
    
    if (pathname === '/ask') {
      const question = url.searchParams.get('question');
      if (!question) {
        return new Response(JSON.stringify({ error: 'Missing question parameter' }), { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
      }
      return new JSONResponse({ question, answer: 'I can help with card analysis, data analysis, eBay listings, and more!', agent: 'BabyNovion' }, { headers: { 'Content-Type': 'application/json', ...corsHeaders } });
    }
    
    if (pathname === '/analyze') {
      if (request.method !== 'POST') {
        return new Response(JSON.stringify({ error: 'POST method required' }), { status: 405, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
      }
      return new Response(JSON.stringify({ type: 'unknown', result: 'Analysis endpoint ready' }), { headers: { 'Content-Type': 'application/json', ...corsHeaders } });
    }
    
    if (pathname === '/ebay-list') {
      if (request.method !== 'POST') {
        return new Response(JSON.stringify({ error: 'POST method required' }), { status: 405, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
      }
      return new Response(JSON.stringify({ cardName: 'test', listing: { title: 'Test Card', description: 'Test listing' }, status: 'ready-to-list' }), { headers: { 'Content-Type': 'application/json', ...corsHeaders } });
    }
    
    return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', ...corsHeaders } });
  }
};
