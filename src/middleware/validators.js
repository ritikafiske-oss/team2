const logger = require("../config/logger");
const { body, validationResult } = require("express-validator");

// ==========================================
// HANDLE VALIDATION ERRORS
// ==========================================

const validate = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {

    // Extract field names and validation messages
    const validationErrors = errors.array().map((error) => ({
      field: error.path,
      message: error.msg
    }));

    // Record validation failure
    logger.warn("Request validation failed", {
      category: "validation",
      requestId: req.requestId,
      userId: req.user?.id ?? null,
      username: req.user?.username,
      action: "VALIDATE",
      endpoint: typeof req.route?.path === "string"
        ? `${req.baseUrl}${req.route.path}`
        : "unmatched-or-unresolved",
      method: req.method,
      statusCode: 400,

      // Record failed field names
      failedFields: [
        ...new Set(validationErrors.map((error) => error.field))
      ].join(", "),

      // Record validation failure reasons
      reason: validationErrors
        .map((error) => `${error.field}: ${error.message}`)
        .join("; ")
    });

    // Return validation error response
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: validationErrors
    });
  }

  next();
};

// ==========================================
// REGISTRATION VALIDATION
// ==========================================

const registerValidator = [
  body("username")
    .isString()
    .bail()
    .trim()
    .isLength({ min: 3, max: 50 })
    .withMessage("Username must be between 3 and 50 characters"),

  body("email")
    .isString()
    .bail()
    .trim()
    .isEmail()
    .withMessage("Enter a valid email address")
    .bail()
    .isLength({ max: 100 })
    .withMessage("Email must not exceed 100 characters"),

  body("password")
    .isString()
    .bail()
    .isLength({ min: 8 })
    .withMessage("Password must contain at least 8 characters")
    .bail()
    .custom((password) => {
      if (Buffer.byteLength(password, "utf8") > 72) {
        throw new Error("Password must not exceed 72 bytes");
      }
      return true;
    }),

  validate
];

// ==========================================
// LOGIN VALIDATION
// ==========================================

const loginValidator = [
  body("email")
    .isString()
    .bail()
    .trim()
    .isEmail()
    .withMessage("Enter a valid email address"),

  body("password")
    .isString()
    .bail()
    .notEmpty()
    .withMessage("Password is required")
    .bail()
    .custom((password) => {
      if (Buffer.byteLength(password, "utf8") > 72) {
        throw new Error("Invalid password length");
      }
      return true;
    }),

  validate
];

// ==========================================
// URL SHORTENING VALIDATION
// ==========================================

const shortenUrlValidator = [

  // Validate original URL
  body("original_url")
    .isString()
    .withMessage("Original URL is required")
    .bail()
    .trim()
    .isLength({ min: 1, max: 2048 })
    .withMessage("URL must not exceed 2048 characters")
    .bail()
    .isURL({
      protocols: ["http", "https"],
      require_protocol: true,
      require_valid_protocol: true,
      allow_auth: false
    })
    .withMessage("Enter a valid HTTP or HTTPS URL"),

  // Validate custom alias
  body("custom_alias")
    .optional()
    .isString()
    .bail()
    .trim()
    .isLength({ min: 3, max: 50 })
    .withMessage("Custom alias must be between 3 and 50 characters")
    .bail()
    .matches(/^[a-zA-Z0-9-]+$/)
    .withMessage("Custom alias can only contain letters, numbers and hyphens"),

  // Validate title
  body("title")
    .optional()
    .isString()
    .bail()
    .trim()
    .isLength({ max: 200 })
    .withMessage("Title must not exceed 200 characters"),

  // Validate description
  body("description")
    .optional()
    .isString()
    .withMessage("Description must be a string")
    .bail()
    .custom((value) => {
      if (Buffer.byteLength(value, "utf8") > 65535) {
        throw new Error("Description is too long");
      }
      return true;
    }),

  // Validate expiration date
  body("expires_at")
    .optional()
    .isString()
    .bail()
    .isISO8601({ strict: true })
    .withMessage("Expiration date must be in ISO format")
    .bail()
    .custom((value) => {
      const expiration = new Date(value);

      if (!Number.isFinite(expiration.getTime()) ||
          expiration <= new Date()) {
        throw new Error("Expiration date must be in the future");
      }

      return true;
    }),

  validate
];

const updateUrlValidator = (req, res, next) => {

  const allowedFields = [
    "original_url",
    "title",
    "description",
    "expires_at"
  ];

  if (
    !req.body ||
    typeof req.body !== "object" ||
    Array.isArray(req.body)
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid request body"
    });
  }

  const invalidFields = Object.keys(req.body).filter(
    (field) => !allowedFields.includes(field)
  );

  if (invalidFields.length > 0) {
    return res.status(400).json({
      success: false,
      message: "Request contains unsupported fields",
      fields: invalidFields
    });
  }

  const {
    original_url,
    title,
    description,
    expires_at
  } = req.body;

  // Validate original URL
  try {

    if (
      typeof original_url !== "string" ||
      original_url.length > 2048
    ) {
      throw new Error("Invalid URL");
    }

    const parsedUrl = new URL(original_url);

    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      throw new Error("Invalid protocol");
    }

  } catch {

    return res.status(400).json({
      success: false,
      message: "A valid HTTP or HTTPS original_url is required"
    });
  }

  // Validate title
  if (
    title !== undefined &&
    title !== null &&
    (typeof title !== "string" || title.length > 200)
  ) {
    return res.status(400).json({
      success: false,
      message: "Title must not exceed 200 characters"
    });
  }

  // Validate description
  if (
    description !== undefined &&
    description !== null &&
    (
      typeof description !== "string" ||
      Buffer.byteLength(description, "utf8") > 65535
    )
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid description"
    });
  }

  // Validate expiration
  if (expires_at !== undefined && expires_at !== null) {

    if (
      typeof expires_at !== "string" ||
      !Number.isFinite(Date.parse(expires_at)) ||
      Date.parse(expires_at) <= Date.now()
    ) {
      return res.status(400).json({
        success: false,
        message: "Expiration must be a valid future date"
      });
    }
  }

  next();
};

// ==========================================
// EXPORT VALIDATORS
// ==========================================

module.exports = {
  registerValidator,
  loginValidator,
  shortenUrlValidator,
  updateUrlValidator
};