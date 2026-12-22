const UAParser = require("ua-parser-js");
const geoip = require("geoip-lite");
const net = require("net");

// ==========================================
// EXTRACT VISITOR INFORMATION
// ==========================================

const getVisitorInfo = (req) => {

  // Extract IP address
  let ipAddress =
    req.ip ||
    req.socket.remoteAddress ||
    "";

  // Normalize IPv4-mapped IPv6 addresses
  if (ipAddress.startsWith("::ffff:")) {

    ipAddress = ipAddress.substring(7);

  }

  if (!net.isIP(ipAddress)) {
    ipAddress = null;
  }

  // Extract user agent
  const userAgent = (
    req.get("user-agent") || ""
  ).substring(0, 2048);

  // Parse browser, device and operating system
  const parser = new UAParser(userAgent);

  const result = parser.getResult();

  // Detect approximate geographic location
  const geo = ipAddress
    ? geoip.lookup(ipAddress)
    : null;

  // Extract referral source
  const rawReferer = req.get("referer");

  let referer = null;

  if (rawReferer) {

    try {

      const parsedReferer = new URL(rawReferer);

      if (
        ["http:", "https:"].includes(
          parsedReferer.protocol
        )
      ) {

        // Store origin only for privacy
        referer = parsedReferer.origin;

      }

    } catch {

      referer = null;

    }
  }

  return {

    ip_address: ipAddress,

    user_agent: userAgent || null,

    referer,

    country: geo?.country || null,

    city: geo?.city?.substring(0, 100) || null,

    device_type: (
      result.device.type ||
      (
        result.os.name && result.browser.name
          ? "desktop"
          : "Unknown"
      )
    ).substring(0, 50),

    browser: (
      result.browser.name || "Unknown"
    ).substring(0, 50),

    os: (
      result.os.name || "Unknown"
    ).substring(0, 50)

  };
};

module.exports = {
  getVisitorInfo
};