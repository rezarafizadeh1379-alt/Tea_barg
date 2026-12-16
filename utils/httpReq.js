const API_BASE_URL = window.STORE_API_BASE_URL || "http://localhost:3000";

// ===============================
// READ JSON
// ===============================

async function readJson(response) {
  const text = await response.text();

  if (!text) {
    return {};
  }

  try {
    return JSON.parse(text);
  } catch {
    return {
      message: text,
    };
  }
}

// ===============================
// FETCH CATEGORIES
// ===============================

async function fetchCategoryData() {
  const response = await fetch(`${API_BASE_URL}/api/products/categories`, {
    cache: "no-store",
  });

  const result = await readJson(response);

  if (!response.ok) {
    throw new Error(result.message || "Failed to fetch categories");
  }

  return {
    success: result.success !== false,

    categories: Array.isArray(result.categories) ? result.categories : [],
  };
}

// ===============================
// FETCH PRODUCTS
// ===============================

async function fetchProducts({
  categoryId = null,
  search = "",
  limit = 8,
  page = 1,
  sort = "newest",
} = {}) {
  const params = new URLSearchParams();

  params.set("limit", String(limit));
  params.set("page", String(page));
  params.set("sort", sort);

  if (search.trim()) params.set("search", search.trim());

  if (categoryId !== null && categoryId !== undefined && categoryId !== "") {
    params.set("categoryId", String(categoryId));
  }

  const response = await fetch(
    `${API_BASE_URL}/api/products?${params.toString()}`,
    {
      cache: "no-store",
    },
  );

  const result = await readJson(response);

  if (!response.ok) {
    throw new Error(result.message || "Failed to fetch products");
  }

  return {
    success: result.success !== false,
    products: Array.isArray(result.products) ? result.products : [],
    pagination: result.pagination || null,
  };
}

export { fetchProducts, fetchCategoryData };
