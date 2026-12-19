import { mcpSession } from './mcp_client.js';
const get = (o, p) => (!p ? o : p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o));
const num = (v) => Number(v) || 0;
const ymd = (d) => d.toISOString().slice(0, 10);

// env here is the per-owner env from core.envFor (vault secrets + allowed Worker secrets).
export async function http(env, cfg) {
  const token = cfg.secret ? env[cfg.secret] : null;
  if (cfg.secret && !token) throw new Error('Token "' + cfg.secret + '" is not set. Add it under Tokens.');
  const url = new URL(cfg.url);
  for (const [k, v] of Object.entries(cfg.query || {})) url.searchParams.set(k, v);
  const headers = { Accept: 'application/json', ...(cfg.headers || {}) };
  if (token) headers[cfg.header_name || 'Authorization'] = (cfg.header_prefix ?? 'Bearer ') + token;
  const init = { method: cfg.method || 'GET', headers };
  if (cfg.body !== undefined) { headers['content-type'] = 'application/json'; init.body = JSON.stringify(cfg.body); }
  const res = await fetch(url, init);
  const text = await res.text();
  if (!res.ok) throw new Error(init.method + ' ' + url.origin + url.pathname + ' -> ' + res.status + ' ' + text.slice(0, 200));
  return text ? JSON.parse(text) : {};
}
async function restPull(env, cfg) {
  const items = get(await http(env, cfg), cfg.items_path);
  if (!Array.isArray(items)) throw new Error('items_path "' + cfg.items_path + '" is not an array');
  return items.map((it) => ({ kind: cfg.kind || 'item', external_id: String(get(it, cfg.id_field || 'id')), data: it }));
}
const sumAction = (arr) => (arr || []).filter((a) => /purchase/.test(a.action_type)).reduce((s, a) => Math.max(s, num(a.value)), 0);
const FB = 'https://graph.facebook.com/v21.0';

