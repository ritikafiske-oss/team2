const logger = require("../config/logger");
const { randomUUID } = require("crypto");

const requestLogger = (req, res, next) => {

  // Generate a unique request ID
  const requestId = randomUUID();

  req.requestId = requestId;

  res.setHeader("X-Request-ID", requestId);

  // Record request starting time
  const startTime = process.hrtime.bigint();

  let logged = false;

  const writeLog = (aborted = false) => {

    // Prevent duplicate request logs
    if (logged) return;
    logged = true;

    // Calculate response time in milliseconds
    const durationMs = Number(
      process.hrtime.bigint() - startTime
    ) / 1000000;

    // Use route pattern instead of sensitive URL values
    const endpoint =
      typeof req.route?.path === "string"
        ? `${req.baseUrl}${req.route.path}`
        : "unmatched-or-unresolved";

    const logData = {
      category: "access",
      requestId: requestId,
      userId: req.user?.id ?? null,
      method: req.method,
      endpoint: endpoint,
      statusCode: aborted ? null : res.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
      aborted: aborted
    };

    if (aborted) {
      logger.warn("API request interrupted", logData);
    } else if (res.statusCode >= 500) {
      logger.error("API request failed", logData);
    } else if (res.statusCode >= 400) {
      logger.warn("API request rejected", logData);
    } else {
      logger.info("API request completed", logData);
    }
  };

  // Log completed responses
  res.once("finish", () => {
    writeLog(false);
  });

  // Detect interrupted connections
  res.once("close", () => {
    if (!res.writableFinished) {
      writeLog(true);
    }
  });

  next();
};

module.exports = requestLogger;