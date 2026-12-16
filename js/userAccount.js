import supabase from "./admin/adminSupabase.js";

const API = `${window.STORE_API_BASE_URL || "http://localhost:3000"}/api/account`;
const ADDRESS_KEY = "teabarg-selected-address";
const authSection = document.querySelector("#auth-section");
const accountSection = document.querySelector("#account-section");
const message = document.querySelector("#account-message");
const orderHistory = document.querySelector("#order-history");
let session = null;
function showMessage(text, isError = false) {
  message.textContent = text || "";
  message.dataset.state = isError ? "error" : "success";
}
async function request(path, options = {}, canRefresh = true) {
  const { data: { session: currentSession } } = await supabase.auth.getSession();
  session = currentSession;
  const headers = new Headers(options.headers || {});
  headers.set("Content-Type", "application/json");
  if (session?.access_token) headers.set("Authorization", `Bearer ${session.access_token}`);
  const response = await fetch(`${API}${path}`, { ...options, headers });
  if (response.status === 401 && canRefresh && session?.refresh_token) {
    const { data: { session: refreshedSession }, error } = await supabase.auth.refreshSession();
    if (!error && refreshedSession) {
      session = refreshedSession;
      return request(path, options, false);
    }
    await supabase.auth.signOut();
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.message || "درخواست انجام نشد.");
    error.status = response.status;
    throw error;
  }
  return result;
}
function formBody(form) { return Object.fromEntries(new FormData(form).entries()); }
function setProfile(profile = {}) {
  for (const key of ["full_name", "mobile", "address", "province", "city", "postal_code"]) {
    const input = document.querySelector(`[name="${key}"]`);
    if (input) input.value = profile[key] || "";
  }
}
function confirmAction(text) {
  const dialog = document.querySelector("#account-confirm-dialog");
  document.querySelector("#account-confirm-message").textContent = text;
  dialog.showModal();
  return new Promise((resolve) => dialog.addEventListener("close", () => resolve(dialog.returnValue === "yes"), { once: true }));
}
function showOrder(order) {
  const article = document.createElement("article");
  const heading = document.createElement("h3");
  heading.textContent = `سفارش #${order.id}`;
  const info = document.createElement("p");
  const statusNames = { pending: "در انتظار بررسی", processing: "در حال آماده‌سازی", shipped: "ارسال‌شده", delivered: "تحویل‌شده", cancelled: "لغوشده" };
  info.textContent = `${statusNames[order.status] || order.status} · ${Number(order.total_amount).toLocaleString("fa-IR")} تومان · ${new Date(order.created_at).toLocaleString("fa-IR")}`;
  const list = document.createElement("ul");
  for (const item of order.items || []) {
    const li = document.createElement("li");
    li.textContent = `${item.name} × ${item.quantity} — ${Number(item.unit_price).toLocaleString("fa-IR")} تومان`;
    list.append(li);
  }
  article.append(heading, info, list);
  return article;
}
let userAddresses = [];
function renderAddresses() {
  const list = document.querySelector("#address-list");
  list.replaceChildren();
  if (!userAddresses.length) {
    const empty = document.createElement("p");
    empty.textContent = "هنوز آدرسی ثبت نشده است. برای ادامهٔ خرید یک آدرس اضافه کنید.";
    list.append(empty);
    return;
  }
  let selectedId = localStorage.getItem(ADDRESS_KEY);
  if (!userAddresses.some((address) => String(address.id) === selectedId)) {
    selectedId = String((userAddresses.find((address) => address.is_default) || userAddresses[0]).id);
    localStorage.setItem(ADDRESS_KEY, selectedId);
  }
  for (const address of userAddresses) {
    const card = document.createElement("article");
    card.className = "account-address-card";
    const label = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "selected-address";
    radio.value = address.id;
    radio.checked = String(address.id) === selectedId;
    radio.addEventListener("change", () => localStorage.setItem(ADDRESS_KEY, String(address.id)));
    const details = document.createElement("span");
    details.textContent = `${address.full_name} · ${address.mobile}\n${address.province}، ${address.city}\n${address.address}\nکد پستی: ${address.postal_code}${address.is_default ? "\nآدرس پیش‌فرض" : ""}`;
    label.append(radio, details);
    const actions = document.createElement("div");
    if (!address.is_default) {
      const makeDefault = document.createElement("button");
      makeDefault.type = "button";
      makeDefault.textContent = "انتخاب به‌عنوان پیش‌فرض";
      makeDefault.addEventListener("click", async () => {
        try {
          await request(`/addresses/${address.id}/default`, { method: "PATCH" });
          await refreshAddresses();
          showMessage("آدرس پیش‌فرض تغییر کرد.");
        } catch (error) { showMessage(error.message, true); }
      });
      actions.append(makeDefault);
    }
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "حذف آدرس";
    remove.addEventListener("click", async () => {
      if (!(await confirmAction("از حذف این آدرس اطمینان دارید؟"))) return;
      try {
        await request(`/addresses/${address.id}`, { method: "DELETE" });
        if (localStorage.getItem(ADDRESS_KEY) === String(address.id)) localStorage.removeItem(ADDRESS_KEY);
        await refreshAddresses();
        showMessage("آدرس حذف شد.");
      } catch (error) { showMessage(error.message, true); }
    });
    actions.append(remove);
    card.append(label, actions);
    list.append(card);
  }
}
async function refreshAddresses() {
  const result = await request("/addresses");
  userAddresses = result.addresses || [];
  renderAddresses();
}
async function loadAccount() {
  const { data: { session: currentSession } } = await supabase.auth.getSession();
  session = currentSession;
  if (!session) {
    authSection.hidden = false;
    accountSection.hidden = true;
    return;
  }
  try {
    const [{ profile, email }, { orders }, addressResult] = await Promise.all([request("/profile"), request("/orders"), request("/addresses")]);
    userAddresses = addressResult.addresses || [];
    authSection.hidden = true;
    accountSection.hidden = false;
    document.querySelector("#account-email").textContent = email || session.user?.email || "";
    setProfile(profile || {});
    orderHistory.replaceChildren();
    if (!orders.length) {
      const empty = document.createElement("p");
      empty.textContent = "هنوز سفارشی برای این حساب ثبت نشده است.";
      orderHistory.append(empty);
    } else orders.forEach((order) => orderHistory.append(showOrder(order)));
    renderAddresses();
    if (location.hash === "#account-sidebar") document.querySelector("#account-section").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    if (error.status === 401) {
      await supabase.auth.signOut();
      authSection.hidden = false;
      accountSection.hidden = true;
    } else {
      authSection.hidden = true;
      accountSection.hidden = false;
    }
    showMessage(error.message, true);
  }
}

