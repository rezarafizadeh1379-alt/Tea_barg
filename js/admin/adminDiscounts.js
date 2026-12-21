import supabase from "./adminSupabase.js";

const API_BASE = window.ADMIN_API_BASE_URL || window.STORE_API_BASE_URL || "";
const panel = document.querySelector("#discounts-page");
const form = document.querySelector("#discounts-form");
const percentInput = document.querySelector("#discount-percent");
const titleInput = document.querySelector("#discount-title");
const campaignStartDateInput = document.querySelector("#campaign-start-date");
const campaignStartTimeInput = document.querySelector("#campaign-start-time");
const campaignEndDateInput = document.querySelector("#campaign-end-date");
const campaignEndTimeInput = document.querySelector("#campaign-end-time");
const categoriesList = document.querySelector("#discount-categories-list");
const productsList = document.querySelector("#discount-products-list");
const message = document.querySelector("#discounts-message");
const categoryPicker = document.querySelector("#discount-category-picker");
const productPicker = document.querySelector("#discount-product-picker");
const categorySearch = document.querySelector("#discount-category-search");
const productSearch = document.querySelector("#discount-product-search");
const categoryCount = document.querySelector("#discount-category-count");
const productCount = document.querySelector("#discount-product-count");
const discountCodeInput = document.querySelector("#discount-code");
const expiryMode = document.querySelector("#discount-expiry-mode");
const dateFields = document.querySelector("#discount-date-fields");
const hoursField = document.querySelector("#discount-hours-field");
const validFromDateInput = document.querySelector("#discount-valid-from-date");
const validFromTimeInput = document.querySelector("#discount-valid-from-time");
const validUntilDateInput = document.querySelector("#discount-valid-until-date");
const validUntilTimeInput = document.querySelector("#discount-valid-until-time");
const durationHoursInput = document.querySelector("#discount-hours");
const discountCodeList = document.querySelector("#discount-code-list");
const campaignHistoryList = document.querySelector("#discount-campaign-history");
const jalaliUtcFormatter = new Intl.DateTimeFormat("en-u-ca-persian-nu-latn", {
  year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC",
});
const jalaliLocalFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian-nu-arabext", {
  year: "numeric", month: "2-digit", day: "2-digit",
});
let loaded = false;
let campaign = null;
let discountCodes = [];
let campaignHistory = [];
let cachedCategories = [];
let cachedProducts = [];
let editingHistoryId = null;

async function accessToken() {
  let { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("Admin session expired. Sign in again.");
  if ((data.session.expires_at || 0) <= Date.now() / 1000 + 60) {
    ({ data, error } = await supabase.auth.refreshSession());
    if (error || !data.session) throw error || new Error("Admin session expired. Sign in again.");
  }
  return data.session.access_token;
}

async function api(path, options = {}) {
  const token = await accessToken();
  const response = await fetch(`${API_BASE}/api/admin${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || "Discount request failed");
  return result;
}

function selectedIds(container) {
  return [...container.querySelectorAll('input[type="checkbox"]:checked')].map((input) => Number(input.value));
}

function updateCounts() {
  categoryCount.textContent = `${selectedIds(categoriesList).length} selected`;
  productCount.textContent = `${selectedIds(productsList).length} selected`;
}

function appendOptions(container, items, kind, selected) {
  container.replaceChildren();
  items.forEach((item) => {
    const label = document.createElement("label");
    label.className = "discount-option";
    label.dataset.searchText = String(item.name || "").toLocaleLowerCase();
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = kind;
    checkbox.value = item.id;
    checkbox.checked = selected.includes(Number(item.id));
    checkbox.addEventListener("change", updateCounts);
    label.append(checkbox, document.createTextNode(` ${item.name}`));
    container.append(label);
  });
}

function renderDiscountCodes(codes = discountCodes) {
  discountCodes = codes;
  discountCodeList.replaceChildren();
  if (!codes.length) {
    discountCodeList.textContent = "No coupon codes have been created.";
    return;
  }
  codes.forEach((code) => {
    const row = document.createElement("div");
    row.className = "discount-code-row";
    const info = document.createElement("span");
    const expired = Date.now() >= new Date(code.expires_at).getTime();
    info.textContent = `${code.code} · ${code.percent}% · ${expired ? "Expired" : `Expires ${new Date(code.expires_at).toLocaleString()}`}`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.dataset.deleteDiscountCode = code.id;
    remove.textContent = "Delete";
    row.append(info, remove);
    discountCodeList.append(row);
  });
}

function formatHistoryDate(value) {
  return value ? new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "بدون زمان‌بندی";
}

function renderCampaignHistory(history = campaignHistory) {
  campaignHistory = history;
  campaignHistoryList.replaceChildren();
  if (!history.length) {
    campaignHistoryList.textContent = "No discount campaigns have been saved yet.";
    return;
  }
  history.forEach((entry) => {
    const details = document.createElement("details");
    details.className = "discount-history-row";
    const summary = document.createElement("summary");
    const title = document.createElement("span");
    title.textContent = `${entry.title} · ${entry.percent}%`;
    const savedAt = document.createElement("span");
    savedAt.textContent = formatHistoryDate(entry.saved_at);
    summary.append(title, savedAt);
    const content = document.createElement("div");
    content.className = "discount-history-detail";
    const categoryNames = (entry.category_ids || []).map((id) => cachedCategories.find((item) => String(item.id) === String(id))?.name || `#${id}`);
    const productNames = (entry.product_ids || []).map((id) => cachedProducts.find((item) => String(item.id) === String(id))?.name || `#${id}`);
    [
      `شروع: ${formatHistoryDate(entry.starts_at)}`,
      `پایان: ${formatHistoryDate(entry.expires_at)}`,
      `دسته‌ها: ${categoryNames.join("، ") || "—"}`,
      `کالاها: ${productNames.join("، ") || "—"}`,
    ].forEach((text) => {
      const line = document.createElement("p");
      line.textContent = text;
      content.append(line);
    });
    const actions = document.createElement("div");
    actions.className = "discount-history-actions";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.dataset.editCampaign = entry.id;
    edit.textContent = "Edit campaign";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.dataset.deleteCampaign = entry.id;
    remove.textContent = "Delete campaign";
    actions.append(edit, remove);
    content.append(actions);
    details.append(summary, content);
    campaignHistoryList.append(details);
  });
}

