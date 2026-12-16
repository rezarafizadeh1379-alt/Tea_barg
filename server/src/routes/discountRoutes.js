import { Router } from "express";
import { getActiveDiscount } from "../controllers/discountController.js";

const router = Router();
router.get("/active", getActiveDiscount);

export default router;
