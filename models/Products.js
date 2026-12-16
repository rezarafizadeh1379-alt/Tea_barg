import { productPriceMarkup } from "../js/priceDisplay.js";

class Products {
  constructor(parent, onAddToCart = null) {
    this.parent = parent;

    this.onAddToCart = onAddToCart;
  }

  setProducts(products = []) {
    this.parent.innerHTML = "";

    if (!products.length) {
      this.parent.innerHTML = `
      <p class="no-products">
        No products found.
      </p>
    `;
      return;
    }

    products.forEach((product) => {
      this.createCard(product);
    });
  }

  createCard(data) {
    const card = document.createElement("article");

    card.className = "product-card";
    card.tabIndex = 0;
    card.setAttribute("role", "link");
    card.setAttribute("aria-label", `مشاهده ${data.name || "محصول"}`);
    const openDetails = () => {
      if (data.slug)
        window.location.href = `./product.html?slug=${encodeURIComponent(data.slug)}`;
    };
    card.addEventListener("click", (event) => {
      if (!event.target.closest("button")) openDetails();
    });
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter") openDetails();
    });

    const image = document.createElement("img");

    image.className = "product-card-image";

    image.src = data.image_url || data.imageUrl || data.image || "";

    image.alt = data.name || "";

    const info = document.createElement("div");

    info.className = "product-card-info";

    const productName = document.createElement("h3");

    productName.className = "product-card-name";

    productName.textContent = data.name || "";

    const bottom = document.createElement("div");

    bottom.className = "product-card-bottom";

    const price = document.createElement("span");

    price.className = "product-card-price";

    price.innerHTML = productPriceMarkup(data);

    const button = document.createElement("button");

    button.type = "button";

    button.className = "product-add-button";

    button.textContent = "+";

    button.addEventListener("click", () => {
      if (typeof this.onAddToCart === "function") {
        this.onAddToCart(data);
      }
    });

    bottom.append(price, button);

    info.append(productName, bottom);

    card.append(image, info);

    this.parent.appendChild(card);
  }
}

export default Products;
