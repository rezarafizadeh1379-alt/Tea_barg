import { productPriceMarkup } from "./priceDisplay.js";
import Products from "../models/Products.js";

import { fetchProducts, fetchCategoryData } from "../utils/httpReq.js";

// ===============================
// DOM
// ===============================

const categoryNav = document.querySelector("#category-nav");

const categoryProducts = document.querySelector("#category-products");

const cart = document.querySelector("#cart");

const cartItems = document.querySelector("#cart-items");

const totalItems = document.querySelector("#total-items");

const totalPrice = document.querySelector("#total-price");

let cartCount = null;
document.addEventListener("site-header:loaded", () => {
  cartCount = document.querySelector(".header-actions .cart-count");
  updateCartBadgeFromStorage();
});
function updateCartBadgeFromStorage() {
  try {
    const items = JSON.parse(localStorage.getItem("cart") || "[]");
    const count = items.reduce(
      (sum, item) => sum + (Number(item.quantity) || 0),
      0,
    );
    if (cartCount) cartCount.textContent = count.toLocaleString("fa-IR");
  } catch {}
}

function goToCartPage(event) {
  if (event) event.preventDefault();
  window.location.href = "./cart.html";
}

let cartButton = null;
document.addEventListener("site-header:loaded", () => {
  cartButton = document.querySelector(".cart-btn");
  cartButton?.addEventListener("click", goToCartPage);
});

const closeCartButton = document.querySelector("#close-cart");
const reopenCartButton = document.querySelector("#cart-reopen");
const reopenCartCount = document.querySelector(".cart-reopen-count");
let searchButton = null;
let searchForm = null;
let searchInput = null;
let closeSearchButton = null;
const searchResults = document.querySelector("#search-results");
const searchResultsTitle = document.querySelector("#search-results-title");
const searchResultsStatus = document.querySelector("#search-results-status");
const searchResultsGrid = document.querySelector("#search-results-grid");
let searchTimer = null;
let activeSearchRequest = 0;
let discountCountdownTimer = null;

document.addEventListener("site-header:loaded", () => {
  searchButton = document.querySelector(".search-btn");
  searchForm = document.querySelector("#site-search");
  searchInput = document.querySelector("#site-search-input");
  closeSearchButton = document.querySelector("#close-search");
  document.addEventListener("site-search:opened", resetSearchResults);
  searchForm?.addEventListener("submit", (event) => event.preventDefault());
  searchInput?.addEventListener("keydown", (event) => { if (event.key === "Escape") closeSearch(); });
  searchInput?.addEventListener("input", () => {
    clearTimeout(searchTimer);
    const term = searchInput.value.trim();
    if (!term) { resetSearchResults(); return; }
    searchTimer = setTimeout(() => runProductSearch(term), 250);
  });
  document.addEventListener("site-search:query", (event) => {
    if (!searchInput) return;
    searchInput.value = event.detail?.query || "";
    const term = searchInput.value.trim();
    if (term) {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => runProductSearch(term), 0);
    }
  });
});

// ===============================
// CATEGORY ORDER
// ===============================

const CATEGORY_ORDER = ["tea", "herbal", "gift"];

// ===============================
// NORMALIZE CATEGORY TEXT
// ===============================

function normalizeCategoryText(value = "") {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/‌/g, " ")
    .replace(/\s+/g, " ");
}

// ===============================
// GET CATEGORY KEY
// ===============================

function getCategoryKey(category) {
  const name = normalizeCategoryText(category?.name);

  const slug = normalizeCategoryText(category?.slug);

  const text = `${name} ${slug}`;

  if (text.includes("چای") || text.includes("tea")) {
    return "tea";
  }

  if (text.includes("دمنوش") || text.includes("herbal")) {
    return "herbal";
  }

  if (text.includes("هدیه") || text.includes("gift")) {
    return "gift";
  }

  return null;
}

// ===============================
// SORT CATEGORIES
// ===============================

function sortCategories(categories = []) {
  return [...categories].sort((a, b) => {
    const aKey = getCategoryKey(a);

    const bKey = getCategoryKey(b);

    const aIndex = aKey
      ? CATEGORY_ORDER.indexOf(aKey)
      : Number.MAX_SAFE_INTEGER;

    const bIndex = bKey
      ? CATEGORY_ORDER.indexOf(bKey)
      : Number.MAX_SAFE_INTEGER;

    return aIndex - bIndex;
  });
}

// ===============================
// GET CART DATA
// ===============================

