import supabase from "../config/supabaseClient.js";

const PROFILE_SELECT = "product_id,brewing_method,recommended_tea_grams,recommended_brewing_minutes,recommended_water_temperature,recommended_servings,brewing_description,display_order";

export async function getBrewingProfiles() {
  const { data, error } = await supabase.from("product_brewing_profiles").select(`${PROFILE_SELECT},product:products!inner(id,name,slug,image_url,price,short_description,active)`).not("display_order", "is", null).eq("product.active", true).order("display_order", { ascending: true }).limit(3);
  if (error) throw error;
  return (data ?? []).map(({ product, ...profile }) => ({ ...profile, product: { ...product, url: `./product.html?slug=${encodeURIComponent(product.slug)}` } }));
}

export async function getBrewingProfile(productId) {
  const id = Number(productId);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Product id is invalid");
  const { data, error } = await supabase.from("product_brewing_profiles").select(PROFILE_SELECT).eq("product_id", id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveBrewingProfile(productId, input = {}) {
  const id = Number(productId);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Product id is invalid");
  if (input.enabled !== true) {
    const { error } = await supabase.from("product_brewing_profiles").delete().eq("product_id", id);
    if (error) throw error;
    return null;
  }
  const toNumber = (key, integer = false) => {
    if (input[key] === "" || input[key] == null) return null;
    const value = Number(input[key]);
    if (!Number.isFinite(value) || (integer && !Number.isInteger(value))) throw new Error(`Invalid ${key}`);
    return value;
  };
  const displayOrder = toNumber("displayOrder", true);
  const payload = { product_id: id, brewing_method: String(input.brewingMethod ?? "").trim() || null, recommended_tea_grams: toNumber("recommendedTeaGrams"), recommended_brewing_minutes: toNumber("recommendedBrewingMinutes"), recommended_water_temperature: toNumber("recommendedWaterTemperature", true), recommended_servings: toNumber("recommendedServings", true), brewing_description: String(input.brewingDescription ?? "").trim() || null, display_order: displayOrder };
  if (displayOrder !== null && (displayOrder < 1 || displayOrder > 3)) throw new Error("Display order must be 1, 2, or 3");
  if ([payload.recommended_tea_grams, payload.recommended_brewing_minutes].some((n) => n !== null && n <= 0) || [payload.recommended_water_temperature, payload.recommended_servings].some((n) => n !== null && n <= 0)) throw new Error("Brewing values must be positive");
  const { count, error: countError } = await supabase.from("product_brewing_profiles").select("product_id", { count: "exact", head: true }).not("display_order", "is", null).neq("product_id", id);
  if (countError) throw countError;
  if (displayOrder !== null && count >= 3) throw new Error("حداکثر سه محصول می‌توانند در راهنمای دم‌آوری نمایش داده شوند.");
  const { data, error } = await supabase.from("product_brewing_profiles").upsert(payload, { onConflict: "product_id" }).select(PROFILE_SELECT).single();
  if (error?.code === "23505") throw new Error("این جایگاه نمایش قبلاً به محصول دیگری اختصاص یافته است.");
  if (error) throw error;
  return data;
}
