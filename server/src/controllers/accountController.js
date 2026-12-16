import supabase from "../config/supabaseClient.js";
import { supabaseHttp } from "../utils/supabaseHttp.js";
import { env } from "../config/env.js";
import { applyActiveDiscounts } from "../services/adminDiscountService.js";

const profileFields = ["full_name", "mobile", "address", "province", "city", "postal_code"];
const normalizeDigits = (value) => String(value).replace(/[۰-۹٠-٩]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩".indexOf(digit) % 10));

function sendAuthError(res, result) {
  const message = result.data?.msg || result.data?.message || "ورود به حساب انجام نشد.";
  const status = result.status === 400 || result.status === 422 ? 400 : result.status || 502;
  return res.status(status).json({ success: false, message });
}

export async function registerAccount(req, res, next) {
  try {
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");
    if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ success: false, message: "ایمیل معتبر وارد کنید." });
    if (password.length < 8) return res.status(400).json({ success: false, message: "رمز ورود باید حداقل ۸ کاراکتر باشد." });
    const result = await supabaseHttp("/auth/v1/signup", {
      method: "POST",
      apiKey: env.supabaseAnonKey,
      token: env.supabaseAnonKey,
      headers: { "Content-Type": "application/json" },
      body: { email, password },
    });
    if (result.status < 200 || result.status >= 300) return sendAuthError(res, result);
    return res.status(201).json({
      success: true,
      session: result.data?.access_token ? {
        accessToken: result.data.access_token,
        refreshToken: result.data.refresh_token,
        expiresAt: result.data.expires_at,
        user: result.data.user,
      } : null,
      message: result.data?.access_token
        ? "ثبت‌نام انجام شد. اطلاعات گیرنده را تکمیل کنید."
        : "ثبت‌نام انجام شد. ایمیل خود را تأیید کنید، سپس وارد شوید.",
    });
  } catch (error) { next(error); }
}

export async function loginAccount(req, res, next) {
  try {
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");
    if (!email || !password) return res.status(400).json({ success: false, message: "ایمیل و رمز ورود را وارد کنید." });
    const result = await supabaseHttp("/auth/v1/token?grant_type=password", {
      method: "POST",
      apiKey: env.supabaseAnonKey,
      token: env.supabaseAnonKey,
      headers: { "Content-Type": "application/json" },
      body: { email, password },
    });
    if (result.status < 200 || result.status >= 300) {
      return res.status(401).json({ success: false, message: "حساب پیدا نشد یا ایمیل و رمز نادرست است. اگر ثبت‌نام نکرده‌اید، ابتدا ثبت‌نام کنید." });
    }
    return res.json({ success: true, session: {
      accessToken: result.data.access_token,
      refreshToken: result.data.refresh_token,
      expiresAt: result.data.expires_at,
      user: result.data.user,
    } });
  } catch (error) { next(error); }
}

export async function refreshAccountSession(req, res, next) {
  try {
    const refreshToken = String(req.body?.refreshToken ?? "");
    if (!refreshToken) return res.status(400).json({ success: false, message: "نشست قابل تمدید نیست؛ دوباره وارد شوید." });
    const result = await supabaseHttp("/auth/v1/token?grant_type=refresh_token", {
      method: "POST", apiKey: env.supabaseAnonKey, token: env.supabaseAnonKey,
      headers: { "Content-Type": "application/json" }, body: { refresh_token: refreshToken },
    });
    if (result.status < 200 || result.status >= 300) return sendAuthError(res, result);
    res.json({ success: true, session: {
      accessToken: result.data.access_token,
      refreshToken: result.data.refresh_token,
      expiresAt: result.data.expires_at,
      user: result.data.user,
    } });
  } catch (error) { next(error); }
}

