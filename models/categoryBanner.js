class CategoryBanner {
  constructor(parent, categories) {
    this.parent = parent;
    this.categories = categories;
  }

  showBanners() {
    this.parent.innerHTML = "";

    this.categories.forEach((category) => {
      this.createBanner(category);
    });
  }

  createBanner(data) {
    const link = document.createElement("a");
    const img = document.createElement("img");
    const title = document.createElement("h3");

    link.className = "category-banner";
    link.href = data.link;

    img.src = data.image;
    img.alt = data.name;

    title.innerText = data.name;

    link.append(img, title);

    this.parent.append(link);
  }
}

export default CategoryBanner;