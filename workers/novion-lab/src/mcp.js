import { countLimit as __countLimit } from "./entitlements.js";
import { one as __one } from "./db.js";
// Connectors = remote MCP servers.
// What a connector needs to run:
//   1. Transport: Streamable HTTP (POST JSON-RPC, reply is JSON or an SSE stream, session in Mcp-Session-Id)
//      or the older HTTP+SSE transport (GET an SSE stream, server sends an "endpoint" event, POST requests there).
//   2. Handshake: initialize -> notifications/initialized -> tools/list -> tools/call.
//   3. Auth: none, a static bearer token / API key, or OAuth 2.1:
//      protected-resource metadata (RFC 9728) -> authorization-server metadata (RFC 8414)
//      -> dynamic client registration (RFC 7591) -> PKCE authorize -> token -> refresh.
//   Tokens are encrypted at rest with VAULT_KEY.
import { json, err, body, uid, now, parse, clip, slug, seal, unseal, safeUrl, randomToken, sha256, b64url } from "./util.js";
import { all, one, run } from "./db.js";

const PROTOCOL = "2025-06-18";
const CLIENT_INFO = { name: "Novion", version: "2.0.0" };

// Popular remote MCP servers. Anyone can also add any other URL.
// The connector directory: the same apps Claude offers. "url" is the app's MCP server address; where it is empty
// the user pastes the address once (the registry Claude uses does not expose it to us). Verified = tested live.
// auth: "oauth" (sign in), "bearer" (paste a token), "none" (no sign-in). needsClient: the app needs the user's own OAuth client.
export const CATEGORIES = ["Productivity", "Email & calendar", "Files & docs", "Project management", "CRM & sales", "Developer", "Design & creative", "Communication", "Finance & markets", "Commerce & travel", "Marketing & analytics", "Automation & forms", "Research & news", "Compliance & payments"];
export const DIRECTORY = [
  { key: "currentflo", name: "CurrentFlo CRM", cat: "CRM & sales", url: "https://currentflo.com/mcp", auth: "bearer", verified: true, tokenHint: "CurrentFlo API key (CurrentFlo CRM → Connect → Create key)", keyUrl: "https://currentflo.com/crm", desc: "Your CurrentFlo contacts, pipeline, follow-ups and opted-in lead inbox" },
  { key: "notion", name: "Notion", cat: "Productivity", url: "https://mcp.notion.com/mcp", auth: "oauth", verified: true, desc: "Search, read and update pages and databases" },
  { key: "tally", name: "Tally", cat: "Automation & forms", url: "https://api.tally.so/mcp", auth: "oauth", verified: true, desc: "Create beautiful forms and read submissions" },
  { key: "gmail", name: "Gmail", cat: "Email & calendar", url: "https://gmailmcp.googleapis.com/mcp/v1", auth: "oauth", needsClient: true, verified: true, desc: "Draft replies, summarize threads and search your inbox" },
  { key: "gcal", name: "Google Calendar", cat: "Email & calendar", url: "https://calendarmcp.googleapis.com/mcp/v1", auth: "oauth", needsClient: true, verified: true, desc: "Manage your schedule and coordinate meetings" },
  { key: "gdrive", name: "Google Drive", cat: "Files & docs", url: "https://drivemcp.googleapis.com/mcp/v1", auth: "oauth", needsClient: true, verified: true, desc: "Search, read and upload files" },
  { key: "microsoft365", name: "Microsoft 365", cat: "Files & docs", url: "", auth: "oauth", desc: "SharePoint, OneDrive, Outlook and Teams" },
  { key: "box", name: "Box", cat: "Files & docs", url: "https://mcp.box.com", auth: "oauth", verified: true, desc: "Find and manage files and folders" },
  { key: "superhuman", name: "Superhuman Mail", cat: "Email & calendar", url: "", auth: "oauth", desc: "Email for Gmail and Outlook" },
  { key: "agentmail", name: "AgentMail", cat: "Email & calendar", url: "https://mcp.agentmail.to/mcp", auth: "oauth", verified: true, desc: "Email inboxes for AI agents" },
  { key: "linear", name: "Linear", cat: "Project management", url: "https://mcp.linear.app/mcp", auth: "oauth", verified: true, desc: "Manage issues, projects and team workflows" },
  { key: "asana", name: "Asana", cat: "Project management", url: "https://mcp.asana.com/sse", auth: "oauth", needsClient: true, verified: true, desc: "Coordinate tasks, projects and goals" },
  { key: "atlassian", name: "Atlassian", cat: "Project management", url: "https://mcp.atlassian.com/v1/mcp", auth: "oauth", verified: true, desc: "Search and update Jira, Confluence and Bitbucket" },
  { key: "monday", name: "monday.com", cat: "Project management", url: "https://mcp.monday.com/mcp", auth: "oauth", verified: true, desc: "Boards, projects, workflows and dashboards" },
  { key: "clickup", name: "ClickUp", cat: "Project management", url: "https://mcp.clickup.com/mcp", auth: "oauth", verified: true, desc: "Project management and collaboration" },
  { key: "todoist", name: "Todoist", cat: "Project management", url: "https://ai.todoist.net/mcp", auth: "oauth", desc: "Search, complete and manage your tasks" },
  { key: "hive", name: "Hive", cat: "Project management", url: "", auth: "oauth", desc: "Projects, tasks, approvals and customer work" },
  { key: "hubspot", name: "HubSpot", cat: "CRM & sales", url: "https://mcp.hubspot.com/", auth: "oauth", needsClient: true, verified: true, clientHelp: "HubSpot needs an MCP auth app: in your HubSpot developer account create an MCP auth app, add the redirect URL below, then paste its client ID and secret.", keyUrl: "https://developers.hubspot.com/", desc: "CRM context for every answer, insight and action" },
  { key: "apollo", name: "Apollo.io", cat: "CRM & sales", url: "https://mcp.apollo.io/mcp", auth: "oauth", verified: true, desc: "Find leads by hiring and funding signals, enrich contacts, manage sequences" },
  { key: "vibe", name: "Vibe Prospecting", cat: "CRM & sales", url: "", auth: "oauth", desc: "Find and enrich company and contact data for prospecting" },
  { key: "salesforce", name: "Salesforce", cat: "CRM & sales", url: "", auth: "oauth", desc: "Sell, serve and operate with Salesforce" },
  { key: "pipedrive", name: "Pipedrive", cat: "CRM & sales", url: "", auth: "oauth", desc: "Find deals, update records and manage activities" },
  { key: "salesflare", name: "Salesflare", cat: "CRM & sales", url: "", auth: "oauth", desc: "Manage and explore your CRM" },
  { key: "nutshell", name: "Nutshell CRM", cat: "CRM & sales", url: "", auth: "oauth", desc: "Search leads, contacts and companies, and pull sales reports" },
  { key: "salesloft", name: "Salesloft", cat: "CRM & sales", url: "https://mcp.salesloft.com/mcp", auth: "oauth", verified: true, desc: "Live data about deals, engagement and pipeline" },
  { key: "zoho", name: "Zoho CRM", cat: "CRM & sales", url: "", auth: "oauth", desc: "Zoho CRM workflows" },
  { key: "supersei", name: "Supersei CRM", cat: "CRM & sales", url: "", auth: "oauth", desc: "Leads, calls, WhatsApp, meetings and campaigns" },
  { key: "cloudflare", name: "Cloudflare", cat: "Developer", url: "https://mcp.cloudflare.com/mcp", auth: "oauth", verified: true, desc: "Your Cloudflare account: Workers, D1, KV, R2 and DNS" },
  { key: "cloudflare-dev", name: "Cloudflare Developer Platform", cat: "Developer", url: "https://bindings.mcp.cloudflare.com/mcp", auth: "oauth", verified: true, desc: "Build applications with compute, storage and AI" },
  { key: "github", name: "GitHub", cat: "Developer", url: "https://api.githubcopilot.com/mcp/", auth: "bearer", tokenHint: "GitHub personal access token", desc: "Repos, issues and pull requests. Paste a personal access token" },
  { key: "sentry", name: "Sentry", cat: "Developer", url: "https://mcp.sentry.dev/mcp", auth: "oauth", verified: true, desc: "Errors and performance issues" },
  { key: "vercel", name: "Vercel", cat: "Developer", url: "https://mcp.vercel.com", auth: "oauth", verified: true, desc: "Projects and deployments" },
  { key: "datadog", name: "Datadog", cat: "Developer", url: "https://mcp.datadoghq.com/api/unstable/mcp-server/mcp", auth: "oauth", verified: true, desc: "Debug and resolve issues with logs, metrics and monitors" },
  { key: "codewords", name: "CodeWords", cat: "Developer", url: "", auth: "oauth", desc: "Build AI agents and automations by chatting" },
  { key: "macaly", name: "Macaly Cloud", cat: "Developer", url: "", auth: "oauth", desc: "Git repo, sandbox, database and hosting for apps built in chat" },
  { key: "softr", name: "Softr", cat: "Developer", url: "", auth: "oauth", desc: "Internal tools, workflows and databases" },
  { key: "huggingface", name: "Hugging Face", cat: "Developer", url: "https://huggingface.co/mcp", auth: "none", verified: true, desc: "Search models, datasets, Spaces and papers" },
  { key: "deepwiki", name: "DeepWiki", cat: "Developer", url: "https://mcp.deepwiki.com/mcp", auth: "none", verified: true, desc: "Ask about any public GitHub repo" },
  { key: "context7", name: "Context7", cat: "Developer", url: "https://mcp.context7.com/mcp", auth: "none", verified: true, desc: "Up-to-date library documentation" },
  { key: "cloudflare-docs", name: "Cloudflare Docs", cat: "Developer", url: "https://docs.mcp.cloudflare.com/mcp", auth: "none", verified: true, desc: "Search Cloudflare documentation" },
  { key: "figma", name: "Figma", cat: "Design & creative", url: "https://mcp.figma.com/mcp", auth: "oauth", verified: true, desc: "Generate diagrams and code from Figma designs" },
  { key: "canva", name: "Canva", cat: "Design & creative", url: "https://mcp.canva.com/mcp", auth: "oauth", verified: true, desc: "Search, create, autofill and export designs" },
  { key: "webflow", name: "Webflow", cat: "Design & creative", url: "https://mcp.webflow.com/mcp", auth: "oauth", verified: true, desc: "Design pages, manage CMS content and launch sites" },
  { key: "adobe", name: "Adobe", cat: "Design & creative", url: "", auth: "oauth", desc: "Design, combine and edit with Adobe tools" },
  { key: "cloudinary", name: "Cloudinary", cat: "Design & creative", url: "https://asset-management.mcp.cloudinary.com/sse", auth: "oauth", verified: true, desc: "Manage, transform and deliver images and videos" },
  { key: "orshot", name: "Orshot", cat: "Design & creative", url: "", auth: "oauth", desc: "Automate videos, PDFs and images from templates" },
  { key: "wonder", name: "Wonder", cat: "Design & creative", url: "", auth: "oauth", desc: "Design on a canvas where every design is real code" },
  { key: "moda", name: "Moda", cat: "Design & creative", url: "", auth: "oauth", desc: "Editable PowerPoints, ads, motion graphics and social" },
  { key: "goodnotes", name: "Goodnotes", cat: "Productivity", url: "", auth: "none", desc: "Turn AI insights into documents" },
  { key: "slack", name: "Slack", cat: "Communication", url: "https://mcp.slack.com/mcp", auth: "oauth", needsClient: true, desc: "Send messages, create canvases and search Slack" },
  { key: "webex", name: "Webex Meetings", cat: "Communication", url: "", auth: "oauth", desc: "AI-powered workflows for Webex meetings" },
  { key: "ringcentral", name: "RingCentral Chat", cat: "Communication", url: "", auth: "oauth", desc: "Team chat and collaboration" },
  { key: "tldv", name: "tl;dv", cat: "Communication", url: "https://mcp.tldv.io/mcp", auth: "oauth", verified: true, desc: "Meeting transcripts, notes and action items" },
  { key: "webull", name: "Webull", cat: "Finance & markets", url: "", auth: "oauth", desc: "Multi-asset trading and analysis" },
  { key: "alphavantage", name: "Alpha Vantage", cat: "Finance & markets", url: "https://mcp.alphavantage.co/mcp", auth: "oauth", verified: true, desc: "Stocks, options, fundamentals, earnings and news" },
  { key: "financialdatasets", name: "Financial Datasets", cat: "Finance & markets", url: "https://mcp.financialdatasets.ai/mcp", auth: "oauth", verified: true, desc: "Stock market data, filings and financial statements" },
  { key: "clearstreet", name: "Clear Street", cat: "Finance & markets", url: "", auth: "oauth", desc: "Research and analyze stocks and options" },
  { key: "mtnewswires", name: "MT Newswires", cat: "Finance & markets", url: "", auth: "oauth", desc: "Real-time global financial news" },
  { key: "datarails", name: "Datarails FinanceOS", cat: "Finance & markets", url: "", auth: "oauth", desc: "Consolidated financial data for your company" },
  { key: "stripe", name: "Stripe", cat: "Compliance & payments", url: "https://mcp.stripe.com", auth: "oauth", verified: true, desc: "Customers, payments and invoices" },
  { key: "paypal", name: "PayPal", cat: "Compliance & payments", url: "https://mcp.paypal.com/mcp", auth: "oauth", verified: true, desc: "Invoices, orders and transactions" },
  { key: "vanta", name: "Vanta", cat: "Compliance & payments", url: "https://mcp.vanta.com/mcp", auth: "oauth", verified: true, desc: "Trust management and compliance" },
  { key: "airwallex", name: "Airwallex Developer", cat: "Compliance & payments", url: "https://mcp.airwallex.com/mcp", auth: "oauth", verified: true, desc: "Payments and transfers on the Airwallex platform" },
  { key: "plaid", name: "Plaid Developer Tools", cat: "Compliance & payments", url: "https://api.dashboard.plaid.com/mcp/sse", auth: "oauth", desc: "Monitor and debug your Plaid integration" },
  { key: "intuit", name: "Intuit Developer", cat: "Compliance & payments", url: "", auth: "oauth", desc: "Build and test integrations with Intuit APIs" },
  { key: "shop", name: "Shop", cat: "Commerce & travel", url: "", auth: "oauth", desc: "Shop from your favorite brands" },
  { key: "otto", name: "Otto Travel", cat: "Commerce & travel", url: "", auth: "oauth", desc: "Plan, book and manage business travel" },
  { key: "supermetrics", name: "Supermetrics", cat: "Marketing & analytics", url: "https://mcp.supermetrics.com/mcp", auth: "oauth", verified: true, desc: "Google Ads, Facebook Ads, Google Analytics and 200+ sources" },
  { key: "similarweb", name: "Similarweb", cat: "Marketing & analytics", url: "https://mcp.similarweb.com/mcp", auth: "bearer", verified: true, desc: "Web, app and market data" },
  { key: "omni", name: "Omni Analytics", cat: "Marketing & analytics", url: "", auth: "oauth", desc: "Query your data in plain language" },
  { key: "eulerian", name: "Eulerian", cat: "Marketing & analytics", url: "", auth: "oauth", desc: "Analytics, attribution and audience segments" },
  { key: "intercom", name: "Intercom", cat: "Marketing & analytics", url: "https://mcp.intercom.com/mcp", auth: "oauth", verified: true, desc: "Conversations and contacts" },
  { key: "chatbase", name: "Chatbase", cat: "Marketing & analytics", url: "", auth: "oauth", desc: "Manage chatbot agents, sources and tickets" },
  { key: "theysaid", name: "Theysaid", cat: "Marketing & analytics", url: "", auth: "oauth", desc: "AI-powered usability tests" },
  { key: "zapier", name: "Zapier", cat: "Automation & forms", url: "https://mcp.zapier.com/api/mcp/mcp", auth: "oauth", verified: true, desc: "Automate workflows across thousands of apps" },
  { key: "ifttt", name: "IFTTT", cat: "Automation & forms", url: "", auth: "oauth", desc: "Connect, control and automate 1,000+ apps" },
  { key: "wix", name: "Wix", cat: "Automation & forms", url: "https://mcp.wix.com/mcp", auth: "oauth", verified: true, desc: "Sites, stores and bookings" },
  { key: "mastercard", name: "Mastercard Developers", cat: "Research & news", url: "", auth: "none", desc: "Mastercard APIs, docs and guides" },
  { key: "icd10", name: "ICD-10 Codes", cat: "Research & news", url: "", auth: "none", desc: "ICD-10-CM and ICD-10-PCS code sets" },
  { key: "cna", name: "CNA Taiwan News", cat: "Research & news", url: "", auth: "none", desc: "Taiwan CNA news with sourced answers" },
  { key: "attio", name: "Attio", cat: "CRM & sales", url: "https://mcp.attio.com/mcp", auth: "oauth", verified: true, desc: "CRM records, notes and tasks" },
  { key: "close", name: "Close", cat: "CRM & sales", url: "https://mcp.close.com/mcp", auth: "oauth", verified: true, desc: "Leads, calls and pipelines" },
  { key: "square", name: "Square", cat: "Compliance & payments", url: "https://mcp.squareup.com/sse", auth: "oauth", verified: true, desc: "Payments, orders, inventory and customers" },
  { key: "mercadopago", name: "Mercado Pago", cat: "Compliance & payments", url: "https://mcp.mercadopago.com/mcp", auth: "bearer", verified: true, desc: "Payments for Latin America (access token)" },
  { key: "daloopa", name: "Daloopa", cat: "Compliance & payments", url: "https://mcp.daloopa.com/server/mcp", auth: "oauth", verified: true, desc: "Company fundamentals from SEC filings" },
  { key: "supabase", name: "Supabase", cat: "Developer", url: "https://mcp.supabase.com/mcp", auth: "oauth", verified: true, desc: "Postgres databases, auth and projects" },
  { key: "neon", name: "Neon", cat: "Developer", url: "https://mcp.neon.tech/mcp", auth: "oauth", verified: false, desc: "Serverless Postgres" },
  { key: "stytch", name: "Stytch", cat: "Developer", url: "https://mcp.stytch.dev/mcp", auth: "oauth", verified: true, desc: "Authentication setup and settings" },
  { key: "globalping", name: "Globalping", cat: "Developer", url: "https://mcp.globalping.dev/sse", auth: "oauth", verified: true, desc: "Ping, traceroute and DNS tests worldwide" },
  { key: "postman", name: "Postman", cat: "Developer", url: "https://mcp.postman.com/mcp", auth: "bearer", verified: false, desc: "API collections and tests (API key)" },
  { key: "posthog", name: "PostHog", cat: "Marketing & analytics", url: "https://mcp.posthog.com/mcp", auth: "bearer", verified: false, desc: "Product analytics and feature flags (API key)" },
  { key: "thoughtspot", name: "ThoughtSpot", cat: "Marketing & analytics", url: "https://agent.thoughtspot.app/mcp", auth: "oauth", verified: true, desc: "Ask questions of business data" },
  { key: "egnyte", name: "Egnyte", cat: "Files & docs", url: "https://mcp-server.egnyte.com/sse", auth: "oauth", verified: true, desc: "Company files and folders" },
  { key: "fireflies", name: "Fireflies", cat: "Communication", url: "https://api.fireflies.ai/mcp", auth: "oauth", verified: true, desc: "Meeting transcripts and summaries" },
  { key: "audioscrape", name: "Audioscrape", cat: "Marketing & analytics", url: "https://mcp.audioscrape.com", auth: "oauth", verified: true, desc: "Search podcasts and audio transcripts" },
  { key: "mslearn", name: "Microsoft Learn", cat: "Developer", url: "https://learn.microsoft.com/api/mcp", auth: "none", verified: true, desc: "Search Microsoft and Azure docs" },
  { key: "gitmcp", name: "GitMCP", cat: "Developer", url: "https://gitmcp.io/docs", auth: "none", verified: false, desc: "Docs for any GitHub project" },
  { key: "coingecko", name: "CoinGecko", cat: "Compliance & payments", url: "https://mcp.api.coingecko.com/mcp", auth: "none", verified: false, desc: "Crypto prices and market data" },
  { key: "cf-observability", name: "Cloudflare Observability", cat: "Developer", url: "https://observability.mcp.cloudflare.com/mcp", auth: "oauth", verified: true, desc: "Worker logs and analytics" },
  { key: "cf-radar", name: "Cloudflare Radar", cat: "Marketing & analytics", url: "https://radar.mcp.cloudflare.com/mcp", auth: "oauth", verified: true, desc: "Internet traffic trends and outages" },
  { key: "cf-browser", name: "Cloudflare Browser", cat: "Developer", url: "https://browser.mcp.cloudflare.com/mcp", auth: "oauth", verified: true, desc: "Fetch pages, screenshots and markdown" },
  { key: "cf-builds", name: "Cloudflare Builds", cat: "Developer", url: "https://builds.mcp.cloudflare.com/mcp", auth: "oauth", verified: true, desc: "Workers build status and logs" },
  { key: "cf-aigateway", name: "Cloudflare AI Gateway", cat: "Developer", url: "https://ai-gateway.mcp.cloudflare.com/mcp", auth: "oauth", verified: true, desc: "AI request logs and costs" },
  { key: "cf-autorag", name: "Cloudflare AI Search", cat: "Developer", url: "https://autorag.mcp.cloudflare.com/mcp", auth: "oauth", verified: true, desc: "Search your indexed documents" },
  { key: "cf-dns", name: "Cloudflare DNS Analytics", cat: "Developer", url: "https://dns-analytics.mcp.cloudflare.com/mcp", auth: "oauth", verified: true, desc: "DNS performance and debugging" },
  { key: "cf-graphql", name: "Cloudflare GraphQL", cat: "Marketing & analytics", url: "https://graphql.mcp.cloudflare.com/mcp", auth: "oauth", verified: true, desc: "Account analytics via GraphQL" },
  { key: "cf-containers", name: "Cloudflare Containers", cat: "Developer", url: "https://containers.mcp.cloudflare.com/mcp", auth: "oauth", verified: true, desc: "Run code in a sandbox container" },
  { key: "cf-auditlogs", name: "Cloudflare Audit Logs", cat: "Developer", url: "https://auditlogs.mcp.cloudflare.com/mcp", auth: "oauth", verified: true, desc: "Who changed what in your account" },
  { key: "klaviyo", name: "Klaviyo", cat: "Marketing & analytics", url: "https://mcp.klaviyo.com/mcp", auth: "oauth", verified: true, desc: "Email and SMS marketing: lists, campaigns and flows" },
  { key: "airtable", name: "Airtable", cat: "Productivity", url: "https://mcp.airtable.com/mcp", auth: "oauth", verified: true, desc: "Read and update bases, tables and records" },
  { key: "ramp", name: "Ramp", cat: "Finance & markets", url: "https://mcp.ramp.com/mcp", auth: "oauth", verified: true, desc: "Business cards, spend and expense data" },
  { key: "dropbox", name: "Dropbox", cat: "Files & docs", url: "https://mcp.dropbox.com/mcp", auth: "oauth", verified: true, desc: "Find, read and organize files" },
  { key: "ahrefs", name: "Ahrefs", cat: "Marketing & analytics", url: "https://api.ahrefs.com/mcp/mcp", auth: "oauth", verified: true, desc: "SEO: keywords, backlinks and competitor traffic" },
  { key: "mercury", name: "Mercury", cat: "Finance & markets", url: "https://mcp.mercury.com/mcp", auth: "bearer", verified: true, desc: "Business bank accounts and transactions (API token)" },
  { key: "xero", name: "Xero", cat: "Finance & markets", url: "https://mcp.xero.com/mcp", auth: "bearer", verified: true, desc: "Accounting: invoices, contacts and reports" },
  { key: "semrush", name: "Semrush", cat: "Marketing & analytics", url: "https://mcp.semrush.com/v1/mcp", auth: "oauth", verified: true, desc: "SEO and market research data" },
  { key: "make", name: "Make", cat: "Automation & forms", url: "https://mcp.make.com", auth: "oauth", verified: true, desc: "Run your Make.com scenarios" },
  { key: "apify", name: "Apify", cat: "Research & news", url: "https://mcp.apify.com", auth: "bearer", verified: true, desc: "Ready-made web scrapers and data actors (API token)" },
  { key: "resend", name: "Resend", cat: "Email & calendar", url: "https://mcp.resend.com/mcp", auth: "oauth", verified: true, desc: "Send transactional email" },
  { key: "buffer", name: "Buffer", cat: "Marketing & analytics", url: "https://mcp.buffer.com/mcp", auth: "oauth", verified: true, desc: "Schedule social media posts" },
  { key: "miro", name: "Miro", cat: "Design & creative", url: "https://mcp.miro.com/", auth: "oauth", verified: true, desc: "Boards, sticky notes and diagrams" },
  { key: "granola", name: "Granola", cat: "Communication", url: "https://mcp.granola.ai/mcp", auth: "oauth", verified: true, desc: "Meeting notes and transcripts" },
  { key: "mixpanel", name: "Mixpanel", cat: "Marketing & analytics", url: "https://mcp.mixpanel.com/mcp", auth: "oauth", verified: true, desc: "Product analytics and funnels" },
  { key: "docusign", name: "Docusign", cat: "Productivity", url: "https://mcp.docusign.com/mcp", auth: "oauth", verified: true, desc: "Send and track agreements for signature" },
  { key: "hex", name: "Hex", cat: "Marketing & analytics", url: "https://app.hex.tech/mcp", auth: "oauth", verified: true, desc: "Data notebooks and analysis" },
  { key: "bitly", name: "Bitly", cat: "Marketing & analytics", url: "https://api-ssl.bitly.com/v4/mcp", auth: "bearer", verified: true, desc: "Short links and click stats (API token)" },
  { key: "jam", name: "Jam", cat: "Developer", url: "https://mcp.jam.dev/mcp", auth: "oauth", verified: true, desc: "Bug reports with screen recordings" },
  { key: "grafana", name: "Grafana", cat: "Developer", url: "https://mcp.grafana.com/mcp", auth: "oauth", verified: true, desc: "Dashboards, metrics and alerts" },
  { key: "wise", name: "Wise", cat: "Finance & markets", url: "https://mcp.wise.com/mcp", auth: "oauth", verified: true, desc: "Multi-currency balances and transfers" },
  { key: "amplitude", name: "Amplitude", cat: "Marketing & analytics", url: "https://mcp.amplitude.com/mcp", auth: "oauth", verified: true, desc: "Product analytics and charts" },
  { key: "kiwi_com", name: "Kiwi.com", cat: "Commerce & travel", url: "https://mcp.kiwi.com", auth: "none", verified: true, desc: "Search cheap flights" },
  { key: "lovable", name: "Lovable", cat: "Developer", url: "https://mcp.lovable.dev/mcp", auth: "oauth", verified: true, desc: "Build web apps from a description" },
  { key: "instacart", name: "Instacart", cat: "Commerce & travel", url: "https://mcp.instacart.com/mcp", auth: "none", verified: true, desc: "Grocery product search and shopping lists" },
  { key: "gamma", name: "Gamma", cat: "Design & creative", url: "https://mcp.gamma.app/mcp", auth: "oauth", verified: true, desc: "Presentations and web pages from a prompt" },
  { key: "netlify", name: "Netlify", cat: "Developer", url: "https://netlify-mcp.netlify.app/mcp", auth: "oauth", verified: true, desc: "Deploy and manage websites" },
  { key: "render", name: "Render", cat: "Developer", url: "https://mcp.render.com/mcp", auth: "oauth", verified: true, desc: "Deploy services and databases" },
  { key: "zillow", name: "Zillow", cat: "Research & news", url: "https://mcp.zillow.com/mcp", auth: "oauth", verified: true, desc: "Home listings and real estate data" },
  { key: "prisma", name: "Prisma", cat: "Developer", url: "https://mcp.prisma.io/mcp", auth: "oauth", verified: true, desc: "Postgres databases" },
  { key: "bright_data", name: "Bright Data", cat: "Research & news", url: "https://mcp.brightdata.com/mcp", auth: "oauth", verified: true, desc: "Web data and search at scale" },
  { key: "railway", name: "Railway", cat: "Developer", url: "https://mcp.railway.app/mcp", auth: "oauth", verified: true, desc: "Deploy apps and databases" },
  { key: "tavily", name: "Tavily", cat: "Research & news", url: "https://mcp.tavily.com/mcp/", auth: "oauth", verified: true, desc: "AI web search and page extraction" },
  { key: "firecrawl", name: "Firecrawl", cat: "Research & news", url: "https://mcp.firecrawl.dev/mcp", auth: "none", verified: true, desc: "Turn websites into clean data" },
];

