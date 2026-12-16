import supabase from "../config/supabaseClient.js";

import { mapProductDetail, mapProductList } from "../utils/productMapper.js";

const ADMIN_PRODUCT_SELECT = `
  id,
  name,
  slug,
  short_description,
  description,
  price,
  original_price,
  weight,
  category_id,
  stock,
  image_url,
  featured,
  active,
  specifications,
  created_at,
  updated_at,
  category:categories!products_category_id_fkey(
    id,
    name,
    slug
  ),
  product_categories(category_id, category:categories(id,name,slug))
`;

function parseOptionalNumber(value) {
  if (value === "" || value === null || value === undefined) {
    return null;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : null;
}

function parseOptionalInteger(value) {
  if (value === "" || value === null || value === undefined) {
    return null;
  }

  const parsed = Number(value);

  return Number.isInteger(parsed) ? parsed : null;
}

function normalizeSpecifications(value) {
  if (value === null || value === undefined || value === "") {
    return {};
  }

  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Specifications must be an object");
  }

  return value;
}

function validateProductData(payload) {
  const name = String(payload.name ?? "").trim();

  const slug = String(payload.slug ?? "")
    .trim()
    .toLowerCase();

  const price = Number(payload.price);

  const originalPrice = parseOptionalNumber(payload.originalPrice);

  const requestedIds = Array.isArray(payload.categoryIds) && payload.categoryIds.length
    ? payload.categoryIds
    : [payload.categoryId];
  const parsedIds = requestedIds.map(parseOptionalInteger);
  if (parsedIds.some((id) => id === null || id <= 0)) throw new Error("Category selection is invalid");
  const categoryIds = [...new Set(parsedIds)];
  const categoryId = categoryIds[0] ?? null;

  const stock =
    payload.stock === "" ||
    payload.stock === null ||
    payload.stock === undefined
      ? 0
      : Number(payload.stock);

  if (!name) {
    throw new Error("Product name is required");
  }

  if (!slug) {
    throw new Error("Product slug is required");
  }

  if (!Number.isFinite(price) || price < 0) {
    throw new Error("Product price must be a valid number");
  }

  if (originalPrice !== null && originalPrice < 0) {
    throw new Error("Original price must be a valid number");
  }

  if (!Number.isFinite(stock) || stock < 0 || !Number.isInteger(stock)) {
    throw new Error("Stock must be a non-negative integer");
  }

  if (categoryId === null) {
    throw new Error("Category is required");
  }

  if (categoryId <= 0) {
    throw new Error("Category is invalid");
  }

  return {
    name,
    slug,
    price,
    originalPrice,
    categoryId,
    categoryIds,
    stock,
  };
}

async function saveProductCategories(productId, categoryIds) {
  const { data: categories, error: categoryError } = await supabase
    .from("categories").select("id").in("id", categoryIds);
  if (categoryError) throw categoryError;
  if ((categories ?? []).length !== categoryIds.length) throw new Error("One or more categories are invalid");

  const { data: previousLinks, error: previousError } = await supabase
    .from("product_categories").select("category_id").eq("product_id", productId);
  if (previousError) throw previousError;
  const { error: deleteError } = await supabase.from("product_categories").delete().eq("product_id", productId);
  if (deleteError) throw deleteError;
  const { error: insertError } = await supabase.from("product_categories").insert(
    categoryIds.map((categoryId) => ({ product_id: productId, category_id: categoryId })),
  );
  if (insertError) {
    const oldLinks = previousLinks ?? [];
    if (oldLinks.length) {
      const { error: rollbackError } = await supabase.from("product_categories").insert(
        oldLinks.map(({ category_id }) => ({ product_id: productId, category_id })),
      );
      if (rollbackError) console.error("Could not restore product category links:", rollbackError);
    }
    throw insertError;
  }
}

export async function createProduct(payload = {}) {
  const { name, slug, price, originalPrice, categoryId, categoryIds, stock } =
    validateProductData(payload);

  const productPayload = {
    name,
    slug,
    short_description: String(payload.shortDescription ?? "").trim() || null,
    description: String(payload.description ?? "").trim() || null,
    price,
    original_price: originalPrice,
    weight: String(payload.weight ?? "").trim() || null,
    category_id: categoryId,
    stock,
    image_url: String(payload.imageUrl ?? "").trim() || null,
    featured: payload.featured === true,
    active: payload.active !== false,
    specifications: normalizeSpecifications(payload.specifications),
  };

  const { data, error } = await supabase
    .from("products")
    .insert(productPayload)
    .select("id")
    .single();

  if (error) {
    throw error;
  }

  try {
    await saveProductCategories(data.id, categoryIds);
    return await getAdminProductById(data.id);
  } catch (linkError) {
    await supabase.from("products").delete().eq("id", data.id);
    throw linkError;
  }
}

