const db = require("../src/config/knex");
const ApiKey = require("../src/models/ApiKey");
const logger = require("../src/config/logger");

async function generateAdminApiKey() {
    try {
        const email = process.argv[2];

        if (!email) {
            throw new Error("Please provide the Superadmin email");
        }

        const user = await db("users")
            .where({
                email: email,
                role: "superadmin"
            })
            .first("id", "username", "role");

        if (!user) {
            throw new Error("Superadmin account not found");
        }

        const existingKey = await ApiKey.findByUserId(user.id);

        if (existingKey) {
            throw new Error("API key already exists. Use key rotation instead.");
        }

        const apiKey = await ApiKey.create(user.id);

        logger.info("Superadmin API key generated", {
            category: "auth",
            userId: user.id,
            action: "ADMIN_API_KEY_CREATED"
        });

        console.log("Superadmin API key generated successfully!");
        console.log("User ID:", user.id);
        console.log("Username:", user.username);
        console.log("Role:", user.role);
        console.log("API Key:", apiKey);
        console.log("Save this key securely.");

    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;

    } finally {
        await db.destroy();
    }
}

generateAdminApiKey();