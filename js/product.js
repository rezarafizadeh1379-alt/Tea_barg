import { productPriceMarkup } from "./priceDisplay.js";
import { initCartPanel, renderCartContents } from "./cartPanel.js";
import { getAccountFavorites, setAccountFavorite, writeLocalCart } from "./accountCloud.js";
const { openCart } = initCartPanel();

const root = document.querySelector("#product-detail");
const page = document.querySelector("#product-page-content");
const breadcrumb = document.querySelector("#product-breadcrumb");
const brewingOverview = document.querySelector("#brewing-overview");
const brewingGuideBanner = document.querySelector("#brewing-guide-banner");
const slug = new URLSearchParams(window.location.search).get("slug");
const API_BASE_URL = window.STORE_API_BASE_URL || "";
const cartItems = document.querySelector("#cart-items");

const icons = {
  method:
    '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 20h25v12a9 9 0 0 1-9 9h-7a9 9 0 0 1-9-9V20Z"/><path d="M35 23h3a5 5 0 0 1 0 10h-4M14 15h18M18 10h10"/></svg>',
  servings:
    '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="18" cy="14" r="7"/><circle cx="34" cy="17" r="5"/><path d="M5 38v-4a13 13 0 0 1 26 0v4H5ZM31 27a10 10 0 0 1 12 10v1H34"/></svg>',
  time: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="25" r="17"/><path d="M24 14v12l8 5M18 4h12"/></svg>',
};

