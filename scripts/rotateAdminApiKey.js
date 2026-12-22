const db = require("../src/config/knex");
const ApiKey = require("../src/models/ApiKey");
const logger = require("../src/config/logger");

async function rotateAdminApiKey() {

    try {

        const email = process.argv[2];

        // 1. Validate email argument
        if (!email) {
            throw new Error(
                "Please provide the Superadmin email"
            );
        }

        // 2. Perform secure API key rotation
        const result = await db.transaction(async (trx) => {

            // Find and lock Superadmin account
            const user = await trx("users")
                .where({
                    email: email,
                    role: "superadmin"
                })
                .forUpdate()
                .first("id", "username", "role");

            if (!user) {
                throw new Error(
                    "Superadmin account not found"
                );
            }

            // Find and lock existing API key
            const existingKey = await trx("api_keys")
                .where("user_id", user.id)
                .forUpdate()
                .first("id");

            if (!existingKey) {
                throw new Error(
                    "No existing API key found. Use key generation instead."
                );
            }

            // Generate replacement API key
            const apiKey = await ApiKey.create(
                user.id,
                null,
                trx
            );

            return {
                user,
                apiKey
            };

        });

        // 3. Display new API key once
        console.log("Superadmin API key rotated successfully!");
        console.log("User ID:", result.user.id);
        console.log("Username:", result.user.username);
        console.log("Role:", result.user.role);
        console.log("API Key:", result.apiKey);
        console.log("Previous API key is now invalid.");
        console.log("Save the new key securely.");

        // 4. Record successful rotation
        logger.info("Superadmin API key rotated", {
            category: "auth",
            userId: result.user.id,
            action: "ADMIN_API_KEY_ROTATED"
        });

    } catch (error) {

        logger.error("Superadmin API key rotation failed", {
            category: "auth",
            action: "ADMIN_API_KEY_ROTATION_FAILED",
            errorType: error.name,
            errorCode: error.code
        });

        console.error(error.message);
        process.exitCode = 1;

    } finally {

        await db.destroy();

    }

}

rotateAdminApiKey();