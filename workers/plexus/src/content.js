import { http } from './connectors.js';
const FB = 'https://graph.facebook.com/v21.0';
export const PUBLISH_LIMITS = { facebook: 2000, instagram: 2200, x: 280, tiktok: 2200 };
const PUBLISHERS = {
  facebook: (env, c, p) => p.media_url
    ? http(env, { method: 'POST', url: FB + '/' + c.page_id + '/photos', body: { url: p.media_url, caption: p.body }, secret: c.secret || 'META_TOKEN' })
    : http(env, { method: 'POST', url: FB + '/' + c.page_id + '/feed', body: { message: p.body }, secret: c.secret || 'META_TOKEN' }),
  instagram: async (env, c, p) => {
    if (!p.media_url) throw new Error('Instagram needs an image URL (media_url)');
    const s = c.secret || 'META_TOKEN';
    const made = await http(env, { method: 'POST', url: FB + '/' + c.ig_user_id + '/media', body: { image_url: p.media_url, caption: p.body }, secret: s });
    return http(env, { method: 'POST', url: FB + '/' + c.ig_user_id + '/media_publish', body: { creation_id: made.id }, secret: s });
  },
  x: (env, c, p) => http(env, { method: 'POST', url: 'https://api.x.com/2/tweets', body: { text: p.body.slice(0, 280) }, secret: c.secret || 'X_TOKEN' }),
  tiktok: (env, c, p) => {
    if (!p.media_url) throw new Error('TikTok needs a video URL (media_url)');
    return http(env, { method: 'POST', url: 'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/', body: { source_info: { source: 'PULL_FROM_URL', video_url: p.media_url } }, secret: c.secret || 'TIKTOK_TOKEN' });
  },
};
export async function publishPost(env, post, conns) {
  const results = {};
  for (const platform of JSON.parse(post.platforms)) {
    const conn = conns.find((c) => c.connector === platform && c.business_id === post.business_id);
    if (!conn) { results[platform] = { ok: false, error: 'no ' + platform + ' connection for this business' }; continue; }
    try {
      const out = await PUBLISHERS[platform](env, JSON.parse(conn.config), post);
      results[platform] = { ok: true, id: (out && (out.id || (out.data && (out.data.publish_id || out.data.id)))) || null };
    } catch (e) { results[platform] = { ok: false, error: e.message }; }
  }
  return results;
}