class AuthNeeded extends Error { constructor(msg, www) { super(msg); this.www = www; } }

// ---------------------------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------------------------
async function readSseUntil(reader, state, wantId) {
  // state: { buf, pending: Map } — returns the JSON-RPC message with id === wantId
  for (;;) {
    if (state.pending.has(wantId)) { const m = state.pending.get(wantId); state.pending.delete(wantId); return m; }
    const { value, done } = await reader.read();
    if (done) throw new Error("The connector closed the stream before answering.");
    state.buf += value.replace(/\r\n/g, "\n");
    let i;
    while ((i = state.buf.indexOf("\n\n")) >= 0) {
      const block = state.buf.slice(0, i); state.buf = state.buf.slice(i + 2);
      let event = "message", data = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data += (data ? "\n" : "") + line.slice(5).replace(/^ /, "");
      }
      if (event === "endpoint") { state.endpoint = data.trim(); state.pending.set("__endpoint", data.trim()); continue; }
      if (!data) continue;
      const m = parse(data, null);
      if (!m) continue;
      const list = Array.isArray(m) ? m : [m];
      for (const x of list) if (x && x.id != null && (x.result !== undefined || x.error !== undefined)) state.pending.set(x.id, x);
    }
  }
}

function withTimeout(p, ms, what) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error((what || "Connector") + " timed out after " + Math.round(ms / 1000) + "s")), ms))]);
}