// group: custom | app | ads  (shown in the Connectors page)
export const CONNECTORS = {
  mcp: { group: 'custom', name: 'MCP server (custom)', description: 'Connect any remote MCP server by URL. Its tools become available to the Assistant.', fields: ['url', 'secret'],
    pull: async (env, c) => (await (await mcpSession(env, c)).list()).map((t) => ({ kind: 'mcp_tools', external_id: t.name, data: t })) },
  rest: { group: 'custom', name: 'REST API (custom)', description: 'Pull a JSON list from any API.', fields: ['url', 'items_path', 'id_field', 'kind', 'secret', 'header_name', 'header_prefix'], pull: restPull },
  webhook: { group: 'custom', name: 'Inbound webhook', description: 'Anything can POST JSON to its ingest URL (shown once when you create it).', fields: [], pull: null },
  shopify: { group: 'app', name: 'Shopify', description: 'Orders or products.', fields: ['shop', 'resource=orders', 'secret=SHOPIFY_TOKEN'],
    pull: (env, c) => restPull(env, { url: 'https://' + c.shop + '/admin/api/2024-10/' + (c.resource || 'orders') + '.json', query: { limit: 250 }, items_path: c.resource || 'orders', kind: c.resource || 'orders', secret: c.secret || 'SHOPIFY_TOKEN', header_name: 'X-Shopify-Access-Token', header_prefix: '' }) },
  ebay: { group: 'app', name: 'eBay', description: 'Orders or listings (needs an eBay user OAuth token).', fields: ['resource=orders', 'secret=EBAY_TOKEN'],
    pull: (env, c) => c.resource === 'listings'
      ? restPull(env, { url: 'https://api.ebay.com/sell/inventory/v1/inventory_item', query: { limit: 100 }, items_path: 'inventoryItems', id_field: 'sku', kind: 'listings', secret: c.secret || 'EBAY_TOKEN' })
      : restPull(env, { url: 'https://api.ebay.com/sell/fulfillment/v1/order', query: { limit: 200 }, items_path: 'orders', id_field: 'orderId', kind: 'orders', secret: c.secret || 'EBAY_TOKEN' }) },
  facebook: { group: 'app', name: 'Facebook Page', description: 'Page posts. Also a publish target.', fields: ['page_id', 'secret=META_TOKEN'],
    pull: (env, c) => restPull(env, { url: FB + '/' + c.page_id + '/posts', query: { fields: 'id,message,created_time,permalink_url', limit: 50 }, items_path: 'data', kind: 'posts', secret: c.secret || 'META_TOKEN' }) },
  instagram: { group: 'app', name: 'Instagram', description: 'Media for an IG business account. Also a publish target (images).', fields: ['ig_user_id', 'secret=META_TOKEN'],
    pull: (env, c) => restPull(env, { url: FB + '/' + c.ig_user_id + '/media', query: { fields: 'id,caption,media_type,permalink,timestamp,like_count,comments_count', limit: 50 }, items_path: 'data', kind: 'media', secret: c.secret || 'META_TOKEN' }) },
  x: { group: 'app', name: 'X (Twitter)', description: 'Recent posts with metrics. Also a publish target (text).', fields: ['user_id', 'secret=X_TOKEN'],
    pull: (env, c) => restPull(env, { url: 'https://api.x.com/2/users/' + c.user_id + '/tweets', query: { max_results: 100, 'tweet.fields': 'created_at,public_metrics' }, items_path: 'data', kind: 'posts', secret: c.secret || 'X_TOKEN' }) },
  tiktok: { group: 'app', name: 'TikTok', description: 'Your videos with stats. Publishing sends a draft to your TikTok inbox.', fields: ['secret=TIKTOK_TOKEN'],
    pull: (env, c) => restPull(env, { method: 'POST', url: 'https://open.tiktokapis.com/v2/video/list/', query: { fields: 'id,title,create_time,like_count,comment_count,view_count,share_url' }, body: { max_count: 20 }, items_path: 'data.videos', kind: 'videos', secret: c.secret || 'TIKTOK_TOKEN' }) },
  meta_ads: { group: 'ads', name: 'Meta Ads (Facebook + Instagram)', description: 'Daily campaign insights.', ads: true, fields: ['ad_account_id', 'date_preset=last_30d', 'secret=META_TOKEN'],
    pull: async (env, c) => {
      const j = await http(env, { url: FB + '/act_' + c.ad_account_id + '/insights', query: { level: 'campaign', time_increment: 1, date_preset: c.date_preset || 'last_30d', limit: 500, fields: 'campaign_id,campaign_name,spend,impressions,clicks,actions,action_values,date_start' }, secret: c.secret || 'META_TOKEN' });
      return (j.data || []).map((r) => ({ platform: 'meta', campaign_id: r.campaign_id, campaign_name: r.campaign_name, date: r.date_start, spend: num(r.spend), impressions: num(r.impressions), clicks: num(r.clicks), conversions: sumAction(r.actions), revenue: sumAction(r.action_values) }));
    } },
  tiktok_ads: { group: 'ads', name: 'TikTok Ads', description: 'Daily campaign report.', ads: true, fields: ['advertiser_id', 'days=30', 'secret=TIKTOK_ADS_TOKEN'],
    pull: async (env, c) => {
      const end = new Date(), start = new Date(Date.now() - (c.days || 30) * 864e5);
      const j = await http(env, { url: 'https://business-api.tiktok.com/open_api/v1.3/report/integrated/get/', query: { advertiser_id: c.advertiser_id, report_type: 'BASIC', data_level: 'AUCTION_CAMPAIGN', dimensions: JSON.stringify(['campaign_id', 'stat_time_day']), metrics: JSON.stringify(['campaign_name', 'spend', 'impressions', 'clicks', 'conversion']), start_date: ymd(start), end_date: ymd(end), page_size: 1000 }, secret: c.secret || 'TIKTOK_ADS_TOKEN', header_name: 'Access-Token', header_prefix: '' });
      if (j.code && j.code !== 0) throw new Error('TikTok Ads: ' + j.message);
      return ((j.data || {}).list || []).map((r) => ({ platform: 'tiktok', campaign_id: r.dimensions.campaign_id, campaign_name: r.metrics.campaign_name, date: String(r.dimensions.stat_time_day).slice(0, 10), spend: num(r.metrics.spend), impressions: num(r.metrics.impressions), clicks: num(r.metrics.clicks), conversions: num(r.metrics.conversion), revenue: 0 }));
    } },
  x_ads: { group: 'ads', name: 'X Ads', description: 'Push-only for now (X Ads API needs OAuth 1.0a). POST {"rows":[{campaign_id,campaign_name,date,spend,impressions,clicks,conversions,revenue}]} to its ingest URL.', ads: true, fields: [], pull: null },
};
export async function runSync(env, conn) {
  const def = CONNECTORS[conn.connector];
  if (!def) throw new Error('Unknown connector "' + conn.connector + '"');
  if (!def.pull) throw new Error(def.name + ' is push-only (use its ingest URL)');
  return def.pull(env, JSON.parse(conn.config || '{}'));
}
export const connectorList = () => Object.entries(CONNECTORS).map(([id, c]) => ({ id, group: c.group, name: c.name, description: c.description, fields: c.fields, ads: !!c.ads, push_only: !c.pull }));
