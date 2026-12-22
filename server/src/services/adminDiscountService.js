import supabase from "../config/supabaseClient.js";
import { mapProductList } from "../utils/productMapper.js";

const CAMPAIGN_ID = 1;
let cachedCampaign;
let campaignCacheUntil = 0;

function normalizeIds(values, name) {
  if (!Array.isArray(values)) throw new Error(`${name} must be an array`);
  const ids = values.map(Number);
  if (ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
    throw new Error(`${name} contains an invalid id`);
  }
  return [...new Set(ids)];
}

export async function getDiscountCampaign() {
  if (campaignCacheUntil > Date.now()) return cachedCampaign;
  const { data, error } = await supabase
    .from("discount_campaigns")
    .select("id,title,percent,category_ids,product_ids,starts_at,expires_at,updated_at")
    .eq("id", CAMPAIGN_ID)
    .maybeSingle();
  if (error) throw error;
  cachedCampaign = data;
  const now = Date.now();
  const transitions = [data?.starts_at, data?.expires_at]
    .filter(Boolean)
    .map((value) => new Date(value).getTime())
    .filter((value) => value > now);
  campaignCacheUntil = Math.min(now + 15000, ...transitions, now + 15000);
  return data;
}

export async function saveDiscountCampaign(payload = {}) {
  const title = String(payload.title ?? "تخفیف ویژه").trim();
  const percent = Number(payload.percent);
  const categoryIds = normalizeIds(payload.categoryIds ?? [], "Category selection");
  const productIds = normalizeIds(payload.productIds ?? [], "Product selection");
  const startsAt = payload.startsAt ? new Date(payload.startsAt) : null;
  const expiresAt = payload.expiresAt ? new Date(payload.expiresAt) : null;
  if (!title || title.length > 100) throw new Error("Discount title must be between 1 and 100 characters");
  if (!Number.isInteger(percent) || percent < 1 || percent > 99) {
    throw new Error("Discount percentage must be an integer from 1 to 99");
  }
  if ((startsAt && Number.isNaN(startsAt.getTime())) || (expiresAt && Number.isNaN(expiresAt.getTime()))) {
    throw new Error("Discount start or end time is invalid");
  }
  if (startsAt && expiresAt && expiresAt <= startsAt) throw new Error("Discount end time must be after its start time");
  if (!categoryIds.length && !productIds.length) {
    throw new Error("Select at least one category or product");
  }

  const [categories, products] = await Promise.all([
    categoryIds.length ? supabase.from("categories").select("id").in("id", categoryIds) : { data: [], error: null },
    productIds.length ? supabase.from("products").select("id").in("id", productIds) : { data: [], error: null },
  ]);
  if (categories.error) throw categories.error;
  if (products.error) throw products.error;
  if ((categories.data ?? []).length !== categoryIds.length) throw new Error("One or more selected categories do not exist");
  if ((products.data ?? []).length !== productIds.length) throw new Error("One or more selected products do not exist");

  const { data, error } = await supabase.rpc("save_discount_campaign_with_history", {
    p_title: title,
    p_percent: percent,
    p_category_ids: categoryIds,
    p_product_ids: productIds,
    p_starts_at: startsAt?.toISOString() ?? null,
    p_expires_at: expiresAt?.toISOString() ?? null,
  });
  if (error) throw error;
  cachedCampaign = null;
  campaignCacheUntil = 0;
  return data ? {
    id: CAMPAIGN_ID,
    title: data.title,
    percent: data.percent,
    category_ids: data.category_ids,
    product_ids: data.product_ids,
    starts_at: data.starts_at,
    expires_at: data.expires_at,
    updated_at: data.saved_at,
  } : null;
}

