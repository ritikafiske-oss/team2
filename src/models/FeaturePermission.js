const db = require("../config/knex");

const FEATURES = [
    "shortlinks",
    "qr_codes"
];

const PERMISSIONS = [
    "can_view",
    "can_create",
    "can_update",
    "can_delete"
];

class FeaturePermission {

    // Validate feature name
    static isValidFeature(feature) {
        return FEATURES.includes(feature);
    }

    // Validate permission name
    static isValidPermission(permission) {
        return PERMISSIONS.includes(permission);
    }

    // Get all feature permissions for a user
    static async findByUserId(userId) {

        const records = await db("user_feature_permissions")
            .where({ user_id: userId });

        return FEATURES.map((feature) => {

            const record = records.find(
                (item) => item.feature === feature
            );

            return {
                feature,
                can_view: Boolean(record?.can_view),
                can_create: Boolean(record?.can_create),
                can_update: Boolean(record?.can_update),
                can_delete: Boolean(record?.can_delete)
            };
        });
    }

    // Get permissions for a particular feature
    static async findByFeature(userId, feature) {

        if (!this.isValidFeature(feature)) {
            return null;
        }

        return db("user_feature_permissions")
            .where({
                user_id: userId,
                feature
            })
            .first();
    }

    // Assign or update feature permissions
    static async assign(userId, feature, permissions) {

        if (!this.isValidFeature(feature)) {
            throw new Error("Invalid feature");
        }

        if (
            !permissions ||
            !PERMISSIONS.every(
                (permission) =>
                    typeof permissions[permission] === "boolean"
            )
        ) {
            throw new Error("Invalid permission values");
        }

        const data = {
            can_view: permissions.can_view,
            can_create: permissions.can_create,
            can_update: permissions.can_update,
            can_delete: permissions.can_delete
        };

        await db("user_feature_permissions")
            .insert({
                user_id: userId,
                feature,
                ...data
            })
            .onConflict(["user_id", "feature"])
            .merge({
                ...data,
                updated_at: db.fn.now()
            });

        return this.findByFeature(userId, feature);
    }

    // Check whether a user has a specific permission
    static async hasPermission(userId, feature, permission) {

        if (
            !this.isValidFeature(feature) ||
            !this.isValidPermission(permission)
        ) {
            return false;
        }

        const record = await this.findByFeature(
            userId,
            feature
        );

        if (!record) {
            return false;
        }

        return (
            record[permission] === true ||
            record[permission] === 1
        );
    }

    // Revoke all permissions for a particular feature
    static async revoke(userId, feature) {

        return this.assign(userId, feature, {
            can_view: false,
            can_create: false,
            can_update: false,
            can_delete: false
        });
    }
}

module.exports = FeaturePermission;