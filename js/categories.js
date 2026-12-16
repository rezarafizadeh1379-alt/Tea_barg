import { productPriceMarkup } from "./priceDisplay.js";
import Products from "../models/Products.js";
import { fetchCategoryData, fetchProducts } from "../utils/httpReq.js";

const tabs = document.querySelector("#category-tabs");
const title = document.querySelector("#category-title");
const description = document.querySelector("#category-description");
const heroImage = document.querySelector("#category-hero-image");
const breadcrumbCategory = document.querySelector("#breadcrumb-category");
const status = document.querySelector("#category-status");
const catalogTitle = document.querySelector("#catalog-title");
const productContainer = document.querySelector("#category-products");
const searchInput = document.querySelector("#category-search");
const sortSelect = document.querySelector("#category-sort");
const priceFilter = document.querySelector("#category-price-filter");
const inStockOnly = document.querySelector("#in-stock-only");
const cartCount = () => document.querySelector(".header-actions .cart-count");
const cartBox = document.querySelector("#cart");
const cartItems = document.querySelector("#cart-items");
const totalItemsNode = document.querySelector("#total-items");
const totalPriceNode = document.querySelector("#total-price");
const reopenButton = document.querySelector("#cart-reopen");
const reopenCount = document.querySelector(".cart-reopen-count");
const closeButton = document.querySelector("#close-cart");

let categories = [];
let loadedProducts = [];
let requestSequence = 0;

function getCart() {
  try {
    const cart = JSON.parse(localStorage.getItem("cart") || localStorage.getItem("shopping-cart") || "[]");
    return Array.isArray(cart) ? cart : [];
  } catch {
    return [];
  }
}

function addToCart(product) {
  const cart = getCart();
  const existing = cart.find((item) => String(item.id) === String(product.id));

  if (existing) {
    existing.quantity = (Number(existing.quantity) || 0) + 1;
  } else {
    cart.push({ ...product, quantity: 1 });
  }

  localStorage.setItem("cart", JSON.stringify(cart));
  localStorage.setItem("shopping-cart", JSON.stringify(cart));
  updateCartCount();
}

function updateCartCount() {
  const items = getCart();
  const count = items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const localized = count.toLocaleString("fa-IR");
  const badge = cartCount();
  if (badge) badge.textContent = localized;
  if (reopenCount) reopenCount.textContent = localized;
  if (totalItemsNode) totalItemsNode.textContent = localized;
  if (totalPriceNode) totalPriceNode.textContent = items.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 0), 0).toLocaleString("fa-IR");
  if (cartItems) {
    cartItems.replaceChildren();
    items.forEach((item) => {
      const row = document.createElement("div"); row.className = "cart-item";
      const image = document.createElement("img"); image.src = item.imageUrl || item.image_url || item.image || ""; image.alt = item.name || "";
      const info = document.createElement("div"); info.className = "cart-item-info";
      const name = document.createElement("span"); name.className = "cart-item-name"; name.textContent = item.name || "";
      const price = document.createElement("span"); price.className = "cart-item-price"; price.innerHTML = productPriceMarkup({ ...item, price: (Number(item.price) || 0) * (Number(item.quantity) || 0), originalPrice: (Number(item.originalPrice) || Number(item.price) || 0) * (Number(item.quantity) || 0) });
      info.append(name, price);
      const quantity = document.createElement("div"); quantity.className = "quantity";
      const minus = document.createElement("button"); minus.textContent = "−"; minus.addEventListener("click", () => changeQuantity(item.id, -1));
      const amount = document.createElement("span"); amount.className = "quantity-number"; amount.textContent = localizedNumber(item.quantity);
      const plus = document.createElement("button"); plus.textContent = "+"; plus.addEventListener("click", () => changeQuantity(item.id, 1));
      quantity.append(minus, amount, plus); row.append(image, info, quantity); cartItems.append(row);
    });
  }
  if (reopenButton) reopenButton.hidden = Boolean(cartBox?.classList.contains("active"));
}
function localizedNumber(value) { return (Number(value) || 0).toLocaleString("fa-IR"); }
function changeQuantity(id, delta) {
  const items = getCart(); const item = items.find((entry) => String(entry.id) === String(id)); if (!item) return;
  item.quantity = (Number(item.quantity) || 0) + delta;
  const next = items.filter((entry) => entry.quantity > 0);
  localStorage.setItem("cart", JSON.stringify(next)); localStorage.setItem("shopping-cart", JSON.stringify(next)); updateCartCount();
}
async function getAllCategoryProducts(category, requestId) {
  const products = [];
  let page = 1;
  let hasNextPage = true;
  while (hasNextPage) {
    const result = await fetchProducts({
      categoryId: category.id,
      limit: 100,
      page,
      sort: "newest",
    });
    if (requestId !== requestSequence) return null;
    products.push(...result.products);
    hasNextPage = Boolean(result.pagination?.hasNextPage);
    page += 1;
  }
  return products;
}

