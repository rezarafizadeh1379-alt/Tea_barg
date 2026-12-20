# Shopping site API

Express API for the storefront and authenticated admin dashboard. Supabase is used for product, category, admin, and Storage data.

## Run locally

From the project root, open the folder in VS Code. The workspace task starts this development server when the folder opens. To run it manually from this directory:

```powershell
npm.cmd run dev
```

The API listens on port `3000` by default. `server/.env` must define `SUPABASE_URL` and `SUPABASE_SECRET_KEY`; set `SUPABASE_ANON_KEY` to the project's public/anon key for email/password Auth. `PORT` is optional. Never commit or share `.env`.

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

The frontend runs at Live Server port `5500`; that origin is allowed by the API CORS configuration. Additional origins can be added as comma-separated values in `FRONTEND_ORIGINS`.

### macOS quick start

From the project root, run `./start-dev.sh`. It serves the storefront on port `5500` and opens it in Chrome. If Node.js/npm and `server/.env` are configured, it also starts the API on port `3000`; otherwise it explains what is missing and still serves the static pages. To configure Supabase, copy `server/.env.example` to `server/.env` and provide the project URL and keys. Never commit `server/.env`.
