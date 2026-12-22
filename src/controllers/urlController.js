const { deleteQRFile } = require("../utils/qrGenerator");
const Url = require("../models/Url");
const { generateShortCode } = require("../utils/codeGenerator");
const logger = require("../config/logger");

require("dotenv").config();

// Reserved aliases
const reservedAliases = ["api", "public", "health", "favicon"];

// ==========================================
// ROLE-BASED URL RESPONSE FILTERING
// ==========================================

const getAdminUrlIds = (url, user) => {
  if (user?.role !== "superadmin") {
    return {};
  }

  return {
    id: url.id,
    user_id: url.user_id
  };
};

// ==========================================
// SHORTEN A URL
// ==========================================

const shortenUrl = async (req, res) => {
  try {

    // Verify authenticated API key user
    if (
      !req.user ||
      !req.apiKeyId ||
      req.authType !== "api_key"
    ) {
      return res.status(401).json({
        success: false,
        message: "API key authentication is required"
      });
    }

    // Validate authenticated user
    Url.validateUser(req.user);

    const {
      original_url,
      custom_alias,
      title,
      description,
      expires_at
    } = req.body;

    // URL ownership comes from authenticated user
    const userId = req.user.id;

    // Check custom alias availability
    if (custom_alias) {

      if (reservedAliases.includes(custom_alias.toLowerCase())) {
        return res.status(400).json({
          success: false,
          message: "This custom alias is reserved"
        });
      }

      const aliasExists = await Url.isCodeTaken(custom_alias);

      if (aliasExists) {
        return res.status(409).json({
          success: false,
          message: "Custom alias already exists"
        });
      }
    }

    // Generate an available short code
    let shortCode;
    let urlId;

    const maxAttempts = 10;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {

      shortCode = generateShortCode();

      // Avoid matching the requested custom alias
      if (
        custom_alias &&
        shortCode.toLowerCase() === custom_alias.toLowerCase()
      ) {
        continue;
      }

      if (reservedAliases.includes(shortCode.toLowerCase())) {
        continue;
      }

      // Check existing short codes and aliases
      const codeExists = await Url.isCodeTaken(shortCode);

      if (codeExists) {
        continue;
      }

      try {

        // Store URL with authenticated ownership
        urlId = await Url.create({
          user_id: userId,
          original_url,
          short_code: shortCode,
          custom_alias,
          title,
          description,
          expires_at: expires_at
            ? new Date(expires_at)
            : null
        });

        break;

      } catch (error) {

        // Handle duplicate entries
        if (error.code === "ER_DUP_ENTRY") {

          if (
            custom_alias &&
            await Url.isCodeTaken(custom_alias)
          ) {
            return res.status(409).json({
              success: false,
              message: "Custom alias already exists"
            });
          }

          continue;
        }

        throw error;
      }
    }

    // Handle unsuccessful short code generation
    if (!urlId) {

      logger.warn("Short code generation failed", {
        category: "application",
        action: "URL_CREATE_FAILED",
        userId,
        requestId: req.requestId,
        statusCode: 503
      });

      return res.status(503).json({
        success: false,
        message: "Unable to generate short code. Please try again."
      });
    }

    // Retrieve newly created URL with ownership validation
    const url = await Url.findAuthorizedById(
      urlId,
      req.user
    );

    if (!url) {
      throw new Error("Created URL could not be retrieved");
    }

    // Read base URL from environment variables
    const baseUrl = (
      process.env.BASE_URL || "http://localhost:3000"
    ).replace(/\/+$/, "");

    // Record successful URL creation
    logger.info("URL shortened successfully", {
      category: "application",
      action: "URL_CREATE",
      userId,
      username: req.user.username,
      requestId: req.requestId,
      statusCode: 201
    });

    // Return role-based successful response
    return res.status(201).json({
      success: true,
      message: "URL shortened successfully",
      data: {
        ...getAdminUrlIds(url, req.user),

        original_url: url.original_url,
        short_code: url.short_code,
        short_url: `${baseUrl}/${url.short_code}`,

        custom_alias: url.custom_alias,

        alias_url: url.custom_alias
          ? `${baseUrl}/${url.custom_alias}`
          : null,

        qr_code_url:
          `${baseUrl}/api/v1/urls/${url.short_code}/qr`,

        title: url.title,
        description: url.description,
        expires_at: url.expires_at,
        created_at: url.created_at
      }
    });

  } catch (error) {

    logger.error("URL shortening failed", {
      category: "error",
      action: "URL_CREATE_ERROR",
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
// GET URL DETAILS
// ==========================================

const getUrlDetails = async (req, res) => {
  try {

    // Check API key authentication
    if (
      !req.user ||
      !req.apiKeyId ||
      req.authType !== "api_key"
    ) {
      return res.status(401).json({
        success: false,
        message: "API key authentication is required"
      });
    }

    const { shortCode } = req.params;

    // Validate short code
    if (!/^[a-zA-Z0-9_-]{1,10}$/.test(shortCode)) {
      return res.status(400).json({
        success: false,
        message: "Invalid short code"
      });
    }

    // Retrieve URL with ownership restrictions
    const url = await Url.findAuthorizedByShortCode(
      shortCode,
      req.user
    );

    // URL not found or access not permitted
    if (!url) {
      return res.status(404).json({
        success: false,
        message: "URL not found"
      });
    }

    // Read base URL
    const baseUrl = (
      process.env.BASE_URL || "http://localhost:3000"
    ).replace(/\/+$/, "");

    // Check URL expiration
    const isExpired = url.expires_at
      ? new Date(url.expires_at).getTime() <= Date.now()
      : false;

    // Record successful operation
    logger.info("URL details retrieved successfully", {
      category: "application",
      action: "URL_VIEW",
      userId: req.user.id,
      username: req.user.username,
      requestId: req.requestId,
      statusCode: 200
    });

    // Return role-based URL details
    return res.status(200).json({
      success: true,
      message: "URL details retrieved successfully",
      data: {
        ...getAdminUrlIds(url, req.user),

        original_url: url.original_url,
        short_code: url.short_code,

        short_url: `${baseUrl}/${url.short_code}`,

        custom_alias: url.custom_alias,

        alias_url: url.custom_alias
          ? `${baseUrl}/${url.custom_alias}`
          : null,

        title: url.title,
        description: url.description,
        click_count: url.click_count,
        is_active: Boolean(url.is_active),
        is_expired: isExpired,
        expires_at: url.expires_at,
        created_at: url.created_at,
        updated_at: url.updated_at
      }
    });

  } catch (error) {

    logger.error("Failed to retrieve URL details", {
      category: "error",
      action: "URL_VIEW_ERROR",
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
// GET USER'S URLS
// ==========================================

const getUserUrls = async (req, res) => {
  try {

    // Verify API key authentication
    if (
      !req.user ||
      !req.apiKeyId ||
      req.authType !== "api_key"
    ) {
      return res.status(401).json({
        success: false,
        message: "API key authentication is required"
      });
    }

    // Retrieve authorized URL records
    const urls = await Url.findAllAuthorized(req.user);

    // Read base URL from environment
    const baseUrl = (
      process.env.BASE_URL || "http://localhost:3000"
    ).replace(/\/+$/, "");

    // Format URL records based on authenticated user role
    const formattedUrls = urls.map((url) => ({
      ...getAdminUrlIds(url, req.user),

      original_url: url.original_url,
      short_code: url.short_code,

      short_url: `${baseUrl}/${url.short_code}`,

      custom_alias: url.custom_alias,

      alias_url: url.custom_alias
        ? `${baseUrl}/${url.custom_alias}`
        : null,

      title: url.title,
      description: url.description,
      click_count: url.click_count,
      is_active: Boolean(url.is_active),

      is_expired: url.expires_at
        ? new Date(url.expires_at).getTime() <= Date.now()
        : false,

      expires_at: url.expires_at,
      created_at: url.created_at,
      updated_at: url.updated_at
    }));

    // Log successful operation
    logger.info("URL records retrieved successfully", {
      category: "application",
      action: "URL_LIST",
      userId: req.user.id,
      username: req.user.username,
      requestId: req.requestId,
      statusCode: 200
    });

    // Return authorized URL records
    return res.status(200).json({
      success: true,
      message: "URLs retrieved successfully",
      total: formattedUrls.length,
      data: formattedUrls
    });

  } catch (error) {

    logger.error("Failed to retrieve URL records", {
      category: "error",
      action: "URL_LIST_ERROR",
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
// UPDATE URL
// ==========================================

const updateUrl = async (req, res) => {
  try {

    const { shortCode } = req.params;

    if (!/^[a-zA-Z0-9_-]{1,10}$/.test(shortCode)) {
      return res.status(400).json({
        success: false,
        message: "Invalid short code"
      });
    }

    const {
      original_url,
      title,
      description,
      expires_at
    } = req.body;

    const affectedRows = await Url.updateAuthorized(
      shortCode,
      req.user,
      {
        original_url,
        title,
        description,
        expires_at: expires_at
          ? new Date(expires_at)
          : null
      }
    );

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

    logger.info("URL updated successfully", {
      category: "application",
      action: "URL_UPDATE",
      userId: req.user.id,
      username: req.user.username,
      requestId: req.requestId,
      statusCode: 200
    });

    // Return role-based updated URL response
    return res.status(200).json({
      success: true,
      message: "URL updated successfully",
      data: {
        ...getAdminUrlIds(url, req.user),

        original_url: url.original_url,
        short_code: url.short_code,
        custom_alias: url.custom_alias,
        title: url.title,
        description: url.description,
        expires_at: url.expires_at,
        is_active: Boolean(url.is_active),
        updated_at: url.updated_at
      }
    });

  } catch (error) {

    logger.error("URL update failed", {
      category: "error",
      action: "URL_UPDATE_ERROR",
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
// DELETE URL WITH QR FILE CLEANUP
// ==========================================

const deleteUrl = async (req, res) => {
  try {

    const { shortCode } = req.params;

    if (!/^[a-zA-Z0-9_-]{1,10}$/.test(shortCode)) {

      return res.status(400).json({
        success: false,
        message: "Invalid short code"
      });
    }

    // Delete database record first
    const deletedUrl = await Url.deleteAuthorized(
      shortCode,
      req.user
    );

    if (!deletedUrl) {

      return res.status(404).json({
        success: false,
        message: "URL not found"
      });
    }

    // Remove associated QR image
    let qrCleanupSuccessful = true;

    if (deletedUrl.qr_code_path) {

      qrCleanupSuccessful = await deleteQRFile(
        deletedUrl.qr_code_path
      );
    }

    logger.info("URL deleted successfully", {
      category: "application",
      action: "URL_DELETE",
      userId: req.user.id,
      username: req.user.username,
      requestId: req.requestId,
      statusCode: 200
    });

    return res.status(200).json({
      success: true,
      message: "URL deleted successfully",
      data: {
        qr_cleanup_successful: qrCleanupSuccessful
      }
    });

  } catch (error) {

    logger.error("URL deletion failed", {
      category: "error",
      action: "URL_DELETE_ERROR",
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
// TOGGLE URL ACTIVE STATUS
// ==========================================

const toggleUrlStatus = async (req, res) => {
  try {

    const { shortCode } = req.params;

    if (!/^[a-zA-Z0-9_-]{1,10}$/.test(shortCode)) {
      return res.status(400).json({
        success: false,
        message: "Invalid short code"
      });
    }

    const affectedRows = await Url.toggleAuthorized(
      shortCode,
      req.user
    );

    if (!affectedRows) {
      return res.status(404).json({
        success: false,
        message: "URL not found"
      });
    }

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

    logger.info("URL status changed successfully", {
      category: "application",
      action: "URL_STATUS_TOGGLE",
      userId: req.user.id,
      username: req.user.username,
      requestId: req.requestId,
      statusCode: 200
    });

    // Return role-based URL status response
    return res.status(200).json({
      success: true,
      message: url.is_active
        ? "URL activated successfully"
        : "URL deactivated successfully",

      data: {
        ...getAdminUrlIds(url, req.user),

        short_code: url.short_code,
        is_active: Boolean(url.is_active)
      }
    });

  } catch (error) {

    logger.error("URL status update failed", {
      category: "error",
      action: "URL_STATUS_TOGGLE_ERROR",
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
// EXPORT CONTROLLER FUNCTIONS
// ==========================================

module.exports = {
  shortenUrl,
  getUrlDetails,
  getUserUrls,
  updateUrl,
  deleteUrl,
  toggleUrlStatus
};