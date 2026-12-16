import { supabaseHttp } from "../utils/supabaseHttp.js";

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function verifyAccessToken(token) {
  let lastError;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const result = await supabaseHttp("/auth/v1/user", { token });
      if (result.status === 200) return { data: { user: result.data }, error: null };
      lastError = { status: result.status, message: result.data?.message || result.data?.msg || "Supabase rejected the access token" };
      if (result.status !== 429 && result.status < 500) return { data: { user: null }, error: lastError };
    } catch (error) {
      lastError = { status: 0, message: error.message };
    }
    if (attempt < 2) await pause(300);
  }
  return { data: { user: null }, error: lastError };
}

export async function requireAdmin(req, res, next) {
  try {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const token = authorization.replace("Bearer ", "").trim();

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication token is missing",
      });
    }

    const {
      data: { user },
      error: userError,
    } = await verifyAccessToken(token);

    if (userError || !user) {
      // Keep credentials out of logs; the upstream code/message identify whether
      // the token expired or the backend Supabase project/key is misconfigured.
      console.error("Admin token verification failed:", {
        status: userError?.status,
        code: userError?.code,
        message: userError?.message,
      });
      const networkFailure = !userError?.status || userError.status === 429 || userError.status >= 500;
      return res.status(networkFailure ? 503 : 401).json({
        success: false,
        message: networkFailure
          ? "Could not reach Supabase authentication. Check the backend connection and retry."
          : "Invalid or expired authentication token",
      });
    }

    const adminResult = await supabaseHttp(`/rest/v1/admin_users?user_id=eq.${encodeURIComponent(user.id)}&role=eq.admin&active=eq.true&select=user_id,role,active&limit=1`);
    if (adminResult.status < 200 || adminResult.status >= 300) {
      console.error("Admin lookup failed:", { status: adminResult.status, message: adminResult.data?.message || adminResult.data?.hint });

      return res.status(500).json({
        success: false,
        message: "Failed to verify admin access",
      });
    }

    const admin = adminResult.data?.[0];
    if (!admin) {
      return res.status(403).json({
        success: false,
        message: "Admin access denied",
      });
    }

    req.user = user;
    req.admin = admin;

    next();
  } catch (error) {
    console.error("requireAdmin error:", error);

    return res.status(500).json({
      success: false,
      message: "Authentication check failed",
    });
  }
}
