import { oauthHeader, enc } from "./oauth1.js";

const BASE = "https://api.x.com";

export class XClient {
  constructor(env) {
    this.creds = {
      apiKey: env.X_API_KEY,
      apiSecret: env.X_API_SECRET,
      accessToken: env.X_ACCESS_TOKEN,
      accessSecret: env.X_ACCESS_SECRET,
    };
  }

  get configured() {
    return Object.values(this.creds).every(Boolean);
  }

  async request(method, path, { params, json } = {}) {
    const url = BASE + path;
    const authorization = await oauthHeader({ method, url, params: params || {}, creds: this.creds });
    const qs = params && Object.keys(params).length
      ? "?" + Object.entries(params).map(([k, v]) => `${enc(k)}=${enc(v)}`).join("&")
      : "";
    const res = await fetch(url + qs, {
      method,
      headers: {
        Authorization: authorization,
        ...(json ? { "content-type": "application/json" } : {}),
      },
      body: json ? JSON.stringify(json) : undefined,
    });
    const text = await res.text();
    let body;
    try { body = JSON.parse(text); } catch { body = { raw: text }; }
    if (!res.ok) {
      const err = new Error(`X API ${method} ${path} -> ${res.status}: ${text.slice(0, 300)}`);
      err.status = res.status;
      throw err;
    }
    return body;
  }

  async me() {
    return (await this.request("GET", "/2/users/me")).data; // { id, username }
  }

  async post(text, replyToId, mediaIds) {
    const json = { text };
    if (mediaIds && mediaIds.length) json.media = { media_ids: mediaIds.map(String) };
    if (replyToId) json.reply = { in_reply_to_tweet_id: replyToId };
    return (await this.request("POST", "/2/tweets", { json })).data; // { id, text }
  }

  async search(query, { max = 20, sinceId } = {}) {
    const params = {
      query,
      max_results: String(Math.min(100, Math.max(10, max))),
      expansions: "author_id",
      "tweet.fields": "author_id,created_at,public_metrics",
      "user.fields": "username",
    };
    if (sinceId) params.since_id = sinceId;
    const body = await this.request("GET", "/2/tweets/search/recent", { params });
    const users = Object.fromEntries((body.includes?.users || []).map((u) => [u.id, u.username]));
    return (body.data || []).map((t) => ({ ...t, username: users[t.author_id] }));
  }

  // Upload a base64 image; returns the media id. Tries the v2 simple upload, then the v1.1 endpoint.
  async uploadMedia(b64, mime = "image/jpeg") {
    try {
      const body = await this.request("POST", "/2/media/upload", { json: { media: b64, media_category: "tweet_image", media_type: mime } });
      const id = body.data && (body.data.id ?? body.data.media_id_string ?? body.data.media_id);
      if (id) return String(id);
    } catch (e) { this.lastMediaError = String(e.message || e).slice(0, 200); }
    const url = "https://upload.twitter.com/1.1/media/upload.json";
    const authorization = await oauthHeader({ method: "POST", url, params: {}, creds: this.creds });
    const form = new FormData();
    form.append("media_data", b64);
    form.append("media_category", "tweet_image");
    const res = await fetch(url, { method: "POST", headers: { Authorization: authorization }, body: form });
    const text = await res.text();
    if (!res.ok) throw new Error(`media upload failed (${res.status}): ${text.slice(0, 160)} | v2: ${this.lastMediaError || "n/a"}`);
    return String(JSON.parse(text).media_id_string);
  }

  async retweet(userId, tweetId) {
    return (await this.request("POST", `/2/users/${userId}/retweets`, { json: { tweet_id: String(tweetId) } })).data;
  }

  async mentions(userId, sinceId) {
    const params = {
      max_results: "10",
      expansions: "author_id",
      "tweet.fields": "author_id,conversation_id,created_at",
      "user.fields": "username",
    };
    if (sinceId) params.since_id = sinceId;
    const body = await this.request("GET", `/2/users/${userId}/mentions`, { params });
    const users = Object.fromEntries((body.includes?.users || []).map((u) => [u.id, u.username]));
    return (body.data || []).map((t) => ({ ...t, username: users[t.author_id] }));
  }
}
