const crypto = require("crypto");

// Generate a secure API key
const generateApiKey = () => {
    return "usk_" + crypto.randomBytes(32).toString("hex");
};

// Hash API key before storing in database
const hashApiKey = (apiKey) => {
    return crypto
        .createHash("sha256")
        .update(apiKey)
        .digest("hex");
};

// Generate a recognizable key prefix
const getApiKeyPrefix = (apiKey) => {
    return apiKey.substring(0, 12);
};

// Validate API key format
const isValidApiKey = (apiKey) => {
    return (
        typeof apiKey === "string" &&
        /^usk_[a-f0-9]{64}$/.test(apiKey)
    );
};

module.exports = {
    generateApiKey,
    hashApiKey,
    getApiKeyPrefix,
    isValidApiKey
};