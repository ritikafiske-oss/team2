const crypto = require("crypto");

require("dotenv").config();

// ==========================================
// 1. REFRESH TOKEN CONFIGURATION
// ==========================================

const TOKEN_BYTES = Number(
  process.env.REFRESH_TOKEN_BYTES || 64
);

const EXPIRE_DAYS = Number(
  process.env.REFRESH_TOKEN_EXPIRE_DAYS || 7
);

// Validate environment configuration
if (
  !Number.isInteger(TOKEN_BYTES) ||
  TOKEN_BYTES < 32 ||
  TOKEN_BYTES > 128
) {
  throw new Error(
    "REFRESH_TOKEN_BYTES must be between 32 and 128"
  );
}

if (
  !Number.isInteger(EXPIRE_DAYS) ||
  EXPIRE_DAYS < 1 ||
  EXPIRE_DAYS > 365
) {
  throw new Error(
    "REFRESH_TOKEN_EXPIRE_DAYS must be between 1 and 365"
  );
}

// ==========================================
// 2. GENERATE SECURE REFRESH TOKEN
// ==========================================

const generateRefreshToken = () => {

  return crypto
    .randomBytes(TOKEN_BYTES)
    .toString("hex");

};

// ==========================================
// 3. GENERATE UNIQUE SESSION ID
// ==========================================

const generateSessionId = () => {

  return crypto.randomUUID();

};

// ==========================================
// 4. CALCULATE TOKEN EXPIRATION
// ==========================================

const getRefreshTokenExpiry = () => {

  return new Date(
    Date.now() + EXPIRE_DAYS * 24 * 60 * 60 * 1000
  );

};

// ==========================================
// 5. VALIDATE REFRESH TOKEN FORMAT
// ==========================================

const isValidRefreshTokenFormat = (token) => {

  return (
    typeof token === "string" &&
    token.length === TOKEN_BYTES * 2 &&
    /^[a-f0-9]+$/.test(token)
  );

};

// ==========================================
// 6. EXPORT FUNCTIONS
// ==========================================

module.exports = {
  generateRefreshToken,
  generateSessionId,
  getRefreshTokenExpiry,
  isValidRefreshTokenFormat
};