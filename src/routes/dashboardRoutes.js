const express = require("express");

const {
  getDashboardStatistics
} = require("../controllers/analyticsController");

const {
  requireFeaturePermission
} = require("../middleware/authMiddleware");

const router = express.Router();

// ==========================================
// GET DASHBOARD STATISTICS
// ==========================================

router.get(
  "/",
  requireFeaturePermission(
    "shortlinks",
    "can_view"
  ),
  getDashboardStatistics
);

module.exports = router;