import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

// Keep this project URL in sync with server/.env. This is the public project
// URL only; credentials stay in the local environment file.
const SUPABASE_URL = window.SUPABASE_URL || "https://elkpboegazgpcnrgkofk.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = window.SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_8xVJghsCUN59RtAe31pTJA_JNsOIQdk";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

export default supabase;
