const rateLimit = require("express-rate-limit");
const logger = require("../config/logger");

// ==========================================
// COMMON RATE LIMIT RESPONSE
// ==========================================

const limitHandler = (req, res) => {

  logger.warn("Rate limit exceeded", {

    category: "application",

    action: "RATE_LIMIT_EXCEEDED",

    userId: req.user?.id,

    requestId: req.requestId,

    statusCode: 429

  });

  return res.status(429).json({

    success: false,

    message: "Too many requests. Please try again later."

  });
};

// ==========================================
// PRE-AUTHENTICATION RATE LIMIT
// ==========================================

const preAuthRateLimiter = rateLimit({

  windowMs: 15 * 60 * 1000,

  max: 300,

  standardHeaders: true,

  legacyHeaders: false,

  handler: limitHandler

});

// ==========================================
// AUTHENTICATED API RATE LIMIT
// ==========================================

const apiRateLimiter = rateLimit({

  windowMs: Number(
    process.env.RATE_LIMIT_WINDOW_MS ||
    3600000
  ),

  max: Number(
    process.env.RATE_LIMIT_MAX_AUTHENTICATED ||
    100
  ),

  standardHeaders: true,

  legacyHeaders: false,

  // Rate limit per authenticated user
  keyGenerator: (req) => {

    return `user:${req.user.id}`;

  },

  // Super Admin is exempt from this user quota
  skip: (req) => {

    return req.user?.role === "superadmin";

  },

  handler: limitHandler

});

// ==========================================
// LOGIN RATE LIMIT
// ==========================================

const loginRateLimiter = rateLimit({

  windowMs: 15 * 60 * 1000,

  max: 10,

  standardHeaders: true,

  legacyHeaders: false,

  skipSuccessfulRequests: true,

  handler: limitHandler

});

// ==========================================
// PUBLIC REDIRECT RATE LIMIT
// ==========================================

const redirectRateLimiter = rateLimit({

  windowMs: Number(
    process.env.REDIRECT_RATE_LIMIT_WINDOW_MS ||
    60000
  ),

  max: Number(
    process.env.REDIRECT_RATE_LIMIT_MAX ||
    120
  ),

  standardHeaders: true,

  legacyHeaders: false,

  handler: limitHandler

});

// ==========================================
// API KEY MANAGEMENT RATE LIMIT
// ==========================================

const apiKeyManagementRateLimiter = rateLimit({

  windowMs: 15 * 60 * 1000,

  max: 5,

  standardHeaders: true,

  legacyHeaders: false,

  keyGenerator: (req) => {

    return `api-key-management:${req.user.id}`;

  },

  handler: limitHandler

});

module.exports = {
  preAuthRateLimiter,
  apiRateLimiter,
  loginRateLimiter,
  redirectRateLimiter,
  apiKeyManagementRateLimiter
};