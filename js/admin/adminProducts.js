import supabase from "./adminSupabase.js";

const API_BASE_URL = window.ADMIN_API_BASE_URL || window.STORE_API_BASE_URL || "";

const form = document.querySelector("#product-form");
const message = document.querySelector("#product-message");

const categorySelect = document.querySelector("#product-category");

const addCategoryButton = document.querySelector("#add-category-button");

const newCategoryBox = document.querySelector("#new-category-box");

const newCategoryNameInput = document.querySelector("#new-category-name");

const saveNewCategoryButton = document.querySelector("#save-new-category");

const cancelNewCategoryButton = document.querySelector("#cancel-new-category");

const newCategoryMessage = document.querySelector("#new-category-message");

const imageInput = document.querySelector("#product-image");

const submitButton = form.querySelector('button[type="submit"]');

const cancelEditButton = document.querySelector("#cancel-edit-button");

const productsList = document.querySelector("#admin-products-list");

const productsListMessage = document.querySelector("#products-list-message");
const brewingEnabledInput = document.querySelector("#brewing-enabled");
const brewingFields = document.querySelector("#brewing-fields");
const categoriesList = document.querySelector("#admin-categories-list");
const categoriesMessage = document.querySelector("#admin-categories-message");

let editingProductId = null;
let editingProductImageUrl = "";

brewingEnabledInput?.addEventListener("change", () => {
  brewingFields.hidden = !brewingEnabledInput.checked;
});

async function loadBrewingFields(productId) {
  if (!productId) {
    brewingEnabledInput.checked = false;
    brewingFields.hidden = true;
    return;
  }
  try {
    const response = await adminFetch(`/api/admin/products/${productId}/brewing-profile`);
    const result = await readJson(response);
    if (!response.ok) throw new Error(result.message || "Could not load brewing settings");
    const p = result.profile;
    brewingEnabledInput.checked = Boolean(p);
    brewingFields.hidden = !p;
    if (!p) {
      ["#brewing-method", "#brewing-grams", "#brewing-minutes", "#brewing-temperature", "#brewing-servings", "#brewing-description", "#brewing-order"].forEach((selector) => {
        document.querySelector(selector).value = "";
      });
      return;
    }
    document.querySelector("#brewing-method").value = p.brewing_method ?? "";
    document.querySelector("#brewing-grams").value = p.recommended_tea_grams ?? "";
    document.querySelector("#brewing-minutes").value = p.recommended_brewing_minutes ?? "";
    document.querySelector("#brewing-temperature").value = p.recommended_water_temperature ?? "";
    document.querySelector("#brewing-servings").value = p.recommended_servings ?? "";
    document.querySelector("#brewing-description").value = p.brewing_description ?? "";
    document.querySelector("#brewing-order").value = p.display_order ?? "";
  } catch (error) {
    setMessage(error.message || "Could not load brewing settings.");
  }
}

/* =========================
   MESSAGE
========================= */

function setMessage(text) {
  message.textContent = text;
}

/* =========================
   AUTH TOKEN
========================= */

async function getFreshAccessToken({ forceRefresh = false } = {}) {
  let { data, error } = await supabase.auth.getSession();

  if (error) {
    throw error;
  }

  let session = data.session;

  const expiresAt = session?.expires_at ? session.expires_at * 1000 : 0;

  const isExpiringSoon = expiresAt > 0 && expiresAt - Date.now() < 60_000;

  if (forceRefresh || !session || isExpiringSoon) {
    const refreshed = await supabase.auth.refreshSession();

    if (refreshed.error) {
      throw refreshed.error;
    }

    session = refreshed.data.session;
  }

  return session?.access_token || null;
}

/* =========================
   ADMIN FETCH
========================= */

