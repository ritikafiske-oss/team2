const path = require("path");
const express = require("express");
const dotenv = require("dotenv");
const http = require("http");

// Load environment variables
dotenv.config();

// Import logger
const logger = require("./config/logger");

// Import crash handlers
const {
  registerCrashHandlers,
  registerServerErrorHandler
} = require("./utils/crashHandler");

registerCrashHandlers();

// ==========================================
// IMPORT MIDDLEWARE
// ==========================================

const requestLogger =
  require("./middleware/requestLogger");

const {
  authenticateApiKey
} = require("./middleware/authMiddleware");

const {
  notFound,
  errorHandler
} = require("./middleware/errorHandler");

const {
  helmetMiddleware,
  corsMiddleware
} = require("./middleware/security");

const {
  preAuthRateLimiter,
  apiRateLimiter
} = require("./middleware/rateLimiter");

// ==========================================
// IMPORT CONTROLLERS
// ==========================================

const {
  healthCheck
} = require("./controllers/healthController");

// ==========================================
// IMPORT ROUTES
// ==========================================

const authRoutes =
  require("./routes/authRoutes");

const urlRoutes =
  require("./routes/urlRoutes");

const adminRoutes =
  require("./routes/adminRoutes");

const analyticsRoutes =
  require("./routes/analyticsRoutes");

const dashboardRoutes =
  require("./routes/dashboardRoutes");

const redirectRoutes =
  require("./routes/redirectRoutes");

// Create Express application
const app = express();

// ==========================================
// 1. GLOBAL SECURITY AND MIDDLEWARE
// ==========================================

app.disable("x-powered-by");

app.use(requestLogger);

app.use(helmetMiddleware);

app.use(corsMiddleware);

// ==========================================
// 2. ROOT ENDPOINT
// ==========================================

app.get("/", (req, res) => {

  res.send("URL Shortener API is running...");

});

// ==========================================
// HEALTH CHECK ENDPOINT
// ==========================================

app.get("/health", (req, res, next) => {

  res.setHeader("Cache-Control", "no-store");

  next();

}, healthCheck);

// ==========================================
// 3. GLOBAL API MIDDLEWARE
// ==========================================

// Limit requests before authentication
app.use("/api/v1", preAuthRateLimiter);

// Prevent caching API responses
app.use("/api/v1", (req, res, next) => {

  res.set("Cache-Control", "private, no-store");

  next();

});

// Limit incoming JSON request size
app.use("/api/v1", express.json({

  limit: "100kb"

}));

// ==========================================
// AUTHENTICATION ROUTES
// ==========================================

// Authentication without mandatory API key
app.use("/api/v1/auth", authRoutes);

// ==========================================
// PROTECTED API MIDDLEWARE
// ==========================================

// Validate assigned API key
app.use("/api/v1", authenticateApiKey);

// Apply authenticated user rate limit
app.use("/api/v1", apiRateLimiter);

// ==========================================
// PROTECTED API DOCUMENTATION
// ==========================================

app.get("/api/v1/docs", (req, res) => {

  res.setHeader("Cache-Control", "private, no-store");

  return res.sendFile(
    path.join(__dirname, "../docs/api-integration.html")
  );

});

// ==========================================
// 4. PROTECTED API ROUTES
// ==========================================

// URL management and QR codes
app.use("/api/v1/urls", urlRoutes);

// URL analytics
app.use("/api/v1/urls", analyticsRoutes);

// Super Admin management
app.use("/api/v1/admin", adminRoutes);

// Dashboard statistics
app.use("/api/v1/dashboard", dashboardRoutes);

// Prevent unmatched API requests from
// reaching public redirect routes
app.use("/api/v1", notFound);

// ==========================================
// 5. PUBLIC REDIRECT ROUTE
// ==========================================

app.use("/", redirectRoutes);

// ==========================================
// 6. CENTRALIZED ERROR HANDLING
// ==========================================

app.use(notFound);

app.use(errorHandler);

// ==========================================
// 7. CREATE HTTP SERVER
// ==========================================

const PORT = Number(
  process.env.PORT || 3000
);

const server = http.createServer(app);

// Register server-level error handler
registerServerErrorHandler(server);

// ==========================================
// 8. START SERVER
// ==========================================

server.listen(PORT, () => {

  logger.info("Server started successfully", {

    category: "application",

    port: PORT,

    environment:
      process.env.NODE_ENV || "development"

  });

});