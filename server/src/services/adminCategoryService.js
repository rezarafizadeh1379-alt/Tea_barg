import supabase from "../config/supabaseClient.js";

function validateCategoryData(payload = {}) {
  const name = String(payload.name ?? "").trim();

  const slug = String(payload.slug ?? "")
    .trim()
    .toLowerCase();

  const description = String(payload.description ?? "").trim() || null;

  if (!name) {
    throw new Error("Category name is required");
  }

  if (!slug) {
    throw new Error("Category slug is required");
  }

  return {
    name,
    slug,
    description,
  };
}

export async function createCategory(payload = {}) {
  const { name, slug, description } = validateCategoryData(payload);

  const { data, error } = await supabase
    .from("categories")
    .insert({
      name,
      slug,
      description,
      active: true,
    })
    .select(
      `
      id,
      name,
      slug,
      description,
      image_url,
      active,
      created_at,
      updated_at
    `,
    )
    .single();

  if (error) {
    throw error;
  }

  return data;
}

export async function getAdminCategories() {
  const { data, error } = await supabase.from("categories").select("id,name,slug,description,image_url,active,created_at,updated_at").order("name", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function deleteCategory(categoryId) {
  const id = Number(categoryId);
  if (!Number.isInteger(id) || id <= 0) {
    throw Object.assign(new Error("Category id is invalid"), { code: "INVALID_CATEGORY_ID" });
  }

  const [directResult, linkResult] = await Promise.all([
    supabase.from("products").select("id").eq("category_id", id),
    supabase.from("product_categories").select("product_id").eq("category_id", id),
  ]);
  if (directResult.error) throw directResult.error;
  if (linkResult.error) throw linkResult.error;

  const productIds = new Set([
    ...(directResult.data ?? []).map(({ id: productId }) => productId),
    ...(linkResult.data ?? []).map(({ product_id: productId }) => productId),
  ]);
  if (productIds.size) {
    throw Object.assign(
      new Error(`This category is assigned to ${productIds.size} product(s). Reassign those products before deleting it.`),
      { code: "CATEGORY_IN_USE", productCount: productIds.size },
    );
  }

  const { data, error } = await supabase.from("categories").delete().eq("id", id).select("id").maybeSingle();
  if (error) throw error;
  return Boolean(data);
}