async function adminFetch(path, options = {}, { retryOn401 = true } = {}) {
  let accessToken = await getFreshAccessToken();

  if (!accessToken) {
    window.location.href = "./admin.html";

    throw new Error("Admin session not found");
  }

  const requestOptions = {
    ...options,

    headers: {
      ...(options.headers || {}),

      Authorization: `Bearer ${accessToken}`,
    },

    cache: "no-store",
  };

  let response = await fetch(`${API_BASE_URL}${path}`, requestOptions);

  if (response.status === 401 && retryOn401) {
    accessToken = await getFreshAccessToken({
      forceRefresh: true,
    });

    if (!accessToken) {
      window.location.href = "./admin.html";

      throw new Error("Admin session expired");
    }

    requestOptions.headers.Authorization = `Bearer ${accessToken}`;

    response = await fetch(`${API_BASE_URL}${path}`, requestOptions);
  }

  return response;
}

/* =========================
   READ JSON
========================= */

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

/* =========================
   LOAD CATEGORIES
========================= */

async function loadCategories(selectedCategoryId = null) {
  try {
    const response = await adminFetch("/api/admin/categories");

    const result = await readJson(response);

    if (!response.ok) {
      throw new Error(result.message || "Failed to load categories");
    }

    categorySelect.innerHTML = `
      <option value="">
        Select category
      </option>
    `;

    const categories = Array.isArray(result.categories)
      ? result.categories
      : [];

    renderCategories(categories);

    categories.forEach((category) => {
      const option = document.createElement("option");

      option.value = category.id;

      option.textContent = category.name;

      categorySelect.appendChild(option);
    });

    if (selectedCategoryId !== null && selectedCategoryId !== undefined) {
      categorySelect.value = String(selectedCategoryId);
    }
  } catch (error) {
    console.error("Category loading error:", error);

    setMessage("Could not load categories.");
  }
}

function renderCategories(categories) {
  if (!categoriesList) return;
  categoriesList.replaceChildren();
  if (!categories.length) {
    categoriesList.textContent = "No categories found.";
    return;
  }
  categories.forEach((category) => {
    const row = document.createElement("div");
    row.className = "admin-category-row";
    const label = document.createElement("span");
    label.textContent = `${category.name} · ${category.slug}`;

    const actions = document.createElement("div");
    actions.className = "admin-category-actions";
    if (category.image_url) {
      const preview = document.createElement("img");
      preview.className = "admin-category-image-preview";
      preview.src = category.image_url;
      preview.alt = `${category.name} image`;
      actions.append(preview);
    }

    const imageInput = document.createElement("input");
    imageInput.type = "file";
    imageInput.accept = "image/jpeg,image/png,image/webp,image/gif";
    imageInput.hidden = true;

    const upload = document.createElement("button");
    upload.type = "button";
    upload.className = "admin-category-image-button";
    upload.textContent = category.image_url ? "Change image" : "Add image";
    upload.setAttribute("aria-label", `${category.image_url ? "Change" : "Add"} image for ${category.name}`);
    upload.addEventListener("click", () => imageInput.click());
    imageInput.addEventListener("change", () => uploadCategoryImage(category, imageInput, upload));

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "admin-category-delete";
    remove.textContent = "Delete";
    remove.setAttribute("aria-label", `Delete category ${category.name}`);
    remove.addEventListener("click", () => deleteCategoryFromPanel(category, remove));
    actions.append(imageInput, upload, remove);
    row.append(label, actions);
    categoriesList.append(row);
  });
}

async function uploadCategoryImage(category, input, button) {
  const image = input.files?.[0];
  if (!image) return;
  if (image.size > 10 * 1024 * 1024) {
    categoriesMessage.textContent = "Image must be 10 MB or smaller.";
    input.value = "";
    return;
  }

  button.disabled = true;
  categoriesMessage.textContent = `Uploading image for ${category.name}…`;
  try {
    const response = await adminFetch(`/api/admin/categories/${encodeURIComponent(category.id)}/image`, {
      method: "POST",
      headers: { "Content-Type": image.type },
      body: image,
    });
    const result = await readJson(response);
    if (!response.ok) throw new Error(result.message || "Could not upload category image.");
    categoriesMessage.textContent = `Image saved for ${category.name}.`;
    await loadCategories();
  } catch (error) {
    categoriesMessage.textContent = error.message || "Could not upload category image.";
    button.disabled = false;
    input.value = "";
  }
}

