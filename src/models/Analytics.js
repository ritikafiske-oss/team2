const connection = require("../config/database");
const Url = require("./Url");

const db = connection.promise();

class Analytics {

  // ==========================================
  // 1. RECORD URL CLICK
  // ==========================================

  static async create(data) {

    const {
      url_id,
      ip_address,
      user_agent,
      referer,
      country,
      city,
      device_type,
      browser,
      os
    } = data;

    const [result] = await db.execute(
      `INSERT INTO url_analytics (
        url_id,
        ip_address,
        user_agent,
        referer,
        country,
        city,
        device_type,
        browser,
        os
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        url_id,
        ip_address ?? null,
        user_agent ?? null,
        referer ?? null,
        country ?? null,
        city ?? null,
        device_type ?? null,
        browser ?? null,
        os ?? null
      ]
    );

    return result.insertId;
  }

  // ==========================================
  // 2. BUILD AUTHORIZED QUERY SCOPE
  // ==========================================

  static buildScope(user, urlId = null) {

    Url.validateUser(user);

    const conditions = [];
    const params = [];

    if (user.role !== "superadmin") {

      conditions.push("u.user_id = ?");
      params.push(user.id);

    }

    if (urlId !== null) {

      conditions.push("u.id = ?");
      params.push(urlId);

    }

    return {
      where: conditions.length
        ? `WHERE ${conditions.join(" AND ")}`
        : "WHERE 1 = 1",

      params
    };
  }

  // ==========================================
  // 3. TOTAL AND UNIQUE CLICKS
  // ==========================================

  static async getClickSummary(urlId, user) {

    const { where, params } =
      this.buildScope(user, urlId);

    const [rows] = await db.execute(
      `SELECT
        COUNT(a.id) AS total_clicks,
        COUNT(DISTINCT a.ip_address) AS unique_ips,
        MIN(a.clicked_at) AS first_click,
        MAX(a.clicked_at) AS last_click
       FROM url_analytics a
       INNER JOIN urls u ON a.url_id = u.id
       ${where}`,
      params
    );

    return rows[0];
  }

  // ==========================================
  // 4. DAILY CLICKS - LAST 30 DAYS
  // ==========================================

  static async getDailyClicks(urlId, user) {

    const { where, params } =
      this.buildScope(user, urlId);

    const [rows] = await db.execute(
      `SELECT
        DATE_FORMAT(a.clicked_at, '%Y-%m-%d') AS date,
        COUNT(*) AS clicks
       FROM url_analytics a
       INNER JOIN urls u ON a.url_id = u.id
       ${where}
       AND a.clicked_at >= CURDATE() - INTERVAL 29 DAY
       GROUP BY DATE_FORMAT(a.clicked_at, '%Y-%m-%d')
       ORDER BY date ASC`,
      params
    );

    return rows;
  }

  // ==========================================
  // 5. ANALYTICS DISTRIBUTION
  // ==========================================

  static async getDistribution(urlId, user, field) {

    // Allow only trusted database columns
    const allowedFields = [
      "device_type",
      "browser",
      "os",
      "country",
      "city",
      "referer"
    ];

    if (!allowedFields.includes(field)) {
      throw new Error("Invalid analytics field");
    }

    const { where, params } =
      this.buildScope(user, urlId);

    const [rows] = await db.execute(
      `SELECT
        COALESCE(NULLIF(a.${field}, ''), 'Unknown') AS name,
        COUNT(*) AS clicks
       FROM url_analytics a
       INNER JOIN urls u ON a.url_id = u.id
       ${where}
       GROUP BY name
       ORDER BY clicks DESC, name ASC
       LIMIT 20`,
      params
    );

    return rows;
  }

  // ==========================================
  // 6. COMPLETE URL ANALYTICS
  // ==========================================

  static async getUrlAnalytics(urlId, user) {

    const [
      summary,
      dailyClicks,
      devices,
      browsers,
      operatingSystems,
      countries,
      cities,
      referrers
    ] = await Promise.all([

      this.getClickSummary(urlId, user),

      this.getDailyClicks(urlId, user),

      this.getDistribution(
        urlId, user, "device_type"
      ),

      this.getDistribution(
        urlId, user, "browser"
      ),

      this.getDistribution(
        urlId, user, "os"
      ),

      this.getDistribution(
        urlId, user, "country"
      ),

      this.getDistribution(
        urlId, user, "city"
      ),

      this.getDistribution(
        urlId, user, "referer"
      )

    ]);

    return {
      summary,
      daily_clicks: dailyClicks,
      devices,
      browsers,
      operating_systems: operatingSystems,
      countries,
      cities,
      referrers
    };
  }

  // ==========================================
  // 7. DASHBOARD SUMMARY
  // ==========================================

  static async getDashboardSummary(user) {

    const { where, params } =
      this.buildScope(user);

    const [rows] = await db.execute(
      `SELECT
        COUNT(*) AS total_urls,

        COALESCE(SUM(
          CASE
            WHEN u.is_active = 1
            AND (
              u.expires_at IS NULL
              OR u.expires_at > NOW()
            )
            THEN 1 ELSE 0
          END
        ), 0) AS active_urls,

        COALESCE(SUM(
          CASE
            WHEN u.is_active = 0
            THEN 1 ELSE 0
          END
        ), 0) AS inactive_urls,

        COALESCE(SUM(
          CASE
            WHEN u.expires_at IS NOT NULL
            AND u.expires_at <= NOW()
            THEN 1 ELSE 0
          END
        ), 0) AS expired_urls,

        COALESCE(SUM(
          CASE
            WHEN u.qr_code_path IS NOT NULL
            THEN 1 ELSE 0
          END
        ), 0) AS total_qr_codes,

        COALESCE(SUM(u.click_count), 0)
          AS total_clicks

       FROM urls u
       ${where}`,
      params
    );

    return rows[0];
  }

  // ==========================================
  // 8. TOP PERFORMING URLS
  // ==========================================

  static async getTopUrls(user) {

    const { where, params } =
      this.buildScope(user);

    const [rows] = await db.execute(
      `SELECT
        u.id,
        u.short_code,
        u.original_url,
        u.title,
        u.click_count,
        u.is_active,
        u.created_at
       FROM urls u
       ${where}
       ORDER BY u.click_count DESC, u.id DESC
       LIMIT 10`,
      params
    );

    return rows;
  }

  // ==========================================
  // 9. RECENT CLICK ACTIVITY
  // ==========================================

  static async getRecentActivity(user) {

    const { where, params } =
      this.buildScope(user);

    const [rows] = await db.execute(
      `SELECT
        u.short_code,
        u.title,
        a.device_type,
        a.browser,
        a.country,
        a.clicked_at
       FROM url_analytics a
       INNER JOIN urls u ON a.url_id = u.id
       ${where}
       ORDER BY a.clicked_at DESC, a.id DESC
       LIMIT 10`,
      params
    );

    return rows;
  }

  // ==========================================
  // 10. COMPLETE DASHBOARD STATISTICS
  // ==========================================

  static async getDashboardStatistics(user) {

    const [
      summary,
      topUrls,
      recentActivity,
      dailyClicks
    ] = await Promise.all([

      this.getDashboardSummary(user),

      this.getTopUrls(user),

      this.getRecentActivity(user),

      this.getDailyClicks(null, user)

    ]);

    return {
      summary,
      top_urls: topUrls,
      recent_activity: recentActivity,
      daily_clicks: dailyClicks
    };
  }
}

module.exports = Analytics;