const API_URL = "http://localhost:3000/api/products";

const fetchProducts = async ({
  gender,
  limit = 24,
  page = 1,
  category,
  search,
  sort,
} = {}) => {
  const params = new URLSearchParams();

  if (gender) params.set("gender", gender);
  if (limit) params.set("limit", limit);
  if (page) params.set("page", page);
  if (category) params.set("category", category);
  if (search) params.set("search", search);
  if (sort) params.set("sort", sort);

  const res = await fetch(`${API_URL}?${params.toString()}`);

  if (!res.ok) {
    throw new Error("Failed to fetch products");
  }

  const data = await res.json();

  return data;
};

const fetchCategoryData = async () => {
  const res = await fetch("../data/dataCategory.json");

  if (!res.ok) {
    throw new Error("Failed to fetch category data");
  }

  return await res.json();
};

const fetchMenCategoryData = async () => {
  const res = await fetch("../data/dataMen.json");

  if (!res.ok) {
    throw new Error("Failed to fetch men category data");
  }

  return await res.json();
};

const fetchWomenCategoryData = async () => {
  const res = await fetch("../data/dataWomen.json");

  if (!res.ok) {
    throw new Error("Failed to fetch women category data");
  }

  return await res.json();
};

export {
  fetchProducts,
  fetchCategoryData,
  fetchMenCategoryData,
  fetchWomenCategoryData,
};
