// Live Server runs the frontend on :5500 and the API on :3000. Deployed
// same-origin setups use a reverse proxy and keep this empty.
const isLocalFrontend = ["localhost", "127.0.0.1"].includes(window.location.hostname);
window.STORE_API_BASE_URL = window.STORE_API_BASE_URL || (isLocalFrontend ? "http://localhost:3000" : "");
window.ADMIN_API_BASE_URL = window.ADMIN_API_BASE_URL || window.STORE_API_BASE_URL;
// These are public browser values. Never put the Supabase secret/service-role key here.
window.SUPABASE_URL = window.SUPABASE_URL || "https://elkpboegazgpcnrgkofk.supabase.co";
window.SUPABASE_PUBLISHABLE_KEY = window.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_8xVJghsCUN59RtAe31pTJA_JNsOIQdk";
