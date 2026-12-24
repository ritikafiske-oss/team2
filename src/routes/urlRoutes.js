const express = require("express");

const {
  generateQR,
  viewQR,
  downloadQR,
  regenerateQR,
  deleteQR
} = require("../controllers/qrController");

const {
  getShortlinkQRReport,
  getAllShortlinkQRReport
} = require("../controllers/qrReportController");

const {
  shortenUrl,
  getUrlDetails,
  getUserUrls,
  updateUrl,
  deleteUrl,
  toggleUrlStatus
} = require("../controllers/urlController");

const {
  authenticate,
  requireFeaturePermission
} = require("../middleware/authMiddleware");

const {
  shortenUrlValidator,
  updateUrlValidator
} = require("../middleware/validators");

const router = express.Router();

// ==========================================
// 1. CREATE SHORTENED URL
// ==========================================

router.post(
  "/shorten",
  authenticate,
  requireFeaturePermission("shortlinks", "can_create"),
  shortenUrlValidator,
  shortenUrl
);

// ==========================================
// 2. GET USER'S URLs
// ==========================================

router.get(
  "/",
  authenticate,
  requireFeaturePermission("shortlinks", "can_view"),
  getUserUrls
);

// ==========================================
// 3. GET ALL SHORTLINK QR REPORT
// ==========================================

router.get(
  "/qr/report",
  authenticate,
  requireFeaturePermission("qr_codes", "can_view"),
  getAllShortlinkQRReport
);

// ==========================================
// 4. GET SINGLE SHORTLINK QR REPORT
// ==========================================

router.get(
  "/:shortCode/qr/report",
  authenticate,
  requireFeaturePermission("qr_codes", "can_view"),
  getShortlinkQRReport
);

// ==========================================
// 5. GET URL DETAILS
// ==========================================

router.get(
  "/:shortCode",
  authenticate,
  requireFeaturePermission("shortlinks", "can_view"),
  getUrlDetails
);

// ==========================================
// 6. UPDATE URL
// ==========================================

router.put(
  "/:shortCode",
  authenticate,
  requireFeaturePermission("shortlinks", "can_update"),
  updateUrlValidator,
  updateUrl
);

// ==========================================
// 7. DELETE URL
// ==========================================

router.delete(
  "/:shortCode",
  authenticate,
  requireFeaturePermission("shortlinks", "can_delete"),
  deleteUrl
);

// ==========================================
// 8. TOGGLE URL ACTIVE STATUS
// ==========================================

router.patch(
  "/:shortCode/toggle",
  authenticate,
  requireFeaturePermission("shortlinks", "can_update"),
  toggleUrlStatus
);

// ==========================================
// 9. GENERATE QR CODE
// ==========================================

router.post(
  "/:shortCode/qr",
  authenticate,
  requireFeaturePermission("qr_codes", "can_create"),
  generateQR
);

// ==========================================
// 10. VIEW QR CODE
// ==========================================

router.get(
  "/:shortCode/qr",
  authenticate,
  requireFeaturePermission("qr_codes", "can_view"),
  viewQR
);

// ==========================================
// 11. DOWNLOAD QR CODE
// ==========================================

router.get(
  "/:shortCode/qr/download",
  authenticate,
  requireFeaturePermission("qr_codes", "can_view"),
  downloadQR
);

// ==========================================
// 12. REGENERATE QR CODE
// ==========================================

router.put(
  "/:shortCode/qr",
  authenticate,
  requireFeaturePermission("qr_codes", "can_update"),
  regenerateQR
);

// ==========================================
// 13. DELETE QR CODE
// ==========================================

router.delete(
  "/:shortCode/qr",
  authenticate,
  requireFeaturePermission("qr_codes", "can_delete"),
  deleteQR
);

module.exports = router;