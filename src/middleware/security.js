const helmet = require("helmet");
const cors = require("cors");

// ==========================================
// HELMET SECURITY CONFIGURATION
// ==========================================

const helmetMiddleware = helmet({
  strictTransportSecurity:
    process.env.NODE_ENV === "production"
      ? undefined
      : false
});

// ==========================================
// CORS CONFIGURATION
// ==========================================

const allowedOrigins = (
  process.env.CORS_ORIGIN ||
  "http://localhost:3000"
)
  .split(",")
  .map(origin => origin.trim())
  .filter(Boolean);

const corsMiddleware = cors({

  origin: (origin, callback) => {

    // Allow Postman and server-to-server requests
    if (!origin) {
      return callback(null, true);
    }

    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(null, false);
  },

  methods: [
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS"
  ],

  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-API-Key"
  ],

  exposedHeaders: [
    "X-Request-ID",
    "Content-Disposition",
    "RateLimit-Limit",
    "RateLimit-Remaining",
    "RateLimit-Reset"
  ],

  credentials: false,

  maxAge: 600

});

module.exports = {
  helmetMiddleware,
  corsMiddleware
};