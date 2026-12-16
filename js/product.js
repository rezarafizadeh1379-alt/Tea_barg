import { productPriceMarkup } from "./priceDisplay.js";
const root = document.querySelector("#product-detail");
const slug = new URLSearchParams(window.location.search).get("slug");
const API_BASE_URL = window.STORE_API_BASE_URL || "http://localhost:3000";
const cart = document.querySelector("#cart");
const cartItems = document.querySelector("#cart-items");
const totalItems = document.querySelector("#total-items");
const totalPrice = document.querySelector("#total-price");
const headerCartCount = document.querySelector(".header-actions .cart-count");
const reopenCartCount = document.querySelector(".cart-reopen-count");
const reopenCartButton = document.querySelector("#cart-reopen");

function getCart() {
  try {
    const value = JSON.parse(localStorage.getItem("cart") || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}
function saveCart(items) {
  localStorage.setItem("cart", JSON.stringify(items));
  renderCart();
}
function renderCart() {
  const items = getCart();
  const count = items.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0),
    0,
  );
  const localizedCount = count.toLocaleString("fa-IR");
  if (headerCartCount) headerCartCount.textContent = localizedCount;
  if (reopenCartCount) reopenCartCount.textContent = localizedCount;
  if (totalItems) totalItems.textContent = count.toLocaleString("fa-IR");
  if (totalPrice)
    totalPrice.textContent = items
      .reduce(
        (sum, item) =>
          sum + (Number(item.price) || 0) * (Number(item.quantity) || 0),
        0,
      )
      .toLocaleString("fa-IR");
  if (!cartItems) return;
  cartItems.replaceChildren();
  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "empty-cart";
    empty.textContent = "سبد خرید شما خالی است.";
    cartItems.append(empty);
    return;
  }
  items.forEach((item) => {
    const row = document.createElement("div");
    row.className = "cart-item";
    const image = document.createElement("img");
    image.src = item.imageUrl || item.image_url || item.image || "";
    image.alt = item.name || "";
    const info = document.createElement("div");
    info.className = "cart-item-info";
    const name = document.createElement("div");
    name.className = "cart-item-name";
    name.textContent = item.name || "محصول";
    const price = document.createElement("div");
    price.className = "cart-item-price";
    price.innerHTML = productPriceMarkup(item);
    const quantity = document.createElement("div");
    quantity.className = "quantity";
    const minus = document.createElement("button");
    minus.type = "button";
    minus.textContent = "−";
    minus.setAttribute("aria-label", "کم کردن تعداد");
    minus.onclick = () => changeQuantity(item.id, -1);
    const number = document.createElement("span");
    number.className = "quantity-number";
    number.textContent = Number(item.quantity) || 1;
    const plus = document.createElement("button");
    plus.type = "button";
    plus.textContent = "+";
    plus.setAttribute("aria-label", "زیاد کردن تعداد");
    plus.onclick = () => changeQuantity(item.id, 1);
    quantity.append(minus, number, plus);
    info.append(name, price);
    row.append(image, info, quantity);
    cartItems.append(row);
  });
}
function changeQuantity(id, delta) {
  const items = getCart();
  const item = items.find((entry) => String(entry.id) === String(id));
  if (!item) return;
  item.quantity = (Number(item.quantity) || 1) + delta;
  saveCart(items.filter((entry) => entry.quantity > 0));
}
function syncCartVisibility() {
  const isOpen = cart?.classList.contains("active") ?? false;
  if (reopenCartButton) reopenCartButton.hidden = isOpen;
  reopenCartButton?.setAttribute("aria-expanded", String(isOpen));
}
function openCart() {
  cart?.classList.add("active");
  syncCartVisibility();
}
function closeCart() {
  cart?.classList.remove("active");
  syncCartVisibility();
}
document.querySelector("#close-cart")?.addEventListener("click", closeCart);
reopenCartButton?.addEventListener("click", openCart);
window.addEventListener("storage", (event) => {
  if (event.key === "cart") renderCart();
});
renderCart();
syncCartVisibility();
function showState(message, isError = false) {
  const state = document.createElement("p");
  state.className = `product-state${isError ? " is-error" : ""}`;
  state.textContent = message;
  root.replaceChildren(state);
}
function formatDescription(value = "") {
  const wrapper = document.createElement("div");
  wrapper.className = "product-description";
  String(value)
    .split(/\r?\n/)
    .forEach((line) => {
      const clean = line
        .replace(/^\s*#{1,6}\s*/, "")
        .replace(/\*\*/g, "")
        .trim();
      if (!clean) return;
      const p = document.createElement("p");
      p.textContent = clean;
      wrapper.append(p);
    });
  return wrapper;
}
function addProductToCart(product, button) {
  const items = getCart();
  const existing = items.find((item) => String(item.id) === String(product.id));
  if (existing) existing.quantity = (Number(existing.quantity) || 1) + 1;
  else
    items.push({
      ...product,
      image: product.imageUrl || product.image_url || "",
      alt: product.name,
      quantity: 1,
    });
  saveCart(items);
  openCart();
  button.textContent = "به سبد خرید اضافه شد";
  button.disabled = true;
  window.setTimeout(() => {
    button.textContent = "افزودن به سبد خرید";
    button.disabled = false;
  }, 1200);
}
async function loadProduct() {
  if (!slug) return showState("شناسه محصول در نشانی صفحه پیدا نشد.", true);
  try {
    const response = await fetch(
      `${API_BASE_URL}/api/products/${encodeURIComponent(slug)}`,
    );
    const result = await response.json();
    if (!response.ok || !result.product)
      throw new Error(result.message || "محصول پیدا نشد.");
    const product = result.product;
    const gallery = document.createElement("div");
    gallery.className = "product-gallery";
    const image = document.createElement("img");
    image.className = "product-image";
    image.src = product.imageUrl || "";
    image.alt = product.name || "تصویر محصول";
    gallery.append(image);
    const info = document.createElement("section");
    info.className = "product-info";
    if (product.category?.name) {
      const category = document.createElement("div");
      category.className = "product-category";
      category.textContent = product.category.name;
      info.append(category);
    }
    const title = document.createElement("h1");
    title.textContent = product.name || "محصول";
    const price = document.createElement("p");
    price.className = "product-price";
    price.innerHTML = productPriceMarkup(product);
    const description = formatDescription(
      product.description ||
        product.shortDescription ||
        "توضیحی برای این محصول ثبت نشده است.",
    );
    const meta = document.createElement("div");
    meta.className = "product-meta";
    if (product.weight) {
      const weight = document.createElement("span");
      weight.textContent = `وزن: ${product.weight}`;
      meta.append(weight);
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "add-to-cart";
    button.textContent = "افزودن به سبد خرید";
    button.addEventListener("click", () => addProductToCart(product, button));
    info.append(title, price, description, meta, button);
    root.replaceChildren(gallery, info);
    document.title = `${product.name} | تی برگ`;
  } catch (error) {
    showState(
      error.message || "بارگذاری محصول انجام نشد. اتصال سرور را بررسی کنید.",
      true,
    );
  }
}
loadProduct();
