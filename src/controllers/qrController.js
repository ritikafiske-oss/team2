const {
  generateQRCode,
  deleteQRFile,
  QR_DIRECTORY
} = require("../utils/qrGenerator");

const Url = require("../models/Url");
const logger = require("../config/logger");
const path = require("path");
const fs = require("fs").promises;

// ==========================================
// COMMON HELPER FUNCTIONS
// ==========================================

// Retrieve authorized shortlink
const getAuthorizedUrl = async (req, res) => {

  if (
    !req.user ||
    !req.apiKeyId ||
    req.authType !== "api_key"
  ) {
    res.status(401).json({
      success: false,
      message: "API key authentication is required"
    });

    return null;
  }

  const { shortCode } = req.params;

  if (!/^[a-zA-Z0-9_-]{1,10}$/.test(shortCode)) {

    res.status(400).json({
      success: false,
      message: "Invalid short code"
    });

    return null;
  }

  const url = await Url.findAuthorizedByShortCode(
    shortCode,
    req.user
  );

  if (!url) {

    res.status(404).json({
      success: false,
      message: "URL not found"
    });

    return null;
  }

  return url;
};

// Validate stored QR filename
const getQRFilePath = (fileName) => {

  if (
    typeof fileName !== "string" ||
    !/^[a-zA-Z0-9_-]+\.png$/.test(fileName)
  ) {
    throw new Error("Invalid QR filename");
  }

  return path.join(QR_DIRECTORY, fileName);
};

// Log successful QR operation
const logSuccess = (req, action, statusCode) => {

  logger.info("QR operation successful", {
    category: "application",
    action,
    userId: req.user.id,
    username: req.user.username,
    requestId: req.requestId,
    statusCode
  });
};

