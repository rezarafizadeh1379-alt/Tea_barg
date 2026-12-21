import express from "express";

import { requireAdmin } from "../middleware/requireAdmin.js";

import { createAdminCategory, deleteAdminCategory, listAdminCategories, uploadAdminCategoryImage } from "../controllers/adminCategoryController.js";
import { getAdminStats } from "../controllers/adminStatsController.js";
import { uploadHeroBanner } from "../controllers/bannerController.js";
import { deleteAdminDiscounts, deleteAdminDiscountCampaignHistoryEntry, getAdminDiscounts, getAdminDiscountCampaignHistory, putAdminDiscounts } from "../controllers/adminDiscountController.js";
import { deleteAdminDiscountCode, getAdminDiscountCodes, postAdminDiscountCode } from "../controllers/discountCodeController.js";
import { getAdminBrewing, putAdminBrewing } from "../controllers/brewingController.js";

import {
  createAdminProduct,
  deleteAdminProduct,
  getAdminProduct,
  listAdminProducts,
  updateAdminProduct,
  uploadAdminProductImage,
} from "../controllers/adminProductController.js";

const router = express.Router();


/* =========================
   TEST ADMIN
========================= */

router.get("/test", requireAdmin, (req, res) => {
  res.json({
    success: true,
    message: "Admin authentication is working",
    user: {
      id: req.user.id,
      email: req.user.email,
    },
    admin: req.admin,
  });
});

/* =========================
   CATEGORIES
========================= */

router.get("/stats", requireAdmin, getAdminStats);
router.post("/banner/hero", requireAdmin, express.raw({ type: "image/*", limit: "10mb" }), uploadHeroBanner);
router.get("/categories", requireAdmin, listAdminCategories);
router.get("/discounts", requireAdmin, getAdminDiscounts);
router.get("/discount-campaign-history", requireAdmin, getAdminDiscountCampaignHistory);
router.delete("/discount-campaign-history/:id", requireAdmin, deleteAdminDiscountCampaignHistoryEntry);
router.put("/discounts", requireAdmin, putAdminDiscounts);
router.delete("/discounts", requireAdmin, deleteAdminDiscounts);
router.get("/discount-codes", requireAdmin, getAdminDiscountCodes);
router.post("/discount-codes", requireAdmin, postAdminDiscountCode);
router.delete("/discount-codes/:id", requireAdmin, deleteAdminDiscountCode);
router.post("/categories", requireAdmin, createAdminCategory);
router.post("/categories/:id/image", requireAdmin, express.raw({ type: "image/*", limit: "10mb" }), uploadAdminCategoryImage);
router.delete("/categories/:id", requireAdmin, deleteAdminCategory);

/* =========================
   PRODUCTS
========================= */

router.get("/products", requireAdmin, listAdminProducts);
router.get("/products/:id/brewing-profile", requireAdmin, getAdminBrewing);
router.put("/products/:id/brewing-profile", requireAdmin, putAdminBrewing);
router.post(
  "/products/image",
  requireAdmin,
  express.raw({ type: "image/*", limit: "5mb" }),
  uploadAdminProductImage,
);

router.get("/products/:id", requireAdmin, getAdminProduct);

router.post("/products", requireAdmin, createAdminProduct);

router.patch("/products/:id", requireAdmin, updateAdminProduct);

// POST variant for product editing
router.post("/products/:id/update", requireAdmin, updateAdminProduct);

router.delete("/products/:id", requireAdmin, deleteAdminProduct);

export default router;
