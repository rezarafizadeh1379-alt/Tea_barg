import { Router } from "express";

import {
  getSingleProduct,
  getStats,
  listCategories,
  listProducts,
} from "../controllers/productController.js";

const router = Router();

router.get("/stats", getStats);
router.get("/categories", listCategories);
router.get("/", listProducts);
router.get("/:slug", getSingleProduct);

export default router;
