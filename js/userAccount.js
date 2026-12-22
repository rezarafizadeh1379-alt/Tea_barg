import supabase from "./admin/adminSupabase.js";
import { hydrateAccountCart, readLocalCart, writeLocalCart } from "./accountCloud.js";

const API = `${window.STORE_API_BASE_URL || ""}/api/account`;
const ADDRESS_KEY = "teabarg-selected-address";
const authSection = document.querySelector("#auth-section");
const accountSection = document.querySelector("#account-section");
const message = document.querySelector("#account-message");
const orderHistory = document.querySelector("#order-history");
const favoritesList = document.querySelector("#account-favorites");
let session = null;
let pendingPhone = "";
let pendingPhoneChange = "";
let publicAuthSettings;
const toAsciiDigits = (value) => String(value).replace(/[۰-۹٠-٩]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩".indexOf(digit) % 10));
function normalizePhone(value) {
  let phone = toAsciiDigits(value).replace(/[\s()-]/g, "");
  if (phone.startsWith("00")) phone = `+${phone.slice(2)}`;
  if (phone.startsWith("0")) phone = `+98${phone.slice(1)}`;
  else if (/^98\d+$/.test(phone)) phone = `+${phone}`;
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) throw new Error("شماره را با کد کشور وارد کنید؛ برای ایران مانند +989121234567.");
  return phone;
}
function normalizeIdentity(value) {
  const identity = String(value ?? "").trim();
  if (identity.includes("@")) {
    const email = identity.toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("ایمیل معتبر وارد کنید.");
    return { type: "email", value: email };
  }
  return { type: "phone", value: normalizePhone(identity) };
}
async function isPhoneAuthEnabled() {
  if (publicAuthSettings !== undefined) return publicAuthSettings;
  const response = await fetch(`${window.SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: window.SUPABASE_PUBLISHABLE_KEY },
  });
  if (!response.ok) throw new Error("تنظیمات ورود در دسترس نیست. بعداً دوباره تلاش کنید.");
  const settings = await response.json();
  publicAuthSettings = settings.external?.phone === true;
  return publicAuthSettings;
}
function showMessage(text, isError = false) {
  message.textContent = text || "";
  message.dataset.state = isError ? "error" : "success";
}
function returnToCheckoutIfRequested() {
  const returnTo = new URLSearchParams(location.search).get("returnTo");
  if (returnTo === "checkout.html" || returnTo === "/checkout.html") location.replace("./checkout.html");
}
function activateRequestedAccountPanel() {
  const targetTabs = {
    "#panel-orders": "#tab-orders",
    "#panel-addresses": "#tab-addresses",
    "#panel-favorites": "#tab-favorites",
  };
  const targetTab = targetTabs[location.hash];
  if (targetTab) document.querySelector(targetTab)?.click();
  else if (location.hash === "#account-sidebar") {
    requestAnimationFrame(() => accountSection.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
}
window.addEventListener("account:session-expired", () => {
  authSection.hidden = false;
  accountSection.hidden = true;
  showMessage("نشست شما پس از یک ساعت پایان یافت؛ دوباره وارد شوید.", true);
});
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
    await supabase.auth.signOut({ scope: "local" });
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
async function showAvatar(path) {
  const preview = document.querySelector("#account-avatar-preview");
  if (!path || !session?.user?.id || !String(path).startsWith(`${session.user.id}/`)) {
    preview.removeAttribute("src");
    preview.hidden = true;
    return;
  }
  const { data, error } = await supabase.storage.from("profile-avatars").createSignedUrl(path, 3600);
  if (error) throw error;
  preview.src = data.signedUrl;
  preview.hidden = false;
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

function showFavorite(product) {
  const card = document.createElement("article");
  card.className = "account-favorite-card";
  const image = document.createElement("img");
  image.src = product.imageUrl || "";
  image.alt = product.name || "محصول";
  image.loading = "lazy";
  const title = document.createElement("h3");
  title.textContent = product.name || "محصول";
  const price = document.createElement("p");
  price.textContent = `${Number(product.price || 0).toLocaleString("fa-IR")} تومان`;
  const link = document.createElement("a");
  link.href = `./product.html?slug=${encodeURIComponent(product.slug || "")}`;
  link.textContent = "مشاهدهٔ محصول";
  const actions = document.createElement("div");
  const add = document.createElement("button");
  add.type = "button";
  add.textContent = "افزودن به سبد خرید";
  add.addEventListener("click", () => {
    const cart = readLocalCart();
    const item = cart.find((row) => String(row.id) === String(product.id));
    if (item) item.quantity = Math.min(50, (Number(item.quantity) || 0) + 1);
    else cart.push({ ...product, quantity: 1 });
    writeLocalCart(cart);
    showMessage("محصول به سبد خرید اضافه شد.");
  });
  const remove = document.createElement("button");
  remove.type = "button";
  remove.textContent = "حذف از علاقه‌مندی‌ها";
  remove.addEventListener("click", async () => {
    remove.disabled = true;
    try {
      await request(`/favorites/${product.id}`, { method: "DELETE" });
      await refreshFavorites();
      showMessage("محصول از علاقه‌مندی‌ها حذف شد.");
    } catch (error) {
      remove.disabled = false;
      showMessage(error.message, true);
    }
  });
  actions.append(add, remove);
  card.append(image, title, price, link, actions);
  return card;
}

async function refreshFavorites() {
  favoritesList.replaceChildren();
  const loading = document.createElement("p");
  loading.textContent = "در حال بارگذاری علاقه‌مندی‌ها…";
  favoritesList.append(loading);
  const result = await request("/favorites");
  favoritesList.replaceChildren();
  if (!result.favorites?.length) {
    const empty = document.createElement("p");
    empty.textContent = "هنوز محصولی به مورد علاقه‌ها اضافه نشده است.";
    favoritesList.append(empty);
    return;
  }
  result.favorites.forEach((product) => favoritesList.append(showFavorite(product)));
}

async function completeFavoriteIntent() {
  const url = new URL(location.href);
  if (url.searchParams.get("intent") !== "favorite") return;
  const productId = Number(url.searchParams.get("productId"));
  const returnTo = url.searchParams.get("returnTo") || "";
  if (!Number.isSafeInteger(productId) || productId < 1) return;
  await request("/favorites", { method: "POST", body: JSON.stringify({ productId }) });
  if (returnTo) {
    const target = new URL(returnTo, location.origin);
    if (target.origin === location.origin) {
      location.replace(target.href);
      return;
    }
  }
  url.searchParams.delete("intent");
  url.searchParams.delete("productId");
  url.searchParams.delete("returnTo");
  history.replaceState(null, "", url.href);
  showMessage("محصول به علاقه‌مندی‌ها اضافه شد.");
}
let userAddresses = [];
let editingAddressId = null;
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
    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = "ویرایش آدرس";
    edit.addEventListener("click", () => {
      editingAddressId = address.id;
      for (const field of ["full_name", "mobile", "province", "city", "address", "postal_code"]) {
        document.querySelector(`#address-form [name="${field}"]`).value = address[field] || "";
      }
      document.querySelector("#address-form [name=is_default]").checked = Boolean(address.is_default);
      document.querySelector("#address-form").hidden = false;
      document.querySelector("#address-full-name").focus();
    });
    actions.append(edit);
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
async function loadAccount({ navigateToRequestedPanel = false } = {}) {
  const { data: { session: currentSession } } = await supabase.auth.getSession();
  session = currentSession;
  showMessage("");
  if (!session) {
    authSection.hidden = false;
    accountSection.hidden = true;
    return;
  }
  authSection.hidden = true;
  accountSection.hidden = false;
  if (navigateToRequestedPanel) activateRequestedAccountPanel();
  try {
    await request("/session", { method: "POST" });
    await hydrateAccountCart();
    const [{ profile, email, emailVerified, phone, phoneVerified, createdAt, avatarPath }, { orders }, addressResult] = await Promise.all([request("/profile"), request("/orders"), request("/addresses")]);
    userAddresses = addressResult.addresses || [];
    authSection.hidden = true;
    accountSection.hidden = false;
    document.querySelector("#account-email").textContent = email || session.user?.email || "";
    document.querySelector("#account-verification-status").textContent = [
      `ایمیل: ${emailVerified ? "تأییدشده" : "تأییدنشده"}`,
      phone ? `شمارهٔ ورود: ${phone} (${phoneVerified ? "تأییدشده" : "تأییدنشده"})` : "شمارهٔ ورود ثبت نشده است",
    ].join(" · ");
    document.querySelector("#account-created-at").textContent = createdAt
      ? `تاریخ ساخت حساب: ${new Date(createdAt).toLocaleDateString("fa-IR")}`
      : "";
    setProfile(profile || {});
    orderHistory.replaceChildren();
    if (!orders.length) {
      const empty = document.createElement("p");
      empty.textContent = "هنوز سفارشی برای این حساب ثبت نشده است.";
      orderHistory.append(empty);
    } else orders.forEach((order) => orderHistory.append(showOrder(order)));
    renderAddresses();
    void showAvatar(avatarPath).catch(() => showMessage("تصویر پروفایل بارگذاری نشد.", true));
    await refreshFavorites();
    await completeFavoriteIntent();
  } catch (error) {
    if (error.status === 401) {
      await supabase.auth.signOut({ scope: "local" });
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
    const identity = normalizeIdentity(credentials.identity);
    const result = await request("/login", {
      method: "POST",
      body: JSON.stringify({ identity: identity.value, password: credentials.password }),
    });
    const { data, error } = await supabase.auth.setSession({
      access_token: result.session.accessToken,
      refresh_token: result.session.refreshToken,
    });
    if (error) throw error;
    session = data.session;
    showMessage("ورود انجام شد.");
    await loadAccount({ navigateToRequestedPanel: true });
    returnToCheckoutIfRequested();
  } catch (error) { showMessage(error.message, true); }
  finally { button.disabled = false; }
});