document.querySelector("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const credentials = formBody(event.currentTarget);
    const { data, error } = await supabase.auth.signInWithPassword({ email: credentials.email, password: credentials.password });
    if (error) throw new Error("حساب پیدا نشد یا ایمیل و رمز نادرست است. اگر ثبت‌نام نکرده‌اید، ابتدا ثبت‌نام کنید.");
    session = data.session;
    showMessage("ورود انجام شد.");
    await loadAccount();
  } catch (error) { showMessage(error.message, true); }
  finally { button.disabled = false; }
});

document.querySelector("#register-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const credentials = formBody(event.currentTarget);
    const { data, error } = await supabase.auth.signUp({ email: credentials.email, password: credentials.password });
    if (error) throw error;
    if (data.session) {
      session = data.session;
      showMessage("ثبت‌نام انجام شد. اطلاعات گیرنده را تکمیل کنید.");
      await loadAccount();
    } else {
      showMessage("ثبت‌نام انجام شد. ایمیل خود را تأیید کنید و سپس وارد شوید.");
      document.querySelector("#login-email").value = document.querySelector("#register-email").value;
    }
  } catch (error) { showMessage(error.message, true); }
  finally { button.disabled = false; }
});

document.querySelector("#logout-button").addEventListener("click", async () => {
  if (!(await confirmAction("از خروج از حساب کاربری اطمینان دارید؟"))) return;
  await supabase.auth.signOut();
  session = null;
  showMessage("از حساب خارج شدید.");
  loadAccount();
});

document.querySelectorAll("[data-account-tab]").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll("[data-account-tab]").forEach((item) => {
      const selected = item === tab;
      item.classList.toggle("is-active", selected);
      item.setAttribute("aria-selected", String(selected));
    });
    document.querySelectorAll(".account-panel").forEach((panel) => {
      panel.hidden = panel.id !== tab.dataset.accountTab;
    });
  });
});
document.querySelector("#add-address-button")?.addEventListener("click", () => {
  const form = document.querySelector("#address-form");
  form.hidden = false;
  form.querySelector("[name=full_name]").focus();
});
document.querySelector("#cancel-address-button")?.addEventListener("click", () => {
  document.querySelector("#address-form").hidden = true;
});
document.querySelector("#address-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  const data = formBody(form);
  data.is_default = form.querySelector("[name=is_default]").checked;
  try {
    const result = await request("/addresses", { method: "POST", body: JSON.stringify(data) });
    form.reset();
    form.hidden = true;
    localStorage.setItem(ADDRESS_KEY, String(result.address.id));
    await refreshAddresses();
    showMessage(result.message);
  } catch (error) { showMessage(error.message, true); }
  finally { button.disabled = false; }
});

document.querySelector("#submit-order-button").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  let cart = [];
  try { cart = JSON.parse(localStorage.getItem("cart") || "[]"); } catch {}
  if (!cart.length) return showMessage("سبد خرید خالی است.", true);
  button.disabled = true;
  try {
    const result = await request("/orders", { method: "POST", body: JSON.stringify({ addressId: localStorage.getItem(ADDRESS_KEY), items: cart.map(({ id, quantity }) => ({ id, quantity })) }) });
    localStorage.setItem("cart", "[]");
    localStorage.setItem("shopping-cart", "[]");
    document.querySelector(".header-actions .cart-count")?.replaceChildren("۰");
    showMessage("سفارش ثبت شد و در انتظار بررسی است.");
    orderHistory.prepend(showOrder(result.order));
  } catch (error) { showMessage(error.message, true); }
  finally { button.disabled = false; }
});

async function initializeAccountPage() {
  await loadAccount();
  const targetTabs = { "#panel-orders": "#tab-orders", "#panel-addresses": "#tab-addresses", "#panel-favorites": "#tab-favorites" };
  if (targetTabs[location.hash] && !accountSection.hidden) document.querySelector(targetTabs[location.hash])?.click();
  if (location.hash === "#logout" && !accountSection.hidden) document.querySelector("#logout-button")?.click();
}
initializeAccountPage();
