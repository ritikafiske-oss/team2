const Url = require("../models/Url");

const logger = require("../config/logger");

const {
  getVisitorInfo
} = require("../utils/visitorInfo");

// ==========================================
// REDIRECT TO ORIGINAL URL
// ==========================================

const redirectToOriginalUrl = async (req, res) => {

  try {

    const { shortCode } = req.params;

    // Support both generated codes and custom aliases
    if (
      !/^[a-zA-Z0-9_-]{1,50}$/.test(shortCode)
    ) {

      return res.status(400).json({
        success: false,
        message: "Invalid short code or custom alias"
      });

    }

    // Prevent caching of redirect responses
    res.set("Cache-Control", "no-store");

    // Extract visitor information
    const visitorInfo = getVisitorInfo(req);

    // Resolve URL and record analytics
    const result = await Url.resolveAndRecordClick(
      shortCode,
      visitorInfo
    );

    if (!result.success) {

      let statusCode = 404;
      let message = "Shortened URL not found";

      switch (result.reason) {

        case "INACTIVE":

          statusCode = 410;
          message = "This shortened URL is inactive";
          break;

        case "EXPIRED":

          statusCode = 410;
          message = "This shortened URL has expired";
          break;

        case "AMBIGUOUS_CODE":

          statusCode = 409;
          message = "Shortened URL cannot be resolved";
          break;

        case "INVALID_DESTINATION":

          statusCode = 500;
          message = "Invalid redirect destination";
          break;

      }

      logger.warn("URL redirect rejected", {

        category: "application",

        action: "URL_REDIRECT_REJECTED",

        reason: result.reason,

        requestId: req.requestId,

        statusCode

      });

      return res.status(statusCode).json({

        success: false,

        message

      });
    }

    // Log successful redirect
    logger.info("URL redirected successfully", {

      category: "application",

      action: "URL_REDIRECT",

      requestId: req.requestId,

      statusCode: 302

    });

    // Redirect visitor to original URL
    return res.redirect(
      302,
      result.url.original_url
    );

  } catch (error) {

    logger.error("URL redirect failed", {

      category: "error",

      action: "URL_REDIRECT_ERROR",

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

module.exports = {
  redirectToOriginalUrl
};