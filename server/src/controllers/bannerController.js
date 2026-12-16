import { env } from "../config/env.js";
import { supabaseHttp } from "../utils/supabaseHttp.js";

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function uploadWithRetry(path, body, contentType) {
  let lastError;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const result = await supabaseHttp(`/storage/v1/object/site-assets/${path.split("/").map(encodeURIComponent).join("/")}`, {
        method: "POST",
        body,
        headers: { "Content-Type": contentType, "Cache-Control": "3600", "x-upsert": "true" },
      });
      if (result.status < 200 || result.status >= 300) {
        const error = new Error(result.data?.message || result.data?.error || `Storage returned HTTP ${result.status}`);
        error.statusCode = result.status;
        throw error;
      }
      return;
    } catch (error) {
      lastError = error;
      console.error(`Hero banner storage upload failed (attempt ${attempt}/2):`, {
        message: error.message,
        status: error.statusCode,
        cause: error.cause?.message,
        code: error.cause?.code,
      });
      if (attempt < 2) await delay(350);
    }
  }
  // Preserve Supabase's response (403 policy, 404 bucket, 413 size, etc.) so
  // the admin UI can show the actual configuration problem instead of blaming
  // connectivity for every failed upload.
  if (lastError?.statusCode) throw lastError;
  const detail = lastError?.code || lastError?.cause?.code || lastError?.message;
  const error = new Error(`Banner storage could not be reached after two attempts${detail ? ` (${detail})` : ""}. Check the backend network connection and try again.`);
  error.statusCode = 502;
  error.cause = lastError;
  throw error;
}

export async function getHeroBanner(req, res, next) {
  try {
    let result;
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      result = await supabaseHttp("/rest/v1/site_settings?key=eq.hero_banner&select=value&limit=1");
      if (result.status < 500) break;
      if (attempt < 2) await delay(300);
    }
    if (result.status < 200 || result.status >= 300) throw new Error(`Settings lookup returned HTTP ${result.status}`);
    res.json({ success: true, imageUrl: result.data?.[0]?.value || null });
  } catch (error) { next(error); }
}

export async function uploadHeroBanner(req, res, next) {
  try {
    const contentType = (req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
    if (!contentType.startsWith("image/")) return res.status(415).json({ success: false, message: "Upload an image file" });
    if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ success: false, message: "Image file is required" });
    const extension = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" })[contentType];
    if (!extension) return res.status(415).json({ success: false, message: "Supported formats: JPEG, PNG, WebP, GIF" });
    const path = `hero-banner/banner.${extension}`;
    await uploadWithRetry(path, req.body, contentType);
    const imageUrl = `${env.supabaseUrl}/storage/v1/object/public/site-assets/${path}?v=${Date.now()}`;
    const saveResult = await supabaseHttp("/rest/v1/site_settings?on_conflict=key", {
      method: "POST",
      body: { key: "hero_banner", value: imageUrl },
      headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
    });
    if (saveResult.status < 200 || saveResult.status >= 300) {
      console.error("Hero banner URL save failed:", { status: saveResult.status, message: saveResult.data?.message || saveResult.data?.hint });
      const saveError = new Error("Image uploaded, but saving its banner setting failed. Check the site_settings table.");
      saveError.statusCode = 502;
      throw saveError;
    }
    res.json({ success: true, imageUrl });
  } catch (error) { next(error); }
}
