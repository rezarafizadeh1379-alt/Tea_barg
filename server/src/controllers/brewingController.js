import { getBrewingProfile, getBrewingProfiles, saveBrewingProfile } from "../services/brewingService.js";

export async function listBrewing(req, res, next) {
  try { res.json({ success: true, products: await getBrewingProfiles() }); } catch (error) { next(error); }
}
export async function getAdminBrewing(req, res, next) {
  try { res.json({ success: true, profile: await getBrewingProfile(req.params.id) }); } catch (error) { next(error); }
}
export async function putAdminBrewing(req, res, next) {
  try { res.json({ success: true, profile: await saveBrewingProfile(req.params.id, req.body) }); }
  catch (error) { if (error.message?.includes("invalid") || error.message?.includes("must") || error.message?.includes("حداکثر") || error.message?.includes("اختصاص")) return res.status(400).json({ success: false, message: error.message }); next(error); }
}
