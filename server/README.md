# Shopping site API

Express API for the storefront and authenticated admin dashboard. Supabase is used for product, category, admin, and Storage data.

## Run locally

From the project root, open the folder in VS Code. The workspace task starts this development server when the folder opens. To run it manually from this directory:

```powershell
npm.cmd run dev
```

The API listens on port `3000` by default. `server/.env` must define `SUPABASE_URL` and `SUPABASE_SECRET_KEY`; set `SUPABASE_ANON_KEY` to the project's public/anon key for email/password Auth. `PORT` is optional. Never commit or share `.env`.

## Deploy

The backend is a Node.js 20+ web service. Set the service root to `server/`, run `npm ci`, and start it with `npm start`. The host supplies `PORT`; do not hard-code it. Add these environment variables in the host dashboard (never in frontend files):

- `SUPABASE_URL` — the Supabase project URL.
- `SUPABASE_SECRET_KEY` — the server-only secret/service-role key. Keep it private.
- `SUPABASE_ANON_KEY` — the public anon/publishable key used to verify user sessions.
- `NODE_ENV=production`.
- `FRONTEND_ORIGINS` — only when the frontend is on another origin, as exact comma-separated origins such as `https://example.com,https://www.example.com` (no path or trailing slash).

For a single-domain deployment, serve the static frontend from a static host and route `/api/*` to this Node service through the host's reverse proxy. This keeps browser requests same-origin. If the frontend and API use separate domains, edit `js/api-config.js` to set `STORE_API_BASE_URL` to the API origin (for example `https://api.example.com`) and set `FRONTEND_ORIGINS` to the frontend origin(s). Update the public Supabase URL and publishable key there too if you use a different Supabase project. Then upload the frontend files to its static host. The admin and account pages use these shared settings.

After deploy, check `https://<api-host>/api/health` and `https://<api-host>/api/health/db`. Apply every SQL migration under `supabase/migrations/` to the same Supabase project. Enable Supabase Email auth. Sign up the admin account, then insert its Auth user UUID into `public.admin_users` with `role='admin'` and `active=true`; API admin access requires both a valid login and this row. Create the `products` Storage bucket and configure its public-read policy if product image uploads are needed. Keep payment and order-fulfillment setup separate; this storefront currently only records pending orders.

## User accounts and orders

1. Run `supabase/migrations/202612010001_user_accounts_orders.sql` in the Supabase SQL Editor (or apply it with the Supabase CLI).
2. Enable Email authentication in Supabase Auth and configure email confirmation and SMTP for the project. If confirmation is required, users confirm their email before logging in.
3. Open `userAccount.html` through the same local web server as the rest of the frontend.

The account API verifies the Supabase access token on every profile/order request. It derives the user ID from that verified token, never from submitted form data. The migration enables RLS so authenticated users can only read their own profile and orders. The API creates pending orders only; payment and order fulfillment are not implemented by this site yet.

## Routes

- `GET /api/health` — API process status.
- `GET /api/health/db` — Supabase connectivity.
- `GET /api/products` — active products; supports category, search, sorting, and pagination query parameters.
- `GET /api/products/categories` — active storefront categories.
- `GET /api/products/:slug` — product details and related products.
- `/api/admin/*` — admin-only product, category, and dashboard operations. Requests require a valid Supabase access token and an active `admin_users` row with role `admin`.
- `POST /api/admin/products/image` — authenticated product image upload. The `products` Supabase Storage bucket must exist and be public for returned image URLs to display.

The frontend runs at Live Server port `5500`; local origins are allowed while `NODE_ENV` is not `production`. Production cross-origin access requires explicit `FRONTEND_ORIGINS` values.

### macOS quick start

From the project root, run `./start-dev.sh`. It serves the storefront on port `5500` and opens it in Chrome. If Node.js/npm and `server/.env` are configured, it also starts the API on port `3000`; otherwise it explains what is missing and still serves the static pages. To configure Supabase, copy `server/.env.example` to `server/.env` and provide the project URL and keys. Never commit `server/.env`.
