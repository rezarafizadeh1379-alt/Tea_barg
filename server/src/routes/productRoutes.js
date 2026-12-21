import { Router } from "express";
import { listBrewing } from "../controllers/brewingController.js";

import {
  getSingleProduct,
  getStats,
  listCategories,
  listProducts,
} from "../controllers/productController.js";

const router = Router();

router.get("/stats", getStats);
router.get("/brewing-guide", listBrewing);
router.get("/categories", listCategories);
router.get("/", listProducts);
router.get("/:slug", getSingleProduct);

export default router;