// Handle QR operation errors
const handleError = (req, res, error, action) => {

  logger.error("QR operation failed", {
    category: "error",
    action,
    userId: req.user?.id,
    requestId: req.requestId,
    errorType: error.name,
    errorCode: error.code,
    statusCode: 500
  });

  if (!res.headersSent) {

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
};

// Format QR response with scan tracking URL
const formatQRResponse = (url, qr) => {

  const baseUrl = (
    process.env.BASE_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");

  return {
    short_code: url.short_code,

    short_url:
      qr.shortUrl,

    qr_tracking_url:
      qr.qrTrackingUrl,

    qr_code_url:
      `${baseUrl}/api/v1/urls/${url.short_code}/qr`,

    download_url:
      `${baseUrl}/api/v1/urls/${url.short_code}/qr/download`
  };
};

// ==========================================
// RECOVER FAILED QR GENERATION
// ==========================================

const recoverQRFile = async (fileName) => {

  if (!fileName) return;

  try {

    const isReferenced =
      await Url.isQRFileReferenced(fileName);

    // Delete only if no database record uses it
    if (!isReferenced) {

      await deleteQRFile(fileName);

    }

  } catch (error) {

    logger.error("QR recovery failed", {
      category: "error",
      action: "QR_RECOVERY_ERROR",
      errorType: error.name,
      errorCode: error.code
    });
  }
};

// ==========================================
// 1. GENERATE QR CODE
// ==========================================

const generateQR = async (req, res) => {

  let generatedFileName = null;

  try {

    const url = await getAuthorizedUrl(req, res);

    if (!url) return;

    // Prevent duplicate QR generation
    if (url.qr_code_path) {

      return res.status(409).json({
        success: false,
        message: "QR code already exists"
      });
    }

    // Generate physical PNG with QR tracking URL
    const qr = await generateQRCode(url.short_code);

    generatedFileName = qr.fileName;

    // Save filename in database
    const affectedRows = await Url.saveQRCode(
      url.short_code,
      req.user,
      qr.fileName
    );

    if (!affectedRows) {

      await deleteQRFile(qr.fileName);

      return res.status(409).json({
        success: false,
        message: "URL or QR code state has changed"
      });
    }

    logSuccess(req, "QR_CREATE", 201);

    return res.status(201).json({
      success: true,
      message: "QR code generated successfully",
      data: formatQRResponse(url, qr)
    });

  } catch (error) {

    await recoverQRFile(generatedFileName);

    return handleError(
      req,
      res,
      error,
      "QR_CREATE_ERROR"
    );
  }
};

// ==========================================
// 2. VIEW QR CODE
// ==========================================

const viewQR = async (req, res) => {

  try {

    const url = await getAuthorizedUrl(req, res);

    if (!url) return;

    if (!url.qr_code_path) {

      return res.status(404).json({
        success: false,
        message: "QR code not found"
      });
    }

    const filePath = getQRFilePath(url.qr_code_path);

    const image = await fs.readFile(filePath);

    logSuccess(req, "QR_VIEW", 200);

    res.set("Cache-Control", "private, no-store");
    res.type("png");

    return res.status(200).send(image);

  } catch (error) {

    if (error.code === "ENOENT") {

      return res.status(404).json({
        success: false,
        message: "QR code image not found"
      });
    }

    return handleError(
      req,
      res,
      error,
      "QR_VIEW_ERROR"
    );
  }
};

// ==========================================
// 3. DOWNLOAD QR CODE
// ==========================================

const downloadQR = async (req, res) => {

  try {

    const url = await getAuthorizedUrl(req, res);

    if (!url) return;

    if (!url.qr_code_path) {

      return res.status(404).json({
        success: false,
        message: "QR code not found"
      });
    }

    const filePath = getQRFilePath(url.qr_code_path);

    const image = await fs.readFile(filePath);

    logSuccess(req, "QR_DOWNLOAD", 200);

    res.set("Cache-Control", "private, no-store");

    res.attachment(`${url.short_code}-qr.png`);

    return res.status(200).send(image);

  } catch (error) {

    if (error.code === "ENOENT") {

      return res.status(404).json({
        success: false,
        message: "QR code image not found"
      });
    }

    return handleError(
      req,
      res,
      error,
      "QR_DOWNLOAD_ERROR"
    );
  }
};

// ==========================================
// 4. REGENERATE QR CODE
// ==========================================

const regenerateQR = async (req, res) => {

  let generatedFileName = null;

  try {

    const url = await getAuthorizedUrl(req, res);

    if (!url) return;

    if (!url.qr_code_path) {

      return res.status(404).json({
        success: false,
        message: "QR code not found. Generate it first."
      });
    }

    const oldFileName = url.qr_code_path;

    // Generate replacement QR with tracking URL
    const qr = await generateQRCode(url.short_code);

    generatedFileName = qr.fileName;

    // Update database reference
    const affectedRows = await Url.replaceQRCode(
      url.short_code,
      req.user,
      oldFileName,
      qr.fileName
    );

    if (!affectedRows) {

      await deleteQRFile(qr.fileName);

      return res.status(409).json({
        success: false,
        message: "URL or QR code state has changed"
      });
    }

    // Delete previous image after successful update
    await deleteQRFile(oldFileName);

    logSuccess(req, "QR_UPDATE", 200);

    return res.status(200).json({
      success: true,
      message: "QR code regenerated successfully",
      data: formatQRResponse(url, qr)
    });

  } catch (error) {

    await recoverQRFile(generatedFileName);

    return handleError(
      req,
      res,
      error,
      "QR_UPDATE_ERROR"
    );
  }
};

// ==========================================
// 5. DELETE QR CODE
// ==========================================

const deleteQR = async (req, res) => {

  try {

    const url = await getAuthorizedUrl(req, res);

    if (!url) return;

    if (!url.qr_code_path) {

      return res.status(404).json({
        success: false,
        message: "QR code not found"
      });
    }

    // Remove database reference
    const affectedRows = await Url.removeQRCode(
      url.short_code,
      req.user,
      url.qr_code_path
    );

    if (!affectedRows) {

      return res.status(409).json({
        success: false,
        message: "URL or QR code state has changed"
      });
    }

    // Remove physical PNG image
    await deleteQRFile(url.qr_code_path);

    logSuccess(req, "QR_DELETE", 200);

    return res.status(200).json({
      success: true,
      message: "QR code deleted successfully"
    });

  } catch (error) {

    return handleError(
      req,
      res,
      error,
      "QR_DELETE_ERROR"
    );
  }
};

// ==========================================
// EXPORT CONTROLLERS
// ==========================================

module.exports = {
  generateQR,
  viewQR,
  downloadQR,
  regenerateQR,
  deleteQR
};