import supabase from "./admin/adminSupabase.js";

const api = `${window.STORE_API_BASE_URL || ""}/api/account/addresses`;
const productsApi = `${window.STORE_API_BASE_URL || ""}/api/products?limit=100&sort=newest`;
const selectedKey = "tebarg-checkout-address-id";
const elements = {
  guest: document.querySelector("#guestState"),
  empty: document.querySelector("#emptyAddressState"),
  listState: document.querySelector("#addressListState"),
  list: document.querySelector("#addressList"),
  modal: document.querySelector("#addressModal"),
  form: document.querySelector("#addressForm"),
  editId: document.querySelector("#editingAddressId"),
  modalTitle: document.querySelector("#addressModalTitle"),
  save: document.querySelector("#saveAddressButton"),
  province: document.querySelector("#province"),
  city: document.querySelector("#city"),
  products: document.querySelector("#checkout-products"),
  subtotal: document.querySelector("#subtotal"),
  total: document.querySelector("#totalPrice"),
};
const citiesByProvince = {
  "آذربایجان شرقی": ["تبریز", "مراغه", "مرند"], "آذربایجان غربی": ["ارومیه", "خوی", "مهاباد"],
  "اردبیل": ["اردبیل", "پارس‌آباد", "مشگین‌شهر"], "اصفهان": ["اصفهان", "کاشان", "نجف‌آباد"],
  "البرز": ["کرج", "فردیس", "نظرآباد"], "ایلام": ["ایلام", "دهلران", "ایوان"],
  "بوشهر": ["بوشهر", "برازجان", "گناوه"], "تهران": ["تهران", "ری", "شهریار", "دماوند"],
  "چهارمحال و بختیاری": ["شهرکرد", "بروجن", "فارسان"], "خراسان جنوبی": ["بیرجند", "قائن", "طبس"],
  "خراسان رضوی": ["مشهد", "نیشابور", "سبزوار"], "خراسان شمالی": ["بجنورد", "شیروان", "اسفراین"],
  "خوزستان": ["اهواز", "دزفول", "آبادان"], "زنجان": ["زنجان", "ابهر", "خرمدره"],
  "سمنان": ["سمنان", "شاهرود", "دامغان"], "سیستان و بلوچستان": ["زاهدان", "چابهار", "زابل"],
  "فارس": ["شیراز", "مرودشت", "جهرم"], "قزوین": ["قزوین", "تاکستان", "الوند"],
  "قم": ["قم"], "کردستان": ["سنندج", "سقز", "مریوان"], "کرمان": ["کرمان", "رفسنجان", "جیرفت"],
  "کرمانشاه": ["کرمانشاه", "اسلام‌آباد غرب", "هرسین"], "کهگیلویه و بویراحمد": ["یاسوج", "دهدشت", "گچساران"],
  "گلستان": ["گرگان", "گنبدکاووس", "علی‌آباد کتول"], "گیلان": ["رشت", "لاهیجان", "انزلی"],
  "لرستان": ["خرم‌آباد", "بروجرد", "دورود"], "مازندران": ["ساری", "بابل", "آمل"],
  "مرکزی": ["اراک", "ساوه", "خمین"], "هرمزگان": ["بندرعباس", "میناب", "قشم"],
  "همدان": ["همدان", "ملایر", "نهاوند"], "یزد": ["یزد", "میبد", "اردکان"],
};

let addresses = [];
let requestBusy = false;
let modalTransitionTimer = null;
let summaryRevision = 0;

function readCart() {
  try {
    const saved = localStorage.getItem("cart") ?? localStorage.getItem("shopping-cart") ?? "[]";
    const items = JSON.parse(saved);
    return Array.isArray(items) ? items.filter((item) => Number(item?.quantity) > 0) : [];
  } catch {
    return [];
  }
}

