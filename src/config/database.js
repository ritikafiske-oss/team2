const mysql = require("mysql2");
const logger = require("./logger");

require("dotenv").config();

// ==========================================
// 1. DATABASE CONNECTION CONFIGURATION
// ==========================================

const connection = mysql.createConnection({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: Number(process.env.DB_PORT || 3306),
});

// ==========================================
// 2. HANDLE DATABASE CONNECTION ERRORS
// ==========================================

connection.on("error", (error) => {

  logger.error("Database connection error", {
    category: "database",
    action: "DB_CONNECTION_ERROR",
    errorCode: error.code,
    errorType: error.name,
    reason: error.fatal
      ? "Fatal database connection error"
      : "Unexpected database connection error"
  });

});

// ==========================================
// 3. CONNECT TO MYSQL DATABASE
// ==========================================

connection.connect((err) => {

  if (err) {

    logger.error("MySQL connection failed", {
      category: "database",
      action: "DB_CONNECT",
      errorCode: err.code,
      errorType: err.name,
      reason: "Unable to establish database connection"
    });

    return;
  }

  logger.info("MySQL connected successfully", {
    category: "database",
    action: "DB_CONNECT"
  });

});

// ==========================================
// 4. EXPORT DATABASE CONNECTION
// ==========================================

module.exports = connection;