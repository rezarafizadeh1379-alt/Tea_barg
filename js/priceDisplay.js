export function productPriceMarkup(product, className = "") {
  const price = Number(product?.price) || 0;
  const originalPrice = Number(product?.originalPrice) || price;
  const showDiscount = product?.discountActive === true && originalPrice > price;
  const classes = className ? ` ${className}` : "";
  const current = `<span class="price-current">${price.toLocaleString("fa-IR")} \u062a\u0648\u0645\u0627\u0646</span>`;
  if (!showDiscount) return `<span class="price-display${classes}">${current}</span>`;
  return `<span class="price-display has-discount${classes}"><del class="price-original">${originalPrice.toLocaleString("fa-IR")} \u062a\u0648\u0645\u0627\u0646</del>${current}</span>`;
}
