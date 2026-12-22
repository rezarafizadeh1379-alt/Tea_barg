import { productPriceMarkup } from "./priceDisplay.js";
import { hydrateAccountCart } from "./accountCloud.js";

export function renderCartContents(items) {
  const cartItems = document.querySelector("#cart-items");
  const totalItems = document.querySelector("#total-items");
  const totalPrice = document.querySelector("#total-price");
  const count = items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const total = items.reduce(
    (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 0),
    0,
  );

  document.querySelectorAll(".cart-count, .cart-reopen-count").forEach((badge) => {
    badge.textContent = count.toLocaleString("fa-IR");
  });
  if (totalItems) totalItems.textContent = count.toLocaleString("fa-IR");
  if (totalPrice) totalPrice.textContent = total.toLocaleString("fa-IR");
  if (!cartItems) return;

  cartItems.replaceChildren();
  if (!items.length) {
    const empty = document.createElement("div");
    empty.className = "empty-cart";
    const message = document.createElement("p");
    message.textContent = "سبد خرید شما خالی است";
    const link = document.createElement("a");
    link.href = "./allProducts.html";
    link.textContent = "مشاهده محصولات";
    empty.append(message, link);
    cartItems.append(empty);
    return;
  }

  items.forEach((product) => {
    const row = document.createElement("div");
    row.className = "cart-item";
    row.dataset.id = product.id;
    const image = document.createElement("img");
    image.src = product.imageUrl || product.image_url || product.image || "";
    image.alt = product.name || product.title || "محصول";
    const info = document.createElement("div");
    info.className = "cart-item-info";
    const name = document.createElement("div");
    name.className = "cart-item-name";
    name.textContent = product.name || product.title || "محصول";
    const price = document.createElement("div");
    price.className = "cart-item-price";
    price.innerHTML = productPriceMarkup(product);
    info.append(name, price);
    const quantity = document.createElement("div");
    quantity.className = "quantity";
    const currentQuantity = Number(product.quantity) || 1;
    const minus = document.createElement("button");
    minus.type = "button";
    minus.dataset.action = "decrease";
    minus.dataset.id = product.id;
    minus.setAttribute("aria-label", "کم کردن تعداد");
    minus.textContent = "−";
    const number = document.createElement("span");
    number.className = "quantity-number";
    number.textContent = currentQuantity;
    const plus = document.createElement("button");
    plus.type = "button";
    plus.dataset.action = "increase";
    plus.dataset.id = product.id;
    plus.setAttribute("aria-label", "زیاد کردن تعداد");
    plus.textContent = "+";
    quantity.append(minus, number, plus);
    row.append(image, info, quantity);
    cartItems.append(row);
  });
}

export function initCartPanel() {
  const mount = document.querySelector("[data-cart-panel]");
  if (!mount) return { openCart: () => {}, closeCart: () => {} };

  mount.innerHTML = `
    <aside id="cart" class="cart">
      <div class="cart-header">
        <h2>سبد خرید</h2>
        <button type="button" id="close-cart" aria-label="بستن سبد خرید">×</button>
      </div>
      <div id="cart-items" class="cart-items"></div>
      <p id="cart-sync-status" role="status" aria-live="polite" hidden></p>
      <div class="cart-footer">
        <div>تعداد: <span id="total-items">0</span></div>
        <div>مجموع: <span id="total-price">0</span></div>
        <a class="cart-view-link" href="./cart.html">مشاهده سبد خرید</a>
      </div>
    </aside>
    <button
      id="cart-reopen"
      class="cart-reopen"
      type="button"
      aria-label="باز کردن سبد خرید"
      aria-controls="cart"
      aria-expanded="false"
      hidden
    >
      <span aria-hidden="true">🛒</span>
      <span class="cart-reopen-count">۰</span>
    </button>
  `;

  const cart = document.querySelector("#cart");
  const closeButton = document.querySelector("#close-cart");
  const reopenButton = document.querySelector("#cart-reopen");

  const setOpen = (isOpen) => {
    if (!cart) return;

    cart.classList.toggle("active", isOpen);
    if (reopenButton) reopenButton.hidden = isOpen;
    reopenButton?.setAttribute("aria-expanded", String(isOpen));
  };

  closeButton?.addEventListener("click", () => setOpen(false));
  reopenButton?.addEventListener("click", () => setOpen(true));
  window.addEventListener("cart:updated", (event) => {
    renderCartContents(Array.isArray(event.detail?.cart) ? event.detail.cart : []);
  });
  setOpen(cart?.classList.contains("active") ?? false);
  void hydrateAccountCart();

  return { openCart: () => setOpen(true), closeCart: () => setOpen(false) };
}
