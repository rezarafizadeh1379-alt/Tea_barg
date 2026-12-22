import supabase from "../config/supabaseClient.js";
import { supabaseHttp } from "../utils/supabaseHttp.js";
import { env } from "../config/env.js";
import { applyActiveDiscounts } from "../services/adminDiscountService.js";
import { ensureAccountSession, getAccountSessionId, revokeAccountSession } from "../services/accountSessionService.js";

const profileFields = ["full_name", "mobile", "address", "province", "city", "postal_code"];
const normalizeDigits = (value) => String(value).replace(/[۰-۹٠-٩]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩".indexOf(digit) % 10));
const isMissingAddressTitle = (error) => ["42703", "PGRST204"].includes(error?.code) && /title/i.test(error.message || "");
let missingAddressTitleLogged = false;
const logMissingAddressTitle = () => {
  if (missingAddressTitleLogged) return;
  missingAddressTitleLogged = true;
  console.warn("Checkout address schema fallback: user_addresses.title is not migrated.");
};

function sendAuthError(res, result) {
  if (result.status === 429) {
    return res.status(429).json({ success: false, message: "محدودیت ارسال ایمیل فعال است؛ کمی بعد دوباره برای ثبت‌نام تلاش کنید." });
  }
  const authError = result.data || {};
  const details = [authError.code, authError.error_code, authError.msg, authError.message, authError.error_description]
    .filter(Boolean).join(" ").toLowerCase();
  if (details.includes("phone") && /(already|registered|exists)/.test(details)) {
    return res.status(409).json({ success: false, message: "این شماره موبایل قبلاً ثبت شده است." });
  }
  if (details.includes("email") && /(already|registered|exists)/.test(details) || /user_already_exists/.test(details)) {
    return res.status(409).json({ success: false, message: "این ایمیل قبلاً ثبت شده است." });
  }
  const status = result.status === 429 ? 429 : result.status >= 500 ? 502 : 400;
  return res.status(status).json({ success: false, message: "درخواست ورود یا ثبت‌نام انجام نشد. اطلاعات را بررسی کنید یا کمی بعد دوباره تلاش کنید." });
}

function normalizeAuthIdentity(body = {}) {
  const raw = String(body.identity ?? body.email ?? body.phone ?? "").replace(/\s+/g, "");
  if (raw.includes("@")) {
    const email = raw.toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return null;
    return { email };
  }
  let phone = normalizeDigits(raw).replace(/[\s()-]/g, "");
  if (phone.startsWith("00")) phone = `+${phone.slice(2)}`;
  if (phone.startsWith("0")) phone = `+98${phone.slice(1)}`;
  else if (/^98\d+$/.test(phone)) phone = `+${phone}`;
  return /^\+[1-9]\d{7,14}$/.test(phone) ? { phone } : null;
}

async function findRegisteredIdentity(identity) {
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const found = data.users.find((user) => identity.email
      ? String(user.email || "").trim().toLowerCase() === identity.email
      : normalizeDigits(String(user.phone || "").replace(/\D/g, "")) === normalizeDigits(identity.phone.replace(/\D/g, "")));
    if (found) return found;
    if (data.users.length < 1000) return null;
  }
}

const duplicateIdentityResponse = (res) => res.status(409).json({
  success: false,
  message: "این ایمیل یا شماره قبلاً قابل استفاده نیست؛ وارد حساب شوید یا شناسه دیگری وارد کنید.",
});

