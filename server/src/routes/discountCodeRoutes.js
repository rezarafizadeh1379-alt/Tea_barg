import { Router } from "express";
import { postValidateDiscountCode } from "../controllers/discountCodeController.js";

const router = Router();
router.post("/validate", postValidateDiscountCode);

export default router;
