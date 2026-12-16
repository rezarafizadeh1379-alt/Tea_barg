import { supabaseHttp } from "../utils/supabaseHttp.js";
import { env } from "../config/env.js";

export async function requireUser(req, res, next) {
  const token = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) return res.status(401).json({ success: false, message: "برای ادامه وارد حساب کاربری شوید." });
  try {
    const result = await supabaseHttp("/auth/v1/user", { token, apiKey: env.supabaseAnonKey });
    if (result.status !== 200 || !result.data?.id) {
      return res.status(401).json({ success: false, message: "نشست ورود معتبر نیست؛ دوباره وارد شوید." });
    }
    req.user = result.data;
    req.accessToken = token;
    next();
  } catch (error) {
    next(error);
  }
}
