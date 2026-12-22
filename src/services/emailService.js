const transporter = require("../config/mailer");

const sendEmail = async ({ to, subject, text, html }) => {

    if (process.env.MAIL_ENABLED !== "true") {
        return {
            success: false,
            skipped: true,
            message: "Email service is disabled"
        };
    }

    if (!to || !subject || (!text && !html)) {
        throw new Error("Required email information is missing");
    }

    const mailOptions = {
        from: {
            name: process.env.MAIL_FROM_NAME || "URL Shortener and QR Code Generator",
            address: process.env.SMTP_USER
        },

        to,
        subject,
        text,
        html
    };

    const info = await transporter.sendMail(mailOptions);

    return {
        success: info.accepted.length > 0,
        messageId: info.messageId
    };
};

module.exports = {
    sendEmail
};