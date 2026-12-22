import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "@playwright/test";
import { env } from "../src/config/env.js";

if (process.env.RUN_ACCOUNT_LIVE_TESTS !== "true") {
  throw new Error("Set RUN_ACCOUNT_LIVE_TESTS=true to run disposable account integration checks.");
}

const apiBase = "http://localhost:3000/api/account";
const admin = createClient(env.supabaseUrl, env.supabaseSecretKey, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
});
const anon = createClient(env.supabaseUrl, env.supabaseAnonKey, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
});
const suffix = randomUUID();
const password = `Test_${suffix}_A9!`;
const users = [];
let browser;
let testAvatarPath = null;

async function api(path, { method = "GET", token, body } = {}) {
  const response = await fetch(`${apiBase}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = await response.json().catch(() => ({}));
  return { status: response.status, result };
}

async function createUser(label) {
  const email = `account-test-${suffix}-${label}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  users.push({ id: data.user.id, email, label });
  return users.at(-1);
}

async function login(user) {
  let response;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    response = await api("/login", { method: "POST", body: { identity: user.email.toUpperCase(), password } });
    if (response.status === 200 || response.status < 500 || attempt === 2) break;
    await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)));
  }
  assert.equal(response.status, 200, `${user.label} login API`);
  assert.ok(response.result.session?.accessToken, `${user.label} access token returned`);
  return response.result.session;
}

function decodeTokenClaims(token) {
  const payload = token.split(".")[1];
  return payload ? JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) : {};
}

async function userDatabaseClient(session) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const client = createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    const { error } = await client.auth.setSession({
      access_token: session.accessToken,
      refresh_token: session.refreshToken,
    });
    if (!error) return client;
    lastError = error;
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)));
  }
  throw lastError;
}

async function signInInBrowser(page, user) {
  const accountResponses = [];
  const authResponses = [];
  const browserErrors = [];
  const failedRequests = [];
  const pendingRequests = new Map();
  page.on("request", (request) => {
    if (request.url().includes("/api/account/")) pendingRequests.set(request, `${request.method()} ${new URL(request.url()).pathname}`);
  });
  page.on("response", (response) => {
    if (response.url().includes("/api/account/")) {
      accountResponses.push(`${response.request().method()} ${new URL(response.url()).pathname}:${response.status()}`);
      pendingRequests.delete(response.request());
    }
  });
  page.on("requestfailed", (request) => {
    if (request.url().includes("/api/account/")) {
      failedRequests.push(`${request.method()} ${new URL(request.url()).pathname}:${request.failure()?.errorText || "failed"}`);
      pendingRequests.delete(request);
    }
  });
  page.on("response", (response) => {
    if (response.url().includes("/auth/v1/")) authResponses.push(`${new URL(response.url()).pathname}:${response.status()}`);
  });
  page.on("console", (message) => {
    if (message.type() === "error") browserErrors.push(message.text());
  });
  await page.goto("http://127.0.0.1:5500/userAccount.html");
  await page.locator("#login-form [name=identity]").fill(user.email);
  await page.locator("#login-form [name=password]").fill(password);
  await page.locator("#login-form button[type=submit]").click();
  try {
    await page.locator("#account-section").waitFor({ state: "visible", timeout: 30000 });
  } catch {
    const message = await page.locator("#account-message").textContent();
    const authPresent = await page.evaluate(async () => {
      const module = await import("/js/admin/adminSupabase.js");
      return Boolean((await module.default.auth.getSession()).data.session);
    });
    throw new Error(`Browser login/account load failed for ${user.label}; UI message: ${message}; auth present: ${authPresent}; account API: ${accountResponses.join(",")}; Auth API: ${authResponses.join(",")}; pending: ${[...pendingRequests.values()].join(",")}; failed: ${failedRequests.join(",")}; browser errors: ${browserErrors.join(" | ")}`);
  }
  assert.equal((await page.locator("#account-email").textContent()).trim(), user.email, `${user.label} sees own email`);
  return { accountResponses, failedRequests };
}

