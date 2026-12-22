const logger = require("../config/logger");

let shuttingDown = false;

// ==========================================
// 1. HANDLE FATAL ERRORS
// ==========================================

const handleFatalError = (error, action) => {

  // Prevent duplicate shutdown operations
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  const errorCode =
    typeof error?.code === "string"
      ? error.code
      : "UNKNOWN";

  const errorType =
    error instanceof Error
      ? error.name
      : "UnknownError";

  let reason = "Unexpected fatal application error";

  if (errorCode === "EADDRINUSE") {
    reason = "Server port is already in use";
  }

  else if (errorCode === "EACCES") {
    reason = "Insufficient server permissions";
  }

  else if (action === "UNHANDLED_REJECTION") {
    reason = "Unhandled promise rejection";
  }

  else if (action === "UNCAUGHT_EXCEPTION") {
    reason = "Uncaught JavaScript exception";
  }

  // Exit even if the logger cannot finish
  const shutdownTimer = setTimeout(() => {
    process.exit(1);
  }, 5000);

  try {

    logger.error("Fatal application error", {
      category: "crash",
      action,
      errorCode,
      errorType,
      reason,
      port: process.env.PORT || 3000,
      environment: process.env.NODE_ENV || "development"
    });

    // Allow pending logs to finish writing
    logger.once("finish", () => {
      clearTimeout(shutdownTimer);
      process.exit(1);
    });

    logger.end();

  } catch (loggingError) {

    console.error("Fatal error logging failed");

    clearTimeout(shutdownTimer);
    process.exit(1);

  }
};

// ==========================================
// 2. REGISTER PROCESS ERROR HANDLERS
// ==========================================

const registerCrashHandlers = () => {

  process.on("uncaughtException", (error) => {

    // Temporary debugging
    if (process.env.NODE_ENV === "development") {

      console.error("ACTUAL ERROR:", error.message);
      console.error("STACK TRACE:", error.stack);

    }

    handleFatalError(error, "UNCAUGHT_EXCEPTION");

  });

  process.on("unhandledRejection", (reason) => {

    // Temporary debugging
    if (process.env.NODE_ENV === "development") {

      console.error("ACTUAL REJECTION:", reason);

    }

    handleFatalError(reason, "UNHANDLED_REJECTION");

  });

};
// ==========================================
// 3. REGISTER HTTP SERVER ERROR HANDLER
// ==========================================

const registerServerErrorHandler = (server) => {

  server.on("error", (error) => {
    handleFatalError(error, "SERVER_ERROR");
  });

};

// ==========================================
// 4. EXPORT FUNCTIONS
// ==========================================

module.exports = {
  registerCrashHandlers,
  registerServerErrorHandler
};