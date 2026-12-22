import { supabaseHttp } from "../utils/supabaseHttp.js";
import { env } from "../config/env.js";
import { findAccountSession, getAccountSessionId } from "../services/accountSessionService.js";

async function authenticateRequest(req) {
  const token = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) return null;
  const result = await supabaseHttp("/auth/v1/user", { token, apiKey: env.supabaseAnonKey });
  if (result.status !== 200 || !result.data?.id) return null;
  const sessionId = getAccountSessionId(token);
  if (!sessionId) return null;
  return { user: result.data, token, sessionId };
}

function attachAuth(req, auth) {
  req.user = auth.user;
  req.accessToken = auth.token;
  req.accountSessionId = auth.sessionId;
}

export async function requireAuthenticatedUser(req, res, next) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) return res.status(401).json({ success: false, message: "نشست ورود معتبر نیست؛ دوباره وارد شوید." });
    attachAuth(req, auth);
    next();
  } catch (error) {
    next(error);
  }
}

export async function requireUser(req, res, next) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) return res.status(401).json({ success: false, message: "نشست ورود معتبر نیست؛ دوباره وارد شوید." });
    const accountSession = await findAccountSession(auth.user.id, auth.sessionId);
    if (!accountSession || accountSession.revoked_at || Date.parse(accountSession.expires_at) <= Date.now()) {
      return res.status(401).json({ success: false, message: "نشست یک‌ساعته پایان یافته است؛ دوباره وارد شوید." });
    }
    attachAuth(req, auth);
    req.accountSessionExpiresAt = accountSession.expires_at;
    next();
  } catch (error) {
    next(error);
  }
}