export async function getAccountProfile(req, res, next) {
  try {
    const { data, error } = await supabase.from("user_profiles").select("full_name,mobile,address,province,city,postal_code")
      .eq("user_id", req.user.id).maybeSingle();
    if (error) throw error;
    const { data: address, error: addressError } = await supabase.from("user_addresses")
      .select("full_name,mobile,address,province,city,postal_code")
      .eq("user_id", req.user.id).eq("is_default", true).maybeSingle();
    if (addressError) throw addressError;
    const profile = data || address ? {
      ...(data || {}),
      ...(address || { address: "", province: "", city: "", postal_code: "" }),
      full_name: data?.full_name || address?.full_name || "",
      mobile: data?.mobile || address?.mobile || "",
    } : null;
    res.json({ success: true, profile, email: req.user.email });
  } catch (error) { next(error); }
}

export async function saveAccountProfile(req, res, next) {
  try {
    const profile = Object.fromEntries(profileFields.map((field) => [field, String(req.body?.[field] ?? "").trim()]));
    const labels = { full_name: "نام و نام خانوادگی", mobile: "شماره موبایل", address: "آدرس", province: "استان", city: "شهر", postal_code: "کد پستی" };
    const missing = profileFields.find((field) => !profile[field]);
    if (missing) return res.status(400).json({ success: false, message: `فیلد «${labels[missing]}» الزامی است.` });
    profile.mobile = normalizeDigits(profile.mobile);
    profile.postal_code = normalizeDigits(profile.postal_code);
    if (!/^[+\d\s()-]{8,20}$/.test(profile.mobile)) return res.status(400).json({ success: false, message: "شماره موبایل معتبر وارد کنید." });
    if (!/^[\d\s-]{5,20}$/.test(profile.postal_code)) return res.status(400).json({ success: false, message: "کد پستی معتبر وارد کنید." });
    if (profile.full_name.length > 160 || profile.address.length > 1000 || [profile.province, profile.city].some((value) => value.length > 100)) return res.status(400).json({ success: false, message: "طول یکی از فیلدهای اطلاعات گیرنده بیش از حد مجاز است." });
    const { data, error } = await supabase.from("user_profiles").upsert({ user_id: req.user.id, ...profile, updated_at: new Date().toISOString() }, { onConflict: "user_id" })
      .select("full_name,mobile,address,province,city,postal_code").single();
    if (error) throw error;
    res.json({ success: true, profile: data, message: "اطلاعات گیرنده ذخیره شد." });
  } catch (error) { next(error); }
}

export async function getUserAddresses(req, res, next) {
  try {
    const { data, error } = await supabase.from("user_addresses")
      .select("id,full_name,mobile,address,province,city,postal_code,is_default,created_at")
      .eq("user_id", req.user.id).order("is_default", { ascending: false }).order("created_at", { ascending: false });
    if (error) throw error;
    res.json({ success: true, addresses: data ?? [] });
  } catch (error) { next(error); }
}

export async function addUserAddress(req, res, next) {
  try {
    const address = Object.fromEntries(profileFields.map((field) => [field, String(req.body?.[field] ?? "").trim()]));
    if (profileFields.some((field) => !address[field])) return res.status(400).json({ success: false, message: "تمام فیلدهای اطلاعات گیرنده الزامی است." });
    address.mobile = normalizeDigits(address.mobile);
    address.postal_code = normalizeDigits(address.postal_code);
    if (!/^[+\d\s()-]{8,20}$/.test(address.mobile) || !/^[\d\s-]{5,20}$/.test(address.postal_code)) return res.status(400).json({ success: false, message: "شماره موبایل یا کد پستی معتبر نیست." });
    if (address.full_name.length > 160 || address.address.length > 1000 || [address.province, address.city].some((value) => value.length > 100)) return res.status(400).json({ success: false, message: "طول یکی از فیلدها بیش از حد مجاز است." });
    const { count, error: countError } = await supabase.from("user_addresses").select("id", { count: "exact", head: true }).eq("user_id", req.user.id);
    if (countError) throw countError;
    const makeDefault = count === 0 || req.body?.is_default === true;
    if (makeDefault) {
      const { error } = await supabase.from("user_addresses").update({ is_default: false }).eq("user_id", req.user.id);
      if (error) throw error;
    }
    const { data, error } = await supabase.from("user_addresses").insert({ user_id: req.user.id, ...address, is_default: makeDefault })
      .select("id,full_name,mobile,address,province,city,postal_code,is_default,created_at").single();
    if (error) throw error;
    res.status(201).json({ success: true, address: data, message: "آدرس جدید ذخیره شد." });
  } catch (error) { next(error); }
}

