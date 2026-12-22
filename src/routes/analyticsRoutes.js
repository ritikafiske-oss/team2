const express = require("express");

const {
  getUrlAnalytics
} = require("../controllers/analyticsController");

const {
  requireFeaturePermission
} = require("../middleware/authMiddleware");

const router = express.Router();

// ==========================================
// GET INDIVIDUAL URL ANALYTICS
// ==========================================

router.get(
  "/:shortCode/analytics",
  requireFeaturePermission(
    "shortlinks",
    "can_view"
  ),
  getUrlAnalytics
);

module.exports = router;