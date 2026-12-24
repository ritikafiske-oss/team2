const QRReport = require("../models/QRReport");
const logger = require("../config/logger");

// ==========================================
// COMMON AUTHENTICATION CHECK
// ==========================================

const isAuthenticated = (req, res) => {

  if (
    !req.user ||
    !req.apiKeyId ||
    req.authType !== "api_key"
  ) {

    res.status(401).json({
      success: false,
      message: "API key authentication is required"
    });

    return false;
  }

  return true;
};

// ==========================================
// COMMON ERROR HANDLER
// ==========================================

const handleError = (req, res, error, action) => {

  logger.error("QR report operation failed", {
    category: "error",
    action,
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
};

// ==========================================
// 1. GET SINGLE SHORTLINK QR REPORT
// ==========================================

const getShortlinkQRReport = async (req, res) => {

  try {

    if (!isAuthenticated(req, res)) return;

    const { shortCode } = req.params;

    // Validate short code
    if (
      typeof shortCode !== "string" ||
      !/^[a-zA-Z0-9_-]{1,10}$/.test(shortCode)
    ) {

      return res.status(400).json({
        success: false,
        message: "Invalid short code"
      });
    }

    // Retrieve authorized QR report
    const report = await QRReport.getShortlinkQRReport(
      shortCode,
      req.user
    );

    // URL does not exist or belongs to another user
    if (!report) {

      return res.status(404).json({
        success: false,
        message: "URL not found"
      });
    }

    logger.info("Shortlink QR report retrieved", {
      category: "application",
      action: "SHORTLINK_QR_REPORT",
      userId: req.user.id,
      requestId: req.requestId,
      statusCode: 200
    });

    res.set("Cache-Control", "private, no-store");

    return res.status(200).json({
      success: true,
      message: "Shortlink QR report retrieved successfully",
      data: report
    });

  } catch (error) {

    return handleError(
      req,
      res,
      error,
      "SHORTLINK_QR_REPORT_ERROR"
    );
  }
};

// ==========================================
// 2. GET ALL SHORTLINK QR REPORT
// ==========================================

const getAllShortlinkQRReport = async (req, res) => {

  try {

    if (!isAuthenticated(req, res)) return;

    // Retrieve all authorized shortlink QR reports
    const report = await QRReport.getAllShortlinkQRReport(
      req.user
    );

    logger.info("All shortlink QR report retrieved", {
      category: "application",
      action: "ALL_SHORTLINK_QR_REPORT",
      userId: req.user.id,
      requestId: req.requestId,
      statusCode: 200
    });

    res.set("Cache-Control", "private, no-store");

    return res.status(200).json({
      success: true,
      message: "All shortlink QR report retrieved successfully",
      data: report
    });

  } catch (error) {

    return handleError(
      req,
      res,
      error,
      "ALL_SHORTLINK_QR_REPORT_ERROR"
    );
  }
};

// ==========================================
// EXPORT CONTROLLERS
// ==========================================

module.exports = {
  getShortlinkQRReport,
  getAllShortlinkQRReport
};