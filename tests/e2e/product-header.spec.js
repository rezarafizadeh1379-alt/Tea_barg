import { test, expect } from "@playwright/test";

test("product page and shared header interactions", async ({ page }) => {
  const jsErrors = [];
  const failedNetwork = [];
  page.on("pageerror", (error) => jsErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") jsErrors.push(message.text());
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      failedNetwork.push(`${response.status()} ${response.url()}`);
    }
  });
  page.on("requestfailed", (request) => {
    failedNetwork.push(`${request.failure()?.errorText || "request failed"} ${request.url()}`);
  });

  await page.goto("/product.html?slug=%DA%86%D8%A7%DB%8C%20%D8%A8%D9%87%D8%A7%D8%B1");
  await expect(page.locator("#product-detail h1")).toBeVisible();
  await expect(page.locator("#product-detail h1")).toContainText("چای بهار");
  const productImage = page.locator("#product-detail img.product-image");
  await expect(productImage).toBeVisible();
  await expect.poll(() => productImage.evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true);

  const cartButton = page.locator(".site-header .cart-btn");
  await expect(cartButton).toBeVisible();

  const favoriteButton = page.locator("#product-detail .favorite-button");
  await expect(favoriteButton).toBeEnabled();
  await favoriteButton.click();
  await expect(page).toHaveURL(/userAccount\.html\?intent=favorite&productId=/);
  await expect(page.locator("#login-form [name=identity]")).toBeVisible();
  await page.goto("/product.html?slug=%DA%86%D8%A7%DB%8C%20%D8%A8%D9%87%D8%A7%D8%B1");
  await expect(page.locator("#product-detail h1")).toContainText("چای بهار");

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileFavorite = page.locator("#product-detail .favorite-button");
  await expect(mobileFavorite).toBeVisible();
  const actionLayout = await page.locator("#product-detail .product-actions").evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(actionLayout.scrollWidth).toBeLessThanOrEqual(actionLayout.clientWidth);
  await mobileFavorite.click();
  await expect(page).toHaveURL(/userAccount\.html\?intent=favorite&productId=/);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/product.html?slug=%DA%86%D8%A7%DB%8C%20%D8%A8%D9%87%D8%A7%D8%B1");
  await expect(page.locator("#product-detail h1")).toContainText("چای بهار");

  await page.locator(".site-header .search-btn").click();
  const searchForm = page.locator("#site-search");
  await expect(searchForm).toBeVisible();
  const searchInput = page.locator("#site-search-input");
  await searchInput.fill("بهار");
  const result = page.locator("#site-search-results .site-search-result").first();
  await expect(result).toBeVisible({ timeout: 20000 });
  await result.click();
  await expect(page).toHaveURL(/product\.html\?slug=/);
  await expect(page.locator("#product-detail h1")).toContainText("چای بهار");

  const accountButton = page.locator(".site-header .account-btn");
  await expect(accountButton).toBeVisible();
  await accountButton.click();
  await expect(page.locator("#account-dropdown")).toBeVisible();

  await cartButton.click();
  await expect(page).toHaveURL(/cart\.html$/);

  expect(jsErrors, "JavaScript errors in browser console").toEqual([]);
  expect(failedNetwork, "failed network requests").toEqual([]);
});
