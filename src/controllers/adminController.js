const User = require("../models/User");
const FeaturePermission = require("../models/FeaturePermission");
const logger = require("../config/logger");

const FEATURES = [
    "shortlinks",
    "qr_codes"
];

// Get all feature permissions of a user
const getUserPermissions = async (req, res) => {
    try {
        const userId = Number(req.params.userId);

        if (!Number.isSafeInteger(userId) || userId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID"
            });
        }

        const user = await User.findById(userId);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        let permissions;

        if (user.role === "superadmin") {
            permissions = FEATURES.map((feature) => ({
                feature,
                can_view: true,
                can_create: true,
                can_update: true,
                can_delete: true
            }));
        } else {
            permissions = await FeaturePermission.findByUserId(
                userId
            );
        }

        return res.status(200).json({
            success: true,
            data: {
                user_id: user.id,
                username: user.username,
                role: user.role,
                permissions
            }
        });

    } catch (error) {
        logger.error("Failed to retrieve user permissions", {
            category: "auth",
            userId: req.user?.id,
            action: "GET_FEATURE_PERMISSIONS",
            errorType: error.name,
            requestId: req.requestId,
            statusCode: 500
        });

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// Assign or update feature permissions
const updateUserPermissions = async (req, res) => {
    try {
        const userId = Number(req.params.userId);
        const feature = req.params.feature;

        if (!Number.isSafeInteger(userId) || userId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID"
            });
        }

        if (!FEATURES.includes(feature)) {
            return res.status(400).json({
                success: false,
                message: "Invalid feature",
                allowed_features: FEATURES
            });
        }

        const {
            can_view,
            can_create,
            can_update,
            can_delete
        } = req.body || {};

        const permissions = {
            can_view,
            can_create,
            can_update,
            can_delete
        };

        if (
            Object.values(permissions).some(
                value => typeof value !== "boolean"
            )
        ) {
            return res.status(400).json({
                success: false,
                message: "All four permissions must be boolean values"
            });
        }

        const user = await User.findById(userId);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        if (user.role !== "user") {
            return res.status(403).json({
                success: false,
                message: "Cannot modify Superadmin permissions"
            });
        }

        await FeaturePermission.assign(
            userId,
            feature,
            permissions
        );

        logger.info("Feature permissions updated successfully", {
            category: "auth",
            userId: req.user.id,
            action: "UPDATE_FEATURE_PERMISSIONS",
            reason: `Target user: ${userId}; Feature: ${feature}; ${JSON.stringify(permissions)}`,
            requestId: req.requestId,
            statusCode: 200
        });

        return res.status(200).json({
            success: true,
            message: "Feature permissions updated successfully",
            data: {
                user_id: userId,
                feature,
                permissions
            }
        });

    } catch (error) {
        logger.error("Failed to update feature permissions", {
            category: "auth",
            userId: req.user?.id,
            action: "UPDATE_FEATURE_PERMISSIONS",
            errorType: error.name,
            requestId: req.requestId,
            statusCode: 500
        });

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// Revoke all permissions for a feature
const revokeUserPermissions = async (req, res) => {
    try {
        const userId = Number(req.params.userId);
        const feature = req.params.feature;

        if (!Number.isSafeInteger(userId) || userId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID"
            });
        }

        if (!FEATURES.includes(feature)) {
            return res.status(400).json({
                success: false,
                message: "Invalid feature",
                allowed_features: FEATURES
            });
        }

        const user = await User.findById(userId);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        if (user.role !== "user") {
            return res.status(403).json({
                success: false,
                message: "Cannot revoke Superadmin permissions"
            });
        }

        await FeaturePermission.revoke(userId, feature);

        logger.info("Feature permissions revoked successfully", {
            category: "auth",
            userId: req.user.id,
            action: "REVOKE_FEATURE_PERMISSIONS",
            reason: `Target user: ${userId}; Feature: ${feature}`,
            requestId: req.requestId,
            statusCode: 200
        });

        return res.status(200).json({
            success: true,
            message: "Feature permissions revoked successfully",
            data: {
                user_id: userId,
                feature,
                permissions: {
                    can_view: false,
                    can_create: false,
                    can_update: false,
                    can_delete: false
                }
            }
        });

    } catch (error) {
        logger.error("Failed to revoke feature permissions", {
            category: "auth",
            userId: req.user?.id,
            action: "REVOKE_FEATURE_PERMISSIONS",
            errorType: error.name,
            requestId: req.requestId,
            statusCode: 500
        });

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

module.exports = {
    getUserPermissions,
    updateUserPermissions,
    revokeUserPermissions
};