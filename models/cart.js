class Cart {
  constructor() {
    this.cart = [];

    this.cartNode = document.getElementById("cart-items");
    this.cartBox = document.getElementById("cart");
    this.totalItemsNode = document.getElementById("total-items");
    this.totalPriceNode = document.getElementById("total-price");
    this.closeCartButton = document.getElementById("close-cart");
    this.cartCountNode = document.querySelector(".cart-count");

    // Cart header button
    this.cartButton = document.querySelector(".cart-btn");

    this.cartNode.addEventListener("click", this);

    this.closeCartButton.addEventListener("click", () => {
      this.closeCart();
    });

    this.cartButton.addEventListener("click", () => {
      window.location.href = "./cart.html";
    });

    this.loadCart();
  }

  handleEvent(event) {
    const element = event.target;

    if (element.classList.contains("add-item")) {
      this.increaseQuantity(Number(element.dataset.id));
    }

    if (element.classList.contains("remove-item")) {
      this.decreaseQuantity(Number(element.dataset.id));
    }
  }

  addProduct(product) {
    const existingProduct = this.cart.find((item) => {
      return item.id === product.id;
    });

    if (existingProduct) {
      existingProduct.quantity++;
    } else {
      this.cart.push({
        ...product,
        quantity: 1,
      });
    }

    this.saveCart();
    this.render();
  }

  increaseQuantity(id) {
    const product = this.cart.find((item) => {
      return item.id === id;
    });

    if (!product) return;

    product.quantity++;

    this.saveCart();
    this.render();
  }

  decreaseQuantity(id) {
    const product = this.cart.find((item) => {
      return item.id === id;
    });

    if (!product) return;

    product.quantity--;

    if (product.quantity === 0) {
      this.cart = this.cart.filter((item) => {
        return item.id !== id;
      });
    }

    this.saveCart();
    this.render();
  }

  saveCart() {
    localStorage.setItem("shopping-cart", JSON.stringify(this.cart));
  }

  loadCart() {
    const savedCart = localStorage.getItem("shopping-cart");

    if (!savedCart) {
      this.updateCartBadge();
      return;
    }

    try {
      this.cart = JSON.parse(savedCart);
    } catch (error) {
      this.cart = [];
      localStorage.removeItem("shopping-cart");
    }

    this.render(false);
  }

  updateCartBadge() {
    const totalItems = this.cart.reduce((total, product) => {
      return total + product.quantity;
    }, 0);

    this.cartCountNode.innerText = totalItems;
  }

  render(openCart = true) {
    this.cartNode.innerHTML = "";

    let totalItems = 0;
    let totalPrice = 0;

    this.cart.forEach((product) => {
      const item = document.createElement("div");

      item.className = "cart-item";

      item.innerHTML = `
        <img
          src="${product.image}"
          alt="${product.alt}"
        >

        <div class="cart-item-info">
          <span class="cart-item-name">
            ${product.name}
          </span>

          <span class="cart-item-price">
            $ ${product.price * product.quantity}
          </span>
        </div>

        <div class="quantity">
          <button
            class="remove-item"
            data-id="${product.id}"
          >
            −
          </button>

          <span class="quantity-number">
            ${product.quantity}
          </span>

          <button
            class="add-item"
            data-id="${product.id}"
          >
            +
          </button>
        </div>
      `;

      this.cartNode.append(item);

      totalItems += product.quantity;
      totalPrice += product.price * product.quantity;
    });

    this.totalItemsNode.innerText = totalItems;
    this.totalPriceNode.innerText = totalPrice;

    this.updateCartBadge();

    if (openCart) {
      this.openCart();
    }
  }

  openCart() {
    this.cartBox.classList.add("active");
  }

  closeCart() {
    this.cartBox.classList.remove("active");
  }
}

export default Cart;
