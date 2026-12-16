import { createCategory, deleteCategory, getAdminCategories } from "../services/adminCategoryService.js";
import { randomUUID } from "node:crypto";
import { env } from "../config/env.js";
import { supabaseHttp } from "../utils/supabaseHttp.js";

const CATEGORY_IMAGE_TYPES = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
]);

function handleCategoryError(error, res, next) {
  console.error("Admin category error:", error);

  if (error.code === "CATEGORY_IN_USE") {
    return res.status(409).json({ success: false, message: error.message, productCount: error.productCount });
  }
  if (error.code === "INVALID_CATEGORY_ID") {
    return res.status(400).json({ success: false, message: error.message });
  }

  // duplicate slug
  if (error.code === "23505") {
    return res.status(409).json({
      success: false,
      message: "A category with this slug already exists",
    });
  }

  // validation
  if (
    error.message?.includes("required") ||
    error.message?.includes("invalid")
  ) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  next(error);
}

export async function deleteAdminCategory(req, res, next) {
  try {
    const deleted = await deleteCategory(req.params.id);
    if (!deleted) return res.status(404).json({ success: false, message: "Category not found." });
    return res.json({ success: true, message: "Category deleted successfully." });
  } catch (error) {
    handleCategoryError(error, res, next);
  }
}

export async function createAdminCategory(req, res, next) {
  try {
    const category = await createCategory(req.body);

    return res.status(201).json({
      success: true,
      message: "Category created successfully",
      category,
    });
  } catch (error) {
    handleCategoryError(error, res, next);
  }
}

export async function listAdminCategories(req, res, next) {
  try {
    res.json({ success: true, categories: await getAdminCategories() });
  } catch (error) { next(error); }
}

export async function uploadAdminCategoryImage(req, res, next) {
  try {
    const categoryId = Number(req.params.id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return res.status(400).json({ success: false, message: "Invalid category id." });
    }

    const contentType = (req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
    const extension = CATEGORY_IMAGE_TYPES.get(contentType);
    if (!extension) {
      return res.status(415).json({ success: false, message: "Choose a JPEG, PNG, WebP, or GIF image." });
    }
    if (!Buffer.isBuffer(req.body) || !req.body.length) {
      return res.status(400).json({ success: false, message: "Image file is required." });
    }

    const path = `category-images/${categoryId}/${randomUUID()}.${extension}`;
    const segments = path.split("/").map(encodeURIComponent).join("/");
    const upload = await supabaseHttp(`/storage/v1/object/site-assets/${segments}`, {
      method: "POST",
      body: req.body,
      headers: { "Content-Type": contentType, "Cache-Control": "3600", "x-upsert": "true" },
    });
    if (upload.status < 200 || upload.status >= 300) {
      console.error("Category image upload failed:", { status: upload.status, message: upload.data?.message });
      return res.status(502).json({ success: false, message: "Could not upload category image to storage." });
    }

    const imageUrl = `${env.supabaseUrl}/storage/v1/object/public/site-assets/${segments}`;
    const update = await supabaseHttp(`/rest/v1/categories?id=eq.${categoryId}`, {
      method: "PATCH",
      body: { image_url: imageUrl },
      headers: { "Content-Type": "application/json", Prefer: "return=representation" },
    });
    if (update.status < 200 || update.status >= 300) {
      console.error("Category image URL save failed:", { status: update.status, message: update.data?.message });
      return res.status(502).json({ success: false, message: "Image uploaded, but the category image URL could not be saved." });
    }
    if (!Array.isArray(update.data) || !update.data.length) {
      return res.status(404).json({ success: false, message: "Category not found." });
    }
    return res.json({ success: true, category: update.data[0] });
  } catch (error) {
    next(error);
  }
}
