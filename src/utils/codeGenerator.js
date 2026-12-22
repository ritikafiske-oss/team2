const { randomInt } = require("node:crypto");

const ALPHABETS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DIGITS = "0123456789";

const generateShortCode = () => {
    let shortCode = "";

    // Generate three random uppercase alphabets
    for (let i = 0; i < 3; i++) {
        shortCode += ALPHABETS[randomInt(ALPHABETS.length)];
    }

    // Generate three random digits
    for (let i = 0; i < 3; i++) {
        shortCode += DIGITS[randomInt(DIGITS.length)];
    }

    return shortCode;
};

module.exports = { generateShortCode };