const nodeCrypto = require("crypto");

function createAuthRateLimiter(options = {}) {
  const windowMs = Number(options.windowMs) || 60 * 1000;
  const maxAttempts = Number(options.maxAttempts) || 8;
  const blockMs = Number(options.blockMs) || 5 * 60 * 1000;
  const buckets = new Map();

  function keyForRequest(req) {
    const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    const ip = forwarded || (req.socket && req.socket.remoteAddress) || "unknown";
    return nodeCrypto.createHash("sha256").update(ip).digest("hex").slice(0, 24);
  }

  function checkAndRecord(req, now = Date.now()) {
    const bucketKey = keyForRequest(req);
    let entry = buckets.get(bucketKey);

    if (!entry || now - entry.windowStart > windowMs) {
      entry = { windowStart: now, count: 0, blockedUntil: 0 };
    }

    if (entry.blockedUntil > now) {
      return {
        allowed: false,
        retryAfterSec: Math.ceil((entry.blockedUntil - now) / 1000),
        remaining: 0
      };
    }

    entry.count += 1;
    if (entry.count >= maxAttempts) {
      entry.blockedUntil = now + blockMs;
      buckets.set(bucketKey, entry);
      return {
        allowed: false,
        retryAfterSec: Math.ceil(blockMs / 1000),
        remaining: 0
      };
    }

    buckets.set(bucketKey, entry);
    return {
      allowed: true,
      retryAfterSec: 0,
      remaining: Math.max(0, maxAttempts - entry.count)
    };
  }

  function middleware(req, res, next) {
    const status = checkAndRecord(req);
    res.setHeader("X-RateLimit-Remaining", String(status.remaining));
    if (!status.allowed) {
      res.setHeader("Retry-After", String(status.retryAfterSec));
      return res.status(429).json({
        ok: false,
        error: "RATE_LIMIT_EXCEEDED",
        retryAfterSec: status.retryAfterSec
      });
    }
    return next();
  }

  return { checkAndRecord, middleware };
}

module.exports = { createAuthRateLimiter };
