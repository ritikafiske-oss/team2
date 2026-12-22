const jwt = require("jsonwebtoken");
const crypto = require("crypto");

require("dotenv").config();

// ==========================================
// 1. GENERATE JWT ACCESS TOKEN
// ==========================================

const generateToken = (userId, sessionId) => {

  const payload = {
    id: userId
  };

  // Associate access token with login session
  if (sessionId) {
    payload.sid = sessionId;
  }

  return jwt.sign(
    payload,
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      expiresIn: process.env.JWT_EXPIRE,
      jwtid: crypto.randomUUID()
    }
  );

};

// ==========================================
// 2. VERIFY JWT ACCESS TOKEN
// ==========================================

const verifyToken = (token) => {

  return jwt.verify(
    token,
    process.env.JWT_SECRET,
    {
      algorithms: ["HS256"]
    }
  );

};

// ==========================================
// 3. EXPORT FUNCTIONS
// ==========================================

module.exports = {
  generateToken,
  verifyToken
};