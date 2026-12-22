import { test, expect } from "@playwright/test";

test("account page exposes safe auth options and the shared cart link", async ({ page }) => {
  const consoleErrors = [];
  const authRequests = [];
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("request", (request) => {
    if (/\/auth\/v1\/signup/.test(request.url())) authRequests.push(request.url());
  });

  await page.goto("/userAccount.html");
  await expect(page.locator("#login-form [name=identity]")).toBeVisible();
  await expect(page.locator("#register-form [name=identity]")).toBeVisible();
  await expect(page.locator("#reset-password-button")).toBeVisible();
  await expect(page.locator("#verification-form")).toBeHidden();

  const unauthorizedRoutes = [
    ["GET", "/api/account/profile"],
    ["GET", "/api/account/addresses"],
    ["GET", "/api/account/orders"],
    ["GET", "/api/account/favorites"],
    ["GET", "/api/account/cart"],
    ["POST", "/api/account/session"],
    ["GET", "/api/account/session"],
    ["POST", "/api/account/session/logout"],
    ["PUT", "/api/account/cart"],
    ["POST", "/api/account/favorites"],
    ["POST", "/api/account/orders"],
  ];
  for (const [method, path] of unauthorizedRoutes) {
    const response = await page.request.fetch(`http://localhost:3000${path}`, {
      method,
      data: method === "GET" ? undefined : {},
    });
    expect(response.status(), `${method} ${path} requires authentication`).toBe(401);
  }

  await page.locator("#register-form [name=identity]").fill("+989121234567");
  await page.locator("#register-form [name=password]").fill("NotARealPass_123!");
  await page.locator("#register-form button[type=submit]").click();
  await expect(page.locator("#account-message")).toContainText("در تنظیمات احراز هویت فعال نیست");
  expect(authRequests).toEqual([]);
  await expect(page.locator("#verification-form")).toBeHidden();

  for (const width of [1440, 1280, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator(".site-header .cart-btn")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }

  await page.locator(".site-header .cart-btn").click();
  await expect(page).toHaveURL(/cart\.html$/);
  expect(consoleErrors).toEqual([]);
});
