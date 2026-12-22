import { productPriceMarkup } from "./priceDisplay.js";
import { hydrateAccountCart, writeLocalCart } from "./accountCloud.js";
const API_BASE_URL = window.STORE_API_BASE_URL || "";

const cartItems = document.querySelector("#cart-items");

const totalItems = document.querySelector("#total-items");

const totalPrice = document.querySelector("#total-price");

const cartPageCount = document.querySelector("#cart-page-count");

const checkoutButton = document.querySelector("#checkout-button");
let accountCartHydrated = false;

/* =========================================================
   READ JSON
========================================================= */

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

/* =========================================================
   GET LOCAL CART
========================================================= */

function getLocalCart() {
  try {
    const savedCart = localStorage.getItem("cart");

    if (!savedCart) {
      return [];
    }

    const parsedCart = JSON.parse(savedCart);

    return Array.isArray(parsedCart) ? parsedCart : [];
  } catch (error) {
    console.error("Cart storage error:", error);

    return [];
  }
}

/* =========================================================
   SAVE LOCAL CART
========================================================= */

function saveLocalCart(cart) {
  writeLocalCart(cart);
}

/* =========================================================
   LOAD PRODUCTS FROM BACKEND
========================================================= */

async function fetchBackendProducts() {
  const response = await fetch(
    `${API_BASE_URL}/api/products?limit=100&sort=newest`,
    {
      cache: "no-store",
    },
  );

  const result = await readJson(response);

  if (!response.ok) {
    throw new Error(result.message || "Failed to fetch products");
  }

  return Array.isArray(result.products) ? result.products : [];
}

/* =========================================================
   MERGE CART WITH BACKEND PRODUCTS
========================================================= */

async function getCartProducts() {
  const localCart = getLocalCart();

  if (!localCart.length) {
    return [];
  }

  const incompleteItems = localCart.filter(
    (item) => !item.name || !Number.isFinite(Number(item.price)),
  );

  if (!incompleteItems.length) {
    return localCart;
  }

  try {
    const backendProducts = await fetchBackendProducts();

    return localCart.map((cartItem) => {
      const backendProduct = backendProducts.find(
        (product) => String(product.id) === String(cartItem.id),
      );

      return {
        ...backendProduct,
        ...cartItem,
        quantity: Number(cartItem.quantity) || 1,
      };
    });
  } catch (error) {
    console.warn("Cart product details could not be refreshed; using saved cart data.", error);
    return localCart;
  }
}

/* =========================================================
   RENDER CART
========================================================= */

function renderCart(products) {
  cartItems.replaceChildren();
  if (checkoutButton) checkoutButton.disabled = products.length === 0;

  if (!products.length) {
    const empty = document.createElement("p");
    empty.className = "empty-cart";
    empty.textContent = "سبد خرید شما خالی است.";
    cartItems.append(empty);

    totalItems.textContent = "0";

    totalPrice.textContent = "0";

    cartPageCount.textContent = "0 کالا";

    return;
  }

  let itemsCount = 0;

  let priceTotal = 0;

  products.forEach((product) => {
    const quantity = Number(product.quantity) || 1;

    const price = Number(product.price) || 0;

    const image = product.imageUrl || product.image_url || product.image || "";

    const name = product.name || product.title || "محصول";

    const itemTotal = price * quantity;

    itemsCount += quantity;

    priceTotal += itemTotal;

    const item = document.createElement("article");
    item.className = "cart-item";
    item.dataset.id = String(product.id);
    const imageWrap = document.createElement("div");
    imageWrap.className = "cart-item-image";
    const imageUrl = safeImageUrl(image);
    if (imageUrl) {
      const imageElement = document.createElement("img");
      imageElement.src = imageUrl;
      imageElement.alt = name;
      imageElement.loading = "lazy";
      imageWrap.append(imageElement);
    } else {
      const placeholder = document.createElement("div");
      placeholder.className = "cart-image-placeholder";
      placeholder.textContent = "بدون تصویر";
      imageWrap.append(placeholder);
    }
    const info = document.createElement("div");
    info.className = "cart-item-info";
    const title = document.createElement("h3");
    title.className = "cart-item-name";
    title.textContent = name;
    const priceLabel = document.createElement("span");
    priceLabel.className = "cart-item-price";
    priceLabel.innerHTML = productPriceMarkup(product);
    const actions = document.createElement("div");
    actions.className = "cart-item-actions";
    for (const [action, label, symbol] of [["decrease", "کم کردن تعداد", "−"], ["increase", "زیاد کردن تعداد", "+"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "cart-quantity-button";
      button.dataset.action = action;
      button.dataset.id = String(product.id);
      button.setAttribute("aria-label", label);
      button.textContent = symbol;
      actions.append(button);
      if (action === "decrease") {
        const count = document.createElement("span");
        count.className = "cart-quantity";
        count.textContent = quantity.toLocaleString("fa-IR");
        actions.append(count);
      }
    }
    info.append(title, priceLabel, actions);
    const total = document.createElement("div");
    total.className = "cart-item-total";
    total.append(document.createTextNode(itemTotal.toLocaleString("fa-IR")));
    const unit = document.createElement("span");
    unit.textContent = " تومان";
    total.append(unit);
    item.append(imageWrap, info, total);
    cartItems.append(item);
  });

  totalItems.textContent = itemsCount;

  totalPrice.textContent = priceTotal.toLocaleString("fa-IR");

  cartPageCount.textContent = `${itemsCount} کالا`;
}

function safeImageUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(String(value), location.origin);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

/* =========================================================
   UPDATE QUANTITY
========================================================= */

function updateQuantity(id, action) {
  const cart = getLocalCart();

  const product = cart.find((item) => String(item.id) === String(id));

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

  const updatedCart = cart.filter((item) => Number(item.quantity) > 0);

  saveLocalCart(updatedCart);

  loadCart();
}

/* =========================================================
   CART EVENTS
========================================================= */

cartItems.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");

  if (!button) {
    return;
  }

  updateQuantity(button.dataset.id, button.dataset.action);
});

/* =========================================================
   LOAD CART
========================================================= */

async function loadCart() {
  const loading = document.createElement("p");
  loading.className = "empty-cart";
  loading.textContent = "در حال بارگذاری...";
  cartItems.replaceChildren(loading);

  try {
    if (!accountCartHydrated) {
      await hydrateAccountCart();
      accountCartHydrated = true;
    }
    const products = await getCartProducts();

    renderCart(products);
  } catch (error) {
    console.error("Cart loading error:", error);

    const failure = document.createElement("p");
    failure.className = "empty-cart";
    failure.textContent = "خطا در دریافت اطلاعات سبد خرید.";
    cartItems.replaceChildren(failure);
  }
}

/* =========================================================
   CHECKOUT
========================================================= */

checkoutButton?.addEventListener("click", () => {
  location.href = "./checkout.html";
});

/* =========================================================
   INIT
========================================================= */

loadCart();