function getCartData() {
  try {
    const savedCart = localStorage.getItem("cart");

    if (!savedCart) {
      return [];
    }

    const cartData = JSON.parse(savedCart);

    return Array.isArray(cartData) ? cartData : [];
  } catch (error) {
    console.error("Cart data error:", error);

    return [];
  }
}

// ===============================
// SAVE CART DATA
// ===============================

function saveCartData(cartData) {
  localStorage.setItem("cart", JSON.stringify(cartData));
  window.dispatchEvent(new CustomEvent("cart:updated", { detail: { cart: cartData } }));
}

// ===============================
// ADD TO CART
// ===============================

function handleAddToCart(product) {
  if (!product?.id) {
    console.error("Invalid product:", product);

    return;
  }

  const cartData = getCartData();

  const existingProduct = cartData.find(
    (item) => String(item.id) === String(product.id),
  );

  if (existingProduct) {
    existingProduct.quantity = (Number(existingProduct.quantity) || 0) + 1;
  } else {
    cartData.push({
      ...product,
      quantity: 1,
    });
  }

  saveCartData(cartData);

  updateCart();

  openCart();
}

// ===============================
// UPDATE CART
// ===============================

function updateCart() {
  const cartData = getCartData();

  updateCartCount(cartData);

  renderCart(cartData);
  window.dispatchEvent(new CustomEvent("cart:updated", { detail: { cart: cartData } }));
}

// ===============================
// UPDATE CART COUNT
// ===============================

function updateCartCount(cartData) {
  const quantity = cartData.reduce(
    (total, product) => total + (Number(product.quantity) || 0),
    0,
  );

  cartCount = document.querySelector(".header-actions .cart-count");
  if (cartCount) cartCount.textContent = quantity.toLocaleString("fa-IR");

  if (reopenCartCount)
    reopenCartCount.textContent = quantity.toLocaleString("fa-IR");
}

// ===============================
// RENDER CART
// ===============================

function renderCart(cartData) {
  if (!cartItems) {
    return;
  }

  if (!cartData.length) {
    cartItems.innerHTML = `
      <div class="empty-cart"><p>سبد خرید شما خالی است</p><a href="./allProducts.html">مشاهده محصولات</a></div>
    `;

    if (totalItems) {
      totalItems.textContent = "0";
    }

    if (totalPrice) {
      totalPrice.textContent = "0";
    }

    return;
  }

  cartItems.innerHTML = cartData
    .map((product) => {
      const image =
        product.imageUrl || product.image_url || product.image || "";

      const name = product.name || product.title || "محصول";

      const price = Number(product.price) || 0;

      const quantity = Number(product.quantity) || 1;

      return `
          <div
            class="cart-item"
            data-id="${product.id}"
          >

            <img
              src="${image}"
              alt="${name}"
            />

            <div
              class="cart-item-info"
            >

              <div
                class="cart-item-name"
              >
                ${name}
              </div>

              <div class="cart-item-price">${productPriceMarkup(product)}</div>

            </div>

            <div
              class="quantity"
            >

              <button
                type="button"
                data-action="decrease"
                data-id="${product.id}"
              >
                −
              </button>

              <span
                class="quantity-number"
              >
                ${quantity}
              </span>

              <button
                type="button"
                data-action="increase"
                data-id="${product.id}"
              >
                +
              </button>

            </div>

          </div>
        `;
    })
    .join("");

  const itemsCount = cartData.reduce(
    (total, product) => total + (Number(product.quantity) || 0),
    0,
  );

  const priceTotal = cartData.reduce(
    (total, product) =>
      total + (Number(product.price) || 0) * (Number(product.quantity) || 0),
    0,
  );

  if (totalItems) {
    totalItems.textContent = itemsCount;
  }

  if (totalPrice) {
    totalPrice.textContent = priceTotal.toLocaleString("fa-IR");
  }
}

// ===============================
// UPDATE CART QUANTITY
// ===============================

function updateCartQuantity(productId, action) {
  const cartData = getCartData();

  const product = cartData.find(
    (item) => String(item.id) === String(productId),
  );

  if (!product) {
    return;
  }

  const currentQuantity = Number(product.quantity) || 1;

  if (action === "increase") {
    product.quantity = currentQuantity + 1;
  }

  if (action === "decrease") {
    product.quantity = currentQuantity - 1;
  }

  const updatedCart = cartData.filter((item) => Number(item.quantity) > 0);

  saveCartData(updatedCart);

  updateCart();
}