// Opens a session against one connector. Returns { call(method, params), close() }.
export async function openSession(env, conn, token) {
  const url = safeUrl(conn.url).toString();
  const baseHeaders = { "user-agent": "Novion/2.0" };
  if (token) baseHeaders.authorization = "Bearer " + token;
  let nextId = 1;
  const useSse = conn.transport === "sse" || (conn.transport !== "http" && /\/sse\/?$/.test(new URL(url).pathname));

  if (!useSse) {
    let sessionId = null;
    const post = async (msg, expectReply) => {
      const h = Object.assign({ "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": PROTOCOL }, baseHeaders);
      if (sessionId) h["mcp-session-id"] = sessionId;
      const res = await fetch(url, { method: "POST", headers: h, body: JSON.stringify(msg) });
      const sid = res.headers.get("mcp-session-id"); if (sid) sessionId = sid;
      if (res.status === 401 || res.status === 403) { const www = res.headers.get("www-authenticate") || ""; try { await res.body.cancel(); } catch {} throw new AuthNeeded("This connector needs you to sign in again.", www); }
      if (!expectReply) { try { await res.body.cancel(); } catch {} return null; }
      if (!res.ok) { const t = await res.text().catch(() => ""); const e = new Error("Connector HTTP " + res.status + ": " + t.slice(0, 200)); e.status = res.status; throw e; }
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("text/event-stream")) {
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        const m = await readSseUntil(reader, { buf: "", pending: new Map() }, msg.id);
        try { await reader.cancel(); } catch {}
        return m;
      }
      const j = await res.json();
      if (Array.isArray(j)) return j.find((x) => x.id === msg.id) || j[0];
      return j;
    };
    const call = async (method, params) => {
      const id = nextId++;
      const m = await withTimeout(post({ jsonrpc: "2.0", id, method, params: params || {} }, true), 45000, conn.name || "Connector");
      if (m && m.error) throw new Error((m.error.message || "Connector error") + (m.error.data ? ": " + JSON.stringify(m.error.data).slice(0, 200) : ""));
      return m ? m.result : null;
    };
    const init = await call("initialize", { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: CLIENT_INFO });
    await post({ jsonrpc: "2.0", method: "notifications/initialized" }, false).catch(() => {});
    return { info: init, call, close: async () => { if (sessionId) { try { await fetch(url, { method: "DELETE", headers: Object.assign({ "mcp-session-id": sessionId }, baseHeaders) }); } catch {} } } };
  }

  // Older HTTP+SSE transport
  const res = await fetch(url, { headers: Object.assign({ accept: "text/event-stream" }, baseHeaders) });
  if (res.status === 401 || res.status === 403) { const www = res.headers.get("www-authenticate") || ""; try { await res.body.cancel(); } catch {} throw new AuthNeeded("This connector needs you to sign in again.", www); }
  if (!res.ok) throw new Error("Connector HTTP " + res.status);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  const state = { buf: "", pending: new Map() };
  const ep = await withTimeout(readSseUntil(reader, state, "__endpoint"), 15000, "Connector handshake");
  const endpoint = new URL(ep, url).toString();
  const send = async (msg) => {
    const r = await fetch(endpoint, { method: "POST", headers: Object.assign({ "content-type": "application/json" }, baseHeaders), body: JSON.stringify(msg) });
    if (r.status === 401) throw new AuthNeeded("This connector needs you to sign in again.", r.headers.get("www-authenticate") || "");
    try { await r.body.cancel(); } catch {}
  };
  const call = async (method, params) => {
    const id = nextId++;
    await send({ jsonrpc: "2.0", id, method, params: params || {} });
    const m = await withTimeout(readSseUntil(reader, state, id), 45000, conn.name || "Connector");
    if (m.error) throw new Error(m.error.message || "Connector error");
    return m.result;
  };
  const init = await call("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: CLIENT_INFO });
  await send({ jsonrpc: "2.0", method: "notifications/initialized" }).catch(() => {});
  return { info: init, call, close: async () => { try { await reader.cancel(); } catch {} } };
}