export async function getAdminProducts({
  search,
  categoryId,
  active,
  page = 1,
  limit = 24,
} = {}) {
  const safePage =
    Number.parseInt(page, 10) > 0 ? Number.parseInt(page, 10) : 1;

  const safeLimit = Math.min(
    Math.max(Number.parseInt(limit, 10) || 24, 1),
    100,
  );

  const from = (safePage - 1) * safeLimit;

  const to = from + safeLimit;

  let query = supabase
    .from("products")
    .select(ADMIN_PRODUCT_SELECT)
    .order("created_at", {
      ascending: false,
    });

  if (active === "true" || active === true) {
    query = query.eq("active", true);
  }

  if (active === "false" || active === false) {
    query = query.eq("active", false);
  }

  const safeCategoryId = parseOptionalInteger(categoryId);

  if (safeCategoryId) {
    const { data: links, error: linkError } = await supabase.from("product_categories").select("product_id").eq("category_id", safeCategoryId);
    if (linkError) throw linkError;
    const ids = [...new Set((links ?? []).map((link) => link.product_id))];
    if (!ids.length) return { products: [], pagination: { page: safePage, limit: safeLimit, hasNextPage: false, hasPreviousPage: safePage > 1 } };
    query = query.in("id", ids);
  }

  const safeSearch = String(search ?? "").trim();

  if (safeSearch) {
    query = query.ilike("name", `%${safeSearch}%`);
  }

  const { data, error } = await query.range(from, to);

  if (error) {
    throw error;
  }

  const rows = data ?? [];

  const hasNextPage = rows.length > safeLimit;

  return {
    products: rows.slice(0, safeLimit).map(mapProductList),

    pagination: {
      page: safePage,
      limit: safeLimit,
      hasNextPage,
      hasPreviousPage: safePage > 1,
    },
  };
}

export async function getAdminProductById(productId) {
  const id = Number(productId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Product id is invalid");
  }

  const { data, error } = await supabase
    .from("products")
    .select(ADMIN_PRODUCT_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data ? mapProductDetail(data) : null;
}

export async function updateProduct(productId, payload = {}) {
  const id = Number(productId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Product id is invalid");
  }

  const { name, slug, price, originalPrice, categoryId, categoryIds, stock } =
    validateProductData(payload);

  const updatePayload = {
    name,
    slug,
    short_description: String(payload.shortDescription ?? "").trim() || null,
    description: String(payload.description ?? "").trim() || null,
    price,
    original_price: originalPrice,
    weight: String(payload.weight ?? "").trim() || null,
    category_id: categoryId,
    stock,
    image_url: String(payload.imageUrl ?? "").trim() || null,
    featured: payload.featured === true,
    active: payload.active !== false,
    specifications: normalizeSpecifications(payload.specifications),
  };

  const { data, error } = await supabase
    .from("products")
    .update(updatePayload)
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) return null;
  await saveProductCategories(id, categoryIds);
  return getAdminProductById(id);
}

export async function deleteProduct(productId) {
  const id = Number(productId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Product id is invalid");
  }

  // 1. اطلاعات محصول و آدرس تصویر را می‌گیریم
  const { data: product, error: fetchError } = await supabase
    .from("products")
    .select("id, image_url")
    .eq("id", id)
    .maybeSingle();

  if (fetchError) {
    throw fetchError;
  }

  if (!product) {
    return false;
  }

  // 2. حذف محصول از دیتابیس
  const { data, error: deleteError } = await supabase
    .from("products")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (deleteError) {
    throw deleteError;
  }

  if (!data) {
    return false;
  }

  // 3. پیدا کردن مسیر فایل داخل Storage
  if (product.image_url) {
    try {
      const imageUrl = new URL(product.image_url);

      const prefix = "/storage/v1/object/public/products/";

      if (imageUrl.pathname.startsWith(prefix)) {
        const storagePath = decodeURIComponent(
          imageUrl.pathname.slice(prefix.length),
        );

        // 4. حذف تصویر از Storage
        const { error: storageError } = await supabase.storage
          .from("products")
          .remove([storagePath]);

        if (storageError) {
          console.error(
            `Product #${id} deleted, but image cleanup failed:`,
            storageError,
          );
        }
      }
    } catch (storageParseError) {
      console.error(
        `Product #${id} deleted, but image URL could not be processed:`,
        storageParseError,
      );
    }
  }

  return true;
}
