import { env } from "../config/env.js";

/** Make a Supabase request through Node fetch so the configured system proxy is respected. */
export async function supabaseHttp(path, { method = "GET", token = env.supabaseSecretKey, apiKey = env.supabaseSecretKey, headers = {}, body = null } = {}) {
  const url = new URL(path, env.supabaseUrl);
  const payload = body == null ? null : Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
  const response = await fetch(url, {
    method,
    headers: {
      apikey: apiKey,
      Authorization: `Bearer ${token}`,
      ...headers,
    },
    ...(payload ? { body: payload } : {}),
    signal: AbortSignal.timeout(20000),
  });
  const text = await response.text();
  let data = text;
  try { data = text ? JSON.parse(text) : null; } catch { /* keep response text */ }
  return { status: response.status, data, text };
}
