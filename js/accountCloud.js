import supabase from "./admin/adminSupabase.js";

const API = `${window.STORE_API_BASE_URL || ""}/api/account`;
const CART_KEY = "cart";
const CART_ALIAS_KEY = "shopping-cart";
const CART_OWNER_KEY = "teabarg-cloud-cart-owner";
let hydrationPromise = null;
let cartSyncQueue = Promise.resolve();

export function readLocalCart() {
  for (const key of [CART_KEY, CART_ALIAS_KEY]) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(value)) return value;
    } catch {}
  }
  return [];
}

export function writeLocalCart(items, { sync = true } = {}) {
  const byId = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    const id = Number(item?.id);
    const quantity = Number(item?.quantity);
    if (!Number.isSafeInteger(id) || id < 1 || !Number.isFinite(quantity) || quantity <= 0) continue;
    const prior = byId.get(id);
    byId.set(id, {
      ...(prior || {}), ...item, id,
      quantity: Math.min(50, (Number(prior?.quantity) || 0) + Math.floor(quantity)),
    });
  }
  const safeItems = [...byId.values()];
  localStorage.setItem(CART_KEY, JSON.stringify(safeItems));
  localStorage.setItem(CART_ALIAS_KEY, JSON.stringify(safeItems));
  window.dispatchEvent(new CustomEvent("cart:updated", { detail: { cart: safeItems } }));
  if (sync) void syncCartToAccount(safeItems);
  return safeItems;
}

async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

async function accountRequest(path, options = {}) {
  let session = await getSession();
  if (!session) return null;
  const request = async (current) => fetch(`${API}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${current.access_token}`,
      ...(options.headers || {}),
    },
  });
  let response = await request(session);
  if (response.status === 401 && session.refresh_token) {
    const { data, error } = await supabase.auth.refreshSession();
    if (!error && data.session) {
      session = data.session;
      response = await request(session);
    }
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.message || "همگام‌سازی حساب انجام نشد.");
    error.status = response.status;
    throw error;
  }
  return result;
}

function mergeCarts(first, second) {
  const merged = new Map();
  for (const item of [...first, ...second]) {
    const id = Number(item?.id);
    const quantity = Number(item?.quantity);
    if (!Number.isSafeInteger(id) || id < 1 || !Number.isFinite(quantity) || quantity < 1) continue;
    const existing = merged.get(id);
    merged.set(id, {
      ...(existing || {}),
      ...item,
      id,
      quantity: Math.min(50, (Number(existing?.quantity) || 0) + quantity),
    });
  }
  return [...merged.values()];
}

function showSyncError(error) {
  const status = document.querySelector("#cart-sync-status, #account-message");
  if (status) {
    status.textContent = "سبد در این دستگاه ذخیره شد، اما همگام‌سازی حساب انجام نشد. اتصال را بررسی و دوباره تلاش کنید.";
    status.dataset.state = "error";
    status.hidden = false;
  }
  window.dispatchEvent(new CustomEvent("account-cart:error", { detail: { message: error.message } }));
}

export async function syncCartToAccount(items = readLocalCart()) {
  const snapshot = Array.isArray(items) ? items.map(({ id, quantity }) => ({ id, quantity })) : [];
  const task = cartSyncQueue.catch(() => null).then(async () => {
    if (hydrationPromise) await hydrationPromise;
    const session = await getSession();
    if (!session?.user?.id) return null;
    try {
      const result = await accountRequest("/cart", {
        method: "PUT",
        body: JSON.stringify({ items: snapshot }),
      });
      localStorage.setItem(CART_OWNER_KEY, session.user.id);
      const status = document.querySelector("#cart-sync-status");
      if (status) status.hidden = true;
      return result;
    } catch (error) {
      showSyncError(error);
      return null;
    }
  });
  cartSyncQueue = task;
  return task;
}

async function hydrateSignedInCart() {
  const session = await getSession();
  if (!session?.user?.id) return;
  const result = await accountRequest("/cart");
  const remoteCart = result?.cart || [];
  const localCart = readLocalCart();
  const sameOwner = localStorage.getItem(CART_OWNER_KEY) === session.user.id;
  const nextCart = sameOwner ? remoteCart : mergeCarts(localCart, remoteCart);
  writeLocalCart(nextCart, { sync: false });
  if (!sameOwner) await accountRequest("/cart", {
    method: "PUT",
    body: JSON.stringify({ items: nextCart.map(({ id, quantity }) => ({ id, quantity })) }),
  });
  localStorage.setItem(CART_OWNER_KEY, session.user.id);
}

export function hydrateAccountCart() {
  if (!hydrationPromise) {
    hydrationPromise = hydrateSignedInCart()
      .catch(showSyncError)
      .finally(() => { hydrationPromise = null; });
  }
  return hydrationPromise;
}

export async function getAccountFavorites() {
  const result = await accountRequest("/favorites");
  return result?.favorites || null;
}

export async function setAccountFavorite(productId, favorite) {
  if (favorite) {
    await accountRequest("/favorites", {
      method: "POST",
      body: JSON.stringify({ productId }),
    });
  } else {
    await accountRequest(`/favorites/${encodeURIComponent(productId)}`, { method: "DELETE" });
  }
}

supabase.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") {
    localStorage.removeItem(CART_KEY);
    localStorage.removeItem(CART_ALIAS_KEY);
    localStorage.removeItem(CART_OWNER_KEY);
    window.dispatchEvent(new CustomEvent("cart:updated", { detail: { cart: [] } }));
  }
});