function clearCampaignForm() {
  editingHistoryId = null;
  titleInput.value = "";
  percentInput.value = "";
  campaignStartDateInput.value = "";
  campaignStartTimeInput.value = "";
  campaignEndDateInput.value = "";
  campaignEndTimeInput.value = "";
  categorySearch.value = "";
  productSearch.value = "";
  categoriesList.querySelectorAll('input[type="checkbox"]').forEach((input) => { input.checked = false; });
  productsList.querySelectorAll('input[type="checkbox"]').forEach((input) => { input.checked = false; });
  categoryPicker.open = false;
  productPicker.open = false;
  filterOptions(categoriesList, "");
  filterOptions(productsList, "");
  updateCounts();
}

function editCampaignHistoryEntry(entry) {
  clearCampaignForm();
  editingHistoryId = entry.id;
  titleInput.value = entry.title || "";
  percentInput.value = entry.percent;
  if (entry.starts_at) {
    const start = new Date(entry.starts_at);
    campaignStartDateInput.value = jalaliDateInputValue(start);
    campaignStartTimeInput.value = timeInputValue(start);
  }
  if (entry.expires_at) {
    const end = new Date(entry.expires_at);
    campaignEndDateInput.value = jalaliDateInputValue(end);
    campaignEndTimeInput.value = timeInputValue(end);
  }
  const categoryIds = new Set((entry.category_ids || []).map(String));
  const productIds = new Set((entry.product_ids || []).map(String));
  categoriesList.querySelectorAll('input[type="checkbox"]').forEach((input) => { input.checked = categoryIds.has(input.value); });
  productsList.querySelectorAll('input[type="checkbox"]').forEach((input) => { input.checked = productIds.has(input.value); });
  updateCounts();
  message.textContent = "Campaign loaded. Edit the fields and apply to save it.";
  form.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function loadProducts() {
  const firstPage = await api("/products?limit=100&page=1");
  const allProducts = [...(firstPage.products || [])];
  let page = 1;
  while (firstPage.pagination?.hasNextPage && page < 50) {
    page += 1;
    const next = await api(`/products?limit=100&page=${page}`);
    allProducts.push(...(next.products || []));
    if (!next.pagination?.hasNextPage) break;
  }
  return allProducts;
}

async function loadCategories() {
  const result = await api("/categories");
  return result.categories || [];
}

async function loadOptions() {
  if (loaded) return "";
  const [categoryResult, productsResult, discountResult, codesResult, historyResult] = await Promise.allSettled([
    loadCategories(),
    loadProducts(),
    api("/discounts"),
    api("/discount-codes"),
    api("/discount-campaign-history"),
  ]);
  if (categoryResult.status === "rejected") throw categoryResult.reason;
  if (productsResult.status === "rejected") throw productsResult.reason;
  campaign = discountResult.status === "fulfilled" ? discountResult.value.campaign : null;
  const selectedCategories = campaign?.category_ids || [];
  const selectedProducts = campaign?.product_ids || [];
  const categories = categoryResult.value;
  const allProducts = productsResult.value;
  cachedCategories = categories;
  cachedProducts = allProducts;
  appendOptions(categoriesList, categories, "categoryIds", selectedCategories);
  appendOptions(productsList, allProducts, "productIds", selectedProducts);
  if (campaign) percentInput.value = campaign.percent;
  if (campaign) {
    titleInput.value = campaign.title || "";
    if (campaign.starts_at) {
      const start = new Date(campaign.starts_at);
      campaignStartDateInput.value = jalaliDateInputValue(start);
      campaignStartTimeInput.value = timeInputValue(start);
    }
    if (campaign.expires_at) {
      const end = new Date(campaign.expires_at);
      campaignEndDateInput.value = jalaliDateInputValue(end);
      campaignEndTimeInput.value = timeInputValue(end);
    }
  }
  renderDiscountCodes(codesResult.status === "fulfilled" ? codesResult.value.discountCodes : []);
  renderCampaignHistory(historyResult.status === "fulfilled" ? historyResult.value.history : []);
  loaded = true;
  updateCounts();
  filterOptions(categoriesList, categorySearch.value);
  filterOptions(productsList, productSearch.value);
  const loadErrors = [discountResult, codesResult, historyResult]
    .filter((result) => result.status === "rejected")
    .map((result) => result.reason.message);
  return loadErrors.length ? `Lists loaded; some saved discounts could not be loaded: ${loadErrors.join(" · ")}` : "";
}

async function refreshPicker(container, loader, kind, search) {
  const selected = selectedIds(container);
  const options = await loader();
  appendOptions(container, options, kind, selected);
  if (kind === "categoryIds") cachedCategories = options;
  if (kind === "productIds") cachedProducts = options;
  updateCounts();
  filterOptions(container, search.value);
}

function filterOptions(container, query) {
  const normalized = query.trim().toLocaleLowerCase();
  container.querySelectorAll(".discount-option").forEach((option) => {
    option.hidden = normalized && !option.dataset.searchText.includes(normalized);
  });
}

function toLatinDigits(value) {
  return String(value)
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

function jalaliDateToGregorian(dateValue) {
  const match = toLatinDigits(dateValue).trim().match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/);
  if (!match) throw new Error("Enter the Jalali date as year/month/day, for example 1405/09/07");
  const [, yearText, monthText, dayText] = match;
  const jalaliYear = Number(yearText);
  const jalaliMonth = Number(monthText);
  const jalaliDay = Number(dayText);
  if (jalaliYear < 1300 || jalaliYear > 1500 || jalaliMonth < 1 || jalaliMonth > 12 || jalaliDay < 1 || jalaliDay > 31) {
    throw new Error("Jalali date is out of range");
  }

  const start = Date.UTC(jalaliYear + 621, 0, 1);
  for (let offset = 0; offset < 430; offset += 1) {
    const candidate = new Date(start + offset * 86_400_000);
    const parts = Object.fromEntries(jalaliUtcFormatter.formatToParts(candidate).map(({ type, value }) => [type, value]));
    if (Number(parts.year) === jalaliYear && Number(parts.month) === jalaliMonth && Number(parts.day) === jalaliDay) {
      return candidate.toISOString().slice(0, 10);
    }
  }
  throw new Error("Jalali date does not exist");
}

function jalaliDateTimeToIso(dateInput, timeInput, label) {
  const time = toLatinDigits(timeInput).trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error(`${label} time must use the 24-hour HH:mm format, for example 14:30`);
  const [hours, minutes] = time.split(":").map(Number);
  if (hours > 23 || minutes > 59) throw new Error(`${label} time is invalid`);
  const gregorianDate = jalaliDateToGregorian(dateInput);
  const date = new Date(`${gregorianDate}T${time}:00`);
  if (Number.isNaN(date.getTime())) throw new Error(`${label} date and time are invalid`);
  return date.toISOString();
}

function jalaliDateInputValue(date) {
  const parts = Object.fromEntries(jalaliLocalFormatter.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}/${parts.month}/${parts.day}`;
}

function timeInputValue(date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function setDefaultDateTimes() {
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  validFromDateInput.value = jalaliDateInputValue(now);
  validFromTimeInput.value = timeInputValue(now);
  validUntilDateInput.value = jalaliDateInputValue(tomorrow);
  validUntilTimeInput.value = timeInputValue(tomorrow);
}

setDefaultDateTimes();

const openDiscountsButton = document.querySelector("#open-discounts-page");
openDiscountsButton?.addEventListener("click", async () => {
  panel.hidden = !panel.hidden;
  openDiscountsButton.setAttribute("aria-expanded", String(!panel.hidden));
  if (panel.hidden || loaded) return;
  message.textContent = "Loading discount options…";
  try {
    message.textContent = await loadOptions();
  } catch (error) {
    message.textContent = error.message;
  }
});

categoryPicker?.addEventListener("toggle", () => {
  if (categoryPicker.open && loaded) refreshPicker(categoriesList, loadCategories, "categoryIds", categorySearch).catch((error) => { message.textContent = error.message; });
});
productPicker?.addEventListener("toggle", () => {
  if (productPicker.open && loaded) refreshPicker(productsList, loadProducts, "productIds", productSearch).catch((error) => { message.textContent = error.message; });
});
categorySearch?.addEventListener("input", () => filterOptions(categoriesList, categorySearch.value));
productSearch?.addEventListener("input", () => filterOptions(productsList, productSearch.value));
expiryMode?.addEventListener("change", () => {
  const useHours = expiryMode.value === "hours";
  dateFields.hidden = useHours;
  hoursField.hidden = !useHours;
});

document.querySelector("#create-discount-code")?.addEventListener("click", async () => {
  message.textContent = "Creating coupon code…";
  try {
    const validFrom = expiryMode.value === "date" && validFromDateInput.value
      ? jalaliDateTimeToIso(validFromDateInput.value, validFromTimeInput.value, "Start")
      : null;
    const validUntil = expiryMode.value === "date" && validUntilDateInput.value
      ? jalaliDateTimeToIso(validUntilDateInput.value, validUntilTimeInput.value, "Expiration")
      : null;
    const result = await api("/discount-codes", {
      method: "POST",
      body: JSON.stringify({
        code: discountCodeInput.value,
        percent: Number(percentInput.value),
        categoryIds: selectedIds(categoriesList),
        productIds: selectedIds(productsList),
        expiryMode: expiryMode.value,
        validFrom,
        validUntil,
        durationHours: Number(durationHoursInput.value),
      }),
    });
    renderDiscountCodes([result.discountCode, ...discountCodes]);
    discountCodeInput.value = "";
    message.textContent = `Coupon ${result.discountCode.code} created.`;
  } catch (error) {
    message.textContent = error.message;
  }
});

discountCodeList?.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete-discount-code]");
  if (!button) return;
  message.textContent = "Deleting coupon code…";
  try {
    await api(`/discount-codes/${button.dataset.deleteDiscountCode}`, { method: "DELETE" });
    discountCodes = discountCodes.filter((code) => String(code.id) !== String(button.dataset.deleteDiscountCode));
    renderDiscountCodes();
    message.textContent = "Coupon code deleted.";
  } catch (error) {
    message.textContent = error.message;
  }
});

campaignHistoryList?.addEventListener("click", async (event) => {
  const editButton = event.target.closest("[data-edit-campaign]");
  if (editButton) {
    const entry = campaignHistory.find((item) => String(item.id) === editButton.dataset.editCampaign);
    if (entry) editCampaignHistoryEntry(entry);
    return;
  }

  const deleteButton = event.target.closest("[data-delete-campaign]");
  if (!deleteButton) return;
  if (!window.confirm("Delete this campaign from history and remove its active discount if it is currently applied?")) return;
  deleteButton.disabled = true;
  message.textContent = "Deleting campaign…";
  try {
    const result = await api(`/discount-campaign-history/${deleteButton.dataset.deleteCampaign}`, { method: "DELETE" });
    const historyResult = await api("/discount-campaign-history");
    renderCampaignHistory(historyResult.history || []);
    if (result.removedActiveCampaign) campaign = null;
    if (String(editingHistoryId) === deleteButton.dataset.deleteCampaign) clearCampaignForm();
    message.textContent = result.removedActiveCampaign
      ? "Campaign deleted and its active discount removed."
      : "Campaign deleted from history.";
  } catch (error) {
    deleteButton.disabled = false;
    message.textContent = error.message;
  }
});

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const categoryIds = [...categoriesList.querySelectorAll('input:checked')].map((input) => Number(input.value));
  const productIds = [...productsList.querySelectorAll('input:checked')].map((input) => Number(input.value));
  message.textContent = "Saving discount…";
  try {
    const startsAt = campaignStartDateInput.value
      ? jalaliDateTimeToIso(campaignStartDateInput.value, campaignStartTimeInput.value, "Campaign start")
      : null;
    const expiresAt = campaignEndDateInput.value
      ? jalaliDateTimeToIso(campaignEndDateInput.value, campaignEndTimeInput.value, "Campaign end")
      : null;
    const result = await api("/discounts", {
      method: "PUT",
      body: JSON.stringify({
        title: titleInput.value.trim(),
        percent: Number(percentInput.value),
        categoryIds,
        productIds,
        startsAt,
        expiresAt,
      }),
    });
    campaign = result.campaign;
    clearCampaignForm();
    try {
      const result = await api("/discount-campaign-history");
      renderCampaignHistory(result.history || []);
      message.textContent = "Discount applied. The campaign form has been cleared and the entry added to history.";
    } catch {
      message.textContent = "Discount saved, but campaign history could not be refreshed.";
    }
  } catch (error) {
    message.textContent = error.message;
  }
});
