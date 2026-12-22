const db = require("../config/knex");
const bcrypt = require("bcryptjs");
const ApiKey = require("../models/ApiKey");
const logger = require("../config/logger");
const { isEmail } = require("validator");

const safeFields = [
    "id",
    "username",
    "email",
    "role",
    "created_at",
    "updated_at"
];

const validId = (id) =>
    Number.isSafeInteger(id) && id > 0;

// Common error handler
const handleError = (req, res, error, action) => {
    logger.error("User management operation failed", {
        category: "auth",
        userId: req.user?.id,
        action,
        requestId: req.requestId,
        errorCode: error.code,
        errorType: error.name
    });

    if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
            success: false,
            message: "Email or username already exists"
        });
    }

    return res.status(500).json({
        success: false,
        message: "Internal server error"
    });
};

const { sendEmail } = require("../services/emailService");
const welcomeEmail = require("../templates/welcomeEmail");


// 1. CREATE USER
const createUser = async (req, res) => {
    try {
        const { username, email, password } = req.body || {};

        if (
            typeof username !== "string" ||
            username.trim().length < 3 ||
            username.trim().length > 50 ||
            typeof email !== "string" ||
            email.length > 100 ||
            !isEmail(email) ||
            typeof password !== "string" ||
            password.length < 8 ||
            Buffer.byteLength(password, "utf8") > 72
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid username, email or password"
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const result = await db.transaction(async (trx) => {

            const [userId] = await trx("users").insert({
                username: username.trim(),
                email: email.toLowerCase(),
                password_hash: passwordHash,
                role: "user"
            });

           

            const user = await trx("users")
                .where({ id: userId })
                .first(...safeFields);

            return {
                user               
            };
        });

        logger.info("User created by Superadmin", {
            category: "auth",
            userId: req.user.id,
            action: "ADMIN_CREATE_USER",
            reason: `Target user: ${result.user.id}`,
            requestId: req.requestId
        });

        // =====================================
        // AUTOMATIC WELCOME EMAIL
        // =====================================

        let emailStatus = "pending";

        try {
            const emailContent = welcomeEmail({
    username: username.trim(),
    email: email.toLowerCase()
});

            const mailResult = await sendEmail({
                to: email.toLowerCase(),
                ...emailContent
            });

            if (mailResult.success) {
                emailStatus = "sent";

                logger.info("Welcome email accepted by SMTP", {
                    category: "email",
                    userId: result.user.id,
                    action: "WELCOME_EMAIL_SENT",
                    requestId: req.requestId
                });

            } else if (mailResult.skipped) {
                emailStatus = "disabled";

            } else {
                emailStatus = "failed";

                logger.warn("Welcome email was not accepted", {
                    category: "email",
                    userId: result.user.id,
                    action: "WELCOME_EMAIL_FAILED",
                    requestId: req.requestId
                });
            }

        } catch (emailError) {
            emailStatus = "failed";

            logger.error("Failed to send welcome email", {
                category: "email",
                userId: result.user.id,
                action: "WELCOME_EMAIL_FAILED",
                errorType: emailError.name,
                requestId: req.requestId
            });
        }

        // =====================================
        // API RESPONSE
        // =====================================

        res.setHeader("Cache-Control", "no-store");

        return res.status(201).json({
            success: true,
            message: "User created successfully",
            data: {
                ...result,
                email_status: emailStatus
            }
        });

    } catch (error) {
        return handleError(req, res, error, "ADMIN_CREATE_USER");
    }
};


// 2. LIST ALL USERS
const getAllUsers = async (req, res) => {
    try {
        const users = await db("users")
            .select(...safeFields)
            .orderBy("id", "desc");

        return res.status(200).json({
            success: true,
            total: users.length,
            data: users
        });

    } catch (error) {
        return handleError(req, res, error, "ADMIN_LIST_USERS");
    }
};


// 3. GET SINGLE USER
const getUserById = async (req, res) => {
    try {
        const userId = Number(req.params.userId);

        if (!validId(userId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID"
            });
        }

        const user = await db("users")
            .where({ id: userId })
            .first(...safeFields);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        const apiKeyInfo = await ApiKey.findByUserId(userId);

        return res.status(200).json({
            success: true,
            data: {
                ...user,
                api_key_info: apiKeyInfo || null
            }
        });

    } catch (error) {
        return handleError(req, res, error, "ADMIN_VIEW_USER");
    }
};


// 4. UPDATE USER
const updateUser = async (req, res) => {
    try {
        const userId = Number(req.params.userId);

        if (!validId(userId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID"
            });
        }

        const { username, email } = req.body || {};

        if (
            typeof username !== "string" ||
            username.trim().length < 3 ||
            username.trim().length > 50 ||
            typeof email !== "string" ||
            email.length > 100 ||
            !isEmail(email)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid username or email"
            });
        }

        const user = await db("users")
            .where({ id: userId })
            .first("id", "role");

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        if (user.role !== "user") {
            return res.status(403).json({
                success: false,
                message: "Cannot modify a Superadmin account"
            });
        }

        await db("users")
            .where({
                id: userId,
                role: "user"
            })
            .update({
                username: username.trim(),
                email: email.toLowerCase(),
                updated_at: db.fn.now()
            });

        logger.info("User updated by Superadmin", {
            category: "auth",
            userId: req.user.id,
            action: "ADMIN_UPDATE_USER",
            reason: `Target user: ${userId}`,
            requestId: req.requestId
        });

        return res.status(200).json({
            success: true,
            message: "User updated successfully"
        });

    } catch (error) {
        return handleError(req, res, error, "ADMIN_UPDATE_USER");
    }
};


// 5. DELETE USER
const deleteUser = async (req, res) => {
    try {
        const userId = Number(req.params.userId);

        if (!validId(userId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID"
            });
        }

        const user = await db("users")
            .where({ id: userId })
            .first("id", "role");

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        if (user.role !== "user") {
            return res.status(403).json({
                success: false,
                message: "Cannot delete a Superadmin account"
            });
        }

        const deleted = await db("users")
            .where({
                id: userId,
                role: "user"
            })
            .del();

        if (!deleted) {
            return res.status(409).json({
                success: false,
                message: "User account changed. Please try again."
            });
        }

        logger.info("User deleted by Superadmin", {
            category: "auth",
            userId: req.user.id,
            action: "ADMIN_DELETE_USER",
            reason: `Target user: ${userId}`,
            requestId: req.requestId
        });

        return res.status(200).json({
            success: true,
            message: "User deleted successfully"
        });

    } catch (error) {
        return handleError(req, res, error, "ADMIN_DELETE_USER");
    }
};


module.exports = {
    createUser,
    getAllUsers,
    getUserById,
    updateUser,
    deleteUser
};