export async function registerAccount(req, res, next) {
  try {
    const identity = normalizeAuthIdentity(req.body);
    const password = String(req.body?.password ?? "");
    if (!identity) return res.status(400).json({ success: false, message: "ایمیل یا شماره موبایل معتبر وارد کنید." });
    if (password.length < 8) return res.status(400).json({ success: false, message: "رمز ورود باید حداقل ۸ کاراکتر باشد." });
    if (await findRegisteredIdentity(identity)) return duplicateIdentityResponse(res);
    const result = await supabaseHttp("/auth/v1/signup", {
      method: "POST",
      apiKey: env.supabaseAnonKey,
      token: env.supabaseAnonKey,
      headers: { "Content-Type": "application/json" },
      body: { ...identity, password },
    });
    if (result.status < 200 || result.status >= 300) {
      const details = [result.data?.code, result.data?.error_code, result.data?.msg, result.data?.message].filter(Boolean).join(" ").toLowerCase();
      if (/user_already_exists|already registered|already been registered/.test(details)) return duplicateIdentityResponse(res);
      return sendAuthError(res, result);
    }
    const registeredUser = result.data?.user || result.data;
    const verifiedUser = registeredUser?.id ? await findRegisteredIdentity(identity) : null;
    if (!verifiedUser || verifiedUser.id !== registeredUser.id) return duplicateIdentityResponse(res);
    let session = null;
    if (result.data?.access_token && result.data?.user?.id) {
      const accountSession = await ensureAccountSession(result.data.user.id, getAccountSessionId(result.data.access_token));
      if (!accountSession) throw new Error("Account session could not be started.");
      session = {
        accessToken: result.data.access_token,
        refreshToken: result.data.refresh_token,
        expiresAt: result.data.expires_at,
        sessionExpiresAt: accountSession.expires_at,
        user: result.data.user,
      };
    }
    return res.status(201).json({
      success: true,
      session,
      message: result.data?.access_token
        ? "ثبت‌نام انجام شد. اطلاعات گیرنده را تکمیل کنید."
        : "ثبت‌نام انجام شد. ایمیل خود را تأیید کنید، سپس وارد شوید.",
    });
  } catch (error) { next(error); }
}

export async function loginAccount(req, res, next) {
  try {
    const identity = normalizeAuthIdentity(req.body);
    const password = String(req.body?.password ?? "");
    if (!identity || !password) return res.status(400).json({ success: false, message: "ایمیل یا شماره موبایل و رمز ورود را وارد کنید." });
    const result = await supabaseHttp("/auth/v1/token?grant_type=password", {
      method: "POST",
      apiKey: env.supabaseAnonKey,
      token: env.supabaseAnonKey,
      headers: { "Content-Type": "application/json" },
      body: { ...identity, password },
    });
    if (result.status < 200 || result.status >= 300) {
      return res.status(401).json({ success: false, message: "حساب پیدا نشد یا ایمیل و رمز نادرست است. اگر ثبت‌نام نکرده‌اید، ابتدا ثبت‌نام کنید." });
    }
    const accountSession = await ensureAccountSession(result.data.user?.id, getAccountSessionId(result.data.access_token));
    if (!accountSession) return res.status(401).json({ success: false, message: "نشست ورود معتبر نیست؛ دوباره تلاش کنید." });
    return res.json({ success: true, session: {
      accessToken: result.data.access_token,
      refreshToken: result.data.refresh_token,
      expiresAt: result.data.expires_at,
      sessionExpiresAt: accountSession.expires_at,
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
      sessionExpiresAt: req.accountSessionExpiresAt,
      user: result.data.user,
    } });
  } catch (error) { next(error); }
}

export async function registerCurrentAccountSession(req, res, next) {
  try {
    const accountSession = await ensureAccountSession(req.user.id, req.accountSessionId);
    if (!accountSession) return res.status(401).json({ success: false, message: "نشست یک‌ساعته پایان یافته است؛ دوباره وارد شوید." });
    return res.json({ success: true, expiresAt: accountSession.expires_at });
  } catch (error) { next(error); }
}

export function getCurrentAccountSession(req, res) {
  res.json({ success: true, expiresAt: req.accountSessionExpiresAt });
}

