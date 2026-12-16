import supabase from "../config/supabaseClient.js";

export async function getAdminStats(req, res, next) {
  try {
    const [products, categories, active, outOfStock] = await Promise.all([
      supabase.from("products").select("id", { count: "exact", head: true }),
      supabase.from("categories").select("id", { count: "exact", head: true }),
      supabase.from("products").select("id", { count: "exact", head: true }).eq("active", true),
      supabase.from("products").select("id", { count: "exact", head: true }).eq("active", true).eq("stock", 0),
    ]);
    const failed = [products, categories, active, outOfStock].find((result) => result.error);
    if (failed) throw failed.error;
    res.json({ success: true, stats: { totalProducts: products.count ?? 0, totalCategories: categories.count ?? 0, activeProducts: active.count ?? 0, outOfStockProducts: outOfStock.count ?? 0 } });
  } catch (error) { next(error); }
}
