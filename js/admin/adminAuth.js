import supabase from "./adminSupabase.js";

const form = document.querySelector("#login-form");
const message = document.querySelector("#message");

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  message.textContent = "Logging in...";

  const email = document
    .querySelector("#email")
    .value
    .trim();

  const password = document
    .querySelector("#password")
    .value;

  try {
    const {
      data,
      error,
    } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      console.error("Login error:", error);

      message.textContent =
        error.message;

      return;
    }

    const accessToken =
      data.session?.access_token;

    if (!accessToken) {
      message.textContent =
        "Login succeeded, but no session was received.";

      return;
    }

    const response = await fetch(
      `${window.ADMIN_API_BASE_URL || window.STORE_API_BASE_URL || ""}/api/admin/test`,
      {
        headers: {
          Authorization:
            `Bearer ${accessToken}`,
        },
      }
    );

    const responseData =
      await response.json();

    if (!response.ok) {
      console.error(
        "Admin authorization failed:",
        responseData
      );

      message.textContent =
        responseData.message ||
        "Admin authorization failed.";

      await supabase.auth.signOut();

      return;
    }

    message.textContent =
      "Login successful. Redirecting...";

    window.location.href =
      "./admin-dashboard.html";

  } catch (error) {
    console.error(error);

    message.textContent =
      "Could not connect to the server.";
  }
});