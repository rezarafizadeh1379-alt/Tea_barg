import {
  createDiscountCode,
  listDiscountCodes,
  removeDiscountCode,
  validateDiscountCode,
} from "../services/discountCodeService.js";

function isValidationError(error) {
  return error.message?.includes("must be") || error.message?.includes("invalid") ||
    error.message?.includes("Select at least") || error.message?.includes("do not exist") ||
    error.message?.includes("later than") || error.message?.includes("in the future") ||
    error.message?.includes("Choose a valid");
}

export async function getAdminDiscountCodes(req, res, next) {
  try {
    res.json({ success: true, discountCodes: await listDiscountCodes() });
  } catch (error) {
    next(error);
  }
}

export async function postAdminDiscountCode(req, res, next) {
  try {
    res.status(201).json({ success: true, discountCode: await createDiscountCode(req.body) });
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ success: false, message: "This coupon code already exists" });
    if (isValidationError(error)) return res.status(400).json({ success: false, message: error.message });
    next(error);
  }
}

export async function deleteAdminDiscountCode(req, res, next) {
  try {
    const deleted = await removeDiscountCode(req.params.id);
    if (!deleted) return res.status(404).json({ success: false, message: "Coupon code was not found" });
    res.json({ success: true });
  } catch (error) {
    if (isValidationError(error)) return res.status(400).json({ success: false, message: error.message });
    next(error);
  }
}

export async function postValidateDiscountCode(req, res, next) {
  try {
    const discountCode = await validateDiscountCode(req.body.code);
    if (!discountCode) return res.status(400).json({ success: false, message: "Coupon code is invalid or expired" });
    res.json({ success: true, discountCode });
  } catch (error) {
    if (isValidationError(error)) return res.status(400).json({ success: false, message: error.message });
    next(error);
  }
}
