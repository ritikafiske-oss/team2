const db = require("../config/knex");
const ApiKey = require("../models/ApiKey");
const logger = require("../config/logger");
const bcrypt = require("bcryptjs");

// Rotate or reissue API key
const rotateApiKey = async (req, res) => {
    try {
        const userId = Number(req.params.userId);

        if (!Number.isSafeInteger(userId) || userId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID"
            });
        }

        const result = await db.transaction(async (trx) => {
            const user = await trx("users")
                .where({ id: userId })
                .forUpdate()
                .first("id", "role");

            if (!user) {
                return { status: 404, message: "User not found" };
            }

            if (user.role !== "user") {
                return {
                    status: 403,
                    message: "Cannot rotate Superadmin API key through this endpoint"
                };
            }

            const apiKey = await ApiKey.create(userId, null, trx);

            return { status: 200, apiKey };
        });

        if (result.status !== 200) {
            return res.status(result.status).json({
                success: false,
                message: result.message
            });
        }

        logger.info("API key rotated successfully", {
            category: "auth",
            userId: req.user.id,
            action: "API_KEY_ROTATED",
            reason: `Target user: ${userId}`,
            requestId: req.requestId
        });

        res.setHeader("Cache-Control", "no-store");

        return res.status(200).json({
            success: true,
            message: "New API key generated successfully",
            data: {
                user_id: userId,
                api_key: result.apiKey
            }
        });

    } catch (error) {
        logger.error("API key rotation failed", {
            category: "auth",
            action: "API_KEY_ROTATION_FAILED",
            userId: req.user?.id,
            requestId: req.requestId,
            errorCode: error.code,
            errorType: error.name
        });

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// Revoke API key
const revokeApiKey = async (req, res) => {
    try {
        const userId = Number(req.params.userId);

        if (!Number.isSafeInteger(userId) || userId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID"
            });
        }

        const result = await db.transaction(async (trx) => {
            const user = await trx("users")
                .where({ id: userId })
                .forUpdate()
                .first("id", "role");

            if (!user) {
                return { status: 404, message: "User not found" };
            }

            if (user.role !== "user") {
                return {
                    status: 403,
                    message: "Cannot revoke Superadmin API key through this endpoint"
                };
            }

            const key = await trx("api_keys")
                .where({ user_id: userId })
                .first("id");

            if (!key) {
                return { status: 404, message: "API key not found" };
            }

            await trx("api_keys")
                .where({ user_id: userId, is_active: true })
                .update({
                    is_active: false,
                    revoked_at: trx.fn.now(),
                    updated_at: trx.fn.now()
                });

            return { status: 200 };
        });

        if (result.status !== 200) {
            return res.status(result.status).json({
                success: false,
                message: result.message
            });
        }

        logger.info("API key revoked successfully", {
            category: "auth",
            userId: req.user.id,
            action: "API_KEY_REVOKED",
            reason: `Target user: ${userId}`,
            requestId: req.requestId
        });

        return res.status(200).json({
            success: true,
            message: "API key revoked successfully"
        });

    } catch (error) {
        logger.error("API key revocation failed", {
            category: "auth",
            action: "API_KEY_REVOCATION_FAILED",
            userId: req.user?.id,
            requestId: req.requestId,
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
// GET CURRENT USER API KEY STATUS
// ==========================================

const getMyApiKey = async (req, res) => {

  try {

    const userId = req.user.id;

    const key = await ApiKey.findByUserId(userId);

    res.setHeader("Cache-Control", "no-store");

    if (!key) {

      return res.status(200).json({
        success: true,
        message: "No API key generated yet",
        data: {
          has_api_key: false
        }
      });

    }

    const isExpired =
      key.expires_at !== null &&
      new Date(key.expires_at).getTime() <= Date.now();

    return res.status(200).json({
      success: true,
      message: "API key information retrieved successfully",
      data: {
        has_api_key: true,
        key_prefix: key.key_prefix,
        is_active: Boolean(key.is_active),
        is_expired: isExpired,
        is_revoked: Boolean(key.revoked_at),
        expires_at: key.expires_at,
        last_used_at: key.last_used_at,
        created_at: key.created_at,
        updated_at: key.updated_at
      }
    });

  } catch (error) {

    logger.error("API key information retrieval failed", {
      category: "auth",
      action: "API_KEY_STATUS_FAILED",
      userId: req.user?.id,
      requestId: req.requestId,
      errorType: error.name,
      statusCode: 500
    });

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });

  }

};

// ==========================================
// GENERATE INITIAL USER API KEY
// ==========================================

const generateMyApiKey = async (req, res) => {

  try {

    const userId = req.user.id;

    const result = await db.transaction(async (trx) => {

      const user = await trx("users")
        .where({ id: userId })
        .forUpdate()
        .first("id", "role");

      if (!user) {
        return {
          status: 404,
          message: "User not found"
        };
      }

      if (user.role !== "user") {
        return {
          status: 403,
          message: "Only normal users can generate API keys through this endpoint"
        };
      }

      const existingKey = await trx("api_keys")
        .where({ user_id: userId })
        .first("id", "is_active", "revoked_at");

      if (existingKey) {

        if (!existingKey.is_active || existingKey.revoked_at) {
          return {
            status: 403,
            message: "API key is inactive or revoked. Please contact the Superadmin."
          };
        }

        return {
          status: 409,
          message: "API key already exists. Use the rotation endpoint."
        };

      }

      const apiKey = await ApiKey.create(
        userId,
        null,
        trx
      );

      return {
        status: 201,
        apiKey
      };

    });

    if (result.status !== 201) {
      return res.status(result.status).json({
        success: false,
        message: result.message
      });
    }

    logger.info("User API key generated successfully", {
      category: "auth",
      userId,
      action: "USER_API_KEY_GENERATED",
      requestId: req.requestId
    });

    res.setHeader("Cache-Control", "no-store");

    return res.status(201).json({
      success: true,
      message: "API key generated successfully",
      data: {
        api_key: result.apiKey
      }
    });

  } catch (error) {

    logger.error("User API key generation failed", {
      category: "auth",
      action: "USER_API_KEY_GENERATION_FAILED",
      userId: req.user?.id,
      requestId: req.requestId,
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
// ROTATE CURRENT USER API KEY
// ==========================================

const rotateMyApiKey = async (req, res) => {

  try {

    const userId = req.user.id;
    const { password } = req.body || {};

    if (
      typeof password !== "string" ||
      !password ||
      Buffer.byteLength(password, "utf8") > 72
    ) {

      return res.status(400).json({
        success: false,
        message: "Current password is required"
      });

    }

    const result = await db.transaction(async (trx) => {

      const user = await trx("users")
        .where({ id: userId })
        .forUpdate()
        .first("id", "role", "password_hash");

      if (!user) {

        return {
          status: 404,
          message: "User not found"
        };

      }

      if (user.role !== "user") {

        return {
          status: 403,
          message: "This operation is restricted to normal users"
        };

      }

      const isPasswordValid = await bcrypt.compare(
        password,
        user.password_hash
      );

      if (!isPasswordValid) {

        return {
          status: 401,
          message: "Invalid password"
        };

      }

      const existingKey = await trx("api_keys")
        .where({ user_id: userId })
        .first(
          "id",
          "is_active",
          "revoked_at",
          "expires_at"
        );

      if (!existingKey) {

        return {
          status: 404,
          message: "API key not found. Generate an API key first."
        };

      }

      if (
        existingKey.revoked_at ||
        !existingKey.is_active
      ) {

        return {
          status: 403,
          message: "API key is disabled. Please contact the Superadmin."
        };

      }

      if (
        existingKey.expires_at &&
        new Date(existingKey.expires_at).getTime() <= Date.now()
      ) {

        return {
          status: 403,
          message: "API key has expired. Please contact the Superadmin."
        };

      }

      const apiKey = await ApiKey.create(
        userId,
        existingKey.expires_at,
        trx
      );

      return {
        status: 200,
        apiKey
      };

    });

    if (result.status !== 200) {

      logger.warn("User API key rotation rejected", {
        category: "auth",
        action: "USER_API_KEY_ROTATION_REJECTED",
        userId,
        requestId: req.requestId,
        statusCode: result.status
      });

      return res.status(result.status).json({
        success: false,
        message: result.message
      });

    }

    logger.info("User API key rotated successfully", {
      category: "auth",
      action: "USER_API_KEY_ROTATED",
      userId,
      requestId: req.requestId,
      statusCode: 200
    });

    res.setHeader("Cache-Control", "no-store");

    return res.status(200).json({
      success: true,
      message: "API key rotated successfully",
      data: {
        api_key: result.apiKey
      }
    });

  } catch (error) {

    logger.error("User API key rotation failed", {
      category: "auth",
      action: "USER_API_KEY_ROTATION_FAILED",
      userId: req.user?.id,
      requestId: req.requestId,
      errorType: error.name,
      statusCode: 500
    });

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });

  }

};

module.exports = {
  rotateApiKey,
  revokeApiKey,
  getMyApiKey,
  generateMyApiKey,
  rotateMyApiKey
};