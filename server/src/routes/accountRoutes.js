import { Router } from "express";
import { requireUser } from "../middleware/requireUser.js";
import { addUserAddress, createAccountOrder, deleteUserAddress, getAccountProfile, getOrderHistory, getUserAddresses, loginAccount, refreshAccountSession, registerAccount, saveAccountProfile, setDefaultUserAddress } from "../controllers/accountController.js";

const router = Router();
router.post("/register", registerAccount);
router.post("/login", loginAccount);
router.post("/refresh", refreshAccountSession);
router.get("/profile", requireUser, getAccountProfile);
router.put("/profile", requireUser, saveAccountProfile);
router.get("/addresses", requireUser, getUserAddresses);
router.post("/addresses", requireUser, addUserAddress);
router.patch("/addresses/:id/default", requireUser, setDefaultUserAddress);
router.delete("/addresses/:id", requireUser, deleteUserAddress);
router.get("/orders", requireUser, getOrderHistory);
router.post("/orders", requireUser, createAccountOrder);
export default router;
