import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Always load the backend environment file from the server root.
dotenv.config({
  path: path.resolve(__dirname, "../../.env"),
});

function requireEnv(name) {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`${name} is missing from server/.env`);
  }

  return value;
}

export const env = {
  port: Number(process.env.PORT) || 3000,
  // Accept both the project URL and a REST endpoint copied from the dashboard.
  // Supabase clients add their own /rest/v1, /auth/v1, and /storage/v1 paths.
  supabaseUrl: normalizeSupabaseUrl(requireEnv("SUPABASE_URL")),
  supabaseSecretKey: requireEnv("SUPABASE_SECRET_KEY"),
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY?.trim() || process.env.SUPABASE_SECRET_KEY?.trim(),
};

function normalizeSupabaseUrl(value) {
  const parsed = new URL(value);
  parsed.pathname = parsed.pathname.replace(/\/rest\/v1\/?$/, "").replace(/\/$/, "");
  parsed.search = "";
  parsed.hash = "";
  return parsed.toString().replace(/\/$/, "");
}

try {
  const parsed = new URL(env.supabaseUrl);
  if (parsed.protocol !== "https:" || !parsed.hostname.endsWith(".supabase.co")) {
    throw new Error("SUPABASE_URL must be an https://<project-ref>.supabase.co URL");
  }
} catch (error) {
  throw new Error(`Invalid SUPABASE_URL in server/.env: ${error.message}`);
}
