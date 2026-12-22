const escapeHtml = (value) => {

  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

};

const welcomeEmail = ({ username }) => {

  const safeUsername = escapeHtml(username);
  const year = new Date().getFullYear();

  const subject =
    "Welcome to URL Shortener - Your Account Is Ready";

  const text = `
Hello ${username},

Welcome to URL Shortener and QR Code Generator!

Your account has been created successfully.

Thank you for joining us.

Regards,
URL Shortener and QR Code Generator Team
`;

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Welcome to URL Shortener</title>
</head>

<body style="margin:0;padding:20px;background:#f1f5f9;font-family:Arial,sans-serif;">

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
    <tr>
      <td align="center">

        <table role="presentation" width="100%" cellspacing="0" cellpadding="0"
          style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;">

          <tr>
            <td style="background:#0f172a;padding:32px;text-align:center;color:#ffffff;">

              <h1 style="margin:0;font-size:26px;">
                URL SHORTENER
              </h1>

              <p style="margin:10px 0 0;color:#cbd5e1;">
                Shorten. Share. Track.
              </p>

            </td>
          </tr>

          <tr>
            <td style="padding:32px;color:#334155;line-height:1.7;">

              <div style="background:#dcfce7;color:#166534;padding:12px;border-radius:6px;text-align:center;font-weight:bold;">
                Account Created Successfully
              </div>

              <h2 style="color:#0f172a;">
                Welcome, ${safeUsername}!
              </h2>

              <p>
                Your account has been successfully created on the
                URL Shortener and QR Code Generator platform.
              </p>

              <p>
                Thank you for joining us.
              </p>

              <p style="margin-top:28px;">
                Regards,<br>
                <strong>
                  URL Shortener and QR Code Generator Team
                </strong>
              </p>

            </td>
          </tr>

          <tr>
            <td style="background:#f8fafc;padding:20px;text-align:center;color:#64748b;font-size:12px;">

              &copy; ${year} URL Shortener and QR Code Generator.
              All rights reserved.

            </td>
          </tr>

        </table>

      </td>
    </tr>
  </table>

</body>
</html>
`;

  return {
    subject,
    text,
    html
  };

};

module.exports = welcomeEmail;