const FeaturePermission =
  require("../models/FeaturePermission");
const Analytics = require("../models/Analytics");
const Url = require("../models/Url");
const logger = require("../config/logger");

// ==========================================
// COMMON AUTHENTICATION CHECK
// ==========================================

const isAuthenticated = (req) => {

  return Boolean(
    req.user &&
    req.apiKeyId &&
    req.authType === "api_key"
  );
};

// ==========================================
// 1. GET INDIVIDUAL URL ANALYTICS
// ==========================================

const getUrlAnalytics = async (req, res) => {

  try {

    if (!isAuthenticated(req)) {

      return res.status(401).json({
        success: false,
        message: "API key authentication is required"
      });
    }

    const { shortCode } = req.params;

    if (!/^[a-zA-Z0-9_-]{1,10}$/.test(shortCode)) {

      return res.status(400).json({
        success: false,
        message: "Invalid short code"
      });
    }

    // Check ownership
    const url = await Url.findAuthorizedByShortCode(
      shortCode,
      req.user
    );

    if (!url) {

      return res.status(404).json({
        success: false,
        message: "URL not found"
      });
    }

    // Retrieve analytics
    const analytics = await Analytics.getUrlAnalytics(
      url.id,
      req.user
    );

    const baseUrl = (
      process.env.BASE_URL ||
      "http://localhost:3000"
    ).replace(/\/+$/, "");

    logger.info("URL analytics retrieved successfully", {
      category: "application",
      action: "URL_ANALYTICS_VIEW",
      userId: req.user.id,
      username: req.user.username,
      requestId: req.requestId,
      statusCode: 200
    });

    res.set("Cache-Control", "private, no-store");

    return res.status(200).json({
      success: true,
      message: "URL analytics retrieved successfully",

      data: {

        url: {
          id: url.id,
          original_url: url.original_url,
          short_code: url.short_code,
          short_url: `${baseUrl}/${url.short_code}`,
          title: url.title,
          click_count: url.click_count,
          is_active: Boolean(url.is_active),
          created_at: url.created_at
        },

        analytics
      }
    });

  } catch (error) {

    logger.error("URL analytics retrieval failed", {
      category: "error",
      action: "URL_ANALYTICS_ERROR",
      userId: req.user?.id,
      requestId: req.requestId,
      errorType: error.name,
      errorCode: error.code,
      statusCode: 500
    });

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
};

// ==========================================
// 2. GET DASHBOARD STATISTICS
// ==========================================

const getDashboardStatistics = async (req, res) => {

  try {

    if (!isAuthenticated(req)) {

      return res.status(401).json({
        success: false,
        message: "API key authentication is required"
      });
    }

    const statistics =
      await Analytics.getDashboardStatistics(
        req.user
      );

    // Check QR code viewing permission
const canViewQR =
  req.user.role === "superadmin" ||

  await FeaturePermission.hasPermission(
    req.user.id,
    "qr_codes",
    "can_view"
  );

// Hide QR statistics from unauthorized users
if (!canViewQR) {

  delete statistics.summary.total_qr_codes;

}

    logger.info("Dashboard statistics retrieved", {
      category: "application",
      action: "DASHBOARD_VIEW",
      userId: req.user.id,
      username: req.user.username,
      requestId: req.requestId,
      statusCode: 200
    });

    res.set("Cache-Control", "private, no-store");

    return res.status(200).json({
      success: true,
      message: "Dashboard statistics retrieved successfully",

      data: {

        scope: req.user.role === "superadmin"
          ? "system"
          : "personal",

        ...statistics
      }
    });

  } catch (error) {

    logger.error("Dashboard statistics retrieval failed", {
      category: "error",
      action: "DASHBOARD_ERROR",
      userId: req.user?.id,
      requestId: req.requestId,
      errorType: error.name,
      errorCode: error.code,
      statusCode: 500
    });

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
};

// ==========================================
// EXPORT CONTROLLERS
// ==========================================

module.exports = {
  getUrlAnalytics,
  getDashboardStatistics
};