document.querySelector("#register-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const credentials = formBody(event.currentTarget);
    const identity = normalizeIdentity(credentials.identity);
    if (identity.type === "phone" && !(await isPhoneAuthEnabled())) {
      throw new Error("ثبت‌نام با شماره موبایل در تنظیمات احراز هویت فعال نیست؛ فعلاً با ایمیل ثبت‌نام کنید.");
    }
    const result = await request("/register", {
      method: "POST",
      body: JSON.stringify({ identity: identity.value, password: credentials.password }),
    });
    let registeredSession = null;
    if (result.session) {
      const { data, error } = await supabase.auth.setSession({
        access_token: result.session.accessToken,
        refresh_token: result.session.refreshToken,
      });
      if (error) throw error;
      registeredSession = data.session;
    }
    if (identity.type === "phone") {
      pendingPhone = identity.value;
      document.querySelector("#verification-form").hidden = false;
      showMessage("کد تأیید ارسال شد. کد پیامک را وارد کنید.");
    } else if (registeredSession) {
      session = registeredSession;
      showMessage("ثبت‌نام انجام شد. اطلاعات گیرنده را تکمیل کنید.");
      await loadAccount({ navigateToRequestedPanel: true });
      returnToCheckoutIfRequested();
    } else {
      showMessage("درخواست ثبت‌نام انجام شد. ایمیل خود را بررسی و پس از تأیید وارد شوید.");
      document.querySelector("#login-email").value = identity.value;
    }
  } catch (error) { showMessage(error.message, true); }
  finally { button.disabled = false; }
});

