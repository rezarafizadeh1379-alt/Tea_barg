(() => {
  console.log("ACCOUNT MENU JS LOADED");
  const mount = document.querySelector("[data-site-header]");
  if (!mount) {
    console.error("ACCOUNT MENU MOUNT NOT FOUND: [data-site-header]");
    return;
  }
  const scriptUrl = document.currentScript?.src || new URL("./js/siteHeader.js", location.href).href;
  fetch(new URL("../header.html", scriptUrl))
    .then((response) => { if (!response.ok) throw new Error(`Header request failed: ${response.status}`); return response.text(); })
    .then(async (html) => {
      mount.innerHTML = html;
      const supabaseClientUrl = new URL("./admin/adminSupabase.js", scriptUrl);
      console.log("ACCOUNT MENU SUPABASE CLIENT URL:", supabaseClientUrl.href);
      const { default: supabase } = await import(supabaseClientUrl.href);
      const badge = mount.querySelector(".cart-count");
      const refreshCartBadge = (items) => { const cartItems = Array.isArray(items) ? items : []; const quantity = cartItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0); if (badge) badge.textContent = quantity.toLocaleString("fa-IR"); };
      const storedCart = JSON.parse(localStorage.getItem("cart") || localStorage.getItem("shopping-cart") || "[]");
      refreshCartBadge(storedCart);
      window.addEventListener("cart:updated", (event) => refreshCartBadge(event.detail?.cart));
      window.addEventListener("storage", (event) => { if (!event.key || event.key === "cart" || event.key === "shopping-cart") { try { refreshCartBadge(JSON.parse(localStorage.getItem("cart") || localStorage.getItem("shopping-cart") || "[]")); } catch { refreshCartBadge([]); } } });
      document.dispatchEvent(new Event("site-header:loaded"));
      const dropdown = mount.querySelector(".nav-dropdown");
      const toggle = dropdown?.querySelector(".nav-dropdown-toggle");
      const menu = dropdown?.querySelector(".nav-dropdown-menu");
      toggle?.addEventListener("click", (event) => { event.preventDefault(); menu.hidden = !menu.hidden; toggle.setAttribute("aria-expanded", String(!menu.hidden)); });
      document.addEventListener("click", (event) => { if (dropdown && !dropdown.contains(event.target)) { menu.hidden = true; toggle?.setAttribute("aria-expanded", "false"); } });
      const accountButton = mount.querySelector(".account-btn");
      const accountMenuElement = mount.querySelector("#account-dropdown");
      console.log("ACCOUNT MENU ELEMENT:", accountMenuElement);
      const accountMenu = accountMenuElement;
      if (!accountMenuElement) throw new Error('Account dropdown #account-dropdown was not found in fetched header.html');
      const renderAccountMenu = (currentSession) => {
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
