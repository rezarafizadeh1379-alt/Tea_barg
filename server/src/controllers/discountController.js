import { getPublicDiscountCampaign } from "../services/adminDiscountService.js";

export async function getActiveDiscount(req, res, next) {
  try {
    res.json({ success: true, ...((await getPublicDiscountCampaign()) || { campaign: null, products: [] }) });
  } catch (error) {
    next(error);
  }
}