// ---------------------------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------------------------
async function tokenFor(env, conn) {
  if (conn.auth === "none") return null;
  const s = await unseal(env, conn.secret);
  if (!s) return null;
  if (conn.auth === "bearer") return s.token || null;
  if (s.expires_at && s.refresh_token && Date.now() > s.expires_at - 60000) {
    try {
      const form = new URLSearchParams({ grant_type: "refresh_token", refresh_token: s.refresh_token, client_id: s.client_id });
      if (s.client_secret) form.set("client_secret", s.client_secret);
      if (s.resource && !/googleapis\.com/.test(s.token_endpoint)) form.set("resource", s.resource);
      const r = await fetch(s.token_endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body: form });
      const t = await r.json();
      if (t.access_token) {
        s.access_token = t.access_token;
        if (t.refresh_token) s.refresh_token = t.refresh_token;
        s.expires_at = t.expires_in ? Date.now() + t.expires_in * 1000 : 0;
        await run(env, "UPDATE connectors SET secret = ?, updated = ? WHERE id = ?", await seal(env, s), now(), conn.id);
      }
    } catch {}
  }
  return s.access_token || null;
}

// ---------------------------------------------------------------------------------------------
// OAuth 2.1 for MCP
// ---------------------------------------------------------------------------------------------
async function getJson(u) {
  try { const r = await fetch(u, { headers: { accept: "application/json" } }); if (!r.ok) return null; return await r.json(); } catch { return null; }
}
async function discover(mcpUrl) {
  const u = new URL(mcpUrl);
  let resourceMeta = null;
  // 1. Ask the server: a 401 should carry resource_metadata in WWW-Authenticate.
  try {
    const r = await fetch(mcpUrl, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: CLIENT_INFO } }) });
    const www = r.headers.get("www-authenticate") || "";
    try { await r.body.cancel(); } catch {}
    const m = www.match(/resource_metadata="([^"]+)"/);
    if (m) resourceMeta = await getJson(m[1]);
  } catch {}
  const path = u.pathname.replace(/\/$/, "");
  if (!resourceMeta) resourceMeta = await getJson(u.origin + "/.well-known/oauth-protected-resource" + path);
  if (!resourceMeta) resourceMeta = await getJson(u.origin + "/.well-known/oauth-protected-resource");
  const issuer = (resourceMeta && resourceMeta.authorization_servers && resourceMeta.authorization_servers[0]) || u.origin;
  const iu = new URL(issuer);
  const ipath = iu.pathname.replace(/\/$/, "");
  let as = null;
  for (const c of [
    iu.origin + "/.well-known/oauth-authorization-server" + ipath,
    iu.origin + "/.well-known/openid-configuration" + ipath,
    issuer.replace(/\/$/, "") + "/.well-known/openid-configuration",
    iu.origin + "/.well-known/oauth-authorization-server",
  ]) { as = await getJson(c); if (as && as.authorization_endpoint) break; as = null; }
  if (!as) as = { authorization_endpoint: iu.origin + "/authorize", token_endpoint: iu.origin + "/token", registration_endpoint: iu.origin + "/register" };
  return { as, resource: (resourceMeta && resourceMeta.resource) || mcpUrl, scopes: (resourceMeta && resourceMeta.scopes_supported) || as.scopes_supported || null };
}