document.querySelector("#verification-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    if (!pendingPhone) throw new Error("ابتدا ثبت‌نام با شماره موبایل را انجام دهید.");
    const token = formBody(event.currentTarget).token.trim();
    const { data, error } = await supabase.auth.verifyOtp({ phone: pendingPhone, token, type: "sms" });
    if (error) throw new Error("کد تأیید معتبر نیست یا منقضی شده است.");
    pendingPhone = "";
    event.currentTarget.reset();
    event.currentTarget.hidden = true;
    session = data.session;
    showMessage("شماره تأیید شد و وارد حساب شدید.");
    await loadAccount({ navigateToRequestedPanel: true });
  } catch (error) { showMessage(error.message, true); }
  finally { button.disabled = false; }
});

document.querySelector("#reset-password-button").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const identity = normalizeIdentity(document.querySelector("#login-email").value);
    if (identity.type !== "email") throw new Error("بازیابی رمز فعلاً با ایمیل انجام می‌شود. ایمیل حساب را وارد کنید.");
    const { error } = await supabase.auth.resetPasswordForEmail(identity.value, {
      redirectTo: `${location.origin}/userAccount.html#reset-password`,
    });
    if (error) throw new Error("ارسال درخواست بازیابی انجام نشد. تنظیمات ایمیل را بررسی کنید.");
    showMessage("اگر این ایمیل به حسابی متصل باشد، لینک بازیابی ارسال می‌شود.");
  } catch (error) { showMessage(error.message, true); }
  finally { button.disabled = false; }
});

