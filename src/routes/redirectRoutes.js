const express = require("express");

const {
  redirectToOriginalUrl,
  redirectFromQRCode
} = require("../controllers/redirectController");

const {
  redirectRateLimiter
} = require("../middleware/rateLimiter");

const router = express.Router();

// ==========================================
// 1. PREVENT HEAD REQUESTS FROM RECORDING
//    QR SCANS
// ==========================================

router.head("/q/:shortCode", (req, res) => {

  res.set("Allow", "GET");

  return res.status(405).end();

});

// ==========================================
// 2. PREVENT HEAD REQUESTS FROM RECORDING
//    NORMAL CLICKS
// ==========================================

router.head("/:shortCode", (req, res) => {

  res.set("Allow", "GET");

  return res.status(405).end();

});

// ==========================================
// 3. PUBLIC QR CODE REDIRECT
// ==========================================

router.get(

  "/q/:shortCode",

  redirectRateLimiter,

  redirectFromQRCode

);

// ==========================================
// 4. PUBLIC NORMAL SHORTLINK REDIRECT
// ==========================================

router.get(

  "/:shortCode",

  redirectRateLimiter,

  redirectToOriginalUrl

);

module.exports = router;