function getCart() {
  try {
    const value = JSON.parse(localStorage.getItem("cart") || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function saveCart(items) {
  writeLocalCart(items);
  renderCart();
}

function renderCart() {
  renderCartContents(getCart());
}

function changeQuantity(id, delta) {
  const items = getCart();
  const item = items.find((entry) => String(entry.id) === String(id));
  if (!item) return;
  item.quantity = (Number(item.quantity) || 1) + delta;
  saveCart(
    items.filter(
      (entry) => item.quantity > 0 || String(entry.id) !== String(id),
    ),
  );
}

cartItems.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  changeQuantity(
    button.dataset.id,
    button.dataset.action === "increase" ? 1 : -1,
  );
});

window.addEventListener("storage", (event) => {
  if (event.key === "cart") renderCart();
});
renderCart();

function showState(message, isError = false) {
  const state = document.createElement("p");
  state.className = `product-state${isError ? " is-error" : ""}`;
  state.textContent = message;
  root.replaceChildren(state);
  page.setAttribute("aria-busy", "false");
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

function localizedNumber(value, maximumFractionDigits = 2) {
  const number = Number(value);
  return Number.isFinite(number)
    ? number.toLocaleString("fa-IR", { maximumFractionDigits })
    : "";
}

function addBreadcrumb(product) {
  breadcrumb.replaceChildren();
  const links = [
    { label: "خانه", href: "./index.html" },
    { label: "محصولات", href: "./allProducts.html" },
  ];
  if (product.category?.name)
    links.push({
      label: product.category.name,
      href: `./categories.html?slug=${encodeURIComponent(product.category.slug || "")}`,
    });
  links.forEach((item) => {
    const link = document.createElement("a");
    link.href = item.href;
    link.textContent = item.label;
    breadcrumb.append(link);
    const separator = document.createElement("span");
    separator.className = "breadcrumb-separator";
    separator.setAttribute("aria-hidden", "true");
    separator.textContent = "›";
    breadcrumb.append(separator);
  });
  const current = document.createElement("span");
  current.setAttribute("aria-current", "page");
  current.textContent = product.name || "محصول";
  breadcrumb.append(current);
}

function addProductToCart(product, quantity, button) {
  const items = getCart();
  const existing = items.find((item) => String(item.id) === String(product.id));
  if (existing) existing.quantity = (Number(existing.quantity) || 0) + quantity;
  else
    items.push({
      ...product,
      image: product.imageUrl || product.image_url || "",
      alt: product.name,
      quantity,
    });
  saveCart(items);
  openCart();
  const originalLabel = button.querySelector("span");
  if (!originalLabel) return;
  const label = originalLabel.textContent;
  originalLabel.textContent = "به سبد اضافه شد";
  button.disabled = true;
  window.setTimeout(() => {
    originalLabel.textContent = label;
    button.disabled = false;
  }, 1200);
}

function renderProduct(product) {
  addBreadcrumb(product);
  const gallery = document.createElement("div");
  gallery.className = "product-gallery";
  const image = document.createElement("img");
  image.className = "product-image";
  image.alt = product.name ? `تصویر ${product.name}` : "تصویر محصول";
  if (product.imageUrl) {
    image.src = product.imageUrl;
    image.addEventListener(
      "error",
      () => {
        image.remove();
        gallery.classList.add("is-empty");
      },
      { once: true },
    );
    gallery.append(image);
  } else {
    gallery.classList.add("is-empty");
  }

  const info = document.createElement("section");
  info.className = "product-info";
  info.setAttribute("aria-label", "اطلاعات محصول");
  if (product.category?.name) {
    const category = document.createElement("span");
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

  info.append(title, price, description);
  if (product.weight) {
    const weight = document.createElement("p");
    weight.className = "product-weight";
    weight.textContent = `وزن محصول: ${product.weight}`;
    info.append(weight);
  }

  const actions = document.createElement("div");
  actions.className = "product-actions";
  const quantityPicker = document.createElement("div");
  quantityPicker.className = "product-quantity";
  quantityPicker.setAttribute("aria-label", "تعداد محصول");
  const quantityValue = document.createElement("span");
  quantityValue.textContent = "۱";
  let quantity = 1;
  const updateQuantity = (delta) => {
    quantity = Math.max(1, quantity + delta);
    quantityValue.textContent = quantity.toLocaleString("fa-IR");
  };
  const plus = document.createElement("button");
  plus.type = "button";
  plus.textContent = "+";
  plus.setAttribute("aria-label", "افزایش تعداد");
  plus.addEventListener("click", () => updateQuantity(1));
  const minus = document.createElement("button");
  minus.type = "button";
  minus.textContent = "−";
  minus.setAttribute("aria-label", "کاهش تعداد");
  minus.addEventListener("click", () => updateQuantity(-1));
  quantityPicker.append(minus, quantityValue, plus);

  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.className = "add-to-cart";
  addButton.innerHTML =
    '<img class="cart-icon" src="./Asset/image/cart.svg" alt="" aria-hidden="true"><span>افزودن به سبد خرید</span>';
  addButton.addEventListener("click", () =>
    addProductToCart(product, quantity, addButton),
  );

  const favorite = document.createElement("button");
  favorite.type = "button";
  favorite.className = "favorite-button";
  favorite.setAttribute("aria-label", "افزودن به علاقه‌مندی‌ها");
  favorite.setAttribute("aria-pressed", "false");
  favorite.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.6c0 5.2-8.8 11-8.8 11s-8.8-5.8-8.8-11A4.6 4.6 0 0 1 12 6.3a4.6 4.6 0 0 1 8.8 2.3Z"/></svg>';
  const actionStatus = document.createElement("p");
  actionStatus.className = "product-action-status";
  actionStatus.setAttribute("role", "status");
  actionStatus.setAttribute("aria-live", "polite");
  let favoriteBusy = true;
  const setFavoriteState = (pressed) => {
    favorite.setAttribute("aria-pressed", String(pressed));
    favorite.setAttribute("aria-label", pressed ? "حذف از علاقه‌مندی‌ها" : "افزودن به علاقه‌مندی‌ها");
  };
  void getAccountFavorites().then((favorites) => {
    if (favorites) setFavoriteState(favorites.some((item) => String(item.id) === String(product.id)));
  }).catch(() => {
    actionStatus.textContent = "وضعیت علاقه‌مندی دریافت نشد.";
  }).finally(() => {
    favoriteBusy = false;
    favorite.disabled = false;
  });
  favorite.disabled = true;
  favorite.addEventListener("click", async () => {
    if (favoriteBusy) return;
    favoriteBusy = true;
    favorite.disabled = true;
    actionStatus.textContent = "";
    const current = favorite.getAttribute("aria-pressed") === "true";
    try {
      const favorites = await getAccountFavorites();
      if (favorites === null) {
        const returnTo = `${location.pathname}${location.search}`;
        location.href = `./userAccount.html?intent=favorite&productId=${encodeURIComponent(product.id)}&returnTo=${encodeURIComponent(returnTo)}`;
        return;
      }
      await setAccountFavorite(product.id, !current);
      setFavoriteState(!current);
      actionStatus.textContent = current ? "از علاقه‌مندی‌ها حذف شد." : "به علاقه‌مندی‌ها اضافه شد.";
    } catch (error) {
      actionStatus.textContent = error.message || "ذخیرهٔ علاقه‌مندی انجام نشد.";
    } finally {
      favoriteBusy = false;
      favorite.disabled = false;
    }
  });
  actions.append(quantityPicker, addButton, favorite, actionStatus);
  info.append(actions);
  root.replaceChildren(gallery, info);
  document.title = `${product.name || "محصول"} | تی برگ`;
}

function renderBrewing(profile) {
  if (!profile) return;
  const metrics = [
    {
      label: "روش دم‌آوری",
      value: profile.method || "ثبت نشده",
      icon: icons.method,
    },
    {
      label: "مناسب برای",
      value: profile.recommendedServings
        ? `${localizedNumber(profile.recommendedServings, 0)} نفر`
        : "ثبت نشده",
      icon: icons.servings,
    },
    {
      label: "زمان دم‌آوری",
      value: profile.recommendedBrewingMinutes
        ? `${localizedNumber(profile.recommendedBrewingMinutes)} دقیقه`
        : "ثبت نشده",
      icon: icons.time,
    },
  ];
  const heading = document.createElement("h2");
  heading.className = "brewing-overview-title";
  heading.id = "brewing-overview-title";
  heading.textContent = "مشخصات دم‌آوری";
  const metricGrid = document.createElement("div");
  metricGrid.className = "brewing-metrics";
  metrics.forEach((metric) => {
    const item = document.createElement("div");
    item.className = "brewing-metric";
    const icon = document.createElement("span");
    icon.className = "brewing-metric-icon";
    icon.innerHTML = metric.icon;
    const label = document.createElement("span");
    label.className = "brewing-metric-label";
    label.textContent = metric.label;
    const value = document.createElement("strong");
    value.className = "brewing-metric-value";
    value.textContent = metric.value;
    item.append(icon, label, value);
    metricGrid.append(item);
  });
  brewingOverview.replaceChildren(heading, metricGrid);
  brewingOverview.hidden = false;

  const guideCopy = document.createElement("div");
  guideCopy.className = "brewing-guide-copy";
  const guideTitle = document.createElement("h2");
  guideTitle.id = "brewing-guide-title";
  guideTitle.textContent = `راهنمای دم‌آوری ${profile.productName ? `این ${profile.productName}` : "این چای"}`;
  const guideDescription = document.createElement("p");
  const brewingDetails = [];
  if (profile.recommendedTeaGrams)
    brewingDetails.push(
      `${localizedNumber(profile.recommendedTeaGrams)} گرم چای`,
    );
  if (profile.recommendedWaterTemperature)
    brewingDetails.push(
      `دمای آب ${localizedNumber(profile.recommendedWaterTemperature, 0)} درجه`,
    );
  const adminDescription =
    profile.brewingDescription ||
    "مراحل کامل و نکات حرفه‌ای برای داشتن یک فنجان چای خوش‌عطر و خوش‌طعم.";
  guideDescription.textContent = [
    adminDescription,
    brewingDetails.length
      ? `مقدار پیشنهادی: ${brewingDetails.join("، ")}.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  const guideLink = document.createElement("a");
  guideLink.className = "brewing-guide-button";
  guideLink.href = "./tea-brewing.html";
  guideLink.innerHTML =
    '<span>مشاهده راهنمای دم‌آوری</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m7 7-7-7 7-7"/></svg>';
  guideCopy.append(guideTitle, guideDescription, guideLink);
  const guideArt = document.createElement("div");
  guideArt.className = "brewing-guide-art";
  const guideImage = document.createElement("img");
  guideImage.src = "./Asset/image/hero-banner-make-tea.jpeg";
  guideImage.alt = "قوری و فنجان چای برای راهنمای دم‌آوری";
  guideArt.append(guideImage);
  brewingGuideBanner.replaceChildren(guideCopy, guideArt);
  brewingGuideBanner.hidden = false;
}

async function loadProduct() {
  if (!slug) {
    showState("شناسه محصول در نشانی صفحه پیدا نشد.", true);
    return;
  }
  try {
    const response = await fetch(
      `${API_BASE_URL}/api/products/${encodeURIComponent(slug)}`,
    );
    const result = await response.json();
    if (!response.ok || !result.product)
      throw new Error(result.message || "محصول پیدا نشد.");
    const product = result.product;
    renderProduct(product);
    renderBrewing(product.brewing || null);
    page.setAttribute("aria-busy", "false");
  } catch (error) {
    showState(
      error.message || "بارگذاری محصول انجام نشد. اتصال سرور را بررسی کنید.",
      true,
    );
  }
}

loadProduct();