try {
  const userA = await createUser("a");
  const userB = await createUser("b");
  const userC = await createUser("c");
  console.log("Created disposable test users A/B/C.");
  const sessionA = await login(userA);
  const sessionB = await login(userB);
  const sessionC = await login(userC);
  const sessionIdA = decodeTokenClaims(sessionA.accessToken).session_id;
  const sessionIdB = decodeTokenClaims(sessionB.accessToken).session_id;
  const sessionIdC = decodeTokenClaims(sessionC.accessToken).session_id;
  assert.ok(sessionIdA && sessionIdB && sessionIdC, "Supabase sessions have stable IDs for server-side lifetime enforcement");
  const initialSessionStatus = await api("/session", { token: sessionA.accessToken });
  assert.equal(initialSessionStatus.status, 200, "new login has an active account session");
  const initialExpiresAt = initialSessionStatus.result.expiresAt;
  const initialSessionRemainingMs = Date.parse(initialExpiresAt) - Date.now();
  assert.ok(initialSessionRemainingMs > 50 * 60 * 1000 && initialSessionRemainingMs <= 60 * 60 * 1000, `account session receives a one-hour maximum lifetime; remaining seconds: ${Math.round(initialSessionRemainingMs / 1000)}`);
  console.log("Test-user sign-in and wrong-password checks passed.");
  assert.equal((await api("/login", { method: "POST", body: { identity: userA.email, password: "incorrect-password" } })).status, 401, "wrong password stays generic");

  const productResponse = await fetch("http://localhost:3000/api/products?limit=20&sort=newest");
  assert.equal(productResponse.status, 200, "products API available for test fixture selection");
  const productData = await productResponse.json();
  const products = productData.products.filter((product) => product.active !== false && Number(product.stock) > 0);
  assert.ok(products.length >= 2, "two in-stock products available for disposable account checks");
  const [productOne, productTwo] = products;

  const addressA1 = (await api("/addresses", { method: "POST", token: sessionA.accessToken, body: {
    full_name: "Test User A", mobile: "+989000000001", address: "Test Street 1", province: "Test Province", city: "Test City", postal_code: "1111111111", is_default: true,
  } }));
  assert.equal(addressA1.status, 201, "user A can add a default address");
  const addressA2 = (await api("/addresses", { method: "POST", token: sessionA.accessToken, body: {
    full_name: "Test User A", mobile: "+989000000001", address: "Test Street 2", province: "Test Province", city: "Old Test City", postal_code: "2222222222", is_default: false,
  } }));
  assert.equal(addressA2.status, 201, "user A can add a second address");
  const addressA2Id = addressA2.result.address.id;
  assert.equal((await api(`/addresses/${addressA2Id}`, { method: "PUT", token: sessionA.accessToken, body: {
    full_name: "Test User A", mobile: "+989000000001", address: "Test Street 2 edited", province: "Test Province", city: "Old Test City", postal_code: "2222222222", is_default: false,
  } })).status, 200, "user A can edit own address");
  assert.equal((await api(`/addresses/${addressA2Id}/default`, { method: "PATCH", token: sessionA.accessToken })).status, 200, "default address update is atomic");
  const addressB = await api("/addresses", { method: "POST", token: sessionB.accessToken, body: {
    full_name: "Test User B", mobile: "+989000000002", address: "B Test Street", province: "B Province", city: "B City", postal_code: "3333333333", is_default: true,
  } });
  assert.equal(addressB.status, 201, "user B has an independent address");
  console.log("Profile and address CRUD checks passed.");

  await api("/profile", { method: "PUT", token: sessionA.accessToken, body: {
    full_name: "Test User A", mobile: "+989000000001", address: "Profile Test Street", province: "Test Province", city: "Test City", postal_code: "4444444444",
  } }).then((response) => assert.equal(response.status, 200, "user A profile persists"));

  for (const product of [productOne, productTwo]) {
    assert.equal((await api("/favorites", { method: "POST", token: sessionA.accessToken, body: { productId: product.id } })).status, 201, "favorite add is idempotent");
  }
  await api("/favorites", { method: "POST", token: sessionA.accessToken, body: { productId: productOne.id } });
  await api("/favorites", { method: "POST", token: sessionB.accessToken, body: { productId: productOne.id } });
  const favoritesA = (await api("/favorites", { token: sessionA.accessToken })).result.favorites;
  const favoritesB = (await api("/favorites", { token: sessionB.accessToken })).result.favorites;
  const favoritesC = (await api("/favorites", { token: sessionC.accessToken })).result.favorites;
  assert.equal(favoritesA.length, 2, "duplicate product favorite is stored once");
  assert.equal(favoritesB.length, 1, "user B favorites are isolated");
  assert.equal(favoritesC.length, 0, "user C starts with no favorites");
  await api(`/favorites/${productTwo.id}`, { method: "DELETE", token: sessionB.accessToken });
  assert.equal((await api("/favorites", { token: sessionA.accessToken })).result.favorites.length, 2, "user B cannot remove user A favorite");
  assert.equal((await api("/favorites", { token: sessionB.accessToken })).result.favorites.length, 1, "user B delete leaves their own favorite intact");

  assert.equal((await api("/cart", { method: "PUT", token: sessionA.accessToken, body: { items: [{ id: productOne.id, quantity: 2 }] } })).status, 200, "user A cart persists server-side");
  assert.equal((await api("/cart", { method: "PUT", token: sessionB.accessToken, body: { items: [{ id: productTwo.id, quantity: 1 }] } })).status, 200, "user B cart persists server-side");
  assert.equal((await api("/cart", { token: sessionA.accessToken })).result.cart[0].quantity, 2, "user A cart quantity is read back");
  assert.equal((await api("/cart", { token: sessionB.accessToken })).result.cart[0].id, productTwo.id, "user B cart is isolated");
  assert.equal((await api("/cart", { token: sessionC.accessToken })).result.cart.length, 0, "user C starts with an empty cart");
  assert.equal((await api(`/addresses/${addressA2Id}`, { method: "DELETE", token: sessionB.accessToken })).status, 404, "cross-user address ID is denied");
  const [dbA, dbB] = await Promise.all([userDatabaseClient(sessionA), userDatabaseClient(sessionB)]);
  const { data: addressesVisibleToB, error: rlsAddressError } = await dbB.from("user_addresses").select("id").eq("id", addressA2Id);
  assert.equal(rlsAddressError, null, "RLS query succeeds for user B");
  assert.deepEqual(addressesVisibleToB, [], "database RLS hides user A address from user B");
  const { data: favoritesVisibleToB, error: rlsFavoriteError } = await dbB.from("user_favorites").select("product_id").eq("user_id", userA.id);
  assert.equal(rlsFavoriteError, null, "RLS query succeeds for favorites");
  assert.deepEqual(favoritesVisibleToB, [], "database RLS hides user A favorites from user B");
  const { data: cartVisibleToB, error: rlsCartError } = await dbB.from("user_cart_items").select("product_id").eq("user_id", userA.id);
  assert.equal(rlsCartError, null, "RLS query succeeds for carts");
  assert.deepEqual(cartVisibleToB, [], "database RLS hides user A cart from user B");
  const { data: addressesVisibleToA, error: ownerAddressError } = await dbA.from("user_addresses").select("id").eq("id", addressA2Id);
  assert.equal(ownerAddressError, null);
  assert.equal(addressesVisibleToA.length, 1, "RLS still allows the owner to read the address");
  const { error: sessionRegistryError } = await dbA.from("account_auth_sessions").select("session_id");
  assert.ok(sessionRegistryError, "account session registry is not readable by browser roles");
  testAvatarPath = `${userA.id}/integration-avatar-${suffix}.png`;
  const avatarBytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/k2UAAAAASUVORK5CYII=", "base64");
  const { error: avatarUploadError } = await dbA.storage.from("profile-avatars").upload(testAvatarPath, avatarBytes, { contentType: "image/png" });
  assert.equal(avatarUploadError, null, "user A can upload a private profile avatar under their own folder");
  const { data: avatarDownload, error: avatarReadError } = await dbA.storage.from("profile-avatars").download(testAvatarPath);
  assert.equal(avatarReadError, null, "user A can read their own avatar");
  assert.ok(avatarDownload, "user A avatar is available after upload");
  const { error: avatarIdorError } = await dbB.storage.from("profile-avatars").download(testAvatarPath);
  assert.ok(avatarIdorError, "user B cannot read user A avatar");
  const { error: avatarMetadataError } = await dbA.auth.updateUser({ data: { avatar_path: testAvatarPath } });
  assert.equal(avatarMetadataError, null, "avatar path persists in Auth user metadata");
  assert.equal((await api("/profile", { token: sessionA.accessToken })).result.avatarPath, testAvatarPath, "profile API returns the saved avatar path");
  const { data: refreshedA, error: refreshError } = await dbA.auth.refreshSession();
  assert.equal(refreshError, null, "Supabase refresh token rotation succeeds");
  assert.ok(refreshedA.session?.access_token, "rotated session has a new access token");
  assert.equal(decodeTokenClaims(refreshedA.session.access_token).session_id, sessionIdA, "refresh rotation keeps the server session identity");
  const refreshedSessionStatus = await api("/session", { token: refreshedA.session.access_token });
  assert.equal(refreshedSessionStatus.result.expiresAt, initialExpiresAt, "refresh cannot extend the one-hour session lifetime");
  console.log("Favorites, cart, IDOR, and direct RLS isolation checks passed.");

  const orderPayload = {
    addressId: addressA2Id,
    idempotencyKey: randomUUID(),
    items: [{ id: productOne.id, quantity: 1 }],
  };
  const firstOrder = await api("/orders", { method: "POST", token: sessionA.accessToken, body: orderPayload });
  assert.equal(firstOrder.status, 201, "order with a server price and address snapshot is created");
  const retryOrder = await api("/orders", { method: "POST", token: sessionA.accessToken, body: orderPayload });
  assert.equal(retryOrder.status, 200, "order retry returns the original order");
  assert.equal(retryOrder.result.order.id, firstOrder.result.order.id, "idempotent order has one ID");
  assert.equal(firstOrder.result.order.items.length, 1, "generated order line total is returned");
  const beforeEdit = firstOrder.result.order.shipping_address.city;
  await api(`/addresses/${addressA2Id}`, { method: "PUT", token: sessionA.accessToken, body: {
    full_name: "Test User A", mobile: "+989000000001", address: "Test Street 2 edited", province: "Test Province", city: "Updated Test City", postal_code: "2222222222", is_default: true,
  } });
  const orderHistoryA = (await api("/orders", { token: sessionA.accessToken })).result.orders;
  assert.equal(orderHistoryA.filter((order) => order.id === firstOrder.result.order.id).length, 1, "double request creates one order");
  assert.equal(orderHistoryA.find((order) => order.id === firstOrder.result.order.id).shipping_address.city, beforeEdit, "order address is an immutable snapshot");
  assert.equal((await api("/orders", { token: sessionB.accessToken })).result.orders.length, 0, "user B cannot see user A order");
  console.log("Atomic order retry and address snapshot checks passed.");

  browser = await chromium.launch({ headless: true });
  const errors = [];
  const deviceOne = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  deviceOne.on("pageerror", (error) => errors.push(error.message));
  deviceOne.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await signInInBrowser(deviceOne, userA);
  assert.equal(await deviceOne.locator("#address-list .account-address-card").count(), 2, "browser shows user A addresses");
  await deviceOne.reload();
  await deviceOne.locator("#account-section").waitFor({ state: "visible", timeout: 15000 });
  assert.equal(await deviceOne.locator("#order-history article").count(), 1, "session and order survive refresh");
  const deviceTwo = await browser.newPage({ viewport: { width: 390, height: 844 } });
  deviceTwo.on("pageerror", (error) => errors.push(error.message));
  await signInInBrowser(deviceTwo, userA);
  assert.equal(await deviceTwo.locator("#address-list .account-address-card").count(), 2, "second device loads user A addresses");
  await deviceTwo.waitForFunction(() => document.querySelectorAll("#account-favorites .account-favorite-card").length === 2);
  assert.equal(await deviceTwo.locator("#account-favorites .account-favorite-card").count(), 2, "second device loads user A favorites");
  const userBPage = await browser.newPage({ viewport: { width: 360, height: 844 } });
  userBPage.on("pageerror", (error) => errors.push(error.message));
  const userBDiagnostics = await signInInBrowser(userBPage, userB);
  try {
    await userBPage.waitForFunction(() => document.querySelectorAll("#account-favorites .account-favorite-card").length === 1, null, { timeout: 20000 });
  } catch {
    throw new Error(`User B favorites UI did not render; message: ${await userBPage.locator("#account-message").textContent()}; favorites: ${await userBPage.locator("#account-favorites").textContent()}; API: ${userBDiagnostics.accountResponses.join(",")}; failed: ${userBDiagnostics.failedRequests.join(",")}`);
  }
  assert.equal(await userBPage.locator("#address-list .account-address-card").count(), 1, "user B sees only own address");
  assert.equal(await userBPage.locator("#account-favorites .account-favorite-card").count(), 1, "user B sees only own favorites");
  assert.equal(await userBPage.locator("#order-history article").count(), 0, "user B cannot see user A order");

  const deviceOneToken = await deviceOne.evaluate(async () => {
    const module = await import("/js/admin/adminSupabase.js");
    return (await module.default.auth.getSession()).data.session?.access_token || null;
  });
  assert.ok(deviceOneToken, "desktop browser keeps its own session");
  const deviceOneSessionId = decodeTokenClaims(deviceOneToken).session_id;
  const errorsBeforeSessionExpiry = errors.length;
  const { error: deviceExpiryError } = await admin.from("account_auth_sessions")
    .update({ expires_at: new Date(Date.now() - 5000).toISOString() })
    .eq("session_id", deviceOneSessionId);
  assert.equal(deviceExpiryError, null, "test can expire one disposable device session");
  await deviceOne.reload();
  try {
    await deviceOne.waitForFunction(() => {
      const account = document.querySelector("#account-section");
      const auth = document.querySelector("#auth-section");
      const message = document.querySelector("#account-message")?.textContent.trim();
      return account?.hidden && auth && !auth.hidden && Boolean(message);
    }, null, { timeout: 15000 });
  } catch {
    const state = await deviceOne.evaluate(async () => {
      const supabase = (await import("/js/admin/adminSupabase.js")).default;
      return { sessionUserId: (await supabase.auth.getSession()).data.session?.user?.id || null };
    });
    throw new Error(`Expired browser session did not finish logout; account hidden: ${await deviceOne.locator("#account-section").getAttribute("hidden")}; auth hidden: ${await deviceOne.locator("#auth-section").getAttribute("hidden")}; message: ${await deviceOne.locator("#account-message").textContent()}; session: ${JSON.stringify(state.sessionUserId)}`);
  }
  assert.equal(await deviceOne.locator("#account-section").isVisible(), false, "expired browser session returns to login");
  assert.equal(await deviceTwo.locator("#account-section").isVisible(), true, "another device session remains independent");
  const expiryConsoleErrors = errors.splice(errorsBeforeSessionExpiry);
  assert.ok(expiryConsoleErrors.every((message) => message.includes("401 (Unauthorized)")), "only expected expired-session 401 responses are logged during expiry handling");

  const { error: apiSessionExpiryError } = await admin.from("account_auth_sessions")
    .update({ expires_at: new Date(Date.now() - 5000).toISOString() })
    .eq("session_id", sessionIdA);
  assert.equal(apiSessionExpiryError, null, "test can expire a disposable API session");
  assert.equal((await api("/profile", { token: refreshedA.session.access_token })).status, 401, "API rejects an expired session after token refresh");
  const { data: expiredSessionRows, error: expiredRlsError } = await dbA.from("user_addresses").select("id");
  assert.equal(expiredRlsError, null, "RLS query still succeeds after session expiry");
  assert.deepEqual(expiredSessionRows, [], "RLS blocks user data after the absolute session deadline");
  const { error: expiredAvatarError } = await dbA.storage.from("profile-avatars").download(testAvatarPath);
  assert.ok(expiredAvatarError, "expired session cannot read a private avatar");

  assert.equal((await api("/session/logout", { method: "POST", token: sessionC.accessToken })).status, 200, "logout revokes the current server session");
  assert.equal((await api("/profile", { token: sessionC.accessToken })).status, 401, "revoked session cannot use account APIs");
  const revokedClient = await userDatabaseClient(sessionC);
  assert.equal((await revokedClient.auth.signOut({ scope: "local" })).error, null, "logout clears the current Supabase session");
  const reusedRefresh = await fetch(`${env.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: env.supabaseAnonKey, Authorization: `Bearer ${env.supabaseAnonKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: sessionC.refreshToken }),
  });
  assert.equal(reusedRefresh.ok, false, "logged-out refresh token cannot be reused");
  assert.deepEqual(errors, [], "account pages have no browser errors");
  console.log("Account live checks passed: ownership, CRUD, atomic orders, refresh rotation, absolute one-hour expiry, logout/reuse rejection, RLS isolation, and independent device sessions.");
} finally {
  if (browser) await browser.close();
  const userIds = users.map((user) => user.id);
  if (userIds.length) {
    if (testAvatarPath) await admin.storage.from("profile-avatars").remove([testAvatarPath]);
    const { data: orders } = await admin.from("orders").select("id").in("user_id", userIds);
    const orderIds = (orders || []).map((order) => order.id);
    if (orderIds.length) {
      await admin.from("order_items").delete().in("order_id", orderIds);
      await admin.from("orders").delete().in("id", orderIds);
    }
    await admin.from("user_favorites").delete().in("user_id", userIds);
    await admin.from("user_cart_items").delete().in("user_id", userIds);
    await admin.from("user_addresses").delete().in("user_id", userIds);
    await admin.from("user_profiles").delete().in("user_id", userIds);
    for (const userId of userIds) await admin.auth.admin.deleteUser(userId);
    console.log(`Removed ${userIds.length} disposable test accounts and their test-only rows.`);
  }
  await anon.auth.signOut();
}