document.querySelector("#change-password-button").addEventListener("click", () => {
  const form = document.querySelector("#password-form");
  form.hidden = !form.hidden;
  if (!form.hidden) form.querySelector("input").focus();
});

document.querySelector("#password-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const { password, currentPassword } = formBody(event.currentTarget);
    const isRecovery = location.hash === "#reset-password";
    if (!isRecovery && currentPassword.length < 8) throw new Error("برای تغییر رمز، رمز فعلی را وارد کنید.");
    const update = { password };
    if (!isRecovery) update.current_password = currentPassword;
    const { error } = await supabase.auth.updateUser(update);
    if (error) throw new Error("تغییر رمز عبور انجام نشد. دوباره وارد حساب شوید و تلاش کنید.");
    event.currentTarget.reset();
    event.currentTarget.hidden = true;
    showMessage("رمز عبور تغییر کرد.");
  } catch (error) { showMessage(error.message, true); }
  finally { button.disabled = false; }
});

document.querySelector("#email-change-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const identity = normalizeIdentity(formBody(event.currentTarget).email);
    if (identity.type !== "email") throw new Error("ایمیل معتبر وارد کنید.");
    const { error } = await supabase.auth.updateUser({ email: identity.value });
    if (error) throw new Error("درخواست تغییر ایمیل انجام نشد. اطلاعات را بررسی و دوباره تلاش کنید.");
    event.currentTarget.reset();
    showMessage("اگر ایمیل قابل استفاده باشد، لینک تأیید برای آن ارسال می‌شود.");
  } catch (error) { showMessage(error.message, true); }
  finally { button.disabled = false; }
});

document.querySelector("#phone-change-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    if (!(await isPhoneAuthEnabled())) throw new Error("ورود با شماره و ارسال OTP در تنظیمات سرویس فعال نیست.");
    const identity = normalizeIdentity(formBody(event.currentTarget).phone);
    if (identity.type !== "phone") throw new Error("شمارهٔ موبایل معتبر وارد کنید.");
    const { error } = await supabase.auth.updateUser({ phone: identity.value });
    if (error) throw new Error("درخواست تغییر شماره انجام نشد. دوباره تلاش کنید.");
    pendingPhoneChange = identity.value;
    document.querySelector("#phone-change-verification-form").hidden = false;
    showMessage("کد تأیید شماره ارسال شد.");
  } catch (error) { showMessage(error.message, true); }
  finally { button.disabled = false; }
});

document.querySelector("#phone-change-verification-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    if (!pendingPhoneChange) throw new Error("ابتدا شمارهٔ جدید را ثبت کنید.");
    const token = formBody(event.currentTarget).token.trim();
    const { data, error } = await supabase.auth.verifyOtp({ phone: pendingPhoneChange, token, type: "phone_change" });
    if (error) throw new Error("کد شماره معتبر نیست یا منقضی شده است.");
    pendingPhoneChange = "";
    event.currentTarget.reset();
    event.currentTarget.hidden = true;
    session = data.session;
    await loadAccount();
    showMessage("شمارهٔ ورود تأیید شد.");
  } catch (error) { showMessage(error.message, true); }
  finally { button.disabled = false; }
});

document.querySelector("#profile-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const result = await request("/profile", { method: "PUT", body: JSON.stringify(formBody(event.currentTarget)) });
    setProfile(result.profile);
    showMessage(result.message || "اطلاعات پروفایل ذخیره شد.");
  } catch (error) { showMessage(error.message, true); }
  finally { button.disabled = false; }
});

