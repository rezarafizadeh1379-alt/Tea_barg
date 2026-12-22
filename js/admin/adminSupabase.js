import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

// Keep this project URL in sync with server/.env. This is the public project
// URL only; credentials stay in the local environment file.
const SUPABASE_URL = window.SUPABASE_URL || "https://elkpboegazgpcnrgkofk.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = window.SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_8xVJghsCUN59RtAe31pTJA_JNsOIQdk";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const ACCOUNT_API = `${window.STORE_API_BASE_URL || ""}/api/account`;
let sessionExpiryTimer = null;
let sessionRetryTimer = null;
let endingExpiredSession = false;

async function expireAccountSession() {
  if (endingExpiredSession) return;
  endingExpiredSession = true;
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.access_token) {
    try {
      await fetch(`${ACCOUNT_API}/session/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
    } catch { /* Server-side expiry still blocks API and RLS access. */ }
  }
  await supabase.auth.signOut({ scope: "local" });
  const accountUrl = new URL("./userAccount.html?reason=session-expired", window.location.href);
  if (window.location.pathname.endsWith("/userAccount.html")) {
    window.dispatchEvent(new CustomEvent("account:session-expired"));
  } else {
    window.location.assign(accountUrl.href);
  }
}

async function synchronizeAccountSession(session) {
  clearTimeout(sessionExpiryTimer);
  clearTimeout(sessionRetryTimer);
  if (!session?.access_token) {
    endingExpiredSession = false;
    return;
  }
  try {
    const response = await fetch(`${ACCOUNT_API}/session`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: "{}",
    });
    if (response.status === 401) return expireAccountSession();
    if (!response.ok) throw new Error("Account session status unavailable.");
    const { expiresAt } = await response.json();
    const remaining = Date.parse(expiresAt) - Date.now();
    if (!Number.isFinite(remaining) || remaining <= 0) return expireAccountSession();
    endingExpiredSession = false;
    sessionExpiryTimer = setTimeout(expireAccountSession, remaining);
  } catch {
    sessionRetryTimer = setTimeout(() => synchronizeAccountSession(session), 10000);
  }
}

supabase.auth.onAuthStateChange((event, session) => {
  clearTimeout(sessionExpiryTimer);
  clearTimeout(sessionRetryTimer);
  setTimeout(() => synchronizeAccountSession(session), 0);
});

export default supabase;
