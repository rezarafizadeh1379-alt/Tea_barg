import supabase from "../config/supabaseClient.js";

function normalizeCode(value) {
  const code = String(value ?? "").trim().toLocaleUpperCase();
  if (!/^[\p{L}\p{N}_-]{3,40}$/u.test(code)) {
    throw new Error("Coupon code must be 3–40 letters, numbers, underscores, or hyphens");
  }
  return code;
}

function normalizeIds(values, name) {
  if (!Array.isArray(values)) throw new Error(`${name} must be an array`);
  const ids = values.map(Number);
  if (ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) throw new Error(`${name} contains an invalid id`);
  return [...new Set(ids)];
}

function validDate(value, label) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) throw new Error(`${label} is invalid`);
  return date;
}

async function validateTargets(categoryIds, productIds) {
  if (!categoryIds.length && !productIds.length) throw new Error("Select at least one category or product");
  const [categories, products] = await Promise.all([
    categoryIds.length ? supabase.from("categories").select("id").in("id", categoryIds) : { data: [], error: null },
    productIds.length ? supabase.from("products").select("id").in("id", productIds) : { data: [], error: null },
  ]);
  if (categories.error) throw categories.error;
  if (products.error) throw products.error;
  if ((categories.data ?? []).length !== categoryIds.length) throw new Error("One or more selected categories do not exist");
  if ((products.data ?? []).length !== productIds.length) throw new Error("One or more selected products do not exist");
}

export async function listDiscountCodes() {
  const { data, error } = await supabase
    .from("discount_codes")
    .select("id,code,percent,category_ids,product_ids,starts_at,expires_at,created_at")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createDiscountCode(payload = {}) {
  const code = normalizeCode(payload.code);
  const percent = Number(payload.percent);
  const categoryIds = normalizeIds(payload.categoryIds ?? [], "Category selection");
  const productIds = normalizeIds(payload.productIds ?? [], "Product selection");
  if (!Number.isInteger(percent) || percent < 1 || percent > 99) throw new Error("Discount percentage must be an integer from 1 to 99");
  await validateTargets(categoryIds, productIds);

  const now = new Date();
  let startsAt = now;
  let expiresAt;
  if (payload.expiryMode === "hours") {
    const hours = Number(payload.durationHours);
    if (!Number.isInteger(hours) || hours < 1 || hours > 8760) throw new Error("Validity must be between 1 and 8760 hours");
    expiresAt = new Date(now.getTime() + hours * 60 * 60 * 1000);
  } else if (payload.expiryMode === "date") {
    startsAt = validDate(payload.validFrom, "Start date and time");
    expiresAt = validDate(payload.validUntil, "Expiration date and time");
    if (expiresAt <= startsAt) throw new Error("Expiration must be later than the start date");
    if (expiresAt <= now) throw new Error("Expiration date must be in the future");
  } else {
    throw new Error("Choose a valid expiration method");
  }

  const { data, error } = await supabase
    .from("discount_codes")
    .insert({
      code,
      percent,
      category_ids: categoryIds,
      product_ids: productIds,
      starts_at: startsAt.toISOString(),
      expires_at: expiresAt.toISOString(),
    })
    .select("id,code,percent,category_ids,product_ids,starts_at,expires_at,created_at")
    .single();
  if (error) throw error;
  return data;
}

export async function removeDiscountCode(id) {
  const codeId = Number(id);
  if (!Number.isSafeInteger(codeId) || codeId <= 0) throw new Error("Coupon id is invalid");
  const { data, error } = await supabase.from("discount_codes").delete().eq("id", codeId).select("id").maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function validateDiscountCode(value) {
  const code = normalizeCode(value);
  const { data, error } = await supabase
    .from("discount_codes")
    .select("code,percent,category_ids,product_ids,starts_at,expires_at")
    .eq("code", code)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const now = Date.now();
  if (now < new Date(data.starts_at).getTime() || now >= new Date(data.expires_at).getTime()) return null;
  return data;
}