// ===============================
// CART EVENTS
// ===============================

cartItems?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");

  if (!button) {
    return;
  }

  updateCartQuantity(button.dataset.id, button.dataset.action);
});

// ===============================
// OPEN CART
// ===============================

function openCart() {
  if (!cart) {
    return;
  }

  cart.classList.add("active");
  if (reopenCartButton) reopenCartButton.hidden = true;
  reopenCartButton?.setAttribute("aria-expanded", "true");
}

// ===============================
// CLOSE CART
// ===============================

function closeCart() {
  if (!cart) {
    return;
  }

  cart.classList.remove("active");
  if (reopenCartButton) reopenCartButton.hidden = false;
  reopenCartButton?.setAttribute("aria-expanded", "false");
}

// ===============================
// CART BUTTON
// ===============================

closeCartButton?.addEventListener("click", closeCart);
reopenCartButton?.addEventListener("click", openCart);

function syncCartVisibility() {
  const isOpen = cart?.classList.contains("active") ?? false;
  if (reopenCartButton) reopenCartButton.hidden = isOpen;
  reopenCartButton?.setAttribute("aria-expanded", String(isOpen));
}

// Choose one visible cart control on every page load, including after refresh.
syncCartVisibility();

function resetSearchResults() {
  activeSearchRequest += 1;
  if (searchResults) searchResults.hidden = true;
  if (categoryProducts) categoryProducts.hidden = false;
  document.querySelector("#categories")?.removeAttribute("hidden");
}

function closeSearch() {
  if (searchForm) searchForm.hidden = true;
  searchButton?.setAttribute("aria-expanded", "false");
  if (searchInput) searchInput.value = "";
  resetSearchResults();
}

async function runProductSearch(term) {
  const requestId = ++activeSearchRequest;
  searchResults.hidden = false;
  categoryProducts.hidden = true;
  document.querySelector("#categories")?.setAttribute("hidden", "");
  searchResultsTitle.textContent = `نتایج جست‌وجو برای «${term}»`;
  searchResultsStatus.textContent = "در حال جست‌وجو…";
  searchResultsGrid.replaceChildren();
  try {
    const products = [];
    let page = 1;
    let hasNextPage = true;
    while (hasNextPage) {
      const result = await fetchProducts({
        search: term,
        limit: 100,
        page,
        sort: "newest",
      });
      products.push(...result.products);
      hasNextPage = Boolean(result.pagination?.hasNextPage);
      page += 1;
    }
    if (requestId !== activeSearchRequest) return;
    searchResultsStatus.textContent = products.length
      ? `${products.length.toLocaleString("fa-IR")} محصول پیدا شد.`
      : "محصولی با این نام پیدا نشد.";
    if (products.length)
      new Products(searchResultsGrid, handleAddToCart).setProducts(products);
  } catch (error) {
    if (requestId !== activeSearchRequest) return;
    console.error("Product search error:", error);
    searchResultsStatus.textContent =
      "جست‌وجو انجام نشد؛ اتصال سرور را بررسی کنید.";
  }
}

// ===============================
// CATEGORY NAV
// ===============================

function renderCategoryNav(categories) {
  if (!categoryNav) {
    return;
  }

  categoryNav.innerHTML = categories
    .map(
      (category) => `
          <a
            href="#category-${category.id}"
            class="category-nav-item"
          >
            ${category.name}
          </a>
        `,
    )
    .join("");
}

// ===============================
// CREATE CATEGORY SECTION
// ===============================

function createCategorySection(category) {
  const section = document.createElement("section");

  section.className = "products-category";

  section.id = `category-${category.id}`;

  section.innerHTML = `
    <div
      class="category-header"
    >

      <div>

        <span
          class="category-kicker"
        >
          مجموعه تی برگ
        </span>

        <h2
          class="section-title"
        >
          ${category.name}
        </h2>

      </div>


      <a
        href="#"
        class="category-link"
        data-category-id="${category.id}"
      >
        مشاهده همه
      </a>

    </div>


    <div
      class="category-products-grid"
      data-category-products="${category.id}"
    >
    </div>
  `;

  if (categoryProducts) {
    categoryProducts.appendChild(section);
  }

  return section;
}

// ===============================
// LOAD CATEGORY PRODUCTS
// ===============================

