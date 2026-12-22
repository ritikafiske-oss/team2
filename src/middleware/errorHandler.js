const logger = require("../config/logger");

// ==========================================
// 1. HANDLE UNDEFINED API ROUTES
// ==========================================

const notFound = (req, res, next) => {
  const error = new Error("API endpoint not found");
  error.statusCode = 404;

  next(error);
};

// ==========================================
// 2. CENTRALIZED ERROR HANDLER
// ==========================================

const errorHandler = (error, req, res, next) => {

  // Determine HTTP status code
  let statusCode = error.statusCode || error.status || 500;

  // Ensure valid error status
  if (
    !Number.isInteger(statusCode) ||
    statusCode < 400 ||
    statusCode > 599
  ) {
    statusCode = 500;
  }

  let message;

  // Handle malformed JSON
  if (error.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Invalid JSON request body";
  }

  // Handle oversized request body
  else if (error.type === "entity.too.large") {
    statusCode = 413;
    message = "Request body is too large";
  }

  // Handle undefined API routes
  else if (statusCode === 404) {
    message = "API endpoint not found";
  }

  // Handle internal server errors
  else if (statusCode >= 500) {
    message = "Internal server error";
  }

  // Handle other client-side errors
  else {
    message = "Request could not be processed";
  }

  // Prepare safe error information
  const logData = {
    category: "error",
    requestId: req.requestId,
    userId: req.user?.id ?? null,
    username: req.user?.username,
    action: "ERROR_HANDLER",

    endpoint: typeof req.route?.path === "string"
      ? `${req.baseUrl}${req.route.path}`
      : "unmatched-or-unresolved",

    method: req.method,
    statusCode,
    errorCode: error.code,
    errorType: error.name,
    reason: message
  };

  // Record server-side errors
  if (statusCode >= 500) {
    logger.error("Internal API error", logData);
  }

  // Record client-side errors
  else {
    logger.warn("API request error", logData);
  }

  // Delegate if response headers were already sent
  if (res.headersSent) {
    return next(error);
  }

  // Send standardized error response
  return res.status(statusCode).json({
    success: false,
    message
  });
};

// ==========================================
// 3. EXPORT MIDDLEWARE
// ==========================================

module.exports = {
  notFound,
  errorHandler
};