export async function startOAuth(env, user, conn, origin, manual) {
  const d = await discover(conn.url);
  const redirect = origin + "/api/oauth/callback";
  let clientId = manual && manual.client_id, clientSecret = manual && manual.client_secret;
  if (!clientId) {
    if (!d.as.registration_endpoint) { const e = new Error("This app needs its own OAuth client ID (it doesn't allow automatic sign-up). Create one on the app's developer site with redirect URL " + redirect + ", then paste the client ID and secret."); e.needsClient = true; e.redirect = redirect; throw e; }
    const r = await fetch(d.as.registration_endpoint, {
      method: "POST", headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ client_name: "Novion", redirect_uris: [redirect], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", client_uri: origin }),
    });
    const reg = await r.json().catch(() => ({}));
    if (!reg.client_id) throw new Error("Client registration failed (" + r.status + "): " + JSON.stringify(reg).slice(0, 200));
    clientId = reg.client_id; clientSecret = reg.client_secret || null;
  }
  const verifier = randomToken(48);
  const challenge = b64url(await sha256(verifier));
  const state = randomToken(24);
  await run(env, "INSERT INTO oauth_states (state, user_id, connector_id, data, created) VALUES (?, ?, ?, ?, ?)", state, user.id, conn.id,
    await seal(env, { verifier, client_id: clientId, client_secret: clientSecret, token_endpoint: d.as.token_endpoint, redirect, resource: d.resource }), now());
  const a = new URL(d.as.authorization_endpoint);
  a.searchParams.set("response_type", "code");
  a.searchParams.set("client_id", clientId);
  a.searchParams.set("redirect_uri", redirect);
  a.searchParams.set("code_challenge", challenge);
  a.searchParams.set("code_challenge_method", "S256");
  a.searchParams.set("state", state);
  if (/accounts\.google\.com$/.test(a.hostname)) { a.searchParams.set("access_type", "offline"); a.searchParams.set("prompt", "consent"); }
  else a.searchParams.set("resource", d.resource);
  if (d.scopes && d.scopes.length) a.searchParams.set("scope", d.scopes.join(" "));
  return a.toString();
}

