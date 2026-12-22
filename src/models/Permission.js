const db = require("../config/knex");

class Permission {

    // Retrieve permissions assigned to a user
    static async findByUserId(userId) {
        return db("user_permissions")
            .where({ user_id: userId })
            .first();
    }

    // Create or update user permissions
    static async assign(userId, permissions) {
        const data = {
            can_view: permissions.can_view,
            can_create: permissions.can_create,
            can_update: permissions.can_update,
            can_delete: permissions.can_delete
        };

        await db("user_permissions")
            .insert({
                user_id: userId,
                ...data
            })
            .onConflict("user_id")
            .merge({
                ...data,
                updated_at: db.fn.now()
            });

        return this.findByUserId(userId);
    }

    // Check whether a user has a specific permission
    static async hasPermission(userId, permission) {
        const allowedPermissions = [
            "can_view",
            "can_create",
            "can_update",
            "can_delete"
        ];

        if (!allowedPermissions.includes(permission)) {
            return false;
        }

        const record = await this.findByUserId(userId);

        if (!record) {
            return false;
        }

        return record[permission] === 1 ||
               record[permission] === true;
    }
}

module.exports = Permission;