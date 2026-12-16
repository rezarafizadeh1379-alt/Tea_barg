document.querySelectorAll(".nav-dropdown").forEach((dropdown) => {
  const toggle = dropdown.querySelector(".nav-dropdown-toggle");
  const menu = dropdown.querySelector(".nav-dropdown-menu");
  if (!toggle || !menu) return;
  let openTimer;
  let closeTimer;

  const setOpen = (open) => {
    menu.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
  };

  dropdown.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "mouse") return;
    clearTimeout(closeTimer);
    openTimer = setTimeout(() => setOpen(true), 500);
  });
  dropdown.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "mouse") return;
    clearTimeout(openTimer);
    closeTimer = setTimeout(() => setOpen(false), 150);
  });
  toggle.addEventListener("click", (event) => {
    event.preventDefault();
    clearTimeout(openTimer);
    setOpen(menu.hidden);
  });
  document.addEventListener("click", (event) => {
    if (!dropdown.contains(event.target)) setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });
});