function donePage(ok, msg, connId) {
  const payload = JSON.stringify({ type: "novion-oauth", ok, msg, id: connId }).replace(/</g, "\\u003c");
  const html = "<!doctype html><meta charset=utf-8><title>Novion</title><body style=\"background:#0b0b0c;color:#e8e8ea;font:15px system-ui;display:grid;place-items:center;height:100vh;margin:0\"><div style=\"text-align:center\"><p>" +
    (ok ? "Connected. You can close this window." : "Could not connect: " + String(msg).replace(/[<>&]/g, "")) + "</p><p><a style=\"color:#9aa4ff\" href=\"/\">Back to Novion</a></p></div><script>try{if(window.opener){window.opener.postMessage(" + payload + ",location.origin);setTimeout(function(){window.close()},600)}else{setTimeout(function(){location.href='/?settings=connectors'},1200)}}catch(e){}</script>";
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}

export async function oauthCallback(env, req) {
  const u = new URL(req.url);
  const state = u.searchParams.get("state") || "";
  const row = await one(env, "SELECT * FROM oauth_states WHERE state = ?", state);
  if (!row) return donePage(false, "That sign-in link expired. Try connecting again.");
  await run(env, "DELETE FROM oauth_states WHERE state = ? OR created < ?", state, now() - 3600000);
  if (u.searchParams.get("error")) return donePage(false, u.searchParams.get("error_description") || u.searchParams.get("error"), row.connector_id);
  const s = await unseal(env, row.data);
  const form = new URLSearchParams({ grant_type: "authorization_code", code: u.searchParams.get("code") || "", redirect_uri: s.redirect, client_id: s.client_id, code_verifier: s.verifier });
  if (!/googleapis\.com/.test(s.token_endpoint)) form.set("resource", s.resource);
  if (s.client_secret) form.set("client_secret", s.client_secret);
  const r = await fetch(s.token_endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body: form });
  const text = await r.text();
  let t = parse(text, null);
  if (!t) t = Object.fromEntries(new URLSearchParams(text));
  if (!t.access_token) return donePage(false, "Token exchange failed: " + text.slice(0, 160), row.connector_id);
  const secret = { access_token: t.access_token, refresh_token: t.refresh_token || null, expires_at: t.expires_in ? Date.now() + t.expires_in * 1000 : 0, token_endpoint: s.token_endpoint, client_id: s.client_id, client_secret: s.client_secret, resource: s.resource };
  await run(env, "UPDATE connectors SET secret = ?, status = 'connected', enabled = 1, updated = ? WHERE id = ? AND user_id = ?", await seal(env, secret), now(), row.connector_id, row.user_id);
  const conn = await one(env, "SELECT * FROM connectors WHERE id = ?", row.connector_id);
  try { await refreshTools(env, conn); } catch {}
  return donePage(true, "", row.connector_id);
}

