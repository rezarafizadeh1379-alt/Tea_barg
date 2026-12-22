import supabase from "../config/supabaseClient.js";

export function health(req, res) {
  res.json({
    success: true,
    message: "Shopping site API is running",
  });
}

export async function databaseHealth(req, res) {
  try {
    const { error } = await supabase
      .from("products")
      .select("id")
      .limit(1);

    if (error) {
      return res.status(503).json({
        success: false,
        message: "Database connection failed",
      });
    }

    return res.json({
      success: true,
      message: "Supabase database connection is working",
    });
  } catch (error) {
    console.error("Database health check failed", { name: error?.name || "Error", code: error?.code });

    return res.status(503).json({
      success: false,
      message: "Database connection failed",
    });
  }
}
