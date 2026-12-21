import { productPriceMarkup } from "./priceDisplay.js";
const API_BASE_URL = window.STORE_API_BASE_URL || "";

const cartItems = document.querySelector("#cart-items");

const totalItems = document.querySelector("#total-items");

const totalPrice = document.querySelector("#total-price");

const cartPageCount = document.querySelector("#cart-page-count");

const checkoutButton = document.querySelector("#checkout-button");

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
  localStorage.setItem("cart", JSON.stringify(cart));
  window.dispatchEvent(new CustomEvent("cart:updated", { detail: { cart } }));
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
  cartItems.innerHTML = "";

  if (!products.length) {
    cartItems.innerHTML = `
      <p class="empty-cart">
        سبد خرید شما خالی است.
      </p>
    `;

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

    item.dataset.id = product.id;

    item.innerHTML = `

      <div class="cart-item-image">

        ${
          image
            ? `
              <img
                src="${image}"
                alt="${name}"
              >
            `
            : `
              <div class="cart-image-placeholder">
                بدون تصویر
              </div>
            `
        }

      </div>


      <div class="cart-item-info">

        <h3 class="cart-item-name">
          ${name}
        </h3>


        <span class="cart-item-price">${productPriceMarkup(product)}</span>


        <div class="cart-item-actions">

          <button
            type="button"
            class="cart-quantity-button"
            data-action="decrease"
            data-id="${product.id}"
          >
            −
          </button>


          <span class="cart-quantity">
            ${quantity}
          </span>


          <button
            type="button"
            class="cart-quantity-button"
            data-action="increase"
            data-id="${product.id}"
          >
            +
          </button>

        </div>

      </div>


      <div class="cart-item-total">

        ${itemTotal.toLocaleString("fa-IR")}

        <span>
          تومان
        </span>

      </div>

    `;

    cartItems.appendChild(item);
  });

  totalItems.textContent = itemsCount;

  totalPrice.textContent = priceTotal.toLocaleString("fa-IR");

  cartPageCount.textContent = `${itemsCount} کالا`;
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
  cartItems.innerHTML = `
    <p class="empty-cart">
      در حال بارگذاری...
    </p>
  `;

  try {
    const products = await getCartProducts();

    renderCart(products);
  } catch (error) {
    console.error("Cart loading error:", error);

    cartItems.innerHTML = `
      <p class="empty-cart">
        خطا در دریافت اطلاعات سبد خرید.
      </p>
    `;
  }
}

/* =========================================================
   CHECKOUT
========================================================= */

checkoutButton?.addEventListener("click", () => {
  const cart = getLocalCart();

  if (!cart.length) {
    return;
  }

  console.log("Checkout cart:", cart);
});

/* =========================================================
   INIT
========================================================= */

loadCart();