export async function setDefaultUserAddress(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ success: false, message: "شناسه آدرس معتبر نیست." });
    const { data: address, error: findError } = await supabase.from("user_addresses").select("id")
      .eq("id", id).eq("user_id", req.user.id).maybeSingle();
    if (findError) throw findError;
    if (!address) return res.status(404).json({ success: false, message: "آدرس پیدا نشد." });
    const { error: clearError } = await supabase.from("user_addresses").update({ is_default: false }).eq("user_id", req.user.id);
    if (clearError) throw clearError;
    const { data, error } = await supabase.from("user_addresses").update({ is_default: true, updated_at: new Date().toISOString() })
      .eq("id", id).eq("user_id", req.user.id).select("id,full_name,mobile,address,province,city,postal_code,is_default,created_at").single();
    if (error) throw error;
    res.json({ success: true, address: data });
  } catch (error) { next(error); }
}

export async function deleteUserAddress(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ success: false, message: "شناسه آدرس معتبر نیست." });
    const { data: removed, error: findError } = await supabase.from("user_addresses").select("id")
      .eq("id", id).eq("user_id", req.user.id).maybeSingle();
    if (findError) throw findError;
    if (!removed) return res.status(404).json({ success: false, message: "آدرس پیدا نشد." });
    const { error } = await supabase.from("user_addresses").delete().eq("id", id).eq("user_id", req.user.id);
    if (error) throw error;
    const { data: remaining, error: remainingError } = await supabase.from("user_addresses")
      .select("full_name,mobile,address,province,city,postal_code,is_default")
      .eq("user_id", req.user.id).order("is_default", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (remainingError) throw remainingError;
    if (remaining) {
      const { error: syncError } = await supabase.from("user_profiles").update({
        full_name: remaining.full_name, mobile: remaining.mobile,
        address: remaining.address, province: remaining.province, city: remaining.city,
        postal_code: remaining.postal_code, updated_at: new Date().toISOString(),
      }).eq("user_id", req.user.id);
      if (syncError) throw syncError;
    } else {
      const { error: clearError } = await supabase.from("user_profiles").update({
        address: "", province: "", city: "", postal_code: "", updated_at: new Date().toISOString(),
      }).eq("user_id", req.user.id);
      if (clearError) throw clearError;
    }
    res.json({ success: true });
  } catch (error) { next(error); }
}

export async function getOrderHistory(req, res, next) {
  try {
    const { data, error } = await supabase.from("orders").select("id,status,total,shipping_address,created_at")
      .eq("user_id", req.user.id).order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    const orders = data ?? [];
    const orderIds = orders.map((order) => order.id);
    let itemsByOrder = new Map();
    if (orderIds.length) {
      const { data: rows, error: itemsError } = await supabase.from("order_items")
        .select("order_id,product_id,product_name,unit_price,quantity,line_total")
        .in("order_id", orderIds);
      if (itemsError) throw itemsError;
      itemsByOrder = (rows ?? []).reduce((map, item) => {
        const items = map.get(item.order_id) ?? [];
        items.push({ id: item.product_id, name: item.product_name, unit_price: item.unit_price, quantity: item.quantity, line_total: item.line_total });
        map.set(item.order_id, items);
        return map;
      }, new Map());
    }
    res.json({ success: true, orders: orders.map((order) => ({
      ...order, total_amount: order.total, items: itemsByOrder.get(order.id) ?? [],
    })) });
  } catch (error) { next(error); }
}