document.querySelector("#upload-account-avatar").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  const input = document.querySelector("#account-avatar-file");
  const file = input.files?.[0];
  if (!file) return showMessage("ابتدا یک تصویر انتخاب کنید.", true);
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
    return showMessage("فقط تصویر PNG، JPG یا WebP تا حجم ۲ مگابایت مجاز است.", true);
  }
  button.disabled = true;
  const path = `${session.user.id}/avatar`;
  const previousPath = session.user.user_metadata?.avatar_path;
  try {
    const { error: uploadError } = await supabase.storage.from("profile-avatars").upload(path, file, {
      upsert: true,
      contentType: file.type,
      cacheControl: "3600",
    });
    if (uploadError) throw new Error("ذخیرهٔ تصویر انجام نشد. نوع و اندازهٔ فایل را بررسی کنید.");
    const { data, error } = await supabase.auth.updateUser({
      data: { ...(session.user.user_metadata || {}), avatar_path: path },
    });
    if (error) throw new Error("ثبت تصویر روی حساب انجام نشد.");
    session = { ...session, user: data.user };
    await showAvatar(path);
    if (previousPath && previousPath !== path) {
      await supabase.storage.from("profile-avatars").remove([previousPath]);
    }
    input.value = "";
    showMessage("تصویر پروفایل ذخیره شد.");
  } catch (error) { showMessage(error.message, true); }
  finally { button.disabled = false; }
});

document.querySelector("#logout-button").addEventListener("click", async () => {
  if (!(await confirmAction("از خروج از حساب کاربری اطمینان دارید؟"))) return;
  try { await request("/session/logout", { method: "POST" }); } catch { /* Local sign-out still clears browser tokens when the API is offline. */ }
  await supabase.auth.signOut({ scope: "local" });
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
  editingAddressId = null;
  form.reset();
  form.hidden = false;
  form.querySelector("[name=full_name]").focus();
});
document.querySelector("#cancel-address-button")?.addEventListener("click", () => {
  const form = document.querySelector("#address-form");
  form.hidden = true;
  form.reset();
  editingAddressId = null;
});
document.querySelector("#address-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  const data = formBody(form);
  data.is_default = form.querySelector("[name=is_default]").checked;
  try {
    const result = await request(editingAddressId ? `/addresses/${editingAddressId}` : "/addresses", {
      method: editingAddressId ? "PUT" : "POST",
      body: JSON.stringify(data),
    });
    form.reset();
    form.hidden = true;
    localStorage.setItem(ADDRESS_KEY, String(result.address.id));
    editingAddressId = null;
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
  const addressId = localStorage.getItem(ADDRESS_KEY);
  const fingerprint = JSON.stringify({ addressId, items: cart.map(({ id, quantity }) => ({ id, quantity })).sort((a, b) => Number(a.id) - Number(b.id)) });
  let orderAttempt;
  try { orderAttempt = JSON.parse(sessionStorage.getItem("teabarg-order-attempt") || "null"); } catch {}
  if (!orderAttempt || orderAttempt.fingerprint !== fingerprint) {
    if (!globalThis.crypto?.randomUUID) return showMessage("مرورگر امکان ثبت امن سفارش را فراهم نمی‌کند.", true);
    orderAttempt = { fingerprint, key: globalThis.crypto.randomUUID() };
    sessionStorage.setItem("teabarg-order-attempt", JSON.stringify(orderAttempt));
  }
  button.disabled = true;
  try {
    const result = await request("/orders", { method: "POST", body: JSON.stringify({ addressId, idempotencyKey: orderAttempt.key, items: cart.map(({ id, quantity }) => ({ id, quantity })) }) });
    sessionStorage.removeItem("teabarg-order-attempt");
    writeLocalCart([]);
    document.querySelector(".header-actions .cart-count")?.replaceChildren("۰");
    showMessage("سفارش ثبت شد و در انتظار بررسی است.");
    orderHistory.prepend(showOrder(result.order));
  } catch (error) { showMessage(error.message, true); }
  finally { button.disabled = false; }
});

async function initializeAccountPage() {
  await loadAccount({ navigateToRequestedPanel: true });
  if (session) returnToCheckoutIfRequested();
  if (new URLSearchParams(location.search).get("reason") === "session-expired") {
    showMessage("نشست شما پس از یک ساعت پایان یافت؛ دوباره وارد شوید.", true);
  }
  if (location.hash === "#reset-password") {
    if (session) {
      const passwordForm = document.querySelector("#password-form");
      passwordForm.hidden = false;
      passwordForm.scrollIntoView({ behavior: "smooth", block: "center" });
      passwordForm.querySelector("input").focus();
    } else {
      showMessage("برای ادامه از لینک بازیابی ایمیل استفاده کنید یا دوباره وارد شوید.", true);
    }
  }
  if (location.hash === "#logout" && !accountSection.hidden) document.querySelector("#logout-button")?.click();
}
initializeAccountPage();