async function loadCategoryProducts(category) {
  const container = document.querySelector(
    `[data-category-products="${category.id}"]`,
  );

  if (!container) {
    console.error("Category container not found:", category);

    return;
  }

  try {
    const data = await fetchProducts({
      categoryId: category.id,

      limit: 100,

      sort: "newest",
    });

    const products = Array.isArray(data?.products) ? data.products : [];

    console.log(`Products for ${category.name}:`, products);

    const productsInstance = new Products(container, handleAddToCart);

    productsInstance.setProducts(products);
  } catch (error) {
    console.error(`Products error for ${category.name}:`, error);

    container.innerHTML = `
      <p class="no-products">
        خطا در دریافت محصولات.
      </p>
    `;
  }
}

// ===============================
// LOAD CATEGORIES
// ===============================

async function loadCategories() {
  if (!categoryProducts) {
    console.error("Category products container not found.");

    return;
  }

  try {
    const data = await fetchCategoryData();

    if (!data || !data.success) {
      throw new Error("Failed to load categories.");
    }

    const categories = sortCategories(data.categories || []);

    if (!categories.length) {
      categoryProducts.innerHTML = `
        <p class="no-products">
          هنوز دسته‌بندی‌ای ثبت نشده است.
        </p>
      `;

      return;
    }

    renderCategoryNav(categories);

    categoryProducts.innerHTML = "";

    categories.forEach((category) => {
      createCategorySection(category);
    });

    await Promise.all(
      categories.map((category) => loadCategoryProducts(category)),
    );
  } catch (error) {
    console.error("Categories error:", error);

    categoryProducts.innerHTML = `
      <p class="no-products">
        خطا در دریافت دسته‌بندی‌ها.
      </p>
    `;
  }
}

function renderDiscountProducts(products, status) {
  const container = document.querySelector("#discount-products");
  container.replaceChildren();
  products.forEach((product) => {
    const card = document.createElement("article");
    card.className = "discount-product-card";
    const link = document.createElement("a");
    link.className = "discount-product-link";
    link.href = `./product.html?slug=${encodeURIComponent(product.slug || "")}`;
    const image = document.createElement("img");
    image.src = product.imageUrl || "";
    image.alt = product.name || "";
    image.loading = "lazy";
    image.className = "discount-product-image";
    const badge = document.createElement("span");
    badge.className = "discount-product-percent discount-badge";
    badge.textContent = `${Number(product.discountPercent).toLocaleString("fa-IR")}٪`;
    const imageWrap = document.createElement("div");
    imageWrap.className = "discount-product-image-wrap";
    imageWrap.append(image, badge);
    const name = document.createElement("h3");
    name.className = "discount-product-name";
    name.textContent = product.name || "محصول";
    const price = Number(product.price) || 0;
    const originalPrice = Number(product.originalPrice) || price;
    const percent = Number(product.discountPercent) || 0;
    const hasDiscount = percent > 0 && percent < 100;
    const backendDiscountPrice = Number(product.discountPrice);
    const discountedPrice = hasDiscount
      ? (Number.isFinite(backendDiscountPrice) && backendDiscountPrice > 0
          ? backendDiscountPrice
          : Math.round(originalPrice - (originalPrice * percent) / 100))
      : originalPrice;
    console.log("Discount product pricing", {
      id: product.id,
      originalPrice,
      discountPercent: percent,
      price,
      discountedPrice,
    });

    const originalPriceTag = document.createElement("div");
    originalPriceTag.className = "original-price discount-product-old-price";
    originalPriceTag.textContent = `${originalPrice.toLocaleString("fa-IR")} تومان`;
    originalPriceTag.hidden = !hasDiscount;

    const discountPriceTag = document.createElement("div");
    discountPriceTag.className = "discount-price discount-product-price";
    discountPriceTag.textContent = `${(hasDiscount ? discountedPrice : originalPrice).toLocaleString("fa-IR")} تومان`;

    const pricing = document.createElement("div");
    pricing.className = "discount-product-pricing";
    pricing.append(originalPriceTag, discountPriceTag);
    link.append(imageWrap);
    const info = document.createElement("div");
    info.className = "discount-product-info";
    name.className = "discount-product-name";
    info.append(name, pricing);
    const addButton = document.createElement("button");
    addButton.type = "button";
    addButton.className = "discount-add-button";
    addButton.setAttribute("aria-label", "افزودن به سبد خرید");
    addButton.textContent = "افزودن به سبد خرید";
    addButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      handleAddToCart({
        ...product,
        price: hasDiscount ? discountedPrice : originalPrice,
        discountActive: hasDiscount,
      });
    });
    info.append(addButton);
    card.append(link, info);
    container.append(card);
  });
}

