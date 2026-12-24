const knex = require("../config/knex");
const Url = require("./Url");

class QRReport {

  // ==========================================
  // COMMON AUTHORIZED SHORTLINK QUERY
  // ==========================================

  static authorizedUrls(trx, user) {

    Url.validateUser(user);

    const query = trx("urls as u");

    // Normal users can access only their own URLs
    if (user.role !== "superadmin") {

      query.where("u.user_id", user.id);

    }

    return query;
  }

  // ==========================================
  // COMMON QR ANALYTICS QUERY
  // ==========================================

  static qrAnalytics(trx, user, urlId = null) {

    const query = this.authorizedUrls(trx, user)

      .innerJoin(
        "url_analytics as a",
        "u.id",
        "a.url_id"
      )

      .where("a.traffic_source", "qr");

    if (urlId !== null) {

      query.where("u.id", urlId);

    }

    return query;
  }

  // ==========================================
  // GET TOTAL QR SCANS
  // ==========================================

  static async getTotalScans(
    trx,
    user,
    urlId = null
  ) {

    const result = await this.qrAnalytics(
      trx,
      user,
      urlId
    )

      .count("a.id as total_scans")
      .first();

    return Number(result.total_scans || 0);
  }

  // ==========================================
  // GET DEVICE-WISE QR SCANS
  // ==========================================

  static async getDeviceReport(
    trx,
    user,
    urlId = null
  ) {

    const deviceExpression =
      "COALESCE(NULLIF(TRIM(a.device_type), ''), 'Unknown')";

    const rows = await this.qrAnalytics(
      trx,
      user,
      urlId
    )

      .select(
        trx.raw(`${deviceExpression} AS device`)
      )

      .count("a.id as total_scans")

      .groupByRaw(deviceExpression)

      .orderBy("total_scans", "desc")
      .orderBy("device", "asc");

    return rows.map((row) => ({

      device: row.device,

      total_scans: Number(row.total_scans)

    }));
  }

  // ==========================================
  // GET BROWSER-WISE QR SCANS
  // ==========================================

  static async getBrowserReport(
    trx,
    user,
    urlId = null
  ) {

    const browserExpression =
      "COALESCE(NULLIF(TRIM(a.browser), ''), 'Unknown')";

    const rows = await this.qrAnalytics(
      trx,
      user,
      urlId
    )

      .select(
        trx.raw(`${browserExpression} AS browser`)
      )

      .count("a.id as total_scans")

      .groupByRaw(browserExpression)

      .orderBy("total_scans", "desc")
      .orderBy("browser", "asc");

    return rows.map((row) => ({

      browser: row.browser,

      total_scans: Number(row.total_scans)

    }));
  }

  // ==========================================
  // 1. SINGLE SHORTLINK QR REPORT
  // ==========================================

  static async getShortlinkQRReport(
    shortCode,
    user
  ) {

    return knex.transaction(async (trx) => {

      // Find authorized shortlink
      const url = await this.authorizedUrls(
        trx,
        user
      )

        .where("u.short_code", shortCode)

        .select(
          "u.id",
          "u.short_code"
        )

        .first();

      if (!url) {

        return null;

      }

      const totalScans = await this.getTotalScans(
        trx,
        user,
        url.id
      );

      const devices = await this.getDeviceReport(
        trx,
        user,
        url.id
      );

      const browsers = await this.getBrowserReport(
        trx,
        user,
        url.id
      );

      return {

        short_code: url.short_code,

        total_scans: totalScans,

        devices,

        browsers

      };

    }, {
      isolationLevel: "repeatable read"
    });
  }

  // ==========================================
  // 2. ALL SHORTLINK QR REPORT
  // ==========================================

  static async getAllShortlinkQRReport(user) {

    return knex.transaction(async (trx) => {

      // Include authorized URLs with zero QR scans
      const rows = await this.authorizedUrls(
        trx,
        user
      )

        .leftJoin("url_analytics as a", function () {

          this.on("u.id", "=", "a.url_id")

            .andOn(
              "a.traffic_source",
              "=",
              trx.raw("?", ["qr"])
            );

        })

        .select("u.short_code")

        .count("a.id as total_scans")

        .groupBy(
          "u.id",
          "u.short_code"
        )

        .orderBy("total_scans", "desc")
        .orderBy("u.short_code", "asc");

      const shortlinks = rows.map((row) => ({

        short_code: row.short_code,

        total_scans: Number(row.total_scans)

      }));

      const totalScans = shortlinks.reduce(

        (total, url) => total + url.total_scans,

        0

      );

      const devices = await this.getDeviceReport(
        trx,
        user
      );

      const browsers = await this.getBrowserReport(
        trx,
        user
      );

      return {

        total_shortlinks: shortlinks.length,

        total_scans: totalScans,

        devices,

        browsers,

        shortlinks

      };

    }, {
      isolationLevel: "repeatable read"
    });
  }

}

module.exports = QRReport;