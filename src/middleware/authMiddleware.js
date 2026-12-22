const FeaturePermission = require("../models/FeaturePermission");
const ApiKey = require("../models/ApiKey");
const Permission = require("../models/Permission");
const logger = require("../config/logger");
const { verifyToken } = require("../utils/jwt");

const User = require("../models/User");
const RevokedToken = require("../models/RevokedToken");
const RefreshToken = require("../models/RefreshToken");

// ==========================================
// AUTHENTICATION LOGGER
// ==========================================

const logAuthentication = (
  req,
  level,
  message,
  details = {}
) => {

  logger.log(level, message, {
    category: "auth",
    requestId: req.requestId,
    userId: req.user?.id ?? null,
    username: req.user?.username,
    action: "AUTHENTICATE",
    endpoint:
      typeof req.route?.path === "string"
        ? `${req.baseUrl}${req.route.path}`
        : "unmatched-or-unresolved",
    method: req.method,
    ...details
  });

};

// ==========================================
// REQUIRED AUTHENTICATION
// ==========================================

const authenticateJWT = async (req, res, next) => {


  const authHeader = req.headers.authorization;

  // 1. Validate authorization header

  if (!authHeader || !/^Bearer\s+\S+$/i.test(authHeader)) {

    logAuthentication(
      req,
      "warn",
      !authHeader
        ? "Authentication failed - missing JWT token"
        : "Authentication failed - invalid authorization header",
      { statusCode: 401 }
    );

    return res.status(401).json({
      success: false,
      message: "Authentication token is required"
    });

  }

  const token = authHeader.split(/\s+/)[1];

  let decoded;

  // 2. Verify JWT signature and expiration

  try {

    decoded = verifyToken(token);

  } catch (error) {

    if (error.name === "TokenExpiredError") {

      logAuthentication(
        req,
        "warn",
        "Authentication failed - JWT token expired",
        {
          statusCode: 401,
          errorType: error.name
        }
      );

      return res.status(401).json({
        success: false,
        message: "Token expired. Please refresh your access token.",
        code: "TOKEN_EXPIRED"
      });

    }

    logAuthentication(
      req,
      "warn",
      "Authentication failed - invalid JWT token",
      {
        statusCode: 401,
        errorType: error.name
      }
    );

    return res.status(401).json({
      success: false,
      message: "Invalid authentication token"
    });

  }

  try {

    // 3. Check whether access token is revoked

    const isRevoked = await RevokedToken.isRevoked(token);

    if (isRevoked) {

      logAuthentication(
        req,
        "warn",
        "Authentication failed - JWT token revoked",
        { statusCode: 401 }
      );

      return res.status(401).json({
        success: false,
        message: "Token has been revoked. Please login again."
      });

    }

    // 4. Verify user existence

    if (!Number.isInteger(decoded.id) || decoded.id <= 0) {

      return res.status(401).json({
        success: false,
        message: "Invalid authentication token"
      });

    }
    

  

    const user = await User.findById(decoded.id);

    if (!user) {

      logAuthentication(
        req,
        "warn",
        "Authentication failed - user not found",
        { statusCode: 401 }
      );

      return res.status(401).json({
        success: false,
        message: "User not found. Please login again."
      });

    }

    // 5. Validate session ID

    if (
      typeof decoded.sid !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(decoded.sid)
    ) {

      logAuthentication(
        req,
        "warn",
        "Authentication failed - missing or invalid session ID",
        {
          userId: user.id,
          statusCode: 401
        }
      );

      return res.status(401).json({
        success: false,
        message: "Invalid session. Please login again.",
        code: "INVALID_SESSION"
      });

    }

    // 6. Check active login session

    const isSessionActive =
      await RefreshToken.isSessionActive(
        decoded.sid,
        user.id
      );

    if (!isSessionActive) {

      logAuthentication(
        req,
        "warn",
        "Authentication failed - session expired or revoked",
        {
          userId: user.id,
          statusCode: 401
        }
      );

      return res.status(401).json({
        success: false,
        message: "Session expired or revoked. Please login again.",
        code: "SESSION_INACTIVE"
      });

    }
    // Verify API key and JWT belong to the same user

if (
  req.authType === "api_key" &&
  req.user &&
  Number(req.user.id) !== Number(user.id)
) {

  logAuthentication(
    req,
    "warn",
    "Authentication failed - API key and JWT user mismatch",
    {
      userId: req.user.id,
      statusCode: 403
    }
  );

  return res.status(403).json({
    success: false,
    message: "API key and authentication token belong to different users",
    code: "AUTH_IDENTITY_MISMATCH"
  });

}

    // 7. Attach authenticated user information

    req.user = user;
    req.token = token;
    req.tokenPayload = decoded;
    req.sessionId = decoded.sid;

    logAuthentication(
      req,
      "info",
      "JWT authentication successful"
    );

    next();

  } catch (error) {

    logAuthentication(
      req,
      "error",
      "Internal authentication error",
      {
        statusCode: 500,
        errorCode: error.code,
        errorType: error.name
      }
    );

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });

  }

};

