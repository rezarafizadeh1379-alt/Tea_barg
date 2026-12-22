import { initCartPanel, renderCartContents } from "./cartPanel.js";

initCartPanel();

const readCart = () => {
  for (const key of ["cart", "shopping-cart"]) {
    try {
      const items = JSON.parse(localStorage.getItem(key) || "null");
      if (Array.isArray(items)) return items;
    } catch {
      // Ignore invalid legacy data and check the other supported cart key.
    }
  }
  return [];
};

const render = () => renderCartContents(readCart());
render();
window.addEventListener("cart:updated", (event) => {
  renderCartContents(Array.isArray(event.detail?.cart) ? event.detail.cart : readCart());
});
window.addEventListener("storage", render);
