const express = require("express");

const {
  loginRateLimiter,
  apiKeyManagementRateLimiter
} = require("../middleware/rateLimiter");

const {
  login,
  logout,
  refresh
} = require("../controllers/authController");

const {
  getMyApiKey,
  generateMyApiKey,
  rotateMyApiKey
} = require("../controllers/apiKeyController");


const {
  loginValidator
} = require("../middleware/validators");

const {
  authenticateJWT
} = require("../middleware/authMiddleware");

const refreshRateLimiter =
  require("../middleware/refreshRateLimiter");

const router = express.Router();

// ==========================================
// DISABLE PUBLIC REGISTRATION
// ==========================================

router.post("/register", (req, res) => {

  return res.status(403).json({
    success: false,
    message: "Public registration is disabled. Please contact the Superadmin."
  });

});

// ==========================================
// LOGIN
// ==========================================

router.post(
  "/login",
  loginRateLimiter,
  loginValidator,
  login
);

// ==========================================
// REFRESH ACCESS TOKEN
// ==========================================

router.post(
  "/refresh",
  refreshRateLimiter,
  refresh
);

// ==========================================
// LOGOUT
// ==========================================

router.post(
  "/logout",
  authenticateJWT,
  logout
);

// ==========================================
// GET AUTHENTICATED USER
// ==========================================

router.get("/me", authenticateJWT, (req, res) => {

  return res.status(200).json({
    success: true,
    message: "User is authenticated",
    data: {
      user: {
        id: req.user.id,
        username: req.user.username,
        email: req.user.email,
        role: req.user.role
      }
    }
  });

});

// ==========================================
// USER API KEY MANAGEMENT
// ==========================================

// Get current API key information
router.get(
  "/api-key",
  authenticateJWT,
  getMyApiKey
);

// Generate initial API key
router.post(
  "/api-key/generate",
  authenticateJWT,
  apiKeyManagementRateLimiter,
  generateMyApiKey
);

// Rotate existing API key
router.post(
  "/api-key/rotate",
  authenticateJWT,
  apiKeyManagementRateLimiter,
  rotateMyApiKey
);

module.exports = router;