function renderDiscountCountdown(countdown, hours, minutes, seconds) {
  const key = `${hours}:${minutes}:${seconds}`;
  if (countdown.dataset.value === key) return;
  countdown.dataset.value = key;
  const units = [
    { value: hours, label: "\u0633\u0627\u0639\u062a" },
    { value: minutes, label: "\u062f\u0642\u06cc\u0642\u0647" },
    { value: seconds, label: "\u062b\u0627\u0646\u06cc\u0647" },
  ];
  countdown.replaceChildren();
  units.forEach((unit, index) => {
    if (index) {
      const separator = document.createElement("span");
      separator.className = "discount-countdown-separator";
      separator.setAttribute("aria-hidden", "true");
      separator.textContent = ":";
      countdown.append(separator);
    }
    const group = document.createElement("span");
    group.className = "discount-countdown-unit";
    const number = document.createElement("strong");
    number.textContent = String(unit.value).padStart(2, "0");
    const label = document.createElement("small");
    label.textContent = unit.label;
    group.append(number, label);
    countdown.append(group);
  });
  countdown.setAttribute(
    "aria-label",
    units.map((unit) => `${unit.value} ${unit.label}`).join("\u060c "),
  );
}

async function loadActiveDiscount() {
  const section = document.querySelector("#discount-banner");
  const title = document.querySelector("#discount-banner-title");
  const countdown = document.querySelector("#discount-countdown");
  const countdownWrap = document.querySelector("#discount-countdown-wrap");
  const countdownCaption = document.querySelector(
    "#discount-countdown-caption",
  );
  const campaignTitle = document.querySelector("#discount-campaign-title");
  try {
    const apiBase = window.STORE_API_BASE_URL || "http://localhost:3000";
    const response = await fetch(`${apiBase}/api/discounts/active`, {
      cache: "no-store",
    });
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.message || "Could not load discounts");
    if (
      !result.campaign ||
      !Array.isArray(result.products) ||
      !result.products.length
    ) {
      clearInterval(discountCountdownTimer);
      section.hidden = true;
      return;
    }

    const { campaign, products } = result;
    section.hidden = false;
    title.textContent = "پیشنهاد ویژه";
    campaignTitle.textContent = campaign.title || "";
    renderDiscountProducts(products, campaign.status);
    clearInterval(discountCountdownTimer);
    const target = campaign.countdownTarget
      ? new Date(campaign.countdownTarget).getTime()
      : null;
    countdownWrap.hidden = !target;
    countdownCaption.textContent =
      campaign.status === "scheduled"
        ? "\u0634\u0631\u0648\u0639 \u06a9\u0645\u067e\u06cc\u0646 \u062f\u0631"
        : "\u067e\u0627\u06cc\u0627\u0646 \u06a9\u0645\u067e\u06cc\u0646 \u062f\u0631";
    delete countdown.dataset.value;
    const updateCountdown = () => {
      if (!target) return;
      const remaining = target - Date.now();
      if (remaining <= 0) {
        clearInterval(discountCountdownTimer);
        if (campaign.status === "scheduled") loadActiveDiscount();
        else section.hidden = true;
        return;
      }
      const seconds = Math.floor(remaining / 1000);
      const hours = Math.floor(seconds / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      renderDiscountCountdown(countdown, hours, minutes, seconds % 60);
    };
    updateCountdown();
    discountCountdownTimer = setInterval(updateCountdown, 1000);
  } catch (error) {
    section.hidden = true;
    console.error("Discount campaign load error:", error);
  }
}

// ===============================
// INIT
// ===============================

async function init() {
  updateCart();
  loadActiveDiscount();

  const heroBanner = document.querySelector("#hero-banner");
  try {
    const apiBase = window.STORE_API_BASE_URL || "http://localhost:3000";
    const response = await fetch(`${apiBase}/api/banners/hero`, {
      cache: "no-store",
    });
    const setting = await response.json();
    if (response.ok && setting?.imageUrl && heroBanner) {
      heroBanner.src = setting.imageUrl;
      heroBanner.hidden = false;
      heroBanner.closest(".hero-banner-frame")?.removeAttribute("hidden");
    }
  } catch (error) {
    console.error("Hero banner load error:", error);
  }

  await loadCategories();
}

// ===============================
// START
// ===============================

document.addEventListener("DOMContentLoaded", init);
