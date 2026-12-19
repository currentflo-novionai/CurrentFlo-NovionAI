// "Existing connectors": the connector set from the Claude workspace, mirrored as one-click MCP connection templates.
// url is prefilled only where it is publicly documented; otherwise paste the server URL. Plexus supports bearer-token
// auth for MCP servers; servers that only offer an OAuth sign-in need a token/API key from that service instead.
export const CATALOG = [
  { id: 'cloudflare', name: 'Cloudflare', description: 'Manage Workers, D1, KV, DNS through the Cloudflare API MCP.', url: 'https://mcp.cloudflare.com/mcp', secret: 'CF_API_TOKEN', auth: 'API token' },
  { id: 'notion', name: 'Notion', description: 'Search and edit Notion pages and databases.', url: 'https://mcp.notion.com/mcp', secret: 'NOTION_TOKEN', auth: 'Token (OAuth-only servers may refuse)' },
  { id: 'hubspot', name: 'HubSpot', description: 'CRM, marketing, content and reports.', url: '', secret: 'HUBSPOT_TOKEN', auth: 'Private app token' },
  { id: 'apollo', name: 'Apollo.io', description: 'Prospecting, sequences, contacts and deals.', url: '', secret: 'APOLLO_API_KEY', auth: 'API key' },
  { id: 'tally', name: 'Tally', description: 'Forms and submissions.', url: '', secret: 'TALLY_API_KEY', auth: 'API key' },
  { id: 'vibe', name: 'Vibe Prospecting', description: 'Business and prospect data.', url: '', secret: 'VIBE_API_KEY', auth: 'API key' },
  { id: 'gmail', name: 'Gmail', description: 'Read, search and draft email.', url: '', secret: 'GOOGLE_TOKEN', auth: 'Google OAuth token' },
  { id: 'gcal', name: 'Google Calendar', description: 'Events and scheduling.', url: '', secret: 'GOOGLE_TOKEN', auth: 'Google OAuth token' },
  { id: 'gdrive', name: 'Google Drive', description: 'Search and read Drive files.', url: '', secret: 'GOOGLE_TOKEN', auth: 'Google OAuth token' },
  { id: 'gdocs', name: 'Google Docs', description: 'Read and edit Docs.', url: '', secret: 'GOOGLE_TOKEN', auth: 'Google OAuth token' },
  { id: 'gsheets', name: 'Google Sheets', description: 'Read and write Sheets.', url: '', secret: 'GOOGLE_TOKEN', auth: 'Google OAuth token' },
  { id: 'gslides', name: 'Google Slides', description: 'Read and edit Slides.', url: '', secret: 'GOOGLE_TOKEN', auth: 'Google OAuth token' },
];
export const TOKEN_SLOTS = [
  ['Social and ads', ['META_TOKEN', 'X_TOKEN', 'TIKTOK_TOKEN', 'TIKTOK_ADS_TOKEN']],
  ['Commerce and payments', ['SHOPIFY_TOKEN', 'EBAY_TOKEN', 'STRIPE_KEY']],
  ['AI providers', ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY', 'GROQ_API_KEY', 'MISTRAL_API_KEY', 'XAI_API_KEY', 'DEEPSEEK_API_KEY', 'TOGETHER_API_KEY']],
  ['Connectors', ['CF_API_TOKEN', 'NOTION_TOKEN', 'HUBSPOT_TOKEN', 'APOLLO_API_KEY', 'TALLY_API_KEY', 'VIBE_API_KEY', 'GOOGLE_TOKEN']],
];
