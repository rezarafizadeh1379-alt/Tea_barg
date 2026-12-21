import supabase from "../config/supabaseClient.js";
import { mapProductDetail, mapProductList } from "../utils/productMapper.js";
import { applyActiveDiscounts } from "./adminDiscountService.js";
import { getBrewingProfile } from "./brewingService.js";

const PRODUCT_LIST_SELECT = `
  id,
  name,
  slug,
  short_description,
  price,
  original_price,
  weight,
  category_id,
  stock,
  image_url,
  featured,
  category:categories!products_category_id_fkey(
    id,
    name,
    slug
  ),
  product_categories(category_id, category:categories(id,name,slug))
`;

const PRODUCT_DETAIL_SELECT = `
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

function parsePage(value, fallback = 1) {
  const parsed = Number.parseInt(value, 10);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseLimit(value, fallback = 24) {
  const parsed = Number.parseInt(value, 10);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }

  return Math.min(parsed, 100);
}

function parseCategoryId(value) {
  const parsed = Number.parseInt(value, 10);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export async function getProducts({
  categoryId,
  search,
  featured,
  sort = "newest",
  page = 1,
  limit = 24,
} = {}) {
  const safePage = parsePage(page);
  const safeLimit = parseLimit(limit);

  const from = (safePage - 1) * safeLimit;
  const to = from + safeLimit;

  let query = supabase
    .from("products")
    .select(PRODUCT_LIST_SELECT)
    .eq("active", true);

  const safeCategoryId = parseCategoryId(categoryId);

  if (safeCategoryId) {
    const { data: links, error: linkError } = await supabase
      .from("product_categories").select("product_id").eq("category_id", safeCategoryId);
    if (linkError) throw linkError;
    const productIds = [...new Set((links ?? []).map((link) => link.product_id))];
    if (!productIds.length) return { products: [], pagination: { page: safePage, limit: safeLimit, hasNextPage: false, hasPreviousPage: safePage > 1 } };
    query = query.in("id", productIds);
  }

  if (featured === "true") {
    query = query.eq("featured", true);
  }

  const safeSearch = search?.trim();

  if (safeSearch) {
    query = query.ilike("name", `%${safeSearch}%`);
  }

  switch (sort) {
    case "price_asc":
      query = query.order("price", { ascending: true });
      break;

    case "price_desc":
      query = query.order("price", { ascending: false });
      break;

    case "name_asc":
      query = query.order("name", { ascending: true });
      break;

    case "newest":
    default:
      query = query.order("created_at", { ascending: false });
      break;
  }

  const { data, error } = await query.range(from, to);

  if (error) {
    throw error;
  }

  const rows = data ?? [];
  const hasNextPage = rows.length > safeLimit;

  const products = await applyActiveDiscounts(rows.slice(0, safeLimit).map(mapProductList));

  return {
    products,
    pagination: {
      page: safePage,
      limit: safeLimit,
      hasNextPage,
      hasPreviousPage: safePage > 1,
    },
  };
}

export async function getProductBySlug(slug) {
  const safeSlug = slug?.trim();

  if (!safeSlug) {
    return null;
  }

  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_DETAIL_SELECT)
    .eq("slug", safeSlug)
    .eq("active", true)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  const [product] = await applyActiveDiscounts([mapProductDetail(data)]);
  const profile = await getBrewingProfile(product.id);
  return {
    ...product,
    brewing: profile
      ? {
          method: profile.brewing_method ?? null,
          recommendedTeaGrams: profile.recommended_tea_grams,
          recommendedBrewingMinutes: profile.recommended_brewing_minutes,
          recommendedWaterTemperature: profile.recommended_water_temperature,
          recommendedServings: profile.recommended_servings,
          brewingDescription: profile.brewing_description,
        }
      : null,
  };
}

export async function getRelatedProducts({
  productId,
  categoryId,
  categoryIds = [],
  limit = 6,
} = {}) {
  const relatedCategoryIds = categoryIds.length ? categoryIds : categoryId ? [categoryId] : [];
  if (!productId || !relatedCategoryIds.length) {
    return [];
  }

  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 6, 1), 12);

  const { data: links, error: linkError } = await supabase
    .from("product_categories")
    .select("product_id")
    .in("category_id", relatedCategoryIds)
    .neq("product_id", productId);
  if (linkError) throw linkError;
  const relatedIds = [...new Set((links ?? []).map((link) => link.product_id))];
  if (!relatedIds.length) return [];

  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_LIST_SELECT)
    .eq("active", true)
    .in("id", relatedIds)
    .neq("id", productId)
    .order("featured", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(safeLimit);

  if (error) {
    throw error;
  }

  return applyActiveDiscounts((data ?? []).map(mapProductList));
}

export async function getProductDetails(slug) {
  const product = await getProductBySlug(slug);

  if (!product) {
    return null;
  }

  const relatedProducts = await getRelatedProducts({
    productId: product.id,
    categoryId: product.categoryId,
    categoryIds: product.categoryIds,
    limit: 6,
  });

  return {
    product,
    relatedProducts,
  };
}

export async function getCategories() {
  const { data, error } = await supabase
    .from("categories")
    .select(
      `
      id,
      name,
      slug,
      description,
      image_url
    `,
    )
    .eq("active", true)
    .order("name", { ascending: true });

  if (error) {
    throw error;
  }

  return data ?? [];
}

export async function getProductStats() {
  const [totalResult, featuredResult, outOfStockResult] = await Promise.all([
    supabase
      .from("products")
      .select("id", { head: true, count: "exact" })
      .eq("active", true),

    supabase
      .from("products")
      .select("id", { head: true, count: "exact" })
      .eq("active", true)
      .eq("featured", true),

    supabase
      .from("products")
      .select("id", { head: true, count: "exact" })
      .eq("active", true)
      .eq("stock", 0),
  ]);

  const firstError =
    totalResult.error ?? featuredResult.error ?? outOfStockResult.error;

  if (firstError) {
    throw firstError;
  }

  return {
    totalActiveProducts: totalResult.count ?? 0,
    featuredProducts: featuredResult.count ?? 0,
    outOfStockProducts: outOfStockResult.count ?? 0,
  };
}