function safeProductImage(value) {
  if (!value) return new URL("./Asset/image/about_hero_tea.jpg", location.href).href;
  try {
    const imageUrl = new URL(String(value), location.href);
    return ["http:", "https:"].includes(imageUrl.protocol)
      ? imageUrl.href
      : new URL("./Asset/image/about_hero_tea.jpg", location.href).href;
  } catch {
    return new URL("./Asset/image/about_hero_tea.jpg", location.href).href;
  }
}

function renderOrderSummary(items) {
  elements.products.replaceChildren();
  let total = 0;
  for (const product of items) {
    const quantity = Math.max(1, Math.floor(Number(product.quantity) || 1));
    const price = Math.max(0, Number(product.price) || 0);
    const lineTotal = price * quantity;
    total += lineTotal;

    const row = document.createElement("article");
    row.className = "product-info";
    const image = document.createElement("img");
    image.src = safeProductImage(product.imageUrl || product.image_url || product.image);
    image.alt = product.name || product.title || "محصول";
    image.loading = "lazy";
    const details = document.createElement("div");
    details.className = "product-details";
    const name = document.createElement("h3");
    name.textContent = product.name || product.title || "محصول";
    const unitPrice = document.createElement("p");
    unitPrice.textContent = `${price.toLocaleString("fa-IR")} تومان`;
    const linePrice = document.createElement("small");
    linePrice.className = "checkout-line-total";
    linePrice.textContent = `جمع: ${lineTotal.toLocaleString("fa-IR")} تومان`;
    details.append(name, unitPrice, linePrice);
    const count = document.createElement("span");
    count.className = "product-quantity";
    count.textContent = `× ${quantity.toLocaleString("fa-IR")}`;
    row.append(image, details, count);
    elements.products.append(row);
  }

  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "checkout-cart-empty";
    empty.textContent = "سبد خرید شما خالی است.";
    elements.products.append(empty);
  }
  elements.subtotal.textContent = `${total.toLocaleString("fa-IR")} تومان`;
  elements.total.textContent = `${total.toLocaleString("fa-IR")} تومان`;
}

async function refreshOrderSummary() {
  const revision = ++summaryRevision;
  const cart = readCart();
  renderOrderSummary(cart);
  if (!cart.length || cart.every((item) =>
    (item.name || item.title) && Number.isFinite(Number(item.price)) &&
    (item.imageUrl || item.image_url || item.image))) return;

  try {
    const response = await fetch(productsApi, { cache: "no-store" });
    if (!response.ok) return;
    const result = await response.json();
    if (revision !== summaryRevision || !Array.isArray(result.products)) return;
    const products = cart.map((item) => {
      const current = result.products.find((product) => String(product.id) === String(item.id));
      if (!current) return item;
      return {
        ...item,
        name: item.name || item.title || current.name || current.title,
        price: Number.isFinite(Number(item.price)) ? Number(item.price) : Number(current.price) || 0,
        imageUrl: item.imageUrl || item.image_url || item.image || current.imageUrl || current.image_url || current.image,
      };
    });
    renderOrderSummary(products);
  } catch {
    // The local cart remains visible if product details are temporarily unavailable.
  }
}