// ---------------------------------------------------------------------------------------------
// Tool discovery and calls
// ---------------------------------------------------------------------------------------------
export async function refreshTools(env, conn) {
  let sess;
  try {
    sess = await openSession(env, conn, await tokenFor(env, conn));
    const tools = [];
    let cursor;
    for (let page = 0; page < 5; page++) {
      const r = await sess.call("tools/list", cursor ? { cursor } : {});
      for (const t of (r && r.tools) || []) tools.push({ name: t.name, description: clip(t.description || "", 900), inputSchema: t.inputSchema || { type: "object", properties: {} }, readOnly: !!(t.annotations && t.annotations.readOnlyHint) });
      cursor = r && r.nextCursor;
      if (!cursor) break;
    }
    await run(env, "UPDATE connectors SET tools = ?, status = 'connected', updated = ? WHERE id = ?", JSON.stringify(tools), now(), conn.id);
    return tools;
  } catch (e) {
    const status = e instanceof AuthNeeded ? "needs_auth" : "error";
    await run(env, "UPDATE connectors SET status = ?, updated = ? WHERE id = ?", status + ":" + String(e.message).slice(0, 200), now(), conn.id);
    throw e;
  } finally { if (sess) sess.close(); }
}

// Opens sessions lazily during one chat turn and reuses them for every call in that turn.
export function connectorPool(env) {
  const open = new Map();
  return {
    async call(conn, toolName, args) {
      let s = open.get(conn.id);
      if (!s) { s = await openSession(env, conn, await tokenFor(env, conn)); open.set(conn.id, s); }
      const r = await s.call("tools/call", { name: toolName, arguments: args || {} });
      const parts = [];
      const images = [];
      for (const c of (r && r.content) || []) {
        if (c.type === "text") parts.push(c.text);
        else if (c.type === "image") images.push({ mime: c.mimeType, data: c.data });
        else if (c.type === "resource" && c.resource) parts.push(c.resource.text || ("[resource " + (c.resource.uri || "") + "]"));
        else if (c.type === "resource_link") parts.push("[link] " + (c.name || "") + " " + (c.uri || ""));
      }
      if (!parts.length && r && r.structuredContent) parts.push(JSON.stringify(r.structuredContent));
      return { ok: !(r && r.isError), text: parts.join("\n\n") || (images.length ? "[returned " + images.length + " image(s)]" : "(no output)"), images };
    },
    async closeAll() { for (const s of open.values()) await s.close(); open.clear(); },
  };
}

