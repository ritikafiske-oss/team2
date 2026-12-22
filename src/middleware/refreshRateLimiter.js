const rateLimit = require("express-rate-limit");
const logger = require("../config/logger");

require("dotenv").config();

const windowMs = Number(
  process.env.REFRESH_RATE_LIMIT_WINDOW_MS || 900000
);

const maxRequests = Number(
  process.env.REFRESH_RATE_LIMIT_MAX || 30
);

// Validate environment configuration

if (!Number.isSafeInteger(windowMs) || windowMs <= 0) {
  throw new Error("Invalid refresh rate limit window");
}

if (!Number.isSafeInteger(maxRequests) || maxRequests <= 0) {
  throw new Error("Invalid refresh rate limit maximum");
}

// ==========================================
// REFRESH TOKEN RATE LIMITER
// ==========================================

const refreshRateLimiter = rateLimit({

  windowMs: windowMs,

  max: maxRequests,

  standardHeaders: true,

  legacyHeaders: false,

  handler: (req, res) => {

    logger.warn("Refresh token rate limit exceeded", {
      category: "auth",
      requestId: req.requestId,
      action: "REFRESH_RATE_LIMIT",
      endpoint: "/api/v1/auth/refresh",
      method: req.method,
      statusCode: 429,
      reason: "Too many refresh token requests"
    });

    return res.status(429).json({
      success: false,
      message: "Too many refresh requests. Please try again later.",
      code: "RATE_LIMIT_EXCEEDED"
    });

  }

});

module.exports = refreshRateLimiter;