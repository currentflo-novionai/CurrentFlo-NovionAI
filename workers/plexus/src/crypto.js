const enc = new TextEncoder();
export const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const rand = (n = 32) => hex(crypto.getRandomValues(new Uint8Array(n)));
export const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
export function safeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
export async function pbkdf(pw, salt) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000 }, k, 256));
}
async function aesKey(env) {
  if (!env.ENCRYPTION_KEY) throw new Error('ENCRYPTION_KEY is not configured');
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(env.ENCRYPTION_KEY)), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
const unhex = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
export async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(env), enc.encode(text));
  return hex(iv) + ':' + hex(ct);
}
export async function unseal(env, s) {
  const [i, c] = s.split(':');
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unhex(i) }, await aesKey(env), unhex(c)));
}
export const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