const setNotice = (text, error = false) => {
  let notice = document.querySelector("#checkoutAddressNotice");
  if (!notice) {
    notice = document.createElement("p");
    notice.id = "checkoutAddressNotice";
    notice.setAttribute("role", "status");
    notice.setAttribute("aria-live", "polite");
    elements.listState.before(notice);
  }
  notice.textContent = text;
  notice.dataset.state = error ? "error" : "success";
};
function setState(state) {
  elements.guest.hidden = state !== "guest";
  elements.empty.hidden = state !== "empty";
  elements.listState.hidden = state !== "list";
}
async function getToken() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) throw error;
  return session?.access_token || null;
}
async function request(path = "", options = {}) {
  const token = await getToken();
  if (!token) {
    const error = new Error("برای ادامه وارد حساب کاربری شوید.");
    error.status = 401;
    throw error;
  }
  const response = await fetch(`${api}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(options.headers || {}) },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.message || "درخواست انجام نشد.");
    error.status = response.status;
    throw error;
  }
  return result;
}
function renderAddresses() {
  elements.list.replaceChildren();
  const stored = localStorage.getItem(selectedKey);
  const selected = addresses.find((item) => String(item.id) === stored)
    || addresses.find((item) => item.is_default) || addresses[0];
  if (selected) localStorage.setItem(selectedKey, String(selected.id));
  for (const address of addresses) {
    const card = document.createElement("article");
    card.className = "address-card";
    const label = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "checkoutAddress";
    radio.value = String(address.id);
    radio.checked = selected && String(selected.id) === String(address.id);
    radio.setAttribute("aria-label", `انتخاب آدرس ${address.title}`);
    radio.addEventListener("change", () => localStorage.setItem(selectedKey, String(address.id)));
    const details = document.createElement("span");
    details.className = "address-details";
    details.textContent = `${address.title}${address.is_default ? " · پیش‌فرض" : ""}\n${address.full_name} · ${address.mobile}\n${address.province}، ${address.city}\n${address.address}\nکد پستی: ${address.postal_code}`;
    label.append(radio, details);
    card.append(label);
    const actions = document.createElement("div");
    actions.className = "address-actions";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "guest-btn secondary";
    edit.textContent = "ویرایش";
    edit.addEventListener("click", () => openModal(address));
    actions.append(edit);
    if (!address.is_default) {
      const makeDefault = document.createElement("button");
      makeDefault.type = "button";
      makeDefault.className = "guest-btn secondary";
      makeDefault.textContent = "پیش‌فرض";
      makeDefault.addEventListener("click", () => mutate(`/` + encodeURIComponent(address.id) + "/default", "PATCH"));
      actions.append(makeDefault);
    }
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "guest-btn secondary";
    remove.textContent = "حذف";
    remove.addEventListener("click", async () => {
      if (!window.confirm("این آدرس حذف شود؟")) return;
      await mutate(`/${encodeURIComponent(address.id)}`, "DELETE");
    });
    actions.append(remove);
    card.append(actions);
    elements.list.append(card);
  }
}
async function load() {
  try {
    if (!(await getToken())) {
      setState("guest");
      setNotice("");
      return false;
    }
    const result = await request();
    addresses = (result.addresses || []).map((address) => ({
      ...address,
      full_name: address.receiver_name || address.full_name || "",
      address: address.full_address || address.address || "",
      title: address.title || "آدرس",
    }));
    if (addresses.length) {
      renderAddresses();
      setState("list");
    } else setState("empty");
    setNotice("");
    return true;
  } catch (error) {
    if (error.status === 401) {
      setState("guest");
      if (error.message !== "برای ادامه وارد حساب کاربری شوید.") await supabase.auth.signOut({ scope: "local" });
      return false;
    }
    setState("list");
    setNotice(error.message, true);
    return false;
  }
}
async function mutate(path, method, body) {
  if (requestBusy) return;
  requestBusy = true;
  try {
    await request(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (await load()) setNotice("تغییرات آدرس ذخیره شد.");
  } catch (error) {
    if (error.status === 401) setState("guest");
    setNotice(error.message, true);
  } finally { requestBusy = false; }
}
function populateProvinces() {
  for (const name of Object.keys(citiesByProvince)) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    elements.province.append(option);
  }
}
function populateCities(province, selected = "") {
  elements.city.replaceChildren(new Option("انتخاب شهر", ""));
  for (const name of citiesByProvince[province] || []) elements.city.add(new Option(name, name));
  if (selected && ![...(citiesByProvince[province] || [])].includes(selected)) elements.city.add(new Option(selected, selected));
  elements.city.value = selected;
}
function openModal(address = null) {
  clearTimeout(modalTransitionTimer);
  elements.form.reset();
  elements.editId.value = address ? String(address.id) : "";
  elements.modalTitle.textContent = address ? "ویرایش آدرس" : "افزودن آدرس جدید";
  if (address) {
    document.querySelector("#addressTitle").value = address.title || "آدرس";
    document.querySelector("#receiverName").value = address.full_name || "";
    document.querySelector("#receiverMobile").value = address.mobile || "";
    elements.province.value = address.province || "";
    populateCities(address.province || "", address.city || "");
    document.querySelector("#fullAddress").value = address.address || "";
    document.querySelector("#postalCode").value = address.postal_code || "";
    document.querySelector("#isDefaultAddress").checked = Boolean(address.is_default);
  } else populateCities("");
  elements.modal.hidden = false;
  elements.modal.setAttribute("role", "dialog");
  elements.modal.setAttribute("aria-modal", "true");
  requestAnimationFrame(() => elements.modal.classList.add("show"));
  document.querySelector("#addressTitle").focus();
}
function closeModal() {
  clearTimeout(modalTransitionTimer);
  elements.modal.classList.remove("show");
  elements.form.reset();
  elements.editId.value = "";
  modalTransitionTimer = setTimeout(() => { elements.modal.hidden = true; }, 320);
}

populateProvinces();
void refreshOrderSummary();
window.addEventListener("cart:updated", () => { void refreshOrderSummary(); });
window.addEventListener("storage", (event) => {
  if (event.key === "cart" || event.key === "shopping-cart") void refreshOrderSummary();
});
elements.province.addEventListener("change", () => populateCities(elements.province.value));
document.querySelector("#loginButton").addEventListener("click", () => {
  location.href = "./userAccount.html?returnTo=checkout.html";
});
document.querySelector("#registerButton").addEventListener("click", () => {
  location.href = "./userAccount.html?returnTo=checkout.html#register";
});
document.querySelector("#addAddressButton").addEventListener("click", () => openModal());
document.querySelector("#newAddressButton").addEventListener("click", () => openModal());
document.querySelector("#closeAddressModal").addEventListener("click", closeModal);
document.querySelector("#cancelAddressModal").addEventListener("click", closeModal);
elements.modal.addEventListener("click", (event) => { if (event.target === elements.modal) closeModal(); });
elements.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (requestBusy || !elements.form.reportValidity()) return;
  requestBusy = true;
  const buttonText = elements.save.textContent;
  elements.save.disabled = true;
  elements.save.textContent = "در حال ذخیره…";
  const values = new FormData(elements.form);
  const body = {
    title: String(values.get("title") || "").trim(),
    full_name: String(values.get("receiverName") || "").trim(),
    mobile: String(values.get("mobile") || "").trim(),
    province: elements.province.value,
    city: elements.city.value,
    address: String(values.get("address") || "").trim(),
    postal_code: String(values.get("postalCode") || "").trim(),
    is_default: document.querySelector("#isDefaultAddress").checked,
  };
  try {
    const id = elements.editId.value;
    const result = await request(id ? `/${encodeURIComponent(id)}` : "", { method: id ? "PUT" : "POST", body: JSON.stringify(body) });
    closeModal();
    await load();
    if (result.address?.id) localStorage.setItem(selectedKey, String(result.address.id));
    renderAddresses();
    setState("list");
    setNotice(result.message || "آدرس ذخیره شد.");
  } catch (error) {
    if (error.status === 401) setState("guest");
    setNotice(error.message, true);
  } finally {
    requestBusy = false;
    elements.save.disabled = false;
    elements.save.textContent = buttonText;
  }
});
document.querySelector("#continueToPayment").addEventListener("click", () => {
  const selected = elements.list.querySelector("input[name=checkoutAddress]:checked");
  if (!selected) return setNotice("ابتدا یک آدرس انتخاب کنید.", true);
  localStorage.setItem(selectedKey, selected.value);
  setNotice("آدرس انتخاب شد.");
});
setState("list");
setNotice("در حال دریافت آدرس‌ها…");
void load();
