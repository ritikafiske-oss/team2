const logger = require("../config/logger");
const QRCode = require("qrcode");
const path = require("path");
const fs = require("fs").promises;
const crypto = require("crypto");

require("dotenv").config();

// QR code storage directory
const QR_DIRECTORY = path.resolve(
  process.env.QR_CODE_DIR || "public/qr-codes"
);

// ==========================================
// GENERATE QR CODE
// ==========================================

const generateQRCode = async (shortCode) => {

  // Validate short code
  if (
    typeof shortCode !== "string" ||
    !/^[a-zA-Z0-9_-]{1,10}$/.test(shortCode)
  ) {
    throw new Error("Invalid short code");
  }

  // Read base URL
  const baseUrl = (
    process.env.BASE_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");

  // QR code contains the shortened URL
  const shortUrl = `${baseUrl}/${shortCode}`;

  // Ensure storage directory exists
  await fs.mkdir(QR_DIRECTORY, {
    recursive: true
  });

  // Generate unique filename
  const fileName =
    `${shortCode}-${crypto.randomUUID()}.png`;

  const filePath = path.join(
    QR_DIRECTORY,
    fileName
  );

  // Read QR code size
  const size = Number(
    process.env.QR_CODE_DEFAULT_SIZE || 300
  );

  if (
    !Number.isInteger(size) ||
    size < 100 ||
    size > 2000
  ) {
    throw new Error("Invalid QR code size");
  }

  try {

    // Generate QR code image
    await QRCode.toFile(filePath, shortUrl, {
      type: "png",
      width: size,
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: "#000000",
        light: "#FFFFFF"
      }
    });

    return {
      fileName,
      filePath,
      shortUrl
    };

  } catch (error) {

    // Remove incomplete file if generation fails
    await fs.unlink(filePath).catch(() => {});

    throw error;
  }
};

// ==========================================
// DELETE QR CODE FILE SAFELY
// ==========================================

const deleteQRFile = async (fileName) => {

  if (!fileName) return true;

  try {

    // Prevent invalid filenames and path traversal
    if (
      typeof fileName !== "string" ||
      !/^[a-zA-Z0-9_-]+\.png$/.test(fileName)
    ) {
      throw new Error("Invalid QR filename");
    }

    const filePath = path.join(
      QR_DIRECTORY,
      fileName
    );

    await fs.unlink(filePath);

    logger.info("QR file deleted successfully", {
      category: "application",
      action: "QR_FILE_DELETE"
    });

    return true;

  } catch (error) {

    // File is already absent
    if (error.code === "ENOENT") {
      return true;
    }

    logger.error("QR file cleanup failed", {
      category: "error",
      action: "QR_FILE_CLEANUP_ERROR",
      errorType: error.name,
      errorCode: error.code
    });

    return false;
  }
};

module.exports = {
  generateQRCode,
  deleteQRFile,
  QR_DIRECTORY
};