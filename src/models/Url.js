const knex = require("../config/knex");
const connection = require("../config/database");

const db = connection.promise();

class Url {

  // ==========================================
  // 1. CREATE SHORTENED URL
  // ==========================================

  static async create(urlData) {

    const {
      user_id,
      original_url,
      short_code,
      custom_alias,
      title,
      description,
      expires_at
    } = urlData;

    const [result] = await db.execute(
      `INSERT INTO urls (
        user_id,
        original_url,
        short_code,
        custom_alias,
        title,
        description,
        expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        user_id ?? null,
        original_url,
        short_code,
        custom_alias ?? null,
        title ?? null,
        description ?? null,
        expires_at ?? null
      ]
    );

    return result.insertId;
  }

  // ==========================================
  // 2. FIND URL BY ID
  // ==========================================

  static async findById(id) {

    const [rows] = await db.execute(
      "SELECT * FROM urls WHERE id = ?",
      [id]
    );

    return rows[0];
  }

  // ==========================================
  // 3. FIND URL BY SHORT CODE
  // ==========================================

  static async findByShortCode(shortCode) {

    const [rows] = await db.execute(
      "SELECT * FROM urls WHERE short_code = ?",
      [shortCode]
    );

    return rows[0];
  }

  // ==========================================
  // 4. FIND URL BY CUSTOM ALIAS
  // ==========================================

  static async findByAlias(alias) {

    const [rows] = await db.execute(
      "SELECT * FROM urls WHERE custom_alias = ?",
      [alias]
    );

    return rows[0];
  }

  // ==========================================
  // 5. CHECK SHORT CODE AND ALIAS AVAILABILITY
  // ==========================================

  static async isCodeTaken(code) {

    const [rows] = await db.execute(
      `SELECT id FROM urls
       WHERE short_code = ?
       OR custom_alias = ?
       LIMIT 1`,
      [code, code]
    );

    return rows.length > 0;
  }

  // ==========================================
  // 6. VALIDATE AUTHENTICATED USER
  // ==========================================

  static validateUser(user) {

    if (
      !user ||
      !Number.isSafeInteger(Number(user.id)) ||
      Number(user.id) <= 0 ||
      !["superadmin", "user"].includes(user.role)
    ) {
      throw new Error("Invalid authenticated user");
    }

  }

  // ==========================================
  // 7. FIND AUTHORIZED URL BY ID
  // ==========================================

  static async findAuthorizedById(id, user) {

    this.validateUser(user);

    // Superadmin can access all URL records
    if (user.role === "superadmin") {

      return this.findById(id);

    }

    // Normal users can access only their own URLs
    const [rows] = await db.execute(
      `SELECT * FROM urls
       WHERE id = ?
       AND user_id = ?
       LIMIT 1`,
      [id, user.id]
    );

    return rows[0];
  }

  // ==========================================
  // 8. FIND AUTHORIZED URL BY SHORT CODE
  // ==========================================

  static async findAuthorizedByShortCode(
    shortCode,
    user
  ) {

    this.validateUser(user);

    // Superadmin can access all URL records
    if (user.role === "superadmin") {

      return this.findByShortCode(shortCode);

    }

    // Normal users can access only their own URLs
    const [rows] = await db.execute(
      `SELECT * FROM urls
       WHERE short_code = ?
       AND user_id = ?
       LIMIT 1`,
      [shortCode, user.id]
    );

    return rows[0];
  }

  // ==========================================
  // 9. FIND AUTHORIZED URL BY CUSTOM ALIAS
  // ==========================================

  static async findAuthorizedByAlias(alias, user) {

    this.validateUser(user);

    if (user.role === "superadmin") {

      return this.findByAlias(alias);

    }

    const [rows] = await db.execute(
      `SELECT * FROM urls
       WHERE custom_alias = ?
       AND user_id = ?
       LIMIT 1`,
      [alias, user.id]
    );

    return rows[0];
  }

  // ==========================================
  // 10. GET ALL AUTHORIZED URL RECORDS
  // ==========================================

  static async findAllAuthorized(user) {

    this.validateUser(user);

    // Superadmin can view all URLs
    if (user.role === "superadmin") {

      const [rows] = await db.execute(
        `SELECT * FROM urls
         ORDER BY created_at DESC, id DESC`
      );

      return rows;
    }

    // Normal users can view only their own URLs
    const [rows] = await db.execute(
      `SELECT * FROM urls
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC`,
      [user.id]
    );

    return rows;
  }

  // ==========================================
  // 11. UPDATE AUTHORIZED URL
  // ==========================================

  static async updateAuthorized(shortCode, user, data) {

    this.validateUser(user);

    let query = `
      UPDATE urls
      SET original_url = ?,
          title = ?,
          description = ?,
          expires_at = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE short_code = ?
    `;

    const params = [
      data.original_url,
      data.title ?? null,
      data.description ?? null,
      data.expires_at ?? null,
      shortCode
    ];

    // Restrict normal users to their own records
    if (user.role !== "superadmin") {
      query += " AND user_id = ?";
      params.push(user.id);
    }

    const [result] = await db.execute(query, params);

    return result.affectedRows;
  }

  // ==========================================
  // 12. DELETE AUTHORIZED URL WITH QR REFERENCE
  // ==========================================

  static async deleteAuthorized(shortCode, user) {

    this.validateUser(user);

    return knex.transaction(async (trx) => {

      const query = trx("urls")
        .where("short_code", shortCode);

      // Restrict normal users to their own records
      if (user.role !== "superadmin") {
        query.where("user_id", user.id);
      }

      // Lock the record during deletion
      const url = await query
        .select("id", "qr_code_path")
        .forUpdate()
        .first();

      if (!url) {
        return null;
      }

      // Delete the database record
      await trx("urls")
        .where("id", url.id)
        .delete();

      return {
        id: url.id,
        qr_code_path: url.qr_code_path
      };

    });

  }

  // ==========================================
  // 13. TOGGLE AUTHORIZED URL STATUS
  // ==========================================

  static async toggleAuthorized(shortCode, user) {

    this.validateUser(user);

    let query = `
      UPDATE urls
      SET is_active = NOT is_active,
          updated_at = CURRENT_TIMESTAMP
      WHERE short_code = ?
    `;

    const params = [shortCode];

    // Restrict normal users to their own records
    if (user.role !== "superadmin") {
      query += " AND user_id = ?";
      params.push(user.id);
    }

    const [result] = await db.execute(query, params);

    return result.affectedRows;
  }

  // ==========================================
  // 14. SAVE QR CODE
  // ==========================================

  static async saveQRCode(shortCode, user, fileName) {

    this.validateUser(user);

    let query = `
      UPDATE urls
      SET qr_code_path = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE short_code = ?
      AND qr_code_path IS NULL
    `;

    const params = [fileName, shortCode];

    // Restrict normal users to their own records
    if (user.role !== "superadmin") {
      query += " AND user_id = ?";
      params.push(user.id);
    }

    const [result] = await db.execute(query, params);

    return result.affectedRows;
  }

  // ==========================================
  // 15. REPLACE QR CODE
  // ==========================================

  static async replaceQRCode(
    shortCode,
    user,
    oldFileName,
    newFileName
  ) {

    this.validateUser(user);

    let query = `
      UPDATE urls
      SET qr_code_path = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE short_code = ?
      AND qr_code_path = ?
    `;

    const params = [
      newFileName,
      shortCode,
      oldFileName
    ];

    // Restrict normal users to their own records
    if (user.role !== "superadmin") {
      query += " AND user_id = ?";
      params.push(user.id);
    }

    const [result] = await db.execute(query, params);

    return result.affectedRows;
  }

  // ==========================================
  // 16. REMOVE QR CODE
  // ==========================================

  static async removeQRCode(
    shortCode,
    user,
    fileName
  ) {

    this.validateUser(user);

    let query = `
      UPDATE urls
      SET qr_code_path = NULL,
          updated_at = CURRENT_TIMESTAMP
      WHERE short_code = ?
      AND qr_code_path = ?
    `;

    const params = [shortCode, fileName];

    // Restrict normal users to their own records
    if (user.role !== "superadmin") {
      query += " AND user_id = ?";
      params.push(user.id);
    }

    const [result] = await db.execute(query, params);

    return result.affectedRows;
  }

  // ==========================================
  // 17. CHECK QR FILE DATABASE REFERENCE
  // ==========================================

  static async isQRFileReferenced(fileName) {

    const [rows] = await db.execute(
      `SELECT id
       FROM urls
       WHERE qr_code_path = ?
       LIMIT 1`,
      [fileName]
    );

    return rows.length > 0;
  }

  // ==========================================
  // 18. RESOLVE URL AND RECORD CLICK / QR SCAN
  // ==========================================

  static async resolveAndRecordClick(
    shortCode,
    visitorInfo
  ) {

    // Validate analytics traffic source
    const allowedSources = [
      "direct",
      "qr",
      "unknown"
    ];

    const trafficSource = allowedSources.includes(
      visitorInfo.traffic_source
    )
      ? visitorInfo.traffic_source
      : "unknown";

    return knex.transaction(async (trx) => {

      // Find matching short code or custom alias
      const matches = await trx("urls")
        .where(function () {

          this.where("short_code", shortCode)
            .orWhere("custom_alias", shortCode);

        })
        .select(
          "id",
          "original_url",
          "short_code",
          "custom_alias",
          "is_active",
          "expires_at"
        )
        .forUpdate();

      // URL does not exist
      if (matches.length === 0) {

        return {
          success: false,
          reason: "NOT_FOUND"
        };

      }

      // Prevent ambiguous short code resolution
      if (matches.length > 1) {

        return {
          success: false,
          reason: "AMBIGUOUS_CODE"
        };

      }

      const url = matches[0];

      // Check active status
      if (!url.is_active) {

        return {
          success: false,
          reason: "INACTIVE"
        };

      }

      // Check expiration
      if (
        url.expires_at &&
        new Date(url.expires_at).getTime() <= Date.now()
      ) {

        return {
          success: false,
          reason: "EXPIRED"
        };

      }

      // Validate stored destination URL
      try {

        const destination = new URL(url.original_url);

        if (
          !["http:", "https:"].includes(
            destination.protocol
          )
        ) {

          throw new Error("Invalid destination");

        }

      } catch {

        return {
          success: false,
          reason: "INVALID_DESTINATION"
        };

      }

      // Insert visitor analytics with traffic source
      await trx("url_analytics").insert({

        url_id: url.id,

        ip_address:
          visitorInfo.ip_address ?? null,

        user_agent:
          visitorInfo.user_agent ?? null,

        referer:
          visitorInfo.referer ?? null,

        country:
          visitorInfo.country ?? null,

        city:
          visitorInfo.city ?? null,

        device_type:
          visitorInfo.device_type ?? null,

        browser:
          visitorInfo.browser ?? null,

        os:
          visitorInfo.os ?? null,

        traffic_source:
          trafficSource

      });

      // Increment total URL visit count
      await trx("urls")
        .where("id", url.id)
        .increment("click_count", 1);

      return {

        success: true,

        url: {
          id: url.id,
          original_url: url.original_url,
          short_code: url.short_code
        }

      };

    });

  }

}

module.exports = Url;