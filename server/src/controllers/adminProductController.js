import {
  createProduct,
  deleteProduct,
  getAdminProductById,
  getAdminProducts,
  updateProduct,
} from "../services/adminProductService.js";
import supabase from "../config/supabaseClient.js";
import { randomUUID } from "node:crypto";

const IMAGE_EXTENSIONS = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/avif", "avif"],
]);

export async function uploadAdminProductImage(req, res, next) {
  try {
    const contentType = req.headers["content-type"]?.split(";")[0].trim().toLowerCase();
    const extension = IMAGE_EXTENSIONS.get(contentType);
    if (!extension) {
      return res.status(415).json({
        success: false,
        message: "Use a JPEG, PNG, WebP, or AVIF product image.",
      });
    }

    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Product image data is missing.",
      });
    }

    const path = `${randomUUID()}.${extension}`;
    const { error } = await supabase.storage.from("products").upload(path, req.body, {
      contentType,
      cacheControl: "3600",
      upsert: false,
    });

    if (error) throw error;

    const { data } = supabase.storage.from("products").getPublicUrl(path);
    return res.status(201).json({ success: true, imageUrl: data.publicUrl });
  } catch (error) {
    next(error);
  }
}

function handleProductError(error, res, next) {
  console.error("Admin product error:", error);

  if (error.code === "23505") {
    return res.status(409).json({
      success: false,
      message: "A product with this slug already exists",
    });
  }

  if (
    error.message?.includes("required") ||
    error.message?.includes("must be") ||
    error.message?.includes("invalid")
  ) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  next(error);
}

export async function createAdminProduct(req, res, next) {
  try {
    const product = await createProduct(req.body);

    res.status(201).json({
      success: true,
      message: "Product created successfully",
      product,
    });
  } catch (error) {
    handleProductError(error, res, next);
  }
}

export async function listAdminProducts(req, res, next) {
  try {
    const result = await getAdminProducts(req.query);

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    handleProductError(error, res, next);
  }
}

export async function getAdminProduct(req, res, next) {
  try {
    const product = await getAdminProductById(req.params.id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    res.json({
      success: true,
      product,
    });
  } catch (error) {
    handleProductError(error, res, next);
  }
}

export async function updateAdminProduct(req, res, next) {
  try {
    const product = await updateProduct(req.params.id, req.body);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    res.json({
      success: true,
      message: "Product updated successfully",
      product,
    });
  } catch (error) {
    handleProductError(error, res, next);
  }
}

export async function deleteAdminProduct(req, res, next) {
  try {
    const deleted = await deleteProduct(req.params.id);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    res.json({
      success: true,
      message: "Product deleted successfully",
    });
  } catch (error) {
    handleProductError(error, res, next);
  }
}