export async function logoutAccountSession(req, res, next) {
  try {
    await revokeAccountSession(req.user.id, req.accountSessionId);
    res.json({ success: true });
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
    res.json({
      success: true,
      profile,
      email: req.user.email || "",
      phone: req.user.phone || "",
      emailVerified: Boolean(req.user.email_confirmed_at || req.user.confirmed_at),
      phoneVerified: Boolean(req.user.phone_confirmed_at),
      createdAt: req.user.created_at || null,
      avatarPath: req.user.user_metadata?.avatar_path || null,
    });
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
    const queryAddresses = (withTitle) => supabase.from("user_addresses")
      .select(`${withTitle ? "title," : ""}id,full_name,mobile,address,province,city,postal_code,is_default,created_at`)
      .eq("user_id", req.user.id).order("is_default", { ascending: false }).order("created_at", { ascending: false });
    let { data, error } = await queryAddresses(true);
    if (isMissingAddressTitle(error)) {
      logMissingAddressTitle();
      ({ data, error } = await queryAddresses(false));
    }
    if (error) throw error;
    const addresses = (data ?? []).map((address) => ({
      ...address,
      title: address.title || "آدرس",
      receiver_name: address.full_name,
      full_address: address.address,
    }));
    res.json({ success: true, addresses });
  } catch (error) { next(error); }
}

export async function addUserAddress(req, res, next) {
  try {
    const address = Object.fromEntries(profileFields.map((field) => [field, String(req.body?.[field] ?? "").trim()]));
    address.title = String(req.body?.title ?? "آدرس").trim() || "آدرس";
    if (address.title.length > 100) return res.status(400).json({ success: false, message: "عنوان آدرس حداکثر ۱۰۰ نویسه باشد." });
    if (profileFields.some((field) => !address[field])) return res.status(400).json({ success: false, message: "تمام فیلدهای اطلاعات گیرنده الزامی است." });
    address.mobile = normalizeDigits(address.mobile);
    address.postal_code = normalizeDigits(address.postal_code);
    if (!/^[+\d\s()-]{8,20}$/.test(address.mobile) || !/^[\d\s-]{5,20}$/.test(address.postal_code)) return res.status(400).json({ success: false, message: "شماره موبایل یا کد پستی معتبر نیست." });
    if (address.full_name.length > 160 || address.address.length > 1000 || [address.province, address.city].some((value) => value.length > 100)) return res.status(400).json({ success: false, message: "طول یکی از فیلدها بیش از حد مجاز است." });
    const { count, error: countError } = await supabase.from("user_addresses").select("id", { count: "exact", head: true }).eq("user_id", req.user.id);
    if (countError) throw countError;
    const makeDefault = count === 0 || req.body?.is_default === true;
    const insertValues = { user_id: req.user.id, ...address, is_default: false };
    let { data: inserted, error: insertError } = await supabase.from("user_addresses").insert(insertValues).select("id").single();
    if (isMissingAddressTitle(insertError)) {
      logMissingAddressTitle();
      const { title, ...legacyInsertValues } = insertValues;
      ({ data: inserted, error: insertError } = await supabase.from("user_addresses").insert(legacyInsertValues).select("id").single());
    }
    if (insertError) throw insertError;
    if (makeDefault) {
      const { data: changed, error } = await supabase.rpc("set_user_default_address", {
        p_user_id: req.user.id, p_address_id: inserted.id,
      });
      if (error) throw error;
      if (!changed) return res.status(404).json({ success: false, message: "آدرس پیدا نشد." });
    }
    const { data, error } = await supabase.from("user_addresses")
      .select("id,title,full_name,mobile,address,province,city,postal_code,is_default,created_at")
      .eq("id", inserted.id).eq("user_id", req.user.id).single();
    if (error && !isMissingAddressTitle(error)) throw error;
    if (isMissingAddressTitle(error)) {
      logMissingAddressTitle();
      const { data: legacyData, error: legacyError } = await supabase.from("user_addresses")
        .select("id,full_name,mobile,address,province,city,postal_code,is_default,created_at")
        .eq("id", inserted.id).eq("user_id", req.user.id).single();
      if (legacyError) throw legacyError;
      res.status(201).json({ success: true, address: { ...legacyData, title: "آدرس", receiver_name: legacyData.full_name, full_address: legacyData.address }, message: "آدرس جدید ذخیره شد. عنوان سفارشی پس از به‌روزرسانی پایگاه داده ذخیره می‌شود." });
      return;
    }
    res.status(201).json({ success: true, address: { ...data, receiver_name: data.full_name, full_address: data.address }, message: "آدرس جدید ذخیره شد." });
  } catch (error) { next(error); }
}