export async function createAccountOrder(req, res, next) {
  try {
    const requestedAddressId = req.body?.addressId == null ? null : Number(req.body.addressId);
    let addressQuery = supabase.from("user_addresses").select("id,full_name,mobile,address,province,city,postal_code")
      .eq("user_id", req.user.id);
    addressQuery = requestedAddressId ? addressQuery.eq("id", requestedAddressId) : addressQuery.eq("is_default", true);
    const { data: shippingAddress, error: addressError } = await addressQuery.maybeSingle();
    if (addressError) throw addressError;
    if (!shippingAddress) return res.status(400).json({ success: false, message: "ابتدا یک آدرس را در حساب کاربری انتخاب و ذخیره کنید." });
    const entries = req.body?.items;
    if (!Array.isArray(entries) || !entries.length || entries.length > 100) return res.status(400).json({ success: false, message: "سبد خرید معتبر نیست." });
    const quantities = new Map();
    for (const entry of entries) {
      const id = Number(entry?.id);
      const quantity = Number(entry?.quantity);
      if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 50) {
        return res.status(400).json({ success: false, message: "شناسه یا تعداد یکی از کالاها معتبر نیست." });
      }
      quantities.set(id, (quantities.get(id) ?? 0) + quantity);
      if (quantities.get(id) > 50) return res.status(400).json({ success: false, message: "تعداد یک کالا نمی‌تواند بیشتر از ۵۰ باشد." });
    }
    const { data, error } = await supabase.from("products").select("id,name,price,original_price,image_url,stock,active")
      .in("id", [...quantities.keys()]).eq("active", true);
    if (error) throw error;
    const products = await applyActiveDiscounts((data ?? []).map((p) => ({
      id: p.id, name: p.name, price: Number(p.price) || 0, originalPrice: p.original_price == null ? null : Number(p.original_price), imageUrl: p.image_url,
      stock: p.stock,
    })));
    if (products.length !== quantities.size) return res.status(400).json({ success: false, message: "یکی از کالاها دیگر موجود یا فعال نیست." });
    const items = products.map((product) => {
      const quantity = quantities.get(Number(product.id));
      if (Number(product.stock) < quantity) throw Object.assign(new Error(`موجودی «${product.name}» کافی نیست.`), { statusCode: 400 });
      return { product_id: product.id, name: product.name, image_url: product.imageUrl, unit_price: product.price, quantity };
    });
    const totalAmount = items.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
    const subtotal = products.reduce((sum, product) => sum + (Number(product.originalPrice ?? product.price) || 0) * quantities.get(Number(product.id)), 0);
    const { data: order, error: orderError } = await supabase.from("orders").insert({
      user_id: req.user.id, status: "pending", payment_status: "unpaid",
      subtotal, discount: Math.max(0, subtotal - totalAmount), shipping_cost: 0, total: totalAmount,
      shipping_address: Object.fromEntries(profileFields.map((field) => [field, shippingAddress[field]])),
    }).select("id,status,total,shipping_address,created_at").single();
    if (orderError) throw orderError;
    const orderItems = items.map((item) => ({
      order_id: order.id, product_id: item.product_id, product_name: item.name,
      unit_price: item.unit_price, quantity: item.quantity,
      line_total: item.unit_price * item.quantity,
    }));
    const { error: orderItemsError } = await supabase.from("order_items").insert(orderItems);
    if (orderItemsError) {
      await supabase.from("orders").delete().eq("id", order.id).eq("user_id", req.user.id);
      throw orderItemsError;
    }
    res.status(201).json({ success: true, order: {
      ...order, total_amount: order.total,
      items: items.map((item) => ({ id: item.product_id, name: item.name, unit_price: item.unit_price, quantity: item.quantity, line_total: item.unit_price * item.quantity })),
    } });
  } catch (error) { next(error); }
}
