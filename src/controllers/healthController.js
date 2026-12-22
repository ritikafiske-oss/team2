const knex = require("../config/knex");
const logger = require("../config/logger");

const healthCheck = async (req, res) => {
    try {
        // Check database connectivity
        await knex.raw("SELECT 1");

        return res.status(200).json({
            success: true,
            message: "Server is healthy",
            status: "healthy",
            server: "running",
            database: "connected",
            timestamp: new Date().toISOString()
        });

    } catch (error) {
        logger.error("Health check failed", {
            category: "application",
            action: "HEALTH_CHECK_FAILED",
            requestId: req.requestId,
            statusCode: 503,
            errorCode: error.code,
            errorType: error.name
        });

        return res.status(503).json({
            success: false,
            message: "Database connectivity check failed",
            status: "unhealthy",
            server: "running",
            database: "unavailable",
            timestamp: new Date().toISOString()
        });
    }
};

module.exports = { healthCheck };