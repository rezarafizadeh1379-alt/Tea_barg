const limits = new Map();
let cleanupTimer;

function cleanupExpired(now) {
  for (const [key, bucket] of limits) {
    if (bucket.resetAt <= now) limits.delete(key);
  }
  if (!limits.size && cleanupTimer) {
    clearInterval(cleanupTimer);
    cleanupTimer = undefined;
  }
}

export function rateLimit({ windowMs = 15 * 60 * 1000, max = 10, message = "تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید.", keyGenerator } = {}) {
  return (req, res, next) => {
    const now = Date.now();
    const identity = keyGenerator ? String(keyGenerator(req) || "unknown").trim().toLowerCase() : "ip";
    const key = `${req.path}:${req.ip || req.socket.remoteAddress || "unknown"}:${identity}`;
    let bucket = limits.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      limits.set(key, bucket);
      if (!cleanupTimer) {
        cleanupTimer = setInterval(() => cleanupExpired(Date.now()), windowMs);
        cleanupTimer.unref?.();
      }
    }
    bucket.count += 1;
    res.setHeader("RateLimit-Limit", String(max));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, max - bucket.count)));
    res.setHeader("RateLimit-Reset", String(Math.ceil(bucket.resetAt / 1000)));
    if (bucket.count > max) {
      res.setHeader("Retry-After", String(Math.ceil((bucket.resetAt - now) / 1000)));
      return res.status(429).json({ success: false, message });
    }
    next();
  };
}

export function resetRateLimitsForTests() {
  limits.clear();
  if (cleanupTimer) clearInterval(cleanupTimer);
  cleanupTimer = undefined;
}