async function deleteCategoryFromPanel(category, button) {
  if (!window.confirm(`Delete category “${category.name}”? Categories assigned to products cannot be deleted.`)) return;
  button.disabled = true;
  categoriesMessage.textContent = `Deleting ${category.name}…`;
  try {
    const response = await adminFetch(`/api/admin/categories/${encodeURIComponent(category.id)}`, { method: "DELETE" });
    const result = await readJson(response);
    if (!response.ok) throw new Error(result.message || "Could not delete category.");
    categoriesMessage.textContent = result.message;
    await loadCategories();
  } catch (error) {
    categoriesMessage.textContent = error.message || "Could not delete category.";
    button.disabled = false;
  }
}

/* =========================
   CREATE CATEGORY SLUG
========================= */

function createSlugFromName(name) {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{N}\-_]/gu, "");

  return slug || `category-${Date.now()}`;
}

/* =========================
   CREATE CATEGORY
========================= */

async function createCategoryFromProductForm() {
  const name = newCategoryNameInput.value.trim();

  if (!name) {
    newCategoryMessage.textContent = "Please enter a category name.";

    newCategoryNameInput.focus();

    return;
  }

  saveNewCategoryButton.disabled = true;

  try {
    newCategoryMessage.textContent = "Creating category...";

    const slug = createSlugFromName(name);

    const response = await adminFetch("/api/admin/categories", {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
      },

      body: JSON.stringify({
        name,
        slug,
        description: "",
      }),
    });

    const result = await readJson(response);

    if (!response.ok) {
      throw new Error(result.message || "Failed to create category.");
    }

    const createdCategoryId = result.category?.id ?? null;

    await loadCategories(createdCategoryId);

    newCategoryNameInput.value = "";

    newCategoryMessage.textContent = "Category created successfully.";

    setTimeout(() => {
      newCategoryBox.hidden = true;

      newCategoryMessage.textContent = "";
    }, 800);
  } catch (error) {
    console.error("Create category error:", error);

    newCategoryMessage.textContent =
      error.message || "Could not create category.";
  } finally {
    saveNewCategoryButton.disabled = false;
  }
}

/* =========================
   FORM PAYLOAD
========================= */

function getFormPayload(imageUrl) {
  const brewingEnabled = document.querySelector("#brewing-enabled").checked;
  return {
    name: document.querySelector("#product-name").value.trim(),

    slug: document.querySelector("#product-slug").value.trim(),

    description: document.querySelector("#product-description").value.trim(),

    price: document.querySelector("#product-price").value,

    originalPrice: document.querySelector("#product-original-price").value,

    weight: document.querySelector("#product-weight").value.trim(),

    categoryId: categorySelect.selectedOptions[0]?.value || "",
    categoryIds: Array.from(categorySelect.selectedOptions, (option) => option.value),

    stock: document.querySelector("#product-stock").value,

    featured: document.querySelector("#product-featured").checked,

    active: document.querySelector("#product-active").checked,

    imageUrl,
    brewing: {
      enabled: brewingEnabled,
      brewingMethod: document.querySelector("#brewing-method").value,
      recommendedTeaGrams: document.querySelector("#brewing-grams").value,
      recommendedBrewingMinutes: document.querySelector("#brewing-minutes").value,
      recommendedWaterTemperature: document.querySelector("#brewing-temperature").value,
      recommendedServings: document.querySelector("#brewing-servings").value,
      brewingDescription: document.querySelector("#brewing-description").value,
      displayOrder: document.querySelector("#brewing-order").value,
    },
  };
}

/* =========================
   FILL FORM
========================= */

function fillForm(product) {
  editingProductId = product.id;

  editingProductImageUrl = product.imageUrl || "";

  document.querySelector("#product-name").value = product.name || "";

  document.querySelector("#product-slug").value = product.slug || "";

  document.querySelector("#product-description").value =
    product.description || "";

  document.querySelector("#product-price").value = product.price ?? "";

  document.querySelector("#product-original-price").value =
    product.originalPrice ?? "";

  document.querySelector("#product-weight").value = product.weight || "";

  const selectedCategoryIds = product.categoryIds || (product.categoryId ? [product.categoryId] : []);
  Array.from(categorySelect.options).forEach((option) => {
    option.selected = selectedCategoryIds.map(String).includes(option.value);
  });

  document.querySelector("#product-stock").value = product.stock ?? 0;

  document.querySelector("#product-featured").checked =
    product.featured === true;

  document.querySelector("#product-active").checked = product.active !== false;
  loadBrewingFields(product.id);

  imageInput.value = "";

  submitButton.textContent = "Save Edit";

  cancelEditButton.hidden = false;

  setMessage(`Editing product #${product.id}`);

  form.scrollIntoView({
    behavior: "smooth",
    block: "start",
  });
}

