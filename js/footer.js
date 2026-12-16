/* Loads the shared footer into any element marked with [data-site-footer]. */
(() => {
  const mount = document.querySelector("[data-site-footer]");
  if (!mount) return;

  const scriptUrl =
    document.currentScript?.src ||
    new URL("./js/footer.js", window.location.href).href;
  const footerUrl = new URL("../footer.html", scriptUrl);

  fetch(footerUrl)
    .then((response) => {
      if (!response.ok)
        throw new Error(`Footer request failed: ${response.status}`);
      return response.text();
    })
    .then((html) => {
      mount.innerHTML = html;
      const year = mount.querySelector("[data-footer-year]");
      if (year)
        year.textContent = new Intl.DateTimeFormat("fa-IR", {
          year: "numeric",
        }).format(new Date());

      const backToTop = mount.querySelector("[data-back-to-top]");
      backToTop?.addEventListener("click", (event) => {
        if (document.querySelector("#top")) {
          event.preventDefault();
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      });

      const form = mount.querySelector("[data-footer-form]");
      const message = mount.querySelector("[data-footer-message]");
      form?.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!form.reportValidity()) return;
        if (message)
          message.textContent = "ممنون از همراهی شما؛ ایمیلت ثبت شد.";
        form.reset();
      });
    })
    .catch((error) =>
      console.error("Unable to load the shared footer.", error),
    );
})();
