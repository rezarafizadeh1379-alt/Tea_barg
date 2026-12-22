import Products from "../models/Products.js";
import { fetchCategoryData, fetchProducts } from "../utils/httpReq.js";
import { hydrateAccountCart, writeLocalCart } from "./accountCloud.js";

const grid = document.querySelector("#all-products-grid");
const status = document.querySelector("#all-products-status");
const categoriesElement = document.querySelector("#all-products-categories");
const searchInput = document.querySelector("#all-products-search");
let cartCount = document.querySelector(".cart-count");
const API_BASE_URL = "";

let selectedCategoryId = "all";
let allProducts = [];

function getCart() {
  try {
    const value = JSON.parse(localStorage.getItem("cart") || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function updateCartCount() {
  const count = getCart().reduce(
    (sum, item) => sum + (Number(item.quantity) || 0),
    0,
  );
  if (cartCount) cartCount.textContent = count.toLocaleString("fa-IR");
}

document.addEventListener("site-header:loaded", () => {
  cartCount = document.querySelector(".cart-count");
  updateCartCount();
});

function addToCart(product) {
  const cart = getCart();
  const found = cart.find((item) => String(item.id) === String(product.id));
  if (found) found.quantity = (Number(found.quantity) || 0) + 1;
  else cart.push({ ...product, quantity: 1 });
  writeLocalCart(cart);
  updateCartCount();
}

async function loadEveryPage(categoryId = null) {
  const products = [];
  let page = 1;
  let hasNextPage = true;
  while (hasNextPage) {
    const result = await fetchProducts({
      categoryId,
      limit: 100,
      page,
      sort: "newest",
    });
    products.push(...result.products);
    hasNextPage = Boolean(result.pagination?.hasNextPage);
    page += 1;
  }
  return products;
}

function renderProducts(products) {
  grid.replaceChildren();
  if (!products.length) {
    const empty = document.createElement("p");
    empty.className = "all-products-empty";
    empty.textContent = "محصولی برای نمایش پیدا نشد.";
    grid.append(empty);
    return;
  }
  new Products(grid, addToCart).setProducts(products);
}

function applySearch() {
  const term = searchInput.value.trim().toLocaleLowerCase("fa-IR");
  const filtered = term
    ? allProducts.filter((product) =>
        String(product.name || "")
          .toLocaleLowerCase("fa-IR")
          .includes(term),
      )
    : allProducts;
  renderProducts(filtered);
  status.textContent = `${filtered.length.toLocaleString("fa-IR")} محصول`;
}

async function selectCategory(categoryId, button) {
  selectedCategoryId = categoryId;
  categoriesElement.querySelectorAll("button").forEach((item) => {
    const active = item === button;
    item.classList.toggle("is-active", active);
    item.setAttribute("aria-pressed", String(active));
  });
  status.textContent = "در حال دریافت محصولات…";
  grid.replaceChildren();
  try {
    allProducts = await loadEveryPage(categoryId === "all" ? null : categoryId);
    applySearch();
  } catch (error) {
    console.error("All products loading error:", error);
    status.textContent =
      "دریافت محصولات انجام نشد. اتصال بک‌اند را بررسی کنید.";
  }
}

async function init() {
  await hydrateAccountCart();
  updateCartCount();
  const allButton = categoriesElement.querySelector('[data-category-id="all"]');
  allButton.addEventListener("click", () => selectCategory("all", allButton));
  searchInput.addEventListener("input", applySearch);
  try {
    const { categories } = await fetchCategoryData();
    categories.forEach((category) => {
      const button = document.createElement("button");
      button.className = "all-products-filter";
      button.type = "button";
      button.dataset.categoryId = category.id;
      button.textContent = category.name;
      button.setAttribute("aria-pressed", "false");
      button.addEventListener("click", () =>
        selectCategory(String(category.id), button),
      );
      categoriesElement.append(button);
    });
    await selectCategory("all", allButton);
  } catch (error) {
    console.error("All products initialization error:", error);
    status.textContent =
      "دریافت دسته‌بندی‌ها انجام نشد. اتصال بک‌اند را بررسی کنید.";
  }
}

init();
