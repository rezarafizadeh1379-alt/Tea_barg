const grid = document.querySelector("#tea-recommendations-grid");
const status = document.querySelector("#tea-recommendations-status");
const api = window.STORE_API_BASE_URL || "";
const formatter = new Intl.NumberFormat("fa-IR");

function detail(label, value, suffix = "") {
  if (value === null || value === undefined || value === "") return "";
  return `<div class="tea-product-card__detail"><span class="tea-product-card__detail-label">${label}</span><strong class="tea-product-card__detail-value">${formatter.format(Number(value))}${suffix}</strong></div>`;
}

async function loadRecommendations() {
  status.textContent = "در حال دریافت پیشنهادها…";
  try {
    const response = await fetch(`${api}/api/products/brewing-guide`);
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "خطا در دریافت اطلاعات");
    const products = Array.isArray(result.products) ? result.products.slice(0, 3) : [];
    grid.replaceChildren();
    if (!products.length) {
      document.querySelector("#tea-recommendations").hidden = true;
      return;
    }
    products.forEach(({ product, ...profile }) => {
      const card = document.createElement("article");
      card.className = "tea-product-card";
      const image = product.image_url || "./Asset/image/TE BARG Tea Brewing Guide.png";
      card.innerHTML = `<div class="tea-product-card__media"><img class="tea-product-card__image" loading="lazy" alt=""></div><div class="tea-product-card__body"><h3 class="tea-product-card__title"></h3><p class="tea-product-card__description"></p><div class="tea-product-card__details"></div><a class="tea-product-card__link"><span>مشاهده محصول</span></a></div>`;
      const img = card.querySelector("img"); img.src = image; img.alt = product.name || "";
      card.querySelector("h3").textContent = product.name || "";
      card.querySelector(".tea-product-card__description").textContent = profile.brewing_description || product.short_description || "";
      card.querySelector(".tea-product-card__details").innerHTML = [detail("چای", profile.recommended_tea_grams, " گرم"), detail("زمان", profile.recommended_brewing_minutes, " دقیقه"), detail("فنجان", profile.recommended_servings), detail("دمای آب", profile.recommended_water_temperature, "°")].join("");
      const link = card.querySelector("a"); link.href = product.url; link.setAttribute("aria-label", `مشاهده محصول ${product.name || ""}`);
      img.addEventListener("error", () => { img.src = "./Asset/image/TE BARG Tea Brewing Guide.png"; }, { once: true });
      grid.append(card);
    });
    status.textContent = "";
  } catch (error) {
    status.textContent = "پیشنهادهای دم‌آوری فعلاً در دسترس نیستند.";
    console.error("Brewing recommendations load failed:", error);
  }
}
loadRecommendations();
