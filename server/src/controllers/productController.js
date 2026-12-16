import {
  getCategories,
  getProductDetails,
  getProductStats,
  getProducts,
} from "../services/productService.js";

export async function listProducts(req, res, next) {
  try {
    const result = await getProducts(req.query);

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getSingleProduct(req, res, next) {
  try {
    const result = await getProductDetails(req.params.slug);

    if (!result) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
}

export async function listCategories(req, res, next) {
  try {
    const categories = await getCategories();

    res.json({
      success: true,
      categories,
    });
  } catch (error) {
    next(error);
  }
}

export async function getStats(req, res, next) {
  try {
    const stats = await getProductStats();

    res.json({
      success: true,
      stats,
    });
  } catch (error) {
    next(error);
  }
}
