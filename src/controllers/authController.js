const logger = require("../config/logger");
const RevokedToken = require("../models/RevokedToken");
const RefreshToken = require("../models/RefreshToken");
const bcrypt = require("bcryptjs");
const User = require("../models/User");

const { generateToken } = require("../utils/jwt");

const {
  generateRefreshToken,
  generateSessionId,
  getRefreshTokenExpiry,
  isValidRefreshTokenFormat
} = require("../utils/refreshToken");

// ==========================================
// AUTHENTICATION LOGGER
// ==========================================

const logAuth = (req, level, message, details = {}) => {

  logger.log(level, message, {
    category: "auth",
    requestId: req.requestId,
    userId: req.user?.id ?? null,
    username: req.user?.username,
    endpoint: `${req.baseUrl}${req.route.path}`,
    method: req.method,
    ...details
  });

};

// ==========================================
// GENERATE AUTHENTICATION TOKENS
// ==========================================

const createAuthSession = async (userId) => {

  const sessionId = generateSessionId();

  const accessToken = generateToken(
    userId,
    sessionId
  );

  const refreshToken = generateRefreshToken();

  const expiresAt = getRefreshTokenExpiry();

  await RefreshToken.create({
    userId,
    token: refreshToken,
    sessionId,
    expiresAt
  });

  return {
    token: accessToken,
    refresh_token: refreshToken,
    refresh_token_expires_at: expiresAt
  };

};

// ==========================================
// REGISTER USER
// ==========================================

const register = async (req, res) => {

  try {

    const { username, email, password } = req.body;

    const existingEmail = await User.findByEmail(email);

    if (existingEmail) {

      logAuth(req, "warn",
        "Registration failed - email already registered",
        {
          action: "REGISTER",
          statusCode: 409
        }
      );

      return res.status(409).json({
        success: false,
        message: "Email already registered. Please login."
      });

    }

    const existingUsername =
      await User.findByUsername(username);

    if (existingUsername) {

      logAuth(req, "warn",
        "Registration failed - username already taken",
        {
          action: "REGISTER",
          statusCode: 409
        }
      );

      return res.status(409).json({
        success: false,
        message: "Username already taken."
      });

    }

    // Hash user password
    const passwordHash = await bcrypt.hash(password, 12);

    // Create user
    const userId = await User.create(
      username,
      email,
      passwordHash
    );

    // Generate access and refresh tokens
    const tokens = await createAuthSession(userId);

    req.user = {
      id: userId,
      username
    };

    logAuth(req, "info", "Registration successful", {
      action: "REGISTER",
      statusCode: 201
    });

    logAuth(req, "info", "Refresh token issued", {
      action: "REFRESH_TOKEN_CREATE",
      statusCode: 201
    });

    return res.status(201).json({
      success: true,
      message: "Registration successful",
      data: {
        user: {
          id: userId,
          username,
          email
        },
        ...tokens
      }
    });

  } catch (error) {

    if (error.code === "ER_DUP_ENTRY") {

      logAuth(req, "warn",
        "Registration failed - duplicate entry",
        {
          action: "REGISTER",
          statusCode: 409,
          errorCode: error.code
        }
      );

      return res.status(409).json({
        success: false,
        message: "Email or username already exists."
      });

    }

    logAuth(req, "error", "Internal registration error", {
      action: "REGISTER",
      statusCode: 500,
      errorCode: error.code,
      errorType: error.name
    });

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });

  }

};

// ==========================================
// LOGIN USER
// ==========================================

const login = async (req, res) => {

  try {

    const { email, password } = req.body;

    // 2. Find user by email

    const user = await User.findByEmail(email);

    if (!user) {

      logAuth(req, "warn",
        "Login failed - invalid credentials",
        {
          action: "LOGIN",
          loginStatus: "Failed",
          statusCode: 401
        }
      );

      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });

    }

    // 3. Verify password

    const isPasswordValid = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!isPasswordValid) {

      logAuth(req, "warn",
        "Login failed - invalid credentials",
        {
          action: "LOGIN",
          loginStatus: "Failed",
          statusCode: 401
        }
      );

      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });

    }

    // 4. Attach authenticated user information

req.user = {
  id: user.id,
  username: user.username,
  email: user.email,
  role: user.role
};

    // 5. Generate access and refresh tokens

    const tokens = await createAuthSession(user.id);

    // 6. Log successful login

    logAuth(req, "info", "Login successful", {
      action: "LOGIN",
      loginStatus: "Success",
      statusCode: 200
    });

    logAuth(req, "info", "Refresh token issued", {
      action: "REFRESH_TOKEN_CREATE",
      statusCode: 200
    });

    // Prevent caching of authentication tokens

    res.set("Cache-Control", "no-store");

    // 7. Return successful response

    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        user: {
          id: user.id,
          username: user.username,
          email: user.email
        },
        ...tokens
      }
    });

  } catch (error) {

    logAuth(req, "error", "Internal login error", {
      action: "LOGIN",
      loginStatus: "Failed",
      statusCode: 500,
      errorCode: error.code,
      errorType: error.name
    });

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });

  }

};

