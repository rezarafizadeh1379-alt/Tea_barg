import supabase from "./adminSupabase.js";

const API_BASE_URL = window.ADMIN_API_BASE_URL || window.STORE_API_BASE_URL || "";

const form = document.querySelector("#category-form");
const message = document.querySelector("#category-message");

function setMessage(text) {
  message.textContent = text;
}

async function getAccessToken() {
  const { data, error } = await supabase.auth.getSession();

  if (error) {
    throw error;
  }

  const token = data.session?.access_token;

  if (!token) {
    throw new Error("Admin session not found");
  }

  return token;
}

async function readJson(response) {
  const text = await response.text();

  if (!text) {
    return {};
  }

  try {
    return JSON.parse(text);
  } catch {
    return {
      message: text,
    };
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const submitButton = form.querySelector('button[type="submit"]');

  submitButton.disabled = true;

  try {
    setMessage("Creating category...");

    const token = await getAccessToken();

    const payload = {
      name: document.querySelector("#category-name").value.trim(),

      slug: document.querySelector("#category-slug").value.trim().toLowerCase(),

      description: document.querySelector("#category-description").value.trim(),
    };

    const response = await fetch(`${API_BASE_URL}/api/admin/categories`, {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },

      body: JSON.stringify(payload),

      cache: "no-store",
    });

    const result = await readJson(response);

    if (!response.ok) {
      throw new Error(result.message || "Failed to create category.");
    }

    console.log("Created category:", result.category);

    setMessage("Category created successfully.");

    form.reset();

    window.dispatchEvent(new CustomEvent("categories:updated"));
  } catch (error) {
    console.error("Create category error:", error);

    setMessage(error.message || "Could not create category.");
  } finally {
    submitButton.disabled = false;
  }
});
