(() => {
  console.log("ACCOUNT MENU JS LOADED");
  const mount = document.querySelector("[data-site-header]");
  if (!mount) {
    console.error("ACCOUNT MENU MOUNT NOT FOUND: [data-site-header]");
    return;
  }
  const scriptUrl = document.currentScript?.src || new URL("./js/siteHeader.js", location.href).href;
  function goToCartPage(event) {
    event.preventDefault();
    window.location.assign(new URL("./cart.html", window.location.href).href);
  }

  fetch(new URL("../header.html", scriptUrl))
    .then((response) => { if (!response.ok) throw new Error(`Header request failed: ${response.status}`); return response.text(); })
    .then(async (html) => {
      mount.innerHTML = html;
      const badge = mount.querySelector(".cart-count");
      const readStoredCart = () => {
        for (const key of ["cart", "shopping-cart"]) {
          const value = localStorage.getItem(key);
          if (value === null) continue;
          try {
            const items = JSON.parse(value);
            if (Array.isArray(items)) return items;
          } catch { /* Ignore invalid legacy cart data and try the next key. */ }
        }
        return [];
      };
      const refreshCartBadge = (items) => {
        const cartItems = Array.isArray(items) ? items : [];
        const quantity = cartItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
        if (badge) badge.textContent = quantity.toLocaleString("fa-IR");
      };
      refreshCartBadge(readStoredCart());
      window.addEventListener("cart:updated", (event) => refreshCartBadge(event.detail?.cart));
      window.addEventListener("storage", (event) => {
        if (!event.key || event.key === "cart" || event.key === "shopping-cart") refreshCartBadge(readStoredCart());
      });
      const supabaseClientUrl = new URL("./admin/adminSupabase.js", scriptUrl);
      console.log("ACCOUNT MENU SUPABASE CLIENT URL:", supabaseClientUrl.href);
      const { default: supabase } = await import(supabaseClientUrl.href);
      document.dispatchEvent(new Event("site-header:loaded"));
      const headerCartLink = mount.querySelector(".cart-btn");
      headerCartLink?.addEventListener("click", goToCartPage);
      const dropdown = mount.querySelector(".nav-dropdown");
      const toggle = dropdown?.querySelector(".nav-dropdown-toggle");
      const menu = dropdown?.querySelector(".nav-dropdown-menu");
      toggle?.addEventListener("click", (event) => { event.preventDefault(); menu.hidden = !menu.hidden; toggle.setAttribute("aria-expanded", String(!menu.hidden)); });
      document.addEventListener("click", (event) => { if (dropdown && !dropdown.contains(event.target)) { menu.hidden = true; toggle?.setAttribute("aria-expanded", "false"); } });
      const accountButton = mount.querySelector(".account-btn");
      const accountMenuElement = mount.querySelector("#account-dropdown");
      console.log("ACCOUNT MENU ELEMENT:", accountMenuElement);
      const accountMenu = accountMenuElement;
      const renderAccountMenu = (currentSession) => {
        if (!accountMenu) return;
        console.log("RENDER ACCOUNT MENU", !!currentSession);
        accountMenu.innerHTML = currentSession
          ? `
              <a href="./userAccount.html#account-sidebar">پروفایل من</a>
              <a href="./userAccount.html#panel-orders">سفارش‌های من</a>
              <a href="./userAccount.html#panel-addresses">آدرس‌های من</a>
              <a href="./userAccount.html#panel-favorites">علاقه‌مندی‌ها</a>
              <a href="./userAccount.html#logout" class="account-logout-link">خروج از حساب</a>
            `
          : '<a href="./userAccount.html#login-form">ورود / ثبت‌نام</a>';
        console.log("ACCOUNT MENU HTML:", accountMenu.innerHTML);
      };
      if (!mount.dataset.authSubscribed) {
        mount.dataset.authSubscribed = "true";
        const legacySession = localStorage.getItem("teabarg-account-session");
        if (legacySession) {
          try {
            const legacy = JSON.parse(legacySession);
            if (legacy.accessToken && legacy.refreshToken) {
              const { error } = await supabase.auth.setSession({ access_token: legacy.accessToken, refresh_token: legacy.refreshToken });
              if (!error) localStorage.removeItem("teabarg-account-session");
            }
          } catch (error) { console.warn("Could not migrate the previous sign-in session.", error); }
        }
        const { data: { session } } = await supabase.auth.getSession();
        console.log("CURRENT SESSION:", session);
        renderAccountMenu(session);
        supabase.auth.onAuthStateChange((event, nextSession) => {
          console.log("AUTH EVENT:", event, nextSession);
          renderAccountMenu(nextSession);
        });
      }
      accountButton?.addEventListener("click", () => {
        accountMenu.hidden = !accountMenu.hidden;
        accountButton.setAttribute("aria-expanded", String(!accountMenu.hidden));
        console.log("ACCOUNT DROPDOWN OPEN:", !accountMenu.hidden);
      });
      document.addEventListener("click", (event) => {
        if (!mount.querySelector(".account-menu-wrap")?.contains(event.target)) {
          accountMenu.hidden = true;
          accountButton?.setAttribute("aria-expanded", "false");
        }
      });
      accountMenu?.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          accountMenu.hidden = true;
          accountButton?.setAttribute("aria-expanded", "false");
          accountButton?.focus();
        }
      });
      const form = mount.querySelector("#site-search");
      const button = mount.querySelector(".search-btn");
      const closeSearchButton = mount.querySelector("#close-search");
      const searchInput = mount.querySelector("#site-search-input");
      const searchResults = mount.querySelector("#site-search-results");
      const setSearchOpen = (open) => {
        form.hidden = !open;
        button?.setAttribute("aria-expanded", String(open));
        if (open) requestAnimationFrame(() => searchInput?.focus());
      };
      button?.addEventListener("click", () => {
        const open = form.hidden;
        setSearchOpen(open);
        if (open) document.dispatchEvent(new Event("site-search:opened"));
      });
      closeSearchButton?.addEventListener("click", () => setSearchOpen(false));
      let searchTimer;
      searchInput?.addEventListener("input", () => {
        clearTimeout(searchTimer);
        const query = searchInput.value.trim();
        if (query.length < 2) { searchResults.hidden = true; searchResults.replaceChildren(); return; }
        searchResults.hidden = false;
        searchResults.textContent = "در حال جست‌وجو…";
        searchTimer = setTimeout(async () => {
          try {
            const apiBase = window.STORE_API_BASE_URL || "";
            const response = await fetch(`${apiBase}/api/products?search=${encodeURIComponent(query)}&limit=6`);
            const result = await response.json();
            if (!response.ok) throw new Error("Search failed");
            const products = result.products || [];
            searchResults.replaceChildren();
            if (!products.length) { searchResults.textContent = "محصولی پیدا نشد."; return; }
            products.slice(0, 6).forEach((product) => {
              const link = document.createElement("a");
              link.className = "site-search-result";
              link.href = `./product.html?slug=${encodeURIComponent(product.slug || "")}`;
              if (product.imageUrl) { const image = document.createElement("img"); image.src = product.imageUrl; image.alt = ""; link.append(image); }
              const name = document.createElement("span"); name.textContent = product.name || "محصول"; link.append(name);
              searchResults.append(link);
            });
          } catch (error) {
            searchResults.textContent = "جست‌وجو موقتاً در دسترس نیست.";
            console.error("Header product search failed:", error);
          }
        }, 250);
      });
      form?.addEventListener("submit", (event) => {
        event.preventDefault();
        const q = searchInput?.value.trim();
        if (!q) return;
        if (location.pathname.endsWith("/index.html") || location.pathname.endsWith("/")) {
          document.dispatchEvent(new CustomEvent("site-search:query", { detail: { query: q } }));
          setSearchOpen(false);
        } else {
          location.href = `./allProducts.html?search=${encodeURIComponent(q)}`;
        }
      });
      searchInput?.addEventListener("keydown", (event) => { if (event.key === "Escape") setSearchOpen(false); });
      const mobileButton = mount.querySelector(".mobile-menu-btn");
      const mobileNav = mount.querySelector("#site-mobile-nav");
      const mobileBackdrop = mount.querySelector(".mobile-nav-backdrop");
      const setMobileNav = (open) => { mobileNav.hidden = !open; mobileBackdrop.hidden = !open; mobileButton?.setAttribute("aria-expanded", String(open)); mobileButton?.setAttribute("aria-label", open ? "بستن منو" : "باز کردن منو"); };
      mobileButton?.addEventListener("click", () => setMobileNav(mobileNav.hidden));
      mobileBackdrop?.addEventListener("click", () => setMobileNav(false));
      mobileNav?.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setMobileNav(false)));
      const mobileBrewToggle = mount.querySelector(".mobile-brew-toggle");
      const mobileBrewLinks = mount.querySelector(".mobile-brew-links");
      mobileBrewToggle?.addEventListener("click", () => { mobileBrewLinks.hidden = !mobileBrewLinks.hidden; mobileBrewToggle.setAttribute("aria-expanded", String(!mobileBrewLinks.hidden)); });
      mount.addEventListener("keydown", (event) => { if (event.key === "Escape") { setMobileNav(false); if (accountMenu) { accountMenu.hidden = true; accountButton?.setAttribute("aria-expanded", "false"); } if (form) { form.hidden = true; button?.setAttribute("aria-expanded", "false"); } } });
      const updateScrollState = () => mount.querySelector(".site-header")?.classList.toggle("is-scrolled", window.scrollY > 8);
      updateScrollState();
      window.addEventListener("scroll", updateScrollState, { passive: true });
      const currentPath = location.pathname.split("/").pop() || "index.html";
      mount.querySelectorAll(".main-nav > a").forEach((link) => { if (link.getAttribute("href")?.endsWith(currentPath)) { link.classList.add("is-active"); link.setAttribute("aria-current", "page"); } });
    })
    .catch((error) => console.error("Unable to load the shared header.", error));
})();