// ==========================================
// API KEY + JWT AUTHENTICATION
// ==========================================

const authenticate = (req, res, next) => {

  if (
    req.authType !== "api_key" ||
    !req.user ||
    !req.apiKeyId
  ) {

    logAuthentication(
      req,
      "warn",
      "Authentication failed - API key authentication required",
      { statusCode: 401 }
    );

    return res.status(401).json({
      success: false,
      message: "Valid API key is required"
    });

  }

  return authenticateJWT(req, res, next);

};

// ==========================================
// OPTIONAL AUTHENTICATION
// ==========================================

const optionalAuthenticate = (req, res, next) => {

  if (req.headers.authorization === undefined) {

    req.user = null;

    return next();

  }

  return authenticate(req, res, next);

};

// ==========================================
// EXPORT MIDDLEWARE
// ==========================================

// Allow access only to Superadmin
const requireSuperadmin = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Authentication required"
        });
    }

    if (req.user.role !== "superadmin") {
        logger.warn("Superadmin access denied", {
            category: "auth",
            userId: req.user.id,
            action: "ROLE_ACCESS_DENIED",
            requestId: req.requestId,
            statusCode: 403
        });

        return res.status(403).json({
            success: false,
            message: "Superadmin access required"
        });
    }

    next();
};

// Check CRUD permissions assigned by Superadmin
const requirePermission = (permission) => {

    const validPermissions = [
        "can_view",
        "can_create",
        "can_update",
        "can_delete"
    ];

    if (!validPermissions.includes(permission)) {
        throw new Error("Invalid permission configuration");
    }

    return async (req, res, next) => {
        try {
            if (!req.user) {
                return res.status(401).json({
                    success: false,
                    message: "Authentication required"
                });
            }

            // Superadmin has full permission
            if (req.user.role === "superadmin") {
                return next();
            }

            // Reject unknown roles
            if (req.user.role !== "user") {
                return res.status(403).json({
                    success: false,
                    message: "Invalid user role"
                });
            }

            // Check assigned permission from database
            const allowed = await Permission.hasPermission(
                req.user.id,
                permission
            );

            if (!allowed) {
                logger.warn("User permission denied", {
                    category: "auth",
                    userId: req.user.id,
                    action: "PERMISSION_DENIED",
                    reason: permission,
                    requestId: req.requestId,
                    statusCode: 403
                });

                return res.status(403).json({
                    success: false,
                    message: "You do not have permission to perform this action"
                });
            }

            next();

        } catch (error) {
            logger.error("Permission verification failed", {
                category: "auth",
                userId: req.user?.id,
                errorType: error.name,
                errorCode: error.code,
                requestId: req.requestId,
                statusCode: 500
            });

            return res.status(500).json({
                success: false,
                message: "Internal server error"
            });
        }
    };
};

