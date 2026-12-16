import express from "express";
import { getHeroBanner } from "../controllers/bannerController.js";
const router = express.Router();
router.get("/hero", getHeroBanner);
export default router;
