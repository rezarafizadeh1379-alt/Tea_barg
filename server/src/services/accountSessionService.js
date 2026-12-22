import supabase from "../config/supabaseClient.js";

export const ACCOUNT_SESSION_MAX_AGE_MS = 60 * 60 * 1000;

export function getAccountSessionId(accessToken) {
  try {
    const payload = String(accessToken).split(".")[1];
    const claims = payload ? JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) : null;
    return typeof claims?.session_id === "string" && claims.session_id.length <= 200
      ? claims.session_id
      : null;
  } catch {
    return null;
  }
}

export async function findAccountSession(userId, sessionId) {
  const { data, error } = await supabase.from("account_auth_sessions")
    .select("session_id,user_id,expires_at,revoked_at")
    .eq("session_id", sessionId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function ensureAccountSession(userId, sessionId) {
  if (!userId || !sessionId) return null;
  const existing = await findAccountSession(userId, sessionId);
  if (existing) {
    return existing.revoked_at || Date.parse(existing.expires_at) <= Date.now() ? null : existing;
  }

  const expiresAt = new Date(Date.now() + ACCOUNT_SESSION_MAX_AGE_MS).toISOString();
  const { error } = await supabase.from("account_auth_sessions").insert({
    session_id: sessionId,
    user_id: userId,
    expires_at: expiresAt,
  });
  if (error && error.code !== "23505") throw error;

  const inserted = await findAccountSession(userId, sessionId);
  if (!inserted || inserted.revoked_at || Date.parse(inserted.expires_at) <= Date.now()) return null;
  return inserted;
}

export async function revokeAccountSession(userId, sessionId) {
  const { error } = await supabase.from("account_auth_sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("session_id", sessionId)
    .eq("user_id", userId)
    .is("revoked_at", null);
  if (error) throw error;
}
