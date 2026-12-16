import supabase from "../config/supabaseClient.js";

export function health(req, res) {
  res.json({
    success: true,
    message: "Shopping site API is running",
  });
}

export async function databaseHealth(req, res) {
  try {
    const { data, error } = await supabase
      .from("products")
      .select("id")
      .limit(1);

    console.log("Supabase data:", data);
    console.log("Supabase error:", error);

    if (error) {
      return res.status(503).json({
        success: false,
        message: "Database connection failed",
        error: error.message,
        code: error.code || null,
        details: error.details || null,
        hint: error.hint || null,
      });
    }

    return res.json({
      success: true,
      message: "Supabase database connection is working",
      data,
    });
  } catch (error) {
    console.error("Supabase exception:", error);

    return res.status(503).json({
      success: false,
      message: "Database connection failed",
      error: error.message,
      cause: error.cause?.message || null,
    });
  }
}