/* =========================
   RESET FORM
========================= */

function resetForm() {
  editingProductId = null;

  editingProductImageUrl = "";

  form.reset();
  document.querySelector("#brewing-fields").hidden = true;

  document.querySelector("#product-active").checked = true;

  document.querySelector("#product-stock").value = 0;

  submitButton.textContent = "Add Product";

  cancelEditButton.hidden = true;
}

/* =========================
   ESCAPE HTML
========================= */

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

/* =========================
   RENDER PRODUCTS
========================= */

function renderProducts(products) {
  productsList.innerHTML = "";

  if (!products.length) {
    productsList.innerHTML = "<p>No products found.</p>";

    return;
  }

  products.forEach((product) => {
    const row = document.createElement("article");

    row.dataset.productId = product.id;

    row.style.display = "flex";

    row.style.alignItems = "center";

    row.style.gap = "12px";

    row.style.marginBottom = "12px";

    const image = document.createElement("img");

    image.src = product.imageUrl || "";

    image.alt = product.name || "Product";

    image.width = 64;

    image.height = 64;

    image.style.objectFit = "cover";

    const info = document.createElement("div");

    info.style.flex = "1";

    info.innerHTML = `
        <strong>
          ${escapeHtml(product.name)}
        </strong>

        <div>
          #${product.id}
          ·
          ${escapeHtml(product.slug || "")}
        </div>

        <div>
          ${product.price ?? ""}
        </div>
      `;

    const actions = document.createElement("div");

    actions.style.display = "flex";

    actions.style.gap = "8px";

    const editButton = document.createElement("button");

    editButton.type = "button";

    editButton.textContent = "Edit";

    editButton.addEventListener("click", () => loadProductForEdit(product.id));

    const deleteButton = document.createElement("button");

    deleteButton.type = "button";

    deleteButton.textContent = "Delete";

    deleteButton.style.color = "#b42318";

    deleteButton.addEventListener("click", () => deleteProduct(product));

    actions.append(editButton, deleteButton);

    row.append(image, info, actions);

    productsList.appendChild(row);
  });
}

/* =========================
   LOAD PRODUCTS
========================= */

async function loadProducts() {
  productsListMessage.textContent = "Loading products...";

  try {
    const response = await adminFetch("/api/admin/products?limit=100");

    const result = await readJson(response);

    if (!response.ok) {
      throw new Error(result.message || "Failed to load products");
    }

    const products = Array.isArray(result.products) ? result.products : [];

    renderProducts(products);

    productsListMessage.textContent = `${products.length} products loaded.`;
  } catch (error) {
    console.error("Load products error:", error);

    productsListMessage.textContent = "Could not load products.";
  }
}

/* =========================
   DELETE PRODUCT
========================= */

async function deleteProduct(product) {
  const productName = product?.name || `#${product?.id ?? ""}`;

  const confirmed = window.confirm(
    `Are you sure you want to delete "${productName}"? This action cannot be undone.`,
  );

  if (!confirmed) {
    return;
  }

  setMessage(`Deleting product #${product.id}...`);

  try {
    const response = await adminFetch(`/api/admin/products/${product.id}`, {
      method: "DELETE",
    });

    const result = await readJson(response);

    if (!response.ok) {
      throw new Error(result.message || "Failed to delete product.");
    }

    if (editingProductId === product.id) {
      resetForm();
    }

    setMessage("Product deleted successfully.");

    await loadProducts();
  } catch (error) {
    console.error("Delete product error:", error);

    setMessage(error.message || "Could not delete product.");
  }
}