function renderProducts() {
  const searchTerm = searchInput.value.trim().toLocaleLowerCase("fa-IR");
  let visibleProducts = loadedProducts.filter((product) => {
    const matchesSearch = !searchTerm || String(product.name || "").toLocaleLowerCase("fa-IR").includes(searchTerm);
    const matchesStock = !inStockOnly.checked || Number(product.stock) > 0;
    const price = Number(product.price) || 0;
    const matchesPrice = priceFilter.value === "all"
      || (priceFilter.value === "under-500000" && price < 500000)
      || (priceFilter.value === "500000-1500000" && price >= 500000 && price <= 1500000)
      || (priceFilter.value === "over-1500000" && price > 1500000);
    return matchesSearch && matchesStock && matchesPrice;
  });

  switch (sortSelect.value) {
    case "price_asc": visibleProducts.sort((a, b) => Number(a.price) - Number(b.price)); break;
    case "price_desc": visibleProducts.sort((a, b) => Number(b.price) - Number(a.price)); break;
    case "name_asc": visibleProducts.sort((a, b) => String(a.name).localeCompare(String(b.name), "fa")); break;
  }

  status.textContent = `${visibleProducts.length.toLocaleString("fa-IR")} محصول`;
  productContainer.replaceChildren();
  if (!visibleProducts.length) {
    const empty = document.createElement("p");
    empty.className = "no-products";
    empty.textContent = loadedProducts.length ? "محصولی با این فیلتر پیدا نشد." : "هنوز محصولی در این دسته‌بندی ثبت نشده است.";
    productContainer.append(empty);
    return;
  }

  new Products(productContainer, addToCart).setProducts(visibleProducts);
}

function setCategoryDetails(category) {
  title.textContent = category.name;
  heroImage.src = category.image_url || "";
  heroImage.alt = category.image_url ? `Category image: ${category.name}` : "";
  heroImage.hidden = !category.image_url;
  heroImage.onerror = () => { heroImage.hidden = true; };
  catalogTitle.textContent = `محصولات ${category.name}`;
  description.textContent = category.description || "محصولات منتخب این دسته‌بندی را ببینید.";
  breadcrumbCategory.textContent = category.name;
  tabs.querySelectorAll("a[data-category-id]").forEach((link) => {
    const selected = String(link.dataset.categoryId) === String(category.id);
    link.classList.toggle("is-active", selected);
    if (selected) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

async function selectCategory(category, updateUrl = true) {
  if (!category) return;
  const requestId = ++requestSequence;
  setCategoryDetails(category);
  loadedProducts = [];
  productContainer.replaceChildren();
  status.textContent = "در حال دریافت محصولات…";
  searchInput.value = "";
  inStockOnly.checked = false;
  priceFilter.value = "all";
  sortSelect.value = "newest";
  if (updateUrl) history.pushState({ categoryId: category.id }, "", `?category=${encodeURIComponent(category.id)}`);

  try {
    const products = await getAllCategoryProducts(category, requestId);
    if (!products || requestId !== requestSequence) return;
    loadedProducts = products;
    renderProducts();
  } catch (error) {
    if (requestId !== requestSequence) return;
    console.error("Category products loading error:", error);
    status.textContent = "دریافت محصولات انجام نشد؛ اتصال به سرور را بررسی کنید.";
  }
}

async function init() {
  updateCartCount();
  document.querySelector("#category-controls").addEventListener("submit", (event) => event.preventDefault());
  searchInput.addEventListener("input", renderProducts);
  sortSelect.addEventListener("change", renderProducts);
  priceFilter.addEventListener("change", renderProducts);
  inStockOnly.addEventListener("change", renderProducts);

  try {
    const response = await fetchCategoryData();
    categories = response.categories;
    tabs.replaceChildren();

    categories.forEach((category) => {
      const link = document.createElement("a");
      link.href = `?category=${encodeURIComponent(category.id)}`;
      link.dataset.categoryId = category.id;
      link.className = "category-card";
      if (category.image_url) {
        const image = document.createElement("img");
        image.className = "category-card-image";
        image.src = category.image_url;
        image.alt = "";
        image.loading = "lazy";
        link.append(image);
      }
      const name = document.createElement("span");
      name.className = "category-card-name";
      name.textContent = category.name;
      const cta = document.createElement("span");
      cta.className = "category-card-cta";
      cta.textContent = "مشاهده محصولات";
      link.append(name, cta);
      tabs.append(link);
    });

    tabs.addEventListener("click", (event) => {
      const link = event.target.closest("a[data-category-id]");
      if (!link) return;
      event.preventDefault();
      selectCategory(categories.find((item) => String(item.id) === link.dataset.categoryId));
    });

    const requestedId = new URLSearchParams(location.search).get("category");
    const initialCategory = categories.find((item) => String(item.id) === requestedId) || categories[0];
    if (initialCategory) selectCategory(initialCategory, false);
    else {
      title.textContent = "هنوز دسته‌بندی‌ای ثبت نشده است";
      description.textContent = "دسته‌بندی‌ها پس از ثبت در پنل مدیریت در این صفحه نمایش داده می‌شوند.";
      status.textContent = "";
      productContainer.replaceChildren();
    }
  } catch (error) {
    console.error("Category page initialization error:", error);
    status.textContent = "دریافت دسته‌بندی‌ها انجام نشد؛ اتصال به سرور را بررسی کنید.";
  }
}

window.addEventListener("popstate", () => {
  const id = new URLSearchParams(location.search).get("category");
  const category = categories.find((item) => String(item.id) === id) || categories[0];
  selectCategory(category, false);
});

closeButton?.addEventListener("click", () => { cartBox?.classList.remove("active"); updateCartCount(); });
reopenButton?.addEventListener("click", () => { cartBox?.classList.add("active"); if (reopenButton) reopenButton.hidden = true; });
document.addEventListener("site-header:loaded", updateCartCount);
window.addEventListener("storage", updateCartCount);
updateCartCount();
init();
