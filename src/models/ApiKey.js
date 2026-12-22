const db = require("../config/knex");

const {
    generateApiKey,
    hashApiKey,
    getApiKeyPrefix,
    isValidApiKey
} = require("../utils/apiKey");

class ApiKey {

    // Generate or rotate an API key for a user
    static async create(userId, expiresAt = null, connection = db) {

        const apiKey = generateApiKey();

        const data = {
            user_id: userId,
            key_hash: hashApiKey(apiKey),
            key_prefix: getApiKeyPrefix(apiKey),
            is_active: true,
            expires_at: expiresAt,
            revoked_at: null,
            last_used_at: null
        };

        await connection("api_keys")
            .insert(data)
            .onConflict("user_id")
            .merge({
                ...data,
                updated_at: connection.fn.now()
            });

        // Return original key only when generated
        return apiKey;
    }

    // Find and verify an active API key
    static async findByKey(apiKey) {

        if (!isValidApiKey(apiKey)) {
            return null;
        }

        return db("api_keys")
            .where({
                key_hash: hashApiKey(apiKey),
                is_active: true
            })
            .whereNull("revoked_at")
            .where(function () {
                this.whereNull("expires_at")
                    .orWhere("expires_at", ">", db.fn.now());
            })
            .first("id", "user_id");
    }

    // Retrieve safe API key information
    static async findByUserId(userId) {

        return db("api_keys")
            .where({ user_id: userId })
            .first(
                "id",
                "user_id",
                "key_prefix",
                "is_active",
                "expires_at",
                "last_used_at",
                "revoked_at",
                "created_at",
                "updated_at"
            );
    }

    // Track API key usage
    static async updateLastUsed(keyId) {

        return db("api_keys")
            .where({ id: keyId })
            .update({
                last_used_at: db.fn.now()
            });
    }

    // Revoke API key
    static async revoke(userId) {

        return db("api_keys")
            .where({ user_id: userId })
            .update({
                is_active: false,
                revoked_at: db.fn.now(),
                updated_at: db.fn.now()
            });
    }
}

module.exports = ApiKey;