/* =========================
   LOAD PRODUCT FOR EDIT
========================= */

async function loadProductForEdit(productId) {
  setMessage("Loading product...");

  try {
    const response = await adminFetch(`/api/admin/products/${productId}`);

    const result = await readJson(response);

    if (!response.ok) {
      throw new Error(result.message || "Failed to load product");
    }

    /*
      Make sure categories are loaded
      before selecting the product category.
    */
    await loadCategories();

    fillForm(result.product);
  } catch (error) {
    console.error("Edit product load error:", error);

    setMessage(error.message || "Could not load product.");
  }
}

/* =========================
   UPLOAD PRODUCT IMAGE
========================= */

async function uploadProductImage() {
  const imageFile = imageInput.files[0];

  if (!imageFile) {
    return editingProductImageUrl;
  }

  const supportedTypes = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/avif",
  ]);
  if (!supportedTypes.has(imageFile.type)) {
    throw new Error("Use a JPEG, PNG, WebP, or AVIF product image.");
  }
  if (imageFile.size > 5 * 1024 * 1024) {
    throw new Error("Product images must be 5 MB or smaller.");
  }

  setMessage("Uploading product image...");
  const response = await adminFetch("/api/admin/products/image", {
    method: "POST",
    headers: { "Content-Type": imageFile.type },
    body: imageFile,
  });
  const result = await readJson(response);
  if (!response.ok) {
    throw new Error(result.message || "Product image upload failed.");
  }
  return result.imageUrl;
}

/* =========================
   PRODUCT FORM SUBMIT
========================= */

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const wasEditing = editingProductId !== null;

  submitButton.disabled = true;

  try {
    setMessage(wasEditing ? "Saving edit..." : "Saving product...");

    const imageUrl = await uploadProductImage();

    const payload = getFormPayload(imageUrl);

    const path = wasEditing
      ? `/api/admin/products/${editingProductId}/update`
      : "/api/admin/products";

    const response = await adminFetch(path, {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
      },

      body: JSON.stringify(payload),
    });

    const result = await readJson(response);

    if (!response.ok) {
      throw new Error(result.message || "Failed to save product.");
    }

    const brewingResponse = await adminFetch(`/api/admin/products/${result.product.id}/brewing-profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload.brewing),
    });
    const brewingResult = await readJson(brewingResponse);
    if (!brewingResponse.ok) throw new Error(brewingResult.message || "Could not save brewing settings.");

    console.log(
      wasEditing ? "Updated product:" : "Created product:",
      result.product,
    );

    setMessage(
      wasEditing
        ? "Product updated successfully."
        : "Product created successfully.",
    );

    resetForm();

    await loadProducts();

    // بعد از Add → صفحه اصلی
  } catch (error) {
    console.error("Save product error:", error);

    setMessage(error.message || "Could not connect to the backend.");
  } finally {
    submitButton.disabled = false;
  }
});

/* =========================
   CANCEL EDIT
========================= */

cancelEditButton.addEventListener("click", () => {
  resetForm();

  setMessage("Edit cancelled.");
});

/* =========================
   ADD CATEGORY BUTTON
========================= */

if (addCategoryButton) {
  addCategoryButton.addEventListener("click", () => {
    newCategoryBox.hidden = false;

    newCategoryMessage.textContent = "";

    newCategoryNameInput.focus();
  });
}

/* =========================
   CANCEL NEW CATEGORY
========================= */

if (cancelNewCategoryButton) {
  cancelNewCategoryButton.addEventListener("click", () => {
    newCategoryBox.hidden = true;

    newCategoryNameInput.value = "";

    newCategoryMessage.textContent = "";
  });
}

/* =========================
   SAVE NEW CATEGORY
========================= */

if (saveNewCategoryButton) {
  saveNewCategoryButton.addEventListener(
    "click",
    createCategoryFromProductForm,
  );
}

/* =========================
   ENTER = SAVE CATEGORY
========================= */

if (newCategoryNameInput) {
  newCategoryNameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();

      createCategoryFromProductForm();
    }
  });
}

/* =========================
   INIT
========================= */

(async function init() {
  await loadCategories();

  await loadProducts();
})();