export async function updateUserAddress(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ success: false, message: "شناسه آدرس معتبر نیست." });
    const address = Object.fromEntries(profileFields.map((field) => [field, String(req.body?.[field] ?? "").trim()]));
    address.title = String(req.body?.title ?? "آدرس").trim() || "آدرس";
    if (address.title.length > 100) return res.status(400).json({ success: false, message: "عنوان آدرس حداکثر ۱۰۰ نویسه باشد." });
    if (profileFields.some((field) => !address[field])) return res.status(400).json({ success: false, message: "تمام فیلدهای اطلاعات گیرنده الزامی است." });
    address.mobile = normalizeDigits(address.mobile);
    address.postal_code = normalizeDigits(address.postal_code);
    if (!/^[+\d\s()-]{8,20}$/.test(address.mobile) || !/^[\d\s-]{5,20}$/.test(address.postal_code)) return res.status(400).json({ success: false, message: "شماره موبایل یا کد پستی معتبر نیست." });
    if (address.full_name.length > 160 || address.address.length > 1000 || [address.province, address.city].some((value) => value.length > 100)) return res.status(400).json({ success: false, message: "طول یکی از فیلدها بیش از حد مجاز است." });
    const { data: existing, error: findError } = await supabase.from("user_addresses").select("id,is_default")
      .eq("id", id).eq("user_id", req.user.id).maybeSingle();
    if (findError) throw findError;
    if (!existing) return res.status(404).json({ success: false, message: "آدرس پیدا نشد." });
    const makeDefault = req.body?.is_default === true;
    let { data, error } = await supabase.from("user_addresses")
      .update({ ...address, updated_at: new Date().toISOString() })
      .eq("id", id).eq("user_id", req.user.id)
      .select("id,title,full_name,mobile,address,province,city,postal_code,is_default,created_at").single();
    if (isMissingAddressTitle(error)) {
      logMissingAddressTitle();
      const { title, ...legacyAddress } = address;
      ({ data, error } = await supabase.from("user_addresses")
        .update({ ...legacyAddress, updated_at: new Date().toISOString() })
        .eq("id", id).eq("user_id", req.user.id)
        .select("id,full_name,mobile,address,province,city,postal_code,is_default,created_at").single());
      if (!error) data.title = "آدرس";
    }
    if (error) throw error;
    if (makeDefault && !existing.is_default) {
      const { data: changed, error: defaultError } = await supabase.rpc("set_user_default_address", {
        p_user_id: req.user.id, p_address_id: id,
      });
      if (defaultError) throw defaultError;
      if (!changed) return res.status(404).json({ success: false, message: "آدرس پیدا نشد." });
      data.is_default = true;
    }
    res.json({ success: true, address: { ...data, receiver_name: data.full_name, full_address: data.address }, message: "آدرس ویرایش شد." });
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
    const { data: changed, error } = await supabase.rpc("set_user_default_address", {
      p_user_id: req.user.id,
      p_address_id: id,
    });
    if (error) throw error;
    if (!changed) return res.status(404).json({ success: false, message: "آدرس پیدا نشد." });
    let { data, error: readError } = await supabase.from("user_addresses")
      .select("id,title,full_name,mobile,address,province,city,postal_code,is_default,created_at")
      .eq("id", id).eq("user_id", req.user.id).single();
    if (isMissingAddressTitle(readError)) {
      logMissingAddressTitle();
      ({ data, error: readError } = await supabase.from("user_addresses")
        .select("id,full_name,mobile,address,province,city,postal_code,is_default,created_at")
        .eq("id", id).eq("user_id", req.user.id).single());
      if (!readError) data.title = "آدرس";
    }
    if (readError) throw readError;
    res.json({ success: true, address: { ...data, receiver_name: data.full_name, full_address: data.address } });
  } catch (error) { next(error); }
}

