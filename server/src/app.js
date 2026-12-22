import express from "express";

import adminRoutes from "./routes/adminRoutes.js";
import healthRoutes from "./routes/healthRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import bannerRoutes from "./routes/bannerRoutes.js";
import discountCodeRoutes from "./routes/discountCodeRoutes.js";
import discountRoutes from "./routes/discountRoutes.js";
import accountRoutes from "./routes/accountRoutes.js";

import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";

const app = express();

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});

const allowedOrigins = new Set();
if (process.env.NODE_ENV !== "production") {
  allowedOrigins.add("http://127.0.0.1:5500");
  allowedOrigins.add("http://localhost:5500");
}
if (process.env.FRONTEND_ORIGINS) {
  process.env.FRONTEND_ORIGINS.split(",").map((origin) => origin.trim()).filter(Boolean).forEach((origin) => allowedOrigins.add(origin));
}

// =========================
// CORS
// =========================

app.use((req, res, next) => {
  const origin = req.headers.origin;
  const isLocalDevelopmentOrigin = process.env.NODE_ENV !== "production" && /^https?:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin || "");

  if (origin && (allowedOrigins.has(origin) || isLocalDevelopmentOrigin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);

    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS",
    );

    res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
    res.setHeader("Access-Control-Max-Age", "600");

    res.setHeader("Vary", "Origin");
  }

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

// =========================
// BODY
// =========================

app.use(
  express.json({
    limit: "1mb",
  }),
);

// =========================
// ROUTES
// =========================

app.use("/api/health", healthRoutes);

app.use("/api/products", productRoutes);
app.use("/api/banners", bannerRoutes);
app.use("/api/discount-codes", discountCodeRoutes);
app.use("/api/discounts", discountRoutes);
app.use("/api/account", accountRoutes);

app.use("/api/admin", adminRoutes);

// =========================
// ERRORS
// =========================

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
