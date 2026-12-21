import supabase from "./adminSupabase.js";

const emailElement = document.querySelector("#admin-email");

const messageElement = document.querySelector("#dashboard-message");

const logoutButton = document.querySelector("#logout-button");
const bannerPage = document.querySelector("#banner-page");
const bannerFile = document.querySelector("#banner-file");
const bannerPreview = document.querySelector("#banner-preview");
const bannerMessage = document.querySelector("#banner-message");
let selectedBanner = null;

async function optimizeBannerImage(file) {
  if (!file || file.type === "image/gif" || file.size < 900_000) return file;
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas
      .getContext("2d")
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const compressed = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error("Could not optimize this image.")),
        "image/webp",
        0.82,
      );
    });
    return compressed.size < file.size ? compressed : file;
  } finally {
    bitmap.close();
  }
}

document.querySelector("#open-banner-page")?.addEventListener("click", () => {
  bannerPage.hidden = !bannerPage.hidden;
  document
    .querySelector("#open-banner-page")
    .setAttribute("aria-expanded", String(!bannerPage.hidden));
});
const categoriesPage = document.querySelector("#categories-page");
const openCategoriesButton = document.querySelector("#open-categories-page");
openCategoriesButton?.addEventListener("click", () => {
  categoriesPage.hidden = !categoriesPage.hidden;
  openCategoriesButton.setAttribute(
    "aria-expanded",
    String(!categoriesPage.hidden),
  );
});
bannerFile?.addEventListener("change", () => {
  selectedBanner = bannerFile.files?.[0] || null;
  if (selectedBanner) {
    bannerPreview.src = URL.createObjectURL(selectedBanner);
    bannerPreview.hidden = false;
  }
});
document.querySelector("#save-banner")?.addEventListener("click", async () => {
  if (!selectedBanner) {
    bannerMessage.textContent = "Choose an image first.";
    return;
  }
  bannerMessage.textContent = "Preparing image...";
  try {
    let { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();
    if (sessionError || !sessionData.session)
      throw sessionError || new Error("Admin session expired. Sign in again.");
    if (
      (sessionData.session.expires_at || 0) <=
      Math.floor(Date.now() / 1000) + 60
    ) {
      ({ data: sessionData, error: sessionError } =
        await supabase.auth.refreshSession());
      if (sessionError || !sessionData.session)
        throw (
          sessionError || new Error("Admin session expired. Sign in again.")
        );
    }
    const uploadFile = await optimizeBannerImage(selectedBanner);
    if (uploadFile.size > 10 * 1024 * 1024)
      throw new Error("Image must be smaller than 10 MB.");
    const apiBase =
      window.ADMIN_API_BASE_URL || window.STORE_API_BASE_URL || "";
    bannerMessage.textContent = "Uploading banner...";
    const response = await fetch(`${apiBase}/api/admin/banner/hero`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${sessionData.session.access_token}`,
        "Content-Type": uploadFile.type || selectedBanner.type,
      },
      body: uploadFile,
    });
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.message || "Could not save banner");
    bannerMessage.textContent = "Banner saved.";
  } catch (error) {
    bannerMessage.textContent = error.message;
  }
});

async function checkAdminAccess() {
  try {
    let { data: sessionData } = await supabase.auth.getSession();

    const session = sessionData.session;

    if (!session) {
      window.location.href = "./admin.html";

      return;
    }

    const user = session.user;

    emailElement.textContent = user.email || "";

    const apiBase =
      window.ADMIN_API_BASE_URL || window.STORE_API_BASE_URL || "";
    const response = await fetch(`${apiBase}/api/admin/test`, {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
    });

    const result = await response.json();

    if (!response.ok) {
      console.error("Admin verification failed:", result);

      await supabase.auth.signOut();

      window.location.href = "./admin.html";

      return;
    }

    const statsResponse = await fetch(`${apiBase}/api/admin/stats`, {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
    });

    const statsResult = await statsResponse.json();
    if (!statsResponse.ok)
      throw new Error(statsResult.message || "Could not load dashboard stats");
    const stats = statsResult.stats || {};
    messageElement.textContent = `محصولات: ${stats.totalProducts ?? 0} | دسته‌بندی‌ها: ${stats.totalCategories ?? 0} | فعال: ${stats.activeProducts ?? 0} | ناموجود: ${stats.outOfStockProducts ?? 0}`;
  } catch (error) {
    console.error("Dashboard error:", error);

    messageElement.textContent = "Could not verify admin access.";
  }
}

async function logout() {
  try {
    await supabase.auth.signOut();

    window.location.href = "./admin.html";
  } catch (error) {
    console.error("Logout error:", error);
  }
}

logoutButton.addEventListener("click", logout);

checkAdminAccess();
