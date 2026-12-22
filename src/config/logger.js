const winston = require("winston");
const DailyRotateFile = require("winston-daily-rotate-file");
const fs = require("fs");
const path = require("path");

require("dotenv").config();

// ==========================================
// 1. LOG DIRECTORY CONFIGURATION
// ==========================================

const logDir = path.resolve(
  __dirname,
  "../../",
  process.env.LOG_DIR || "logs"
);

// Automatically create logs folder
fs.mkdirSync(logDir, { recursive: true });

// ==========================================
// 2. PREVENT LOG INJECTION
// ==========================================

const safe = (value) =>
  String(value)
    .replace(/[\x00-\x1F\x7F]/g, " ")
    .slice(0, 1000);

// ==========================================
// 3. HUMAN-READABLE LOG FORMAT
// ==========================================

const logFormat = winston.format.combine(

  winston.format.timestamp({
    format: "YYYY-MM-DD HH:mm:ss Z"
  }),

  winston.format.printf((info) => {

    const lines = [
      "------------------------------------------------",
      `Date & Time:    ${safe(info.timestamp)}`,
      `Level:          ${safe(info.level.toUpperCase())}`,
      `Message:        ${safe(info.message)}`,
      ""
    ];

    const fields = [
      ["Category", info.category],
      ["User ID", info.userId],
      ["Username", info.username],
      ["Action", info.action],
      ["Login Status", info.loginStatus],
      ["API Endpoint", info.endpoint],
      ["HTTP Method", info.method],
      ["Status Code", info.statusCode],

      ["Response Time",
        info.durationMs !== undefined
          ? `${info.durationMs} ms`
          : undefined
      ],

      ["Request ID", info.requestId],
      ["Interrupted", info.aborted],
      ["Error Code", info.errorCode],
      ["Error Type", info.errorType],

      // Validation logging fields
      ["Failed Fields", info.failedFields],
      ["Reason", info.reason],

      ["Port", info.port],
      ["Environment", info.environment]
    ];

    for (const [label, value] of fields) {
      if (value !== undefined) {
        lines.push(
          `${label.padEnd(16)}${safe(value ?? "N/A")}`
        );
      }
    }

    lines.push(
      "------------------------------------------------",
      ""
    );

    return lines.join("\n");
  })
);

// ==========================================
// 4. FILTER LOGS ACCORDING TO CATEGORY
// ==========================================

const categoryFilter = (category) =>
  winston.format((info) => {
    return info.category === category ? info : false;
  })();

// ==========================================
// 5. DAILY ROTATING LOG TRANSPORT
// ==========================================

const createTransport = (name, category, level) => {

  const options = {
    dirname: logDir,

    filename: `${name}-%DATE%.log`,

    datePattern:
      process.env.LOG_DATE_PATTERN || "YYYY-MM-DD",

    maxSize:
      process.env.LOG_MAX_SIZE || "20m",

    maxFiles:
      process.env.LOG_RETENTION || "7d",

    auditFile: path.join(
      logDir,
      `.${name}-audit.json`
    )
  };

  // Apply category filter
  if (category) {
    options.format = winston.format.combine(
      categoryFilter(category),
      logFormat
    );
  }

  // Apply log level
  if (level) {
    options.level = level;
  }

  return new DailyRotateFile(options);
};

// ==========================================
// 6. CREATE CENTRALIZED LOGGER
// ==========================================

const logger = winston.createLogger({

  level: process.env.LOG_LEVEL || "info",

  format: logFormat,

  defaultMeta: {
    service: "url-shortener-api"
  },

  transports: [

    // All application activities
    createTransport("application"),

    // Authentication activities
    createTransport("auth", "auth"),

    // API request activities
    createTransport("access", "access"),

    // Error activities
    createTransport("error", null, "error"),

    // Crash activities
    createTransport("crash", "crash", "error")

  ],

  exitOnError: true
});

// ==========================================
// 7. HANDLE LOG STORAGE FAILURES
// ==========================================

for (const transport of logger.transports) {

  transport.on("error", (error) => {
    console.error(
      "Log storage failure:",
      error.code || error.name
    );
  });

}

// ==========================================
// 8. DISPLAY LOGS IN DEVELOPMENT TERMINAL
// ==========================================

if (process.env.NODE_ENV !== "production") {

  logger.add(
    new winston.transports.Console({
      format: logFormat
    })
  );

}

// ==========================================
// 9. EXPORT LOGGER
// ==========================================

module.exports = logger;