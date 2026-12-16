function toNumber(value) {
  return value === null || value === undefined ? null : Number(value);
}

export function mapProductList(product) {
  if (!product) return null;

  const linkedCategories = (product.product_categories ?? [])
    .map((link) => link.category)
    .filter(Boolean);
  const categories = linkedCategories.length
    ? linkedCategories
    : product.category ? [product.category] : [];
  const uniqueCategories = [...new Map(categories.map((category) => [category.id, {
    id: category.id,
    name: category.name,
    slug: category.slug,
  }])).values()];

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    shortDescription: product.short_description ?? null,
    price: toNumber(product.price),
    originalPrice: toNumber(product.original_price),
    weight: product.weight ?? null,
    categoryId: uniqueCategories[0]?.id ?? product.category_id ?? null,
    categoryIds: uniqueCategories.map((category) => category.id),
    categories: uniqueCategories,
    stock: product.stock,
    imageUrl: product.image_url ?? null,
    featured: product.featured,
    category: uniqueCategories[0] ?? null,
  };
}

export function mapProductDetail(product) {
  if (!product) return null;

  return {
    ...mapProductList(product),
    description: product.description ?? null,
    specifications: product.specifications ?? {},
    active: product.active,
    createdAt: product.created_at,
    updatedAt: product.updated_at,
  };
}
