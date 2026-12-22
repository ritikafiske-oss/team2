const db = require("../src/config/knex");
const logger = require("../src/config/logger");

async function createSuperadmin() {
    try {
        const email = process.argv[2];

        if (!email) {
            throw new Error("Please provide a registered email address");
        }

        const user = await db("users")
            .where({ email })
            .first("id", "username", "role");

        if (!user) {
            throw new Error("User not found. Register the account first.");
        }

        if (user.role === "superadmin") {
            console.log("This account is already a Superadmin.");
            return;
        }

        await db("users")
            .where({ id: user.id })
            .update({ role: "superadmin" });

        logger.info("Superadmin account promoted", {
            category: "auth",
            userId: user.id,
            action: "SUPERADMIN_PROMOTION"
        });

        console.log("Superadmin created successfully!");
        console.log("User ID:", user.id);
        console.log("Username:", user.username);
        console.log("Role: superadmin");

    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;

    } finally {
        await db.destroy();
    }
}

createSuperadmin();