// Tool names shown to the model: c_<connector>__<tool>, max 64 chars.
export function mcpToolName(conn, tool) {
  const base = "c_" + slug(conn.name, 14) + "__";
  return (base + tool.replace(/[^a-zA-Z0-9_-]/g, "_")).slice(0, 64);
}

// ---------------------------------------------------------------------------------------------
// HTTP routes
// ---------------------------------------------------------------------------------------------
function view(c) {
  const tools = parse(c.tools, []);
  const off = parse(c.disabled_tools, []);
  const pre = DIRECTORY.find((d) => d.key === c.preset) || {};
  return { id: c.id, name: c.name, url: c.url, auth: c.auth, transport: c.transport, enabled: !!c.enabled, status: c.status || "new", preset: c.preset, needsClient: !!pre.needsClient, clientHelp: pre.clientHelp || null, keyUrl: pre.keyUrl || null, tools: tools.map((t) => ({ name: t.name, description: t.description, readOnly: t.readOnly, enabled: !off.includes(t.name) })), hasSecret: !!c.secret };
}

export async function connectorRoutes(env, req, path, user) {
  const origin = new URL(req.url).origin;
  if (path === "/api/connectors" && req.method === "GET") {
    const rows = await all(env, "SELECT * FROM connectors WHERE user_id = ? ORDER BY created", user.id);
    return json({ connectors: rows.map(view), directory: DIRECTORY, categories: CATEGORIES });
  }
  const b = await body(req);
  const get = async () => { const c = await one(env, "SELECT * FROM connectors WHERE id = ? AND user_id = ?", b.id, user.id); if (!c) throw new Error("Connector not found"); return c; };
  try {
    if (path === "/api/connectors/add") {
      const preset = DIRECTORY.find((d) => d.key === b.preset);
      const url = String(b.url || (preset && preset.url) || "").trim();
      safeUrl(url);
      const name = String(b.name || (preset && preset.name) || new URL(url).hostname).slice(0, 40);
      const auth = ["none", "bearer", "oauth"].includes(b.auth) ? b.auth : (preset ? preset.auth : "none");
      const transport = ["auto", "http", "sse"].includes(b.transport) ? b.transport : "auto";
      { const cn = await __one(env, "SELECT COUNT(*) n FROM connectors WHERE user_id = ?", user.id); const lm = await __countLimit(env, user, "pipelines", cn ? cn.n : 0); if (lm) return err(lm, 402); }
      const id = uid("c");
      const secret = auth === "bearer" && b.token ? await seal(env, { token: String(b.token).trim() }) : null;
      await run(env, "INSERT INTO connectors (id, user_id, name, url, transport, auth, secret, enabled, status, preset, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'new', ?, ?, ?)", id, user.id, name, url, transport, auth, secret, preset ? preset.key : null, now(), now());
      const conn = await one(env, "SELECT * FROM connectors WHERE id = ?", id);
      if (auth === "oauth") {
        try {
          const authUrl = await startOAuth(env, user, conn, origin, b.client_id ? { client_id: b.client_id, client_secret: b.client_secret } : null);
          return json({ connector: view(conn), authUrl });
        } catch (e) { e.message = e.message; b.id = id; throw e; }
      }
      let error = null;
      try { await refreshTools(env, conn); } catch (e) { error = e.message; }
      return json({ connector: view(await one(env, "SELECT * FROM connectors WHERE id = ?", id)), error });
    }
    if (path === "/api/connectors/auth") { const c = await get(); return json({ authUrl: await startOAuth(env, user, c, origin, b.client_id ? { client_id: b.client_id, client_secret: b.client_secret } : null) }); }
    if (path === "/api/connectors/token") { const c = await get(); await run(env, "UPDATE connectors SET secret = ?, auth = 'bearer' WHERE id = ?", await seal(env, { token: String(b.token || "").trim() }), c.id); const c2 = await get(); let error = null; try { await refreshTools(env, c2); } catch (e) { error = e.message; } return json({ connector: view(await get()), error }); }
    if (path === "/api/connectors/refresh") { const c = await get(); let error = null; try { await refreshTools(env, c); } catch (e) { error = e.message; } return json({ connector: view(await get()), error }); }
    if (path === "/api/connectors/toggle") { const c = await get(); await run(env, "UPDATE connectors SET enabled = ? WHERE id = ?", b.enabled ? 1 : 0, c.id); return json({ connector: view(await get()) }); }
    if (path === "/api/connectors/tool") {
      const c = await get();
      const off = new Set(parse(c.disabled_tools, []));
      if (b.enabled) off.delete(b.tool); else off.add(b.tool);
      await run(env, "UPDATE connectors SET disabled_tools = ? WHERE id = ?", JSON.stringify([...off]), c.id);
      return json({ connector: view(await get()) });
    }
    if (path === "/api/connectors/delete") { await run(env, "DELETE FROM connectors WHERE id = ? AND user_id = ?", b.id, user.id); return json({ ok: true }); }
  } catch (e) { return json({ error: e.message, needsClient: !!e.needsClient, redirect: e.redirect || origin + "/api/oauth/callback", id: b.id || null }, 400); }
  return err("Not found", 404);
}