export async function deleteUserAddress(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ success: false, message: "شناسه آدرس معتبر نیست." });
    const { data: removed, error: findError } = await supabase.from("user_addresses").select("id,is_default")
      .eq("id", id).eq("user_id", req.user.id).maybeSingle();
    if (findError) throw findError;
    if (!removed) return res.status(404).json({ success: false, message: "آدرس پیدا نشد." });
    const { error } = await supabase.from("user_addresses").delete().eq("id", id).eq("user_id", req.user.id);
    if (error) throw error;
    const { data: remaining, error: remainingError } = await supabase.from("user_addresses")
      .select("id,full_name,mobile,address,province,city,postal_code,is_default")
      .eq("user_id", req.user.id).order("is_default", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (remainingError) throw remainingError;
    if (remaining) {
      if (removed.is_default) {
        const { data: changed, error: defaultError } = await supabase.rpc("set_user_default_address", {
          p_user_id: req.user.id, p_address_id: remaining.id,
        });
        if (defaultError) throw defaultError;
        if (!changed) return res.status(404).json({ success: false, message: "آدرس پیش‌فرض پیدا نشد." });
      }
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
    const idempotencyKey = String(req.body?.idempotencyKey ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
      return res.status(400).json({ success: false, message: "شناسهٔ ثبت سفارش معتبر نیست. دوباره تلاش کنید." });
    }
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
    const { data: order, error: orderError } = await supabase.rpc("create_account_order", {
      p_user_id: req.user.id,
      p_address_id: shippingAddress.id,
      p_idempotency_key: idempotencyKey,
      p_items: items.map((item) => ({
        product_id: item.product_id,
        unit_price: item.unit_price,
        quantity: item.quantity,
      })),
      p_subtotal: subtotal,
      p_discount: Math.max(0, subtotal - totalAmount),
      p_shipping_cost: 0,
    });
    if (orderError) throw orderError;
    res.status(order?.replayed ? 200 : 201).json({ success: true, order });
  } catch (error) { next(error); }
}

async function loadAccountProducts(ids) {
  if (!ids.length) return [];
  const { data, error } = await supabase.from("products")
    .select("id,name,slug,price,original_price,image_url,stock,active")
    .in("id", ids).eq("active", true);
  if (error) throw error;
  return applyActiveDiscounts((data ?? []).map((product) => ({
    id: product.id,
    name: product.name,
    slug: product.slug,
    price: Number(product.price) || 0,
    originalPrice: product.original_price == null ? null : Number(product.original_price),
    imageUrl: product.image_url,
    stock: Number(product.stock) || 0,
  })));
}

function accountProductView(product, quantity) {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    price: Number(product.price) || 0,
    originalPrice: Number(product.originalPrice ?? product.price) || 0,
    imageUrl: product.imageUrl || "",
    quantity,
  };
}

export async function getUserFavorites(req, res, next) {
  try {
    const { data: saved, error } = await supabase.from("user_favorites")
      .select("product_id,created_at").eq("user_id", req.user.id).order("created_at", { ascending: false });
    if (error) throw error;
    const products = await loadAccountProducts((saved ?? []).map((row) => row.product_id));
    const byId = new Map(products.map((product) => [String(product.id), product]));
    res.json({ success: true, favorites: (saved ?? []).flatMap((row) => {
      const product = byId.get(String(row.product_id));
      return product ? [{ ...accountProductView(product, 1), created_at: row.created_at }] : [];
    }) });
  } catch (error) { next(error); }
}