// ==========================================
// LOGOUT USER
// ==========================================

const logout = async (req, res) => {

  try {

    const token = req.token;
    const userId = req.user.id;
    const sessionId = req.tokenPayload.sid;

    const expiresAt = new Date(
      req.tokenPayload.exp * 1000
    );

    // 1. Revoke the current login session

    await RefreshToken.revokeSession(
      sessionId,
      userId
    );

    logAuth(req, "info", "Refresh token session revoked", {
      action: "SESSION_REVOKE"
    });

    // 2. Blacklist the current JWT access token

    await RevokedToken.revoke(
      token,
      expiresAt
    );

    logAuth(req, "info", "Access token revoked", {
      action: "ACCESS_TOKEN_REVOKE"
    });

    // 3. Record successful logout

    logAuth(req, "info", "Logout successful", {
      action: "LOGOUT",
      statusCode: 200
    });

    return res.status(200).json({
      success: true,
      message: "Logged out successfully"
    });

  } catch (error) {

    logAuth(req, "error", "Internal logout error", {
      action: "LOGOUT",
      statusCode: 500,
      errorCode: error.code,
      errorType: error.name
    });

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });

  }

};

// ==========================================
// EXPORT CONTROLLERS
// ==========================================

// ==========================================
// REFRESH ACCESS TOKEN
// ==========================================

const refresh = async (req, res) => {

  try {

    // Prevent caching of token responses
    res.setHeader("Cache-Control", "no-store");

    
    // 2. Validate refresh token format
    if (!isValidRefreshTokenFormat(refresh_token)) {

      logAuth(req, "warn", "Invalid refresh token format", {
        action: "REFRESH_TOKEN",
        statusCode: 400
      });

      return res.status(400).json({
        success: false,
        message: "A valid refresh token is required"
      });

    }

    // 3. Find existing refresh token
    const existingToken =
      await RefreshToken.findByToken(refresh_token);

    if (!existingToken) {

      logAuth(req, "warn", "Refresh token not found", {
        action: "REFRESH_TOKEN",
        statusCode: 401
      });

      return res.status(401).json({
        success: false,
        message: "Invalid or expired refresh token"
      });

    }

    // 4. Verify API key and refresh token ownership
    const tokenUserId = existingToken.user_id;

    // 5. Generate replacement refresh token
    const newRefreshToken = generateRefreshToken();

    const expiresAt = getRefreshTokenExpiry();

    // 6. Perform transactional token rotation
const result = await RefreshToken.rotate({
  oldToken: refresh_token,
  newToken: newRefreshToken,
  expiresAt,
  expectedUserId: tokenUserId
});

    // 7. Handle rejected token rotation
    if (!result.success) {

      const statusCode =
        result.reason === "AUTH_IDENTITY_MISMATCH"
          ? 403
          : 401;

      logAuth(req, "warn", "Refresh token request rejected", {
  action: "REFRESH_TOKEN",
  userId: tokenUserId,
  reason: result.reason,
  statusCode
});

      return res.status(statusCode).json({
        success: false,
        message: statusCode === 403
          ? "Refresh token ownership mismatch"
          : "Invalid or expired refresh token. Please login again."
      });

    }

    // 8. Retrieve authenticated user
    const user = await User.findById(result.userId);

    if (!user) {

      logAuth(req, "warn", "Refresh failed - user not found", {
        action: "REFRESH_TOKEN",
        statusCode: 401
      });

      return res.status(401).json({
        success: false,
        message: "User not found. Please login again."
      });

    }

    // Attach authenticated user information
req.user = {
  id: user.id,
  username: user.username,
  email: user.email,
  role: user.role
};

    // 9. Generate new JWT access token
    const accessToken = generateToken(
      result.userId,
      result.sessionId
    );

    // 10. Record successful token rotation
    logAuth(req, "info", "Access token refreshed successfully", {
      action: "REFRESH_TOKEN",
      statusCode: 200
    });

    logAuth(req, "info", "Refresh token rotated successfully", {
      action: "TOKEN_ROTATION",
      statusCode: 200
    });

    // 11. Return new tokens
    return res.status(200).json({
      success: true,
      message: "Token refreshed successfully",
      data: {
        token: accessToken,
        refresh_token: newRefreshToken,
        refresh_token_expires_at: expiresAt
      }
    });

  } catch (error) {

    logAuth(req, "error", "Internal refresh token error", {
      action: "REFRESH_TOKEN",
      statusCode: 500,
      errorCode: error.code,
      errorType: error.name
    });

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });

  }

};

module.exports = {
  register,
  login,
  logout,
  refresh
};