// Authenticate requests using assigned API key
const authenticateApiKey = async (req, res, next) => {

    try {

        const apiKey = req.headers["x-api-key"];

        // 1. Check whether API key is provided
        if (!apiKey || typeof apiKey !== "string") {

            logger.warn("API key is missing", {
                category: "auth",
                action: "API_KEY_AUTH_FAILED",
                requestId: req.requestId,
                reason: "MISSING_API_KEY",
                statusCode: 401
            });

            return res.status(401).json({
                success: false,
                message: "API key is required"
            });

        }

        // 2. Verify API key
        const keyRecord = await ApiKey.findByKey(apiKey);

        if (!keyRecord) {

            logger.warn("API key authentication failed", {
                category: "auth",
                action: "API_KEY_AUTH_FAILED",
                requestId: req.requestId,
                reason: "INVALID_EXPIRED_OR_REVOKED_API_KEY",
                statusCode: 401
            });

            return res.status(401).json({
                success: false,
                message: "Invalid, expired or revoked API key"
            });

        }

        // 3. Retrieve user details and role
        const user = await User.findById(keyRecord.user_id);

        if (!user) {

            logger.warn("API key user account not found", {
                category: "auth",
                action: "API_KEY_AUTH_FAILED",
                userId: keyRecord.user_id,
                requestId: req.requestId,
                reason: "USER_NOT_FOUND",
                statusCode: 401
            });

            return res.status(401).json({
                success: false,
                message: "User account not found"
            });

        }

        // 4. Reject unknown roles
        if (!["superadmin", "user"].includes(user.role)) {

            logger.warn("API key authentication rejected - invalid user role", {
                category: "auth",
                action: "API_KEY_AUTH_FAILED",
                userId: user.id,
                username: user.username,
                requestId: req.requestId,
                reason: "INVALID_USER_ROLE",
                statusCode: 403
            });

            return res.status(403).json({
                success: false,
                message: "Invalid user role"
            });

        }

        // 5. Attach authenticated user to request
        req.user = user;
        req.apiKeyId = keyRecord.id;
        req.authType = "api_key";

        // 6. Track API key usage
        await ApiKey.updateLastUsed(keyRecord.id);

        // 7. Record successful authentication
        logger.info("API key authentication successful", {
            category: "auth",
            userId: user.id,
            username: user.username,
            action: "API_KEY_AUTH_SUCCESS",
            requestId: req.requestId
        });

        // 8. Continue to the requested API
        next();

    } catch (error) {

        // 9. Record internal authentication errors
        logger.error("API key authentication error", {
            category: "auth",
            action: "API_KEY_AUTH_ERROR",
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

// Feature-specific permission authorization
const requireFeaturePermission = (feature, permission) => {

    // Validate middleware configuration
    if (!FeaturePermission.isValidFeature(feature)) {
        throw new Error(`Invalid feature: ${feature}`);
    }

    if (!FeaturePermission.isValidPermission(permission)) {
        throw new Error(`Invalid permission: ${permission}`);
    }

    return async (req, res, next) => {
        try {

            // Check authentication
            if (!req.user || req.authType !== "api_key") {
                return res.status(401).json({
                    success: false,
                    message: "API key authentication required"
                });
            }

            // Superadmin has full access
            if (req.user.role === "superadmin") {
                return next();
            }

            // Reject unknown roles
            if (req.user.role !== "user") {
                return res.status(403).json({
                    success: false,
                    message: "Invalid user role"
                });
            }

            // Check assigned feature permission
            const allowed = await FeaturePermission.hasPermission(
                req.user.id,
                feature,
                permission
            );

            if (!allowed) {

                logger.warn("Feature permission denied", {
                    category: "auth",
                    userId: req.user.id,
                    username: req.user.username,
                    action: "FEATURE_PERMISSION_DENIED",
                    reason: `${feature}: ${permission}`,
                    requestId: req.requestId,
                    statusCode: 403
                });

                return res.status(403).json({
                    success: false,
                    message: "You do not have permission to perform this operation",
                    feature,
                    permission
                });
            }

            return next();

        } catch (error) {

            logger.error("Feature permission verification failed", {
                category: "auth",
                userId: req.user?.id,
                action: "FEATURE_PERMISSION_ERROR",
                requestId: req.requestId,
                errorCode: error.code,
                errorType: error.name,
                statusCode: 500
            });

            return res.status(500).json({
                success: false,
                message: "Internal server error"
            });
        }
    };
};

module.exports = {
  authenticate,
  authenticateJWT,
  optionalAuthenticate,
  authenticateApiKey,
  requireSuperadmin,
  requirePermission,
  requireFeaturePermission
};