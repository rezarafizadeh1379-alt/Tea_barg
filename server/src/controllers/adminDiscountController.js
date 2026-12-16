import {
  clearDiscountCampaign,
  deleteDiscountCampaignHistoryEntry,
  getDiscountCampaign,
  getDiscountCampaignHistory,
  saveDiscountCampaign,
} from "../services/adminDiscountService.js";

export async function getAdminDiscounts(req, res, next) {
  try {
    res.json({ success: true, campaign: await getDiscountCampaign() });
  } catch (error) {
    next(error);
  }
}

export async function getAdminDiscountCampaignHistory(req, res, next) {
  try {
    res.json({ success: true, history: await getDiscountCampaignHistory() });
  } catch (error) {
    next(error);
  }
}

export async function deleteAdminDiscountCampaignHistoryEntry(req, res, next) {
  try {
    res.json({ success: true, ...(await deleteDiscountCampaignHistoryEntry(req.params.id)) });
  } catch (error) {
    if (error.message === "Invalid campaign history id") {
      return res.status(400).json({ success: false, message: error.message });
    }
    next(error);
  }
}

export async function putAdminDiscounts(req, res, next) {
  try {
    res.json({ success: true, campaign: await saveDiscountCampaign(req.body) });
  } catch (error) {
    if (error.message?.includes("must be") || error.message?.includes("Select at least") || error.message?.includes("invalid") || error.message?.includes("do not exist")) {
      return res.status(400).json({ success: false, message: error.message });
    }
    next(error);
  }
}

export async function deleteAdminDiscounts(req, res, next) {
  try {
    await clearDiscountCampaign();
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
}