export async function addUserFavorite(req, res, next) {
  try {
    const productId = Number(req.params.productId ?? req.body?.productId);
    if (!Number.isSafeInteger(productId) || productId < 1) return res.status(400).json({ success: false, message: "شناسهٔ محصول معتبر نیست." });
    const { data: product, error: productError } = await supabase.from("products")
      .select("id").eq("id", productId).eq("active", true).maybeSingle();
    if (productError) throw productError;
    if (!product) return res.status(404).json({ success: false, message: "محصول پیدا نشد." });
    const { error } = await supabase.from("user_favorites")
      .upsert({ user_id: req.user.id, product_id: productId }, { onConflict: "user_id,product_id", ignoreDuplicates: true });
    if (error) throw error;
    res.status(201).json({ success: true });
  } catch (error) { next(error); }
}

export async function removeUserFavorite(req, res, next) {
  try {
    const productId = Number(req.params.productId);
    if (!Number.isSafeInteger(productId) || productId < 1) return res.status(400).json({ success: false, message: "شناسهٔ محصول معتبر نیست." });
    const { error } = await supabase.from("user_favorites").delete()
      .eq("user_id", req.user.id).eq("product_id", productId);
    if (error) throw error;
    res.json({ success: true });
  } catch (error) { next(error); }
}

export async function getUserCart(req, res, next) {
  try {
    const { data: saved, error } = await supabase.from("user_cart_items")
      .select("product_id,quantity").eq("user_id", req.user.id).order("updated_at", { ascending: false });
    if (error) throw error;
    const products = await loadAccountProducts((saved ?? []).map((row) => row.product_id));
    const byId = new Map(products.map((product) => [String(product.id), product]));
    const cart = (saved ?? []).flatMap((row) => {
      const product = byId.get(String(row.product_id));
      return product ? [accountProductView(product, row.quantity)] : [];
    });
    res.json({ success: true, cart, unavailableProductIds: (saved ?? [])
      .filter((row) => !byId.has(String(row.product_id))).map((row) => row.product_id) });
  } catch (error) { next(error); }
}

export async function saveUserCart(req, res, next) {
  try {
    const entries = req.body?.items;
    if (!Array.isArray(entries) || entries.length > 100) return res.status(400).json({ success: false, message: "سبد خرید معتبر نیست." });
    const quantities = new Map();
    for (const entry of entries) {
      const id = Number(entry?.id);
      const quantity = Number(entry?.quantity);
      if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 50) {
        return res.status(400).json({ success: false, message: "شناسه یا تعداد یکی از کالاها معتبر نیست." });
      }
      const nextQuantity = (quantities.get(id) ?? 0) + quantity;
      if (nextQuantity > 50) return res.status(400).json({ success: false, message: "تعداد هر کالا نمی‌تواند بیشتر از ۵۰ باشد." });
      quantities.set(id, nextQuantity);
    }
    const products = await loadAccountProducts([...quantities.keys()]);
    if (products.length !== quantities.size) return res.status(400).json({ success: false, message: "یکی از کالاهای سبد دیگر موجود نیست." });
    for (const product of products) {
      if (product.stock < quantities.get(Number(product.id))) return res.status(409).json({ success: false, message: `موجودی «${product.name}» کافی نیست.` });
    }
    const rows = [...quantities].map(([product_id, quantity]) => ({ product_id, quantity }));
    const { data: savedCount, error } = await supabase.rpc("replace_account_cart", {
      p_user_id: req.user.id,
      p_items: rows,
    });
    if (error) throw error;
    const byId = new Map(products.map((product) => [Number(product.id), product]));
    res.json({ success: true, savedCount, cart: rows.map((row) => accountProductView(byId.get(row.product_id), row.quantity)) });
  } catch (error) { next(error); }
}