export async function getDiscountCampaignHistory() {
  const { data, error } = await supabase.from("discount_campaign_history")
    .select("id,title,percent,category_ids,product_ids,starts_at,expires_at,saved_at")
    .order("saved_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return data ?? [];
}

export async function deleteDiscountCampaignHistoryEntry(historyId) {
  const id = Number(historyId);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Invalid campaign history id");
  const { data, error } = await supabase.rpc("delete_discount_campaign_history_entry", {
    p_history_id: id,
  });
  if (error) throw error;
  return { removedActiveCampaign: Boolean(data) };
}

const DISCOUNT_PRODUCT_SELECT = `
  id,name,slug,short_description,price,original_price,weight,category_id,stock,image_url,featured,
  category:categories!products_category_id_fkey(id,name,slug),
  product_categories(category_id,category:categories(id,name,slug))
`;

export async function applyActiveDiscounts(products = []) {
  if (!products.length) return products;
  const campaign = await getDiscountCampaign();
  if (!campaign) return products;
  const now = Date.now();
  if (campaign.starts_at && new Date(campaign.starts_at).getTime() > now) return products;
  if (campaign.expires_at && new Date(campaign.expires_at).getTime() <= now) return products;

  const selectedIds = new Set((campaign.product_ids ?? []).map(String));
  const categoryIds = campaign.category_ids ?? [];
  if (categoryIds.length) {
    const { data, error } = await supabase.from("products").select("id")
      .in("category_id", categoryIds);
    if (error) throw error;
    (data ?? []).forEach(({ id }) => selectedIds.add(String(id)));
    const { data: links, error: linkError } = await supabase.from("product_categories")
      .select("product_id").in("category_id", categoryIds);
    if (linkError) throw linkError;
    (links ?? []).forEach(({ product_id: id }) => selectedIds.add(String(id)));
  }

  const percent = Number(campaign.percent);
  if (!(percent > 0 && percent < 100)) return products;
  return products.map((product) => {
    if (!selectedIds.has(String(product.id))) return product;
    const originalPrice = Number(product.originalPrice ?? product.price) || 0;
    const discountPrice = Math.round(originalPrice - (originalPrice * percent) / 100);
    return { ...product, originalPrice, discountPercent: percent, discountPrice, price: discountPrice, discountActive: true };
  });
}

export async function getPublicDiscountCampaign() {
  const campaign = await getDiscountCampaign();
  if (!campaign) return null;
  const categoryIds = campaign.category_ids ?? [];
  const productIds = campaign.product_ids ?? [];
  const productIdSet = new Set(productIds.map(String));

  if (categoryIds.length) {
    const [direct, linked] = await Promise.all([
      supabase.from("products").select("id").eq("active", true).in("category_id", categoryIds),
      supabase.from("product_categories").select("product_id").in("category_id", categoryIds),
    ]);
    if (direct.error) throw direct.error;
    if (linked.error) throw linked.error;
    (direct.data ?? []).forEach(({ id }) => productIdSet.add(String(id)));
    (linked.data ?? []).forEach(({ product_id: id }) => productIdSet.add(String(id)));
  }
  if (!productIdSet.size) return null;

  const { data: rows, error } = await supabase.from("products")
    .select(DISCOUNT_PRODUCT_SELECT)
    .eq("active", true)
    .in("id", [...productIdSet])
    .order("created_at", { ascending: false });
  if (error) throw error;
  const now = Date.now();
  const startsAt = campaign.starts_at ? new Date(campaign.starts_at).getTime() : null;
  const expiresAt = campaign.expires_at ? new Date(campaign.expires_at).getTime() : null;
  if (expiresAt && expiresAt <= now) return null;
  const status = startsAt && startsAt > now ? "scheduled" : "active";
  const products = (rows ?? []).map((product) => {
    const price = Number(product.original_price ?? product.price) || 0;
    return {
      ...mapProductList(product),
      discountPercent: campaign.percent,
      discountPrice: Math.round(price * (100 - campaign.percent) / 100),
    };
  });
  if (!products.length) return null;

  return {
    campaign: {
      title: campaign.title || "تخفیف ویژه",
      percent: campaign.percent,
      startsAt: campaign.starts_at,
      expiresAt: campaign.expires_at,
      status,
      countdownTarget: status === "scheduled" ? campaign.starts_at : campaign.expires_at,
    },
    products,
  };
}

export async function clearDiscountCampaign() {
  const { error } = await supabase.from("discount_campaigns").delete().eq("id", CAMPAIGN_ID);
  if (error) throw error;
  cachedCampaign = null;
  campaignCacheUntil = 0;
}
