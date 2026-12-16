import https from "node:https";
import { env } from "../config/env.js";

/** Make a Supabase request over Node's HTTP/1.1 client. */
export function supabaseHttp(path, { method = "GET", token = env.supabaseSecretKey, apiKey = env.supabaseSecretKey, headers = {}, body = null } = {}) {
  const url = new URL(path, env.supabaseUrl);
  const payload = body == null ? null : Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));

  return new Promise((resolve, reject) => {
    const request = https.request(url, {
      method,
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${token}`,
        ...(payload ? { "Content-Length": payload.length } : {}),
        ...headers,
      },
      timeout: 20000,
    }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        let data = text;
        try { data = text ? JSON.parse(text) : null; } catch { /* keep response text */ }
        resolve({ status: response.statusCode || 0, data, text });
      });
    });

    request.on("timeout", () => request.destroy(new Error("Supabase request timed out")));
    request.on("error", reject);
    if (payload) request.write(payload);
    request.